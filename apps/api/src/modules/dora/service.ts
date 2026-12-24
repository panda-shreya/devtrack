import { createHmac, timingSafeEqual } from "node:crypto";
import type { DeploymentSource, DeploymentStatus } from "@devtrack/shared";
import { NoopCacheStore, type CacheStatus, type CacheStore } from "../../utils/cache.js";
import {
  CACHE_TTL_SECONDS,
  cacheKeys,
  invalidateWorkspaceDataCache,
} from "../../utils/cache-keys.js";
import { AppError, NotFoundError, ValidationError } from "../../utils/errors.js";
import type { DeploymentEventRecord, DoraRepository } from "./repository.js";
import type { DoraRange } from "./validator.js";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export type DoraPerformanceTier = "ELITE" | "HIGH" | "MEDIUM" | "LOW" | "INSUFFICIENT_DATA";

export interface DoraDeploymentFrequencyMetric {
  totalDeployments: number;
  successfulDeployments: number;
  failedDeployments: number;
  deploymentsPerWeek: number;
  deploymentsPerDay: number;
  rating: DoraPerformanceTier;
}

export interface DoraLeadTimeMetric {
  sampleSize: number;
  averageMinutes: number | null;
  medianMinutes: number | null;
  averageHours: number | null;
  medianHours: number | null;
  rating: DoraPerformanceTier;
}

export interface DoraChangeFailureRateMetric {
  totalDeployments: number;
  failedDeployments: number;
  ratePct: number | null;
  rating: DoraPerformanceTier;
}

export interface DoraRecoveryTimeMetric {
  sampleSize: number;
  unresolvedIncidentsCount: number;
  averageMinutes: number | null;
  medianMinutes: number | null;
  averageHours: number | null;
  medianHours: number | null;
  rating: DoraPerformanceTier;
}

export interface DoraTrendBucket {
  period: string;
  startDate: string;
  endDate: string;
  total: number;
  succeeded: number;
  failed: number;
  avgLeadTimeHours: number | null;
  failureRatePct: number | null;
}

export interface EnrichedDeploymentEvent {
  id: string;
  workspaceId: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  triggeredByName: string | null;
  environment: string;
  commitSha: string;
  versionTag: string | null;
  status: DeploymentStatus;
  source: DeploymentSource;
  deployedAt: string;
  commitTimestamp: string | null;
  recoveredAt: string | null;
  leadTimeMinutes: number | null;
  recoveryTimeMinutes: number | null;
  recoverySource: "EXPLICIT" | "NEXT_SUCCESS" | "UNRESOLVED" | null;
}

export interface DoraMetricsReport {
  workspaceId: string;
  projectId: string | null;
  environment: string;
  scopeLabel: string;
  range: DoraRange;
  generatedAt: string;
  overallTier: DoraPerformanceTier;
  metrics: {
    deploymentFrequency: DoraDeploymentFrequencyMetric;
    leadTimeForChanges: DoraLeadTimeMetric;
    changeFailureRate: DoraChangeFailureRateMetric;
    failedDeploymentRecoveryTime: DoraRecoveryTimeMetric;
  };
  trends: DoraTrendBucket[];
  recentDeployments: EnrichedDeploymentEvent[];
  githubIntegration: {
    webhookPath: string;
    signatureHeader: string;
    secretConfigured: boolean;
  };
}

export interface CachedDoraReportResult {
  report: DoraMetricsReport;
  cacheStatus: CacheStatus;
}

export interface RecordDeploymentInput {
  workspaceId: string;
  projectId: string;
  actorId: string;
  environment: string;
  commitSha: string;
  versionTag?: string | undefined;
  status: DeploymentStatus;
  source: DeploymentSource;
  deployedAt?: Date | undefined;
  commitTimestamp?: Date | undefined;
  recoveredAt?: Date | undefined;
}

export interface GithubWebhookDeployInput {
  workspaceId: string;
  projectKey: string;
  environment: string;
  commitSha: string;
  versionTag?: string | undefined;
  status: DeploymentStatus;
  deployedAt?: Date | undefined;
  commitTimestamp?: Date | undefined;
  recoveredAt?: Date | undefined;
}

const RANGE_BUCKET_CONFIG: Record<DoraRange, { totalDays: number; bucketDays: number }> = {
  "7d": { totalDays: 7, bucketDays: 1 },
  "14d": { totalDays: 14, bucketDays: 2 },
  "30d": { totalDays: 30, bucketDays: 5 },
  "90d": { totalDays: 90, bucketDays: 15 },
};

function startOfUtcDayMs(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function roundToOne(value: number): number {
  return Number(value.toFixed(1));
}

function roundToTwo(value: number): number {
  return Number(value.toFixed(2));
}

function computeMedian(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid] ?? null;
  }
  const left = sorted[mid - 1] ?? 0;
  const right = sorted[mid] ?? 0;
  return (left + right) / 2;
}

function rateDeploymentFrequency(
  total: number,
  deploymentsPerDay: number,
  deploymentsPerWeek: number,
): DoraPerformanceTier {
  if (total === 0) return "INSUFFICIENT_DATA";
  if (deploymentsPerDay >= 1) return "ELITE";
  if (deploymentsPerWeek >= 1) return "HIGH";
  if (deploymentsPerWeek >= 0.25) return "MEDIUM";
  return "LOW";
}

function rateLeadTimeHours(medianHours: number | null): DoraPerformanceTier {
  if (medianHours === null) return "INSUFFICIENT_DATA";
  if (medianHours < 24) return "ELITE";
  if (medianHours <= 168) return "HIGH";
  if (medianHours <= 720) return "MEDIUM";
  return "LOW";
}

function rateChangeFailurePct(ratePct: number | null): DoraPerformanceTier {
  if (ratePct === null) return "INSUFFICIENT_DATA";
  if (ratePct <= 5) return "ELITE";
  if (ratePct <= 10) return "HIGH";
  if (ratePct <= 15) return "MEDIUM";
  return "LOW";
}

function rateRecoveryHours(medianHours: number | null): DoraPerformanceTier {
  if (medianHours === null) return "INSUFFICIENT_DATA";
  if (medianHours < 1) return "ELITE";
  if (medianHours < 24) return "HIGH";
  if (medianHours < 168) return "MEDIUM";
  return "LOW";
}

function computeOverallTier(ratings: readonly DoraPerformanceTier[]): DoraPerformanceTier {
  const active = ratings.filter((r) => r !== "INSUFFICIENT_DATA");
  if (active.length === 0) return "INSUFFICIENT_DATA";
  const scoreMap: Record<Exclude<DoraPerformanceTier, "INSUFFICIENT_DATA">, number> = {
    ELITE: 4,
    HIGH: 3,
    MEDIUM: 2,
    LOW: 1,
  };
  const avg =
    active.reduce(
      (sum, tier) => sum + scoreMap[tier as Exclude<DoraPerformanceTier, "INSUFFICIENT_DATA">],
      0,
    ) / active.length;
  if (avg >= 3.5) return "ELITE";
  if (avg >= 2.5) return "HIGH";
  if (avg >= 1.5) return "MEDIUM";
  return "LOW";
}

function formatPeriodLabel(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function computeRecoveryMinutes(
  event: DeploymentEventRecord,
  allSortedAsc: readonly DeploymentEventRecord[],
  index: number,
): {
  recoveryMinutes: number | null;
  recoverySource: "EXPLICIT" | "NEXT_SUCCESS" | "UNRESOLVED" | null;
} {
  if (event.status === "SUCCESS") {
    return { recoveryMinutes: null, recoverySource: null };
  }

  if (event.recoveredAt) {
    const minutes = Math.max(
      0,
      Math.round((event.recoveredAt.getTime() - event.deployedAt.getTime()) / MINUTE_MS),
    );
    return { recoveryMinutes: minutes, recoverySource: "EXPLICIT" };
  }

  for (let i = index + 1; i < allSortedAsc.length; i++) {
    const next = allSortedAsc[i];
    if (
      next &&
      next.projectId === event.projectId &&
      next.environment === event.environment &&
      next.status === "SUCCESS"
    ) {
      const minutes = Math.max(
        0,
        Math.round((next.deployedAt.getTime() - event.deployedAt.getTime()) / MINUTE_MS),
      );
      return { recoveryMinutes: minutes, recoverySource: "NEXT_SUCCESS" };
    }
  }

  return { recoveryMinutes: null, recoverySource: "UNRESOLVED" };
}

export function verifyGithubWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string | undefined,
): void {
  if (!secret || secret.length < 16) {
    throw new AppError(
      "GitHub webhook ingestion is not configured on this server",
      503,
      "INTERNAL_SERVER_ERROR",
    );
  }
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) {
    throw new AppError("Missing or malformed X-Hub-Signature-256 header", 401, "UNAUTHORIZED");
  }

  const expectedHex = createHmac("sha256", secret).update(rawBody).digest("hex");
  const expected = Buffer.from(`sha256=${expectedHex}`, "utf8");
  const provided = Buffer.from(signatureHeader, "utf8");

  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
    throw new AppError("Invalid GitHub webhook signature", 401, "UNAUTHORIZED");
  }
}

export class DoraService {
  constructor(
    private readonly doraRepository: DoraRepository,
    private readonly cache: CacheStore = new NoopCacheStore(),
    private readonly options: { githubWebhookSecret?: string | undefined } = {},
  ) {}

  isGithubSecretConfigured(): boolean {
    return Boolean(
      this.options.githubWebhookSecret && this.options.githubWebhookSecret.length >= 16,
    );
  }

  async getDoraReport(
    workspaceId: string,
    filters: {
      range: DoraRange;
      projectId?: string | undefined;
      environment?: string | undefined;
    },
  ): Promise<CachedDoraReportResult> {
    const normalizedEnv = filters.environment?.trim().toLowerCase() || "all";
    const cacheKey = cacheKeys.dora(workspaceId, filters.range, filters.projectId, normalizedEnv);

    const { value, cacheStatus } = await this.cache.getOrSet<DoraMetricsReport>(
      cacheKey,
      CACHE_TTL_SECONDS.DORA_METRICS,
      async () => this.computeDoraReport(workspaceId, filters, normalizedEnv),
    );

    return { report: value, cacheStatus };
  }

  private async computeDoraReport(
    workspaceId: string,
    filters: {
      range: DoraRange;
      projectId?: string | undefined;
      environment?: string | undefined;
    },
    normalizedEnv: string,
  ): Promise<DoraMetricsReport> {
    let scopeLabel = "Workspace-wide";
    if (filters.projectId) {
      const scope = await this.doraRepository.findProjectScope(workspaceId, filters.projectId);
      if (!scope || scope.archivedAt !== null) {
        throw new NotFoundError("Project was not found in this workspace");
      }
      scopeLabel = `${scope.key} — ${scope.name}`;
    }

    const nowMs = Date.now();
    const { totalDays, bucketDays } = RANGE_BUCKET_CONFIG[filters.range];
    const todayStart = startOfUtcDayMs(nowMs);
    const windowEnd = todayStart + DAY_MS;
    const windowStart = windowEnd - totalDays * DAY_MS;

    const events = await this.doraRepository.listDeployments(workspaceId, {
      since: new Date(windowStart),
      projectId: filters.projectId,
      ...(normalizedEnv !== "all" ? { environment: normalizedEnv } : {}),
    });

    const leadTimeMinutesList: number[] = [];
    const recoveryMinutesList: number[] = [];
    let successfulDeployments = 0;
    let failedDeployments = 0;
    let unresolvedIncidentsCount = 0;

    const enriched: EnrichedDeploymentEvent[] = events.map((event, idx) => {
      if (event.status === "SUCCESS") {
        successfulDeployments += 1;
      } else {
        failedDeployments += 1;
      }

      const leadTimeMinutes = event.commitTimestamp
        ? Math.max(
            0,
            Math.round((event.deployedAt.getTime() - event.commitTimestamp.getTime()) / MINUTE_MS),
          )
        : null;
      if (leadTimeMinutes !== null) {
        leadTimeMinutesList.push(leadTimeMinutes);
      }

      const recovery = computeRecoveryMinutes(event, events, idx);
      if (recovery.recoveryMinutes !== null) {
        recoveryMinutesList.push(recovery.recoveryMinutes);
      } else if (recovery.recoverySource === "UNRESOLVED") {
        unresolvedIncidentsCount += 1;
      }

      return {
        id: event.id,
        workspaceId: event.workspaceId,
        projectId: event.projectId,
        projectKey: event.projectKey,
        projectName: event.projectName,
        triggeredByName: event.triggeredByName,
        environment: event.environment,
        commitSha: event.commitSha,
        versionTag: event.versionTag,
        status: event.status,
        source: event.source,
        deployedAt: event.deployedAt.toISOString(),
        commitTimestamp: event.commitTimestamp ? event.commitTimestamp.toISOString() : null,
        recoveredAt: event.recoveredAt ? event.recoveredAt.toISOString() : null,
        leadTimeMinutes,
        recoveryTimeMinutes: recovery.recoveryMinutes,
        recoverySource: recovery.recoverySource,
      };
    });

    const totalDeployments = events.length;
    const deploymentsPerDay = roundToTwo(totalDeployments / totalDays);
    const deploymentsPerWeek = roundToTwo((totalDeployments / totalDays) * 7);
    const frequencyRating = rateDeploymentFrequency(
      totalDeployments,
      deploymentsPerDay,
      deploymentsPerWeek,
    );

    const leadAvgMin =
      leadTimeMinutesList.length > 0
        ? roundToOne(leadTimeMinutesList.reduce((a, b) => a + b, 0) / leadTimeMinutesList.length)
        : null;
    const leadMedianRaw = computeMedian(leadTimeMinutesList);
    const leadMedianMin = leadMedianRaw !== null ? roundToOne(leadMedianRaw) : null;
    const leadAvgHours = leadAvgMin !== null ? roundToTwo(leadAvgMin / 60) : null;
    const leadMedianHours = leadMedianMin !== null ? roundToTwo(leadMedianMin / 60) : null;
    const leadRating = rateLeadTimeHours(leadMedianHours);

    const cfrPct =
      totalDeployments > 0 ? roundToOne((failedDeployments / totalDeployments) * 100) : null;
    const cfrRating = rateChangeFailurePct(cfrPct);

    const recAvgMin =
      recoveryMinutesList.length > 0
        ? roundToOne(recoveryMinutesList.reduce((a, b) => a + b, 0) / recoveryMinutesList.length)
        : null;
    const recMedianRaw = computeMedian(recoveryMinutesList);
    const recMedianMin = recMedianRaw !== null ? roundToOne(recMedianRaw) : null;
    const recAvgHours = recAvgMin !== null ? roundToTwo(recAvgMin / 60) : null;
    const recMedianHours = recMedianMin !== null ? roundToTwo(recMedianMin / 60) : null;
    const recoveryRating = rateRecoveryHours(recMedianHours);

    // Trend buckets across the window
    const bucketCount = Math.ceil(totalDays / bucketDays);
    const trends: DoraTrendBucket[] = [];

    for (let i = 0; i < bucketCount; i++) {
      const startMs = windowStart + i * bucketDays * DAY_MS;
      const endMs = Math.min(windowEnd, startMs + bucketDays * DAY_MS);

      let total = 0;
      let succeeded = 0;
      let failed = 0;
      const bucketLeadHours: number[] = [];

      for (const item of enriched) {
        const deployedMs = Date.parse(item.deployedAt);
        if (deployedMs >= startMs && deployedMs < endMs) {
          total += 1;
          if (item.status === "SUCCESS") {
            succeeded += 1;
          } else {
            failed += 1;
          }
          if (item.leadTimeMinutes !== null) {
            bucketLeadHours.push(item.leadTimeMinutes / 60);
          }
        }
      }

      trends.push({
        period: formatPeriodLabel(startMs),
        startDate: new Date(startMs).toISOString().slice(0, 10),
        endDate: new Date(endMs - 1).toISOString().slice(0, 10),
        total,
        succeeded,
        failed,
        avgLeadTimeHours:
          bucketLeadHours.length > 0
            ? roundToTwo(bucketLeadHours.reduce((a, b) => a + b, 0) / bucketLeadHours.length)
            : null,
        failureRatePct: total > 0 ? roundToOne((failed / total) * 100) : null,
      });
    }

    return {
      workspaceId,
      projectId: filters.projectId ?? null,
      environment: normalizedEnv,
      scopeLabel,
      range: filters.range,
      generatedAt: new Date(nowMs).toISOString(),
      overallTier: computeOverallTier([frequencyRating, leadRating, cfrRating, recoveryRating]),
      metrics: {
        deploymentFrequency: {
          totalDeployments,
          successfulDeployments,
          failedDeployments,
          deploymentsPerWeek,
          deploymentsPerDay,
          rating: frequencyRating,
        },
        leadTimeForChanges: {
          sampleSize: leadTimeMinutesList.length,
          averageMinutes: leadAvgMin,
          medianMinutes: leadMedianMin,
          averageHours: leadAvgHours,
          medianHours: leadMedianHours,
          rating: leadRating,
        },
        changeFailureRate: {
          totalDeployments,
          failedDeployments,
          ratePct: cfrPct,
          rating: cfrRating,
        },
        failedDeploymentRecoveryTime: {
          sampleSize: recoveryMinutesList.length,
          unresolvedIncidentsCount,
          averageMinutes: recAvgMin,
          medianMinutes: recMedianMin,
          averageHours: recAvgHours,
          medianHours: recMedianHours,
          rating: recoveryRating,
        },
      },
      trends,
      recentDeployments: [...enriched].reverse(),
      githubIntegration: {
        webhookPath: `/api/v1/workspaces/${workspaceId}/dora/webhooks/github`,
        signatureHeader: "X-Hub-Signature-256",
        secretConfigured: this.isGithubSecretConfigured(),
      },
    };
  }

  async recordDeployment(input: RecordDeploymentInput): Promise<DeploymentEventRecord> {
    const scope = await this.doraRepository.findProjectScope(input.workspaceId, input.projectId);
    if (!scope || scope.archivedAt !== null) {
      throw new NotFoundError("Project was not found in this workspace");
    }

    const deployedAt = input.deployedAt ?? new Date();
    if (input.commitTimestamp && input.commitTimestamp.getTime() > deployedAt.getTime()) {
      throw new ValidationError("Commit timestamp cannot be later than deployment timestamp", [
        { field: "commitTimestamp", message: "commitTimestamp must be <= deployedAt" },
      ]);
    }
    if (input.recoveredAt) {
      if (input.status === "SUCCESS") {
        throw new ValidationError("Successful deployments do not have a recovery timestamp", [
          { field: "recoveredAt", message: "recoveredAt applies only to FAILED or ROLLED_BACK" },
        ]);
      }
      if (input.recoveredAt.getTime() < deployedAt.getTime()) {
        throw new ValidationError("Recovery timestamp cannot precede deployment timestamp", [
          { field: "recoveredAt", message: "recoveredAt must be >= deployedAt" },
        ]);
      }
    }

    const created = await this.doraRepository.createDeployment({
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      triggeredById: input.actorId,
      actorIdForActivity: input.actorId,
      environment: input.environment,
      commitSha: input.commitSha.toLowerCase(),
      versionTag: input.versionTag ?? null,
      status: input.status,
      deployedAt,
      commitTimestamp: input.commitTimestamp ?? null,
      recoveredAt: input.recoveredAt ?? null,
      source: input.source,
    });

    await invalidateWorkspaceDataCache(this.cache, input.workspaceId, input.projectId);
    return created;
  }

  async markDeploymentRecovered(
    workspaceId: string,
    deploymentId: string,
    actorId: string,
    recoveredAtInput?: Date,
  ): Promise<DeploymentEventRecord> {
    const existing = await this.doraRepository.findDeploymentById(workspaceId, deploymentId);
    if (!existing) {
      throw new NotFoundError("Deployment event was not found in this workspace");
    }

    if (existing.status === "SUCCESS") {
      throw new ValidationError("Only FAILED or ROLLED_BACK deployments can be marked recovered", [
        { field: "deploymentId", message: "Target deployment did not fail" },
      ]);
    }

    const recoveredAt = recoveredAtInput ?? new Date();
    if (recoveredAt.getTime() < existing.deployedAt.getTime()) {
      throw new ValidationError("Recovery timestamp cannot precede deployment timestamp", [
        { field: "recoveredAt", message: "recoveredAt must be >= deployedAt" },
      ]);
    }

    const updated = await this.doraRepository.markRecovered({
      workspaceId,
      deploymentId,
      actorId,
      recoveredAt,
    });

    await invalidateWorkspaceDataCache(this.cache, workspaceId, existing.projectId);
    return updated;
  }

  async ingestGithubWebhook(input: GithubWebhookDeployInput): Promise<DeploymentEventRecord> {
    const scope = await this.doraRepository.findProjectByKey(input.workspaceId, input.projectKey);
    if (!scope || scope.archivedAt !== null) {
      throw new NotFoundError(`Project '${input.projectKey}' was not found in this workspace`);
    }

    const deployedAt = input.deployedAt ?? new Date();
    if (input.commitTimestamp && input.commitTimestamp.getTime() > deployedAt.getTime()) {
      throw new ValidationError("Commit timestamp cannot be later than deployment timestamp", [
        { field: "commitTimestamp", message: "commitTimestamp must be <= deployedAt" },
      ]);
    }
    if (input.recoveredAt && input.recoveredAt.getTime() < deployedAt.getTime()) {
      throw new ValidationError("Recovery timestamp cannot precede deployment timestamp", [
        { field: "recoveredAt", message: "recoveredAt must be >= deployedAt" },
      ]);
    }

    const created = await this.doraRepository.createDeployment({
      workspaceId: input.workspaceId,
      projectId: scope.id,
      triggeredById: null,
      actorIdForActivity: null,
      environment: input.environment,
      commitSha: input.commitSha.toLowerCase(),
      versionTag: input.versionTag ?? null,
      status: input.status,
      deployedAt,
      commitTimestamp: input.commitTimestamp ?? null,
      recoveredAt: input.recoveredAt ?? null,
      source: "GITHUB_ACTIONS",
    });

    await invalidateWorkspaceDataCache(this.cache, input.workspaceId, scope.id);
    return created;
  }
}

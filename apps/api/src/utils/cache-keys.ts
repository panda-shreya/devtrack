import { createHash } from "node:crypto";
import type { CacheStore } from "./cache.js";

export const CACHE_TTL_SECONDS = {
  DASHBOARD_SUMMARY: 60,
  ANALYTICS_REPORT: 60,
  DORA_METRICS: 60,
  PROJECT_LIST: 45,
  PROJECT_DETAIL: 60,
  PROJECT_OVERVIEW: 60,
  WORKSPACE_LABELS: 120,
  AI_CONTEXT: 45,
} as const;

export const cacheKeys = {
  dashboard(workspaceId: string): string {
    return `dashboard:workspace_${workspaceId}`;
  },
  analyticsPrefix(workspaceId: string): string {
    return `analytics:workspace_${workspaceId}:`;
  },
  analytics(workspaceId: string, range: string, projectId?: string): string {
    return `analytics:workspace_${workspaceId}:${range}:${projectId ?? "all"}`;
  },
  doraPrefix(workspaceId: string): string {
    return `dora:workspace_${workspaceId}:`;
  },
  dora(workspaceId: string, range: string, projectId?: string, environment?: string): string {
    return `dora:workspace_${workspaceId}:${range}:${projectId ?? "all"}:${environment ?? "all"}`;
  },
  projectsPrefix(workspaceId: string): string {
    return `projects:workspace_${workspaceId}:`;
  },
  projectsList(workspaceId: string, query: Record<string, unknown>): string {
    const normalized = Object.keys(query)
      .sort()
      .map((k) => `${k}=${String(query[k] ?? "")}`)
      .join("&");
    const hash = createHash("sha256").update(normalized).digest("hex").slice(0, 12);
    return `projects:workspace_${workspaceId}:${hash}`;
  },
  projectDetail(workspaceId: string, projectId: string): string {
    return `project:workspace_${workspaceId}:${projectId}`;
  },
  projectOverview(workspaceId: string, projectId: string): string {
    return `project_overview:workspace_${workspaceId}:${projectId}`;
  },
  workspaceLabels(workspaceId: string): string {
    return `labels:workspace_${workspaceId}`;
  },
  aiContextPrefix(workspaceId: string): string {
    return `ai_context:workspace_${workspaceId}:`;
  },
  aiContext(workspaceId: string, projectId?: string): string {
    return `ai_context:workspace_${workspaceId}:${projectId ?? "all"}`;
  },
};

/**
 * Invalidates cached dashboard summaries, project listings, labels, and AI context
 * whenever underlying workspace/project/issue records mutate.
 */
export async function invalidateWorkspaceDataCache(
  cache: CacheStore,
  workspaceId: string,
  projectId?: string,
): Promise<void> {
  const ops: Array<Promise<void>> = [
    cache.del(cacheKeys.dashboard(workspaceId), cacheKeys.workspaceLabels(workspaceId)),
    cache.delByPrefix(cacheKeys.analyticsPrefix(workspaceId)),
    cache.delByPrefix(cacheKeys.doraPrefix(workspaceId)),
    cache.delByPrefix(cacheKeys.projectsPrefix(workspaceId)),
    cache.delByPrefix(cacheKeys.aiContextPrefix(workspaceId)),
  ];

  if (projectId) {
    ops.push(
      cache.del(
        cacheKeys.projectDetail(workspaceId, projectId),
        cacheKeys.projectOverview(workspaceId, projectId),
      ),
    );
  }

  await Promise.all(ops);
}

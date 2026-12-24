import type {
  ApiErrorCode,
  IssueCategory,
  IssuePriority,
  IssueSeverity,
  IssueStatus,
  IssueType,
  ProjectRole,
  ProjectStatus,
  WorkspaceRole,
} from "@devtrack/shared";

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  meta: {
    requestId: string;
  };
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiPaginatedEnvelope<T> {
  success: true;
  data: T[];
  meta: {
    requestId: string;
    pagination: PaginationMeta;
  };
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: ApiErrorCode;
    message: string;
    details: ApiErrorDetail[];
  };
  meta: {
    requestId: string;
  };
}

export interface UserDto {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSessionDto {
  user: UserDto;
  accessToken: string;
}

export interface WorkspaceDto {
  id: string;
  name: string;
  slug: string;
  role: WorkspaceRole;
  membersCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMemberDto {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
  };
}

export interface InvitationDto {
  id: string;
  workspaceId: string;
  email: string;
  role: WorkspaceRole;
  status: "PENDING" | "ACCEPTED" | "REVOKED" | "EXPIRED";
  invitedById: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
}

export interface CreatedInvitationDto {
  invitation: InvitationDto;
  inviteToken: string;
}

export interface AcceptInvitationResultDto {
  workspace: WorkspaceDto;
  member: WorkspaceMemberDto;
}

export interface ProjectDto {
  id: string;
  workspaceId: string;
  name: string;
  key: string;
  description: string | null;
  status: ProjectStatus;
  deadline: string | null;
  issueSequence: number;
  leadId: string | null;
  leadName: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  issueCount: number;
  memberCount: number;
}

export interface ProjectMemberDto {
  id: string;
  projectId: string;
  workspaceId: string;
  workspaceMemberId: string;
  projectRole: ProjectRole;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
    workspaceRole: WorkspaceRole;
  };
}

export interface ProjectStatsDto {
  totalIssues: number;
  openIssues: number;
  completedIssues: number;
  overdueIssues: number;
  completionRate: number;
  byStatus: Record<IssueStatus, number>;
  byPriority: Record<IssuePriority, number>;
}

export interface ProjectOverviewDto {
  project: ProjectDto;
  stats: ProjectStatsDto;
  members: ProjectMemberDto[];
}

export interface IssueLabelDto {
  id: string;
  name: string;
  color: string;
}

export interface IssueActivityDto {
  id: string;
  action: string;
  actorId: string;
  actorName: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface IssueDto {
  id: string;
  workspaceId: string;
  projectId: string;
  projectKey: string;
  number: number;
  key: string;
  title: string;
  description: string;
  type: IssueType;
  status: IssueStatus;
  priority: IssuePriority;
  severity: IssueSeverity;
  aiCategory: string | null;
  position: number;
  reporterId: string;
  reporterName: string;
  assigneeId: string | null;
  assigneeName: string | null;
  labels: IssueLabelDto[];
  dueDate: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CommentDto {
  id: string;
  workspaceId: string;
  issueId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  body: string;
  editedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AttachmentDto {
  id: string;
  workspaceId: string;
  issueId: string;
  uploadedById: string;
  uploadedByName: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface SignedDownloadUrlDto {
  downloadUrl: string;
  fileName: string;
  mimeType: string;
  expiresInSeconds: number;
  expiresAt: string;
}

export interface WorkspaceActivityDto {
  id: string;
  workspaceId: string;
  projectId: string | null;
  issueId: string | null;
  issueKey: string | null;
  actorId: string;
  actorName: string;
  action: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface NotificationDto {
  id: string;
  workspaceId: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  linkUrl: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsListDto {
  items: NotificationDto[];
  unreadCount: number;
  pagination: PaginationMeta;
}

export interface AnalyzedIssueDraftDto {
  title: string;
  description: string;
  type: IssueType;
  category: IssueCategory;
  severity: IssueSeverity;
  priority: IssuePriority;
  reproductionSteps: string[];
  expectedBehavior: string;
  actualBehavior: string;
  reasoning: string;
  confidence: number;
}

export interface AITelemetryDto {
  provider: string;
  model: string;
  processingTimeMs: number;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  attempts: number;
  requestId: string;
}

export interface GenerateIssueDraftResponseDto {
  draft: AnalyzedIssueDraftDto;
  telemetry: AITelemetryDto;
}

export type CategorizeMode = "auto" | "llm" | "heuristic";

export interface CategorizePredictionDto {
  category: IssueCategory;
  confidence: number;
  secondaryCategory: IssueCategory | null;
  matchedSignals: string[];
  reasoning: string;
}

export interface CategorizeIssueResponseDto {
  prediction: CategorizePredictionDto;
  method: "llm" | "heuristic";
  telemetry: AITelemetryDto;
}

export interface DuplicateIssueMatchDto {
  issueId: string;
  projectId: string;
  key: string;
  title: string;
  status: IssueStatus;
  priority: IssuePriority;
  type: IssueType;
  similarityScore: number;
  explanation: string;
  overlapAreas: string[];
  recommendedAction: "REVIEW_POSSIBLE_DUPLICATE" | "LIKELY_RELATED" | "LIKELY_DISTINCT";
}

export interface FindDuplicatesResponseDto {
  matches: DuplicateIssueMatchDto[];
  threshold: number;
  scannedCount: number;
  indexedNowCount: number;
  embeddingMethod: "llm" | "local";
  embeddingModel: string;
}

export interface DiscussionSummaryDto {
  mainProblem: string;
  importantFindings: string[];
  decisions: string[];
  outstandingQuestions: string[];
  suggestedNextActions: string[];
}

export interface SummarizeDiscussionResponseDto {
  summary: DiscussionSummaryDto;
  commentCount: number;
  method: "llm" | "heuristic";
  telemetry: AITelemetryDto;
}

export interface SnapshotIssueItemDto {
  key: string;
  title: string;
  status: string;
  priority: string;
  severity: string;
  assigneeName: string | null;
  dueDate: string | null;
  daysOverdue: number | null;
}

export interface DeveloperWorkloadDto {
  developerName: string;
  openIssues: number;
  urgentIssues: number;
  overdueIssues: number;
}

export interface ProjectContextSnapshotDto {
  scopeLabel: string;
  generatedAt: string;
  totalIssues: number;
  openIssues: number;
  completedIssues: number;
  overdueIssuesCount: number;
  statusCounts: Record<string, number>;
  urgentIssues: SnapshotIssueItemDto[];
  overdueIssues: SnapshotIssueItemDto[];
  workloadByDeveloper: DeveloperWorkloadDto[];
  projects: Array<{
    key: string;
    name: string;
    status: string;
    deadline: string | null;
    totalIssues: number;
    openIssues: number;
    overdueIssues: number;
  }>;
}

export interface ProjectAssistantAnswerDto {
  answer: string;
  verifiedFacts: string[];
  recommendations: string[];
  referencedIssues: string[];
  groundingNote: string;
}

export interface ProjectAssistantResponseDto {
  response: ProjectAssistantAnswerDto;
  method: "llm" | "heuristic";
  telemetry: AITelemetryDto;
  snapshot: ProjectContextSnapshotDto;
}

export type AnalyticsRange = "7d" | "14d" | "30d" | "90d";

export interface AnalyticsKpisDto {
  totalProjects: number;
  activeProjects: number;
  totalIssues: number;
  openIssues: number;
  completedIssues: number;
  overdueIssues: number;
  blockedOrCriticalIssues: number;
  completionRate: number;
  overdueRate: number;
  createdLast7Days: number;
  completedLast7Days: number;
  overallHealthScore: number;
  overallHealthStatus: "HEALTHY" | "AT_RISK" | "CRITICAL" | "EMPTY";
}

export interface AnalyticsOverdueIssueDto {
  id: string;
  key: string;
  title: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  priority: IssuePriority;
  severity: IssueSeverity;
  status: IssueStatus;
  assigneeId: string | null;
  assigneeName: string | null;
  dueDate: string;
  daysOverdue: number;
}

export interface AnalyticsUpcomingDeadlineDto {
  id: string;
  key: string;
  title: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  priority: IssuePriority;
  status: IssueStatus;
  assigneeName: string | null;
  dueDate: string;
  daysRemaining: number;
}

export interface AnalyticsDeveloperWorkloadDto {
  assigneeId: string | null;
  assigneeName: string;
  openIssues: number;
  backlogIssues: number;
  todoIssues: number;
  inProgressIssues: number;
  inReviewIssues: number;
  completedIssues: number;
  overdueIssues: number;
  urgentIssues: number;
  loadSharePct: number;
  loadStatus: "BALANCED" | "ELEVATED" | "OVERLOADED";
}

export interface AnalyticsCompletionTrendPointDto {
  period: string;
  startDate: string;
  endDate: string;
  created: number;
  completed: number;
  netDelta: number;
}

export interface AnalyticsProjectHealthDto {
  id: string;
  key: string;
  name: string;
  projectStatus: string;
  leadName: string | null;
  deadline: string | null;
  daysToDeadline: number | null;
  deadlineProximity: "COMPLETED" | "PAST_DUE" | "DUE_SOON" | "ON_SCHEDULE" | "NO_DEADLINE";
  totalIssues: number;
  openIssues: number;
  completedIssues: number;
  overdueIssues: number;
  blockedOrCriticalIssues: number;
  completionRate: number;
  healthScore: number;
  healthStatus: "HEALTHY" | "AT_RISK" | "CRITICAL" | "COMPLETED";
  riskDrivers: string[];
}

export interface AnalyticsWeeklyActivityDayDto {
  date: string;
  dayName: string;
  issuesCreated: number;
  statusChanges: number;
  commentsAdded: number;
  otherEvents: number;
  total: number;
}

export interface WorkspaceAnalyticsReportDto {
  workspaceId: string;
  projectId: string | null;
  scopeLabel: string;
  range: AnalyticsRange;
  generatedAt: string;
  kpis: AnalyticsKpisDto;
  statusBreakdown: Record<IssueStatus, number>;
  priorityBreakdown: Record<IssuePriority, number>;
  overdueIssues: AnalyticsOverdueIssueDto[];
  upcomingDeadlines: AnalyticsUpcomingDeadlineDto[];
  workload: {
    developers: AnalyticsDeveloperWorkloadDto[];
    assignedOpenTotal: number;
    unassignedOpenTotal: number;
    averageOpenPerDeveloper: number;
    imbalanceDetected: boolean;
    imbalanceSummary: string;
  };
  completionTrends: AnalyticsCompletionTrendPointDto[];
  projectHealth: AnalyticsProjectHealthDto[];
  weeklyActivity: {
    totalEvents7d: number;
    issuesCreated7d: number;
    statusChanges7d: number;
    commentsAdded7d: number;
    byDay: AnalyticsWeeklyActivityDayDto[];
    heatmapSlots: string[];
    heatmapDays: string[];
    heatmapMatrix: number[][];
  };
}

export interface WeeklyAnalyticsSummaryDto {
  weekKey: string;
  scopeLabel: string;
  range: AnalyticsRange;
  generatedAt: string;
  metrics: {
    totalProjects: number;
    openIssues: number;
    completedIssues: number;
    overdueIssues: number;
    blockedOrCriticalIssues: number;
    completionRate: number;
    overallHealthScore: number;
    createdLast7Days: number;
    completedLast7Days: number;
    imbalanceDetected: boolean;
  };
  analyticsHighlights: string[];
  narrative: ProjectAssistantAnswerDto;
  method: "llm" | "heuristic";
  telemetry: AITelemetryDto;
}

export type DoraPerformanceTier = "ELITE" | "HIGH" | "MEDIUM" | "LOW" | "INSUFFICIENT_DATA";

export interface DoraTrendBucketDto {
  period: string;
  startDate: string;
  endDate: string;
  total: number;
  succeeded: number;
  failed: number;
  avgLeadTimeHours: number | null;
  failureRatePct: number | null;
}

export interface EnrichedDeploymentEventDto {
  id: string;
  workspaceId: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  triggeredByName: string | null;
  environment: string;
  commitSha: string;
  versionTag: string | null;
  status: "SUCCESS" | "FAILED" | "ROLLED_BACK";
  source: "MANUAL" | "GITHUB_ACTIONS";
  deployedAt: string;
  commitTimestamp: string | null;
  recoveredAt: string | null;
  leadTimeMinutes: number | null;
  recoveryTimeMinutes: number | null;
  recoverySource: "EXPLICIT" | "NEXT_SUCCESS" | "UNRESOLVED" | null;
}

export interface DoraMetricsReportDto {
  workspaceId: string;
  projectId: string | null;
  environment: string;
  scopeLabel: string;
  range: AnalyticsRange;
  generatedAt: string;
  overallTier: DoraPerformanceTier;
  metrics: {
    deploymentFrequency: {
      totalDeployments: number;
      successfulDeployments: number;
      failedDeployments: number;
      deploymentsPerWeek: number;
      deploymentsPerDay: number;
      rating: DoraPerformanceTier;
    };
    leadTimeForChanges: {
      sampleSize: number;
      averageMinutes: number | null;
      medianMinutes: number | null;
      averageHours: number | null;
      medianHours: number | null;
      rating: DoraPerformanceTier;
    };
    changeFailureRate: {
      totalDeployments: number;
      failedDeployments: number;
      ratePct: number | null;
      rating: DoraPerformanceTier;
    };
    failedDeploymentRecoveryTime: {
      sampleSize: number;
      unresolvedIncidentsCount: number;
      averageMinutes: number | null;
      medianMinutes: number | null;
      averageHours: number | null;
      medianHours: number | null;
      rating: DoraPerformanceTier;
    };
  };
  trends: DoraTrendBucketDto[];
  recentDeployments: EnrichedDeploymentEventDto[];
  githubIntegration: {
    webhookPath: string;
    signatureHeader: string;
    secretConfigured: boolean;
  };
}

export interface PrioritizationRecommendationDto {
  issueId: string;
  key: string;
  currentPriority: IssuePriority;
  recommendedPriority: IssuePriority;
  priorityChanged: boolean;
  urgencyScore: number;
  reasons: string[];
  suggestedAction: string;
  suggestedAssignee: string | null;
  requiresReview: boolean;
  title: string;
  status: IssueStatus;
  severity: IssueSeverity;
  category: string | null;
  projectKey: string;
  assigneeName: string | null;
  dueDate: string | null;
}

export interface PrioritizeIssuesResponseDto {
  scopeLabel: string;
  scannedOpenCount: number;
  recommendations: PrioritizationRecommendationDto[];
  method: "llm" | "heuristic";
  telemetry: AITelemetryDto;
  advisoryNote: string;
}

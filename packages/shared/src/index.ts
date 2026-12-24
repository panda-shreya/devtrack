/**
 * Shared domain contracts and API conventions for DevTrack services.
 */

export const WORKSPACE_ROLES = ["ADMIN", "MANAGER", "DEVELOPER"] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export const PROJECT_STATUSES = ["ACTIVE", "ON_HOLD", "COMPLETED", "ARCHIVED"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_ROLES = ["MANAGER", "MEMBER"] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];

export const ISSUE_STATUSES = ["BACKLOG", "TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export const ISSUE_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export type IssuePriority = (typeof ISSUE_PRIORITIES)[number];

export const ISSUE_TYPES = ["BUG", "FEATURE", "TASK", "IMPROVEMENT"] as const;
export type IssueType = (typeof ISSUE_TYPES)[number];

export const ISSUE_SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type IssueSeverity = (typeof ISSUE_SEVERITIES)[number];

export const ISSUE_CATEGORIES = [
  "FRONTEND",
  "BACKEND",
  "DATABASE",
  "API",
  "AUTHENTICATION",
  "SECURITY",
  "PERFORMANCE",
  "INFRASTRUCTURE",
  "UI_UX",
] as const;
export type IssueCategory = (typeof ISSUE_CATEGORIES)[number];

export const DEPLOYMENT_STATUSES = ["SUCCESS", "FAILED", "ROLLED_BACK"] as const;
export type DeploymentStatus = (typeof DEPLOYMENT_STATUSES)[number];

export const DEPLOYMENT_SOURCES = ["MANUAL", "GITHUB_ACTIONS"] as const;
export type DeploymentSource = (typeof DEPLOYMENT_SOURCES)[number];

export const DEPLOYMENT_ENVIRONMENTS = ["production", "staging", "preview"] as const;
export type DeploymentEnvironment = (typeof DEPLOYMENT_ENVIRONMENTS)[number];

export const API_ERROR_CODES = {
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHORIZED: "UNAUTHORIZED",
  TOKEN_EXPIRED: "TOKEN_EXPIRED",
  FORBIDDEN_NOT_WORKSPACE_MEMBER: "FORBIDDEN_NOT_WORKSPACE_MEMBER",
  FORBIDDEN_INSUFFICIENT_ROLE: "FORBIDDEN_INSUFFICIENT_ROLE",
  RESOURCE_NOT_FOUND: "RESOURCE_NOT_FOUND",
  CONFLICT_DUPLICATE: "CONFLICT_DUPLICATE",
  RATE_LIMIT_EXCEEDED: "RATE_LIMIT_EXCEEDED",
  INTERNAL_SERVER_ERROR: "INTERNAL_SERVER_ERROR",
} as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[keyof typeof API_ERROR_CODES];

export interface HealthCheckResponse {
  service: string;
  status: "ok" | "degraded";
  version: string;
  timestamp: string;
  uptimeSeconds: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: {
    requestId: string;
  };
}

export const SOCKET_EVENTS = {
  WORKSPACE_JOIN: "workspace:join",
  WORKSPACE_LEAVE: "workspace:leave",
  ISSUE_CREATED: "issue:created",
  ISSUE_UPDATED: "issue:updated",
  ISSUE_ARCHIVED: "issue:archived",
  ISSUE_RESTORED: "issue:restored",
  KANBAN_MOVED: "kanban:moved",
  COMMENT_CREATED: "comment:created",
  COMMENT_UPDATED: "comment:updated",
  COMMENT_DELETED: "comment:deleted",
  NOTIFICATION_CREATED: "notification:created",
} as const;

export type SocketEventName = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

export interface RealtimeIssueEvent {
  workspaceId: string;
  projectId: string;
  issueId: string;
  issueKey: string;
  actorId: string;
  status?: IssueStatus;
  previousStatus?: IssueStatus;
  position?: number;
  updatedFields?: string[];
  timestamp: string;
}

export interface RealtimeCommentEvent {
  workspaceId: string;
  projectId: string;
  issueId: string;
  issueKey: string;
  commentId: string;
  actorId: string;
  authorName?: string;
  timestamp: string;
}

export interface RealtimeNotificationEvent {
  workspaceId: string;
  userIds: string[];
  type: string;
  issueKey?: string;
  title: string;
  body: string;
  timestamp: string;
}

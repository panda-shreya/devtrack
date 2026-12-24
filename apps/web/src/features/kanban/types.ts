import type { IssuePriority, IssueSeverity, IssueStatus, IssueType } from "@devtrack/shared";

export interface KanbanAssignee {
  id: string;
  name: string;
}

export interface KanbanIssue {
  id: string;
  key: string;
  projectId?: string;
  projectKey?: string;
  title: string;
  description: string;
  type?: IssueType;
  status: IssueStatus;
  priority: IssuePriority;
  severity?: IssueSeverity;
  position?: number;
  category: string;
  dueLabel: string;
  isOverdue: boolean;
  subtasksDone: number;
  subtasksTotal: number;
  commentsCount: number;
  attachmentsCount: number;
  assignees: readonly KanbanAssignee[];
}

export interface KanbanProjectMeta {
  id: string;
  key: string;
  name: string;
  healthLabel: string;
  timeline: string;
  members: readonly KanbanAssignee[];
}

export interface ColumnConfig {
  id: IssueStatus;
  label: string;
  headerBgClass: string;
  dotColorClass: string;
}

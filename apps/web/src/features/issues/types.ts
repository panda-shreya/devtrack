import type { IssuePriority, IssueSeverity, IssueStatus, IssueType } from "@devtrack/shared";

export interface IssuePerson {
  id: string;
  name: string;
  role: string;
}

export interface IssueComment {
  id: string;
  author: IssuePerson;
  body: string;
  createdAt: string;
  editedAt?: string;
}

export interface IssueActivity {
  id: string;
  actor: IssuePerson;
  summary: string;
  timestamp: string;
}

export interface IssueRecord {
  id: string;
  key: string;
  projectKey: string;
  projectName: string;
  title: string;
  description: string;
  type: IssueType;
  status: IssueStatus;
  priority: IssuePriority;
  severity: IssueSeverity;
  labels: readonly string[];
  reporter: IssuePerson;
  assignee: IssuePerson | null;
  dueDate: string;
  isOverdue: boolean;
  createdAt: string;
  updatedAt: string;
  comments: readonly IssueComment[];
  activities: readonly IssueActivity[];
}

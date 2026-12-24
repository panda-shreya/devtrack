"use client";

import type { IssuePriority, IssueSeverity, IssueStatus } from "@devtrack/shared";
import { createContext, useContext, useState, type ReactNode } from "react";
import { INITIAL_ISSUES, MOCK_PROJECTS_LOOKUP, MOCK_TEAM_MEMBERS } from "./mock-issues-data";
import type { CreateIssueFormValues } from "./schemas";
import type { IssueActivity, IssueComment, IssuePerson, IssueRecord } from "./types";

const CURRENT_USER: IssuePerson = MOCK_TEAM_MEMBERS[0] ?? {
  id: "u-1",
  name: "Shrey Dev",
  role: "ADMIN",
};

function formatNowShort(): string {
  const now = new Date();
  return now.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatIsoStamp(): string {
  return new Date().toISOString().slice(0, 16).replace("T", " ");
}

interface IssuesContextValue {
  issues: readonly IssueRecord[];
  getIssueByKey: (key: string) => IssueRecord | undefined;
  createIssue: (values: CreateIssueFormValues) => IssueRecord;
  updateIssueFields: (
    key: string,
    patch: Partial<{
      title: string;
      description: string;
      status: IssueStatus;
      priority: IssuePriority;
      severity: IssueSeverity;
      assigneeId: string | null;
      labels: readonly string[];
    }>,
    activitySummary?: string,
  ) => void;
  addComment: (key: string, body: string) => void;
  editComment: (key: string, commentId: string, body: string) => void;
  deleteComment: (key: string, commentId: string) => void;
}

const IssuesContext = createContext<IssuesContextValue | null>(null);

export function IssuesPrototypeProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [issues, setIssues] = useState<IssueRecord[]>([...INITIAL_ISSUES]);

  const getIssueByKey = (key: string): IssueRecord | undefined =>
    issues.find((item) => item.key.toLowerCase() === key.toLowerCase());

  const createIssue = (values: CreateIssueFormValues): IssueRecord => {
    const nextNumber = 110 + issues.length;
    const key = `${values.projectKey}-${nextNumber}`;
    const assignee =
      values.assigneeId && values.assigneeId !== "UNASSIGNED"
        ? (MOCK_TEAM_MEMBERS.find((member) => member.id === values.assigneeId) ?? null)
        : null;

    const labels = values.labelsText
      .split(",")
      .map((label) => label.trim().toLowerCase())
      .filter((label) => label.length > 0);

    const nowStamp = formatIsoStamp();
    const newIssue: IssueRecord = {
      id: `issue-${Date.now()}`,
      key,
      projectKey: values.projectKey,
      projectName: MOCK_PROJECTS_LOOKUP[values.projectKey] ?? values.projectKey,
      title: values.title,
      description: values.description,
      type: values.type,
      status: values.status,
      priority: values.priority,
      severity: values.severity,
      labels,
      reporter: CURRENT_USER,
      assignee,
      dueDate: values.dueDate,
      isOverdue: false,
      createdAt: nowStamp,
      updatedAt: nowStamp,
      comments: [],
      activities: [
        {
          id: `act-${Date.now()}`,
          actor: CURRENT_USER,
          summary: `created issue ${key}`,
          timestamp: formatNowShort(),
        },
      ],
    };

    setIssues((prev) => [newIssue, ...prev]);
    return newIssue;
  };

  const updateIssueFields: IssuesContextValue["updateIssueFields"] = (
    key,
    patch,
    activitySummary,
  ) => {
    setIssues((prev) =>
      prev.map((item) => {
        if (item.key.toLowerCase() !== key.toLowerCase()) return item;

        const nextAssignee =
          patch.assigneeId === undefined
            ? item.assignee
            : patch.assigneeId === null || patch.assigneeId === "UNASSIGNED"
              ? null
              : (MOCK_TEAM_MEMBERS.find((m) => m.id === patch.assigneeId) ?? item.assignee);

        const nextActivity: IssueActivity | null = activitySummary
          ? {
              id: `act-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
              actor: CURRENT_USER,
              summary: activitySummary,
              timestamp: formatNowShort(),
            }
          : null;

        return {
          ...item,
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.description !== undefined ? { description: patch.description } : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
          ...(patch.severity !== undefined ? { severity: patch.severity } : {}),
          ...(patch.labels !== undefined ? { labels: patch.labels } : {}),
          assignee: nextAssignee,
          updatedAt: formatIsoStamp(),
          activities: nextActivity ? [...item.activities, nextActivity] : item.activities,
        };
      }),
    );
  };

  const addComment = (key: string, body: string) => {
    const newComment: IssueComment = {
      id: `cmt-${Date.now()}`,
      author: CURRENT_USER,
      body: body.trim(),
      createdAt: formatIsoStamp(),
    };

    const activity: IssueActivity = {
      id: `act-${Date.now()}`,
      actor: CURRENT_USER,
      summary: "added a comment",
      timestamp: formatNowShort(),
    };

    setIssues((prev) =>
      prev.map((item) =>
        item.key.toLowerCase() === key.toLowerCase()
          ? {
              ...item,
              updatedAt: formatIsoStamp(),
              comments: [...item.comments, newComment],
              activities: [...item.activities, activity],
            }
          : item,
      ),
    );
  };

  const editComment = (key: string, commentId: string, body: string) => {
    setIssues((prev) =>
      prev.map((item) =>
        item.key.toLowerCase() === key.toLowerCase()
          ? {
              ...item,
              updatedAt: formatIsoStamp(),
              comments: item.comments.map((comment) =>
                comment.id === commentId
                  ? { ...comment, body: body.trim(), editedAt: formatIsoStamp() }
                  : comment,
              ),
            }
          : item,
      ),
    );
  };

  const deleteComment = (key: string, commentId: string) => {
    setIssues((prev) =>
      prev.map((item) =>
        item.key.toLowerCase() === key.toLowerCase()
          ? {
              ...item,
              updatedAt: formatIsoStamp(),
              comments: item.comments.filter((comment) => comment.id !== commentId),
              activities: [
                ...item.activities,
                {
                  id: `act-${Date.now()}`,
                  actor: CURRENT_USER,
                  summary: "deleted a comment",
                  timestamp: formatNowShort(),
                },
              ],
            }
          : item,
      ),
    );
  };

  return (
    <IssuesContext.Provider
      value={{
        issues,
        getIssueByKey,
        createIssue,
        updateIssueFields,
        addComment,
        editComment,
        deleteComment,
      }}
    >
      {children}
    </IssuesContext.Provider>
  );
}

export function useIssuesPrototype(): IssuesContextValue {
  const ctx = useContext(IssuesContext);
  if (!ctx) {
    throw new Error("useIssuesPrototype must be used within IssuesPrototypeProvider");
  }
  return ctx;
}

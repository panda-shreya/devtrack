"use client";

import {
  ISSUE_PRIORITIES,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  ISSUE_TYPES,
  type IssuePriority,
  type IssueSeverity,
  type IssueStatus,
  type IssueType,
} from "@devtrack/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/layout/workspace-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { createIssue } from "@/lib/api/issues.api";
import { listWorkspaceMembers } from "@/lib/api/workspaces.api";
import { getApiErrorMessage } from "@/lib/api-client";
import type { ProjectDto } from "@/lib/types";
import { useAuth } from "@/providers/app-providers";

export function QuickTaskModal({
  open,
  workspaceId,
  projects,
  activeProjectId,
  defaultStatus,
  onClose,
}: {
  open: boolean;
  workspaceId: string;
  projects: readonly ProjectDto[];
  activeProjectId?: string;
  defaultStatus: IssueStatus;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspaceContext();
  const canAssignOthers = activeWorkspace?.role === "ADMIN" || activeWorkspace?.role === "MANAGER";

  const resolvedDefaultProject =
    activeProjectId && activeProjectId !== "ALL" ? activeProjectId : (projects[0]?.id ?? "");

  const [projectId, setProjectId] = useState(resolvedDefaultProject);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<IssueType>("TASK");
  const [status, setStatus] = useState<IssueStatus>(defaultStatus);
  const [priority, setPriority] = useState<IssuePriority>("MEDIUM");
  const [severity, setSeverity] = useState<IssueSeverity>("MEDIUM");
  const [assigneeId, setAssigneeId] = useState("");
  const [labelsText, setLabelsText] = useState("");
  const [validationError, setValidationError] = useState<string | undefined>(undefined);

  const membersQuery = useQuery({
    queryKey: ["workspace-members", workspaceId],
    queryFn: () => listWorkspaceMembers(workspaceId),
    enabled: open && workspaceId.length > 0,
  });

  const {
    mutate,
    reset: resetMutation,
    isPending,
    isError,
    error,
  } = useMutation({
    mutationFn: () =>
      createIssue(workspaceId, {
        projectId,
        title: title.trim(),
        description: description.trim(),
        type,
        status,
        priority,
        severity,
        assigneeId,
        dueDate: "",
        labelsText,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["issues", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["projects", workspaceId] }),
      ]);
      onClose();
    },
  });

  useEffect(() => {
    if (open) {
      resetMutation();
      setProjectId(
        activeProjectId && activeProjectId !== "ALL" ? activeProjectId : (projects[0]?.id ?? ""),
      );
      setTitle("");
      setDescription("");
      setType("TASK");
      setStatus(defaultStatus);
      setPriority("MEDIUM");
      setSeverity("MEDIUM");
      setAssigneeId("");
      setLabelsText("");
      setValidationError(undefined);
    }
  }, [open, defaultStatus, activeProjectId, projects, resetMutation]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!projectId) {
      setValidationError("Select or create a project first.");
      return;
    }
    if (title.trim().length < 3) {
      setValidationError("Title must be at least 3 characters.");
      return;
    }
    setValidationError(undefined);
    mutate();
  };

  const memberOptions = canAssignOthers
    ? (membersQuery.data ?? [])
    : (membersQuery.data ?? []).filter((member) => member.userId === user?.id);

  const selectedProject = projects.find((project) => project.id === projectId);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={selectedProject ? `Create Issue (${selectedProject.key})` : "Create Issue"}
      description="Creates an issue directly in PostgreSQL and places it on the Kanban board."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="quick-task-form"
            variant="primary"
            disabled={isPending || projects.length === 0}
          >
            {isPending ? "Creating..." : "Create Issue"}
          </Button>
        </>
      }
    >
      <form id="quick-task-form" onSubmit={handleSubmit} className="space-y-4">
        {isError ? (
          <div className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs text-danger">
            {getApiErrorMessage(error)}
          </div>
        ) : null}

        {projects.length === 0 ? (
          <div className="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-warning">
            Create a project in this workspace before adding issues to the board.
          </div>
        ) : (
          <div className="space-y-1.5">
            <label
              htmlFor="quick-task-project"
              className="block text-xs font-medium text-txt-secondary"
            >
              Project
            </label>
            <select
              id="quick-task-project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-3 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.key} — {project.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <Input
          autoFocus
          label="Title"
          placeholder="e.g. Add Redis cache invalidation on issue update"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (validationError) setValidationError(undefined);
          }}
          {...(validationError ? { error: validationError } : {})}
        />

        <div className="space-y-1.5">
          <label htmlFor="quick-task-desc" className="block text-xs font-medium text-txt-secondary">
            Description
          </label>
          <textarea
            id="quick-task-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief technical context or acceptance criteria..."
            className="w-full rounded-xl border border-border-subtle bg-sidebar p-3 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="quick-task-type"
              className="block text-xs font-medium text-txt-secondary"
            >
              Type
            </label>
            <select
              id="quick-task-type"
              value={type}
              onChange={(e) => setType(e.target.value as IssueType)}
              className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
            >
              {ISSUE_TYPES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="quick-task-status"
              className="block text-xs font-medium text-txt-secondary"
            >
              Status
            </label>
            <select
              id="quick-task-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as IssueStatus)}
              className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
            >
              {ISSUE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="quick-task-priority"
              className="block text-xs font-medium text-txt-secondary"
            >
              Priority
            </label>
            <select
              id="quick-task-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as IssuePriority)}
              className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
            >
              {ISSUE_PRIORITIES.map((pr) => (
                <option key={pr} value={pr}>
                  {pr}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="quick-task-severity"
              className="block text-xs font-medium text-txt-secondary"
            >
              Severity
            </label>
            <select
              id="quick-task-severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
              className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
            >
              {ISSUE_SEVERITIES.map((sev) => (
                <option key={sev} value={sev}>
                  {sev}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="quick-task-assignee"
              className="block text-xs font-medium text-txt-secondary"
            >
              Assignee
            </label>
            <select
              id="quick-task-assignee"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
            >
              <option value="">Unassigned</option>
              {memberOptions.map((member) => (
                <option key={member.userId} value={member.userId}>
                  {member.user.name} ({member.role})
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Labels (comma-separated)"
            placeholder="backend, cache"
            value={labelsText}
            onChange={(e) => setLabelsText(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}

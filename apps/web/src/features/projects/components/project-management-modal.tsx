"use client";

import { PROJECT_ROLES, PROJECT_STATUSES, type ProjectRole } from "@devtrack/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, BarChart3, RotateCcw, Trash2, UserPlus, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { SegmentedTabs, type SegmentedTabItem } from "@/components/ui/segmented-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  addProjectMember,
  archiveProject,
  getProjectOverview,
  removeProjectMember,
  restoreProject,
  updateProject,
  updateProjectMemberRole,
} from "@/lib/api/projects.api";
import { listWorkspaceMembers } from "@/lib/api/workspaces.api";
import { getApiErrorMessage } from "@/lib/api-client";
import { updateProjectFormSchema, type UpdateProjectFormValues } from "@/lib/schemas";

type ModalTab = "overview" | "members";

const TABS: readonly SegmentedTabItem<ModalTab>[] = [
  { value: "overview", label: "Overview & Edit", icon: BarChart3 },
  { value: "members", label: "Project Members", icon: Users },
];

export function ProjectManagementModal({
  workspaceId,
  projectId,
  canManage,
  open,
  onClose,
}: {
  workspaceId: string;
  projectId: string | null;
  canManage: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<ModalTab>("overview");
  const [selectedWorkspaceMemberId, setSelectedWorkspaceMemberId] = useState("");
  const [selectedProjectRole, setSelectedProjectRole] = useState<ProjectRole>("MEMBER");

  const overviewQuery = useQuery({
    queryKey: ["project-overview", workspaceId, projectId],
    queryFn: () => getProjectOverview(workspaceId, projectId ?? ""),
    enabled: open && Boolean(projectId),
  });

  const workspaceMembersQuery = useQuery({
    queryKey: ["workspace-members", workspaceId],
    queryFn: () => listWorkspaceMembers(workspaceId),
    enabled: open && workspaceId.length > 0,
  });

  const project = overviewQuery.data?.project;
  const stats = overviewQuery.data?.stats;
  const members = overviewQuery.data?.members ?? [];

  const form = useForm<UpdateProjectFormValues>({
    resolver: zodResolver(updateProjectFormSchema),
    defaultValues: {
      name: "",
      description: "",
      status: "ACTIVE",
      deadline: "",
      leadId: "",
    },
  });

  useEffect(() => {
    if (project) {
      form.reset({
        name: project.name,
        description: project.description ?? "",
        status: project.status,
        deadline: project.deadline ? project.deadline.slice(0, 10) : "",
        leadId: project.leadId ?? "",
      });
    }
  }, [form, project]);

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["projects", workspaceId] }),
      queryClient.invalidateQueries({ queryKey: ["project-overview", workspaceId, projectId] }),
    ]);
  };

  const updateMutation = useMutation({
    mutationFn: (values: UpdateProjectFormValues) =>
      updateProject(workspaceId, projectId ?? "", values),
    onSuccess: invalidateAll,
  });

  const archiveMutation = useMutation({
    mutationFn: () => archiveProject(workspaceId, projectId ?? ""),
    onSuccess: invalidateAll,
  });

  const restoreMutation = useMutation({
    mutationFn: () => restoreProject(workspaceId, projectId ?? ""),
    onSuccess: invalidateAll,
  });

  const addMemberMutation = useMutation({
    mutationFn: () =>
      addProjectMember(
        workspaceId,
        projectId ?? "",
        selectedWorkspaceMemberId,
        selectedProjectRole,
      ),
    onSuccess: async () => {
      setSelectedWorkspaceMemberId("");
      await invalidateAll();
    },
  });

  const updateMemberRoleMutation = useMutation({
    mutationFn: ({
      projectMemberId,
      projectRole,
    }: {
      projectMemberId: string;
      projectRole: ProjectRole;
    }) => updateProjectMemberRole(workspaceId, projectId ?? "", projectMemberId, projectRole),
    onSuccess: invalidateAll,
  });

  const removeMemberMutation = useMutation({
    mutationFn: (projectMemberId: string) =>
      removeProjectMember(workspaceId, projectId ?? "", projectMemberId),
    onSuccess: invalidateAll,
  });

  const assignedWorkspaceMemberIds = new Set(members.map((m) => m.workspaceMemberId));
  const availableWorkspaceMembers = (workspaceMembersQuery.data ?? []).filter(
    (wm) => !assignedWorkspaceMemberIds.has(wm.id),
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={project ? `${project.key} — ${project.name}` : "Project Overview"}
      description="Inspect live PostgreSQL issue statistics, edit metadata, or manage project members."
      maxWidthClass="max-w-2xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          {canManage && project ? (
            project.archivedAt !== null || project.status === "ARCHIVED" ? (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                loading={restoreMutation.isPending}
                onClick={() => restoreMutation.mutate()}
              >
                Restore Project
              </Button>
            ) : (
              <Button
                variant="danger"
                size="sm"
                leftIcon={<Archive className="h-3.5 w-3.5" />}
                loading={archiveMutation.isPending}
                onClick={() => archiveMutation.mutate()}
              >
                Archive Project
              </Button>
            )
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
            {tab === "overview" && canManage && project ? (
              <Button
                type="submit"
                form="edit-project-form"
                variant="primary"
                loading={updateMutation.isPending}
              >
                Save Changes
              </Button>
            ) : null}
          </div>
        </div>
      }
    >
      {overviewQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : overviewQuery.isError ? (
        <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger">
          {getApiErrorMessage(overviewQuery.error)}
        </div>
      ) : project && stats ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedTabs
              items={TABS}
              value={tab}
              onChange={setTab}
              ariaLabel="Project management sections"
            />
            <Badge tone={project.status === "ACTIVE" ? "success" : "neutral"}>
              {project.status}
            </Badge>
          </div>

          {tab === "overview" ? (
            <div className="space-y-5">
              {/* Real DB Project Statistics */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-inner border border-border-subtle bg-sidebar p-3">
                  <p className="text-[11px] text-txt-muted">Total Issues</p>
                  <p className="mt-1 font-mono text-lg font-medium text-txt-primary">
                    {stats.totalIssues}
                  </p>
                </div>
                <div className="rounded-inner border border-border-subtle bg-sidebar p-3">
                  <p className="text-[11px] text-txt-muted">Open</p>
                  <p className="mt-1 font-mono text-lg font-medium text-accent-hover">
                    {stats.openIssues}
                  </p>
                </div>
                <div className="rounded-inner border border-border-subtle bg-sidebar p-3">
                  <p className="text-[11px] text-txt-muted">Completed</p>
                  <p className="mt-1 font-mono text-lg font-medium text-success">
                    {stats.completedIssues} ({stats.completionRate}%)
                  </p>
                </div>
                <div className="rounded-inner border border-border-subtle bg-sidebar p-3">
                  <p className="text-[11px] text-txt-muted">Overdue</p>
                  <p className="mt-1 font-mono text-lg font-medium text-danger">
                    {stats.overdueIssues}
                  </p>
                </div>
              </div>

              <form
                id="edit-project-form"
                onSubmit={form.handleSubmit((values) => updateMutation.mutate(values))}
                className="space-y-4 border-t border-border-subtle pt-4"
              >
                {updateMutation.isError || archiveMutation.isError || restoreMutation.isError ? (
                  <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger">
                    {getApiErrorMessage(
                      updateMutation.error ?? archiveMutation.error ?? restoreMutation.error,
                    )}
                  </div>
                ) : null}

                <Input
                  label="Project Name"
                  disabled={!canManage}
                  {...form.register("name")}
                  {...(form.formState.errors.name?.message
                    ? { error: form.formState.errors.name.message }
                    : {})}
                />

                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-project-desc"
                    className="block text-xs font-medium text-txt-secondary"
                  >
                    Description
                  </label>
                  <textarea
                    id="edit-project-desc"
                    rows={3}
                    disabled={!canManage}
                    className="w-full rounded-xl border border-border-subtle bg-sidebar p-3 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none disabled:opacity-60"
                    {...form.register("description")}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-project-status"
                      className="block text-xs font-medium text-txt-secondary"
                    >
                      Status
                    </label>
                    <select
                      id="edit-project-status"
                      disabled={!canManage}
                      className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none disabled:opacity-60"
                      {...form.register("status")}
                    >
                      {PROJECT_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-project-lead"
                      className="block text-xs font-medium text-txt-secondary"
                    >
                      Project Manager
                    </label>
                    <select
                      id="edit-project-lead"
                      disabled={!canManage}
                      className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none disabled:opacity-60"
                      {...form.register("leadId")}
                    >
                      <option value="">Unassigned</option>
                      {(workspaceMembersQuery.data ?? []).map((member) => (
                        <option key={member.userId} value={member.userId}>
                          {member.user.name} ({member.role})
                        </option>
                      ))}
                    </select>
                  </div>

                  <Input
                    label="Target Deadline"
                    type="date"
                    disabled={!canManage}
                    {...form.register("deadline")}
                  />
                </div>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              {canManage ? (
                <div className="flex flex-wrap items-end gap-2.5 rounded-inner border border-border-subtle bg-sidebar p-3">
                  <div className="min-w-[180px] flex-1 space-y-1">
                    <label
                      htmlFor="add-project-member-select"
                      className="block text-[11px] font-medium text-txt-secondary"
                    >
                      Workspace Member
                    </label>
                    <select
                      id="add-project-member-select"
                      value={selectedWorkspaceMemberId}
                      onChange={(e) => setSelectedWorkspaceMemberId(e.target.value)}
                      className="h-9 w-full rounded-xl border border-border-subtle bg-surface px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                    >
                      <option value="">
                        {availableWorkspaceMembers.length === 0
                          ? "All workspace members assigned"
                          : "Select member..."}
                      </option>
                      {availableWorkspaceMembers.map((wm) => (
                        <option key={wm.id} value={wm.id}>
                          {wm.user.name} ({wm.role})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="w-32 space-y-1">
                    <label
                      htmlFor="add-project-role-select"
                      className="block text-[11px] font-medium text-txt-secondary"
                    >
                      Project Role
                    </label>
                    <select
                      id="add-project-role-select"
                      value={selectedProjectRole}
                      onChange={(e) => setSelectedProjectRole(e.target.value as ProjectRole)}
                      className="h-9 w-full rounded-xl border border-border-subtle bg-surface px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                    >
                      {PROJECT_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!selectedWorkspaceMemberId}
                    loading={addMemberMutation.isPending}
                    leftIcon={<UserPlus className="h-3.5 w-3.5" />}
                    onClick={() => addMemberMutation.mutate()}
                  >
                    Add Member
                  </Button>
                </div>
              ) : null}

              {addMemberMutation.isError ||
              updateMemberRoleMutation.isError ||
              removeMemberMutation.isError ? (
                <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger">
                  {getApiErrorMessage(
                    addMemberMutation.error ??
                      updateMemberRoleMutation.error ??
                      removeMemberMutation.error,
                  )}
                </div>
              ) : null}

              {members.length === 0 ? (
                <p className="rounded-inner border border-dashed border-border-strong p-6 text-center text-xs text-txt-muted">
                  No dedicated members assigned to this project yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-inner border border-border-subtle">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-border-subtle bg-sidebar text-[11px] text-txt-muted">
                        <th className="py-2 pl-4 pr-3">Member</th>
                        <th className="px-3 py-2">Project Role</th>
                        {canManage ? <th className="py-2 pl-3 pr-4 text-right">Remove</th> : null}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {members.map((pm) => (
                        <tr key={pm.id}>
                          <td className="py-2.5 pl-4 pr-3">
                            <div className="flex items-center gap-2">
                              <Avatar name={pm.user.name} size="sm" />
                              <div>
                                <p className="font-medium text-txt-primary">{pm.user.name}</p>
                                <p className="text-[11px] text-txt-muted">{pm.user.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            {canManage ? (
                              <select
                                aria-label={`Project role for ${pm.user.name}`}
                                value={pm.projectRole}
                                disabled={updateMemberRoleMutation.isPending}
                                onChange={(e) =>
                                  updateMemberRoleMutation.mutate({
                                    projectMemberId: pm.id,
                                    projectRole: e.target.value as ProjectRole,
                                  })
                                }
                                className="h-8 rounded-full border border-border-subtle bg-sidebar px-3 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                              >
                                {PROJECT_ROLES.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <Badge tone="neutral">{pm.projectRole}</Badge>
                            )}
                          </td>
                          {canManage ? (
                            <td className="py-2.5 pl-3 pr-4 text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Remove ${pm.user.name} from project`}
                                disabled={removeMemberMutation.isPending}
                                onClick={() => removeMemberMutation.mutate(pm.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-danger" />
                              </Button>
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
}

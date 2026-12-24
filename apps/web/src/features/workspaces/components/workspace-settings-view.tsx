"use client";

import { WORKSPACE_ROLES, type WorkspaceRole } from "@devtrack/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Copy,
  KeyRound,
  MailPlus,
  Palette,
  Settings2,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useWorkspaceContext } from "@/components/layout/workspace-shell";
import { DesignSystemShowcase } from "@/components/settings/design-system-showcase";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SegmentedTabs, type SegmentedTabItem } from "@/components/ui/segmented-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  acceptWorkspaceInvitation,
  createWorkspaceInvitation,
  listWorkspaceInvitations,
  listWorkspaceMembers,
  removeWorkspaceMember,
  revokeWorkspaceInvitation,
  updateWorkspace,
  updateWorkspaceMemberRole,
} from "@/lib/api/workspaces.api";
import { getApiErrorMessage } from "@/lib/api-client";
import {
  acceptInvitationFormSchema,
  inviteMemberFormSchema,
  updateWorkspaceFormSchema,
  type AcceptInvitationFormValues,
  type InviteMemberFormValues,
  type UpdateWorkspaceFormValues,
} from "@/lib/schemas";
import { useAuth } from "@/providers/app-providers";

type SettingsTab = "workspace" | "design";

const SETTINGS_TABS: readonly SegmentedTabItem<SettingsTab>[] = [
  { value: "workspace", label: "Workspace & Team", icon: Settings2 },
  { value: "design", label: "Design System", icon: Palette },
];

export function WorkspaceSettingsView() {
  const queryClient = useQueryClient();
  const { user, setActiveWorkspaceId } = useAuth();
  const { activeWorkspace } = useWorkspaceContext();
  const workspaceId = activeWorkspace?.id ?? "";
  const isAdmin = activeWorkspace?.role === "ADMIN";

  const [tab, setTab] = useState<SettingsTab>("workspace");
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [workspaceSaved, setWorkspaceSaved] = useState(false);

  const membersQuery = useQuery({
    queryKey: ["workspace-members", workspaceId],
    queryFn: () => listWorkspaceMembers(workspaceId),
    enabled: workspaceId.length > 0,
  });

  const invitationsQuery = useQuery({
    queryKey: ["workspace-invitations", workspaceId],
    queryFn: () => listWorkspaceInvitations(workspaceId),
    enabled: workspaceId.length > 0 && isAdmin,
  });

  const workspaceForm = useForm<UpdateWorkspaceFormValues>({
    resolver: zodResolver(updateWorkspaceFormSchema),
    defaultValues: {
      name: activeWorkspace?.name ?? "",
      slug: activeWorkspace?.slug ?? "",
    },
  });

  useEffect(() => {
    if (activeWorkspace) {
      workspaceForm.reset({
        name: activeWorkspace.name,
        slug: activeWorkspace.slug,
      });
      setWorkspaceSaved(false);
    }
  }, [activeWorkspace, workspaceForm]);

  const inviteForm = useForm<InviteMemberFormValues>({
    resolver: zodResolver(inviteMemberFormSchema),
    defaultValues: {
      email: "",
      role: "DEVELOPER",
    },
  });

  const acceptForm = useForm<AcceptInvitationFormValues>({
    resolver: zodResolver(acceptInvitationFormSchema),
    defaultValues: { token: "" },
  });

  const updateWorkspaceMutation = useMutation({
    mutationFn: (values: UpdateWorkspaceFormValues) => updateWorkspace(workspaceId, values),
    onSuccess: async () => {
      setWorkspaceSaved(true);
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });

  const roleMutation = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: WorkspaceRole }) =>
      updateWorkspaceMemberRole(workspaceId, memberId, role),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace-members", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });

  const removeMutation = useMutation({
    mutationFn: (memberId: string) => removeWorkspaceMember(workspaceId, memberId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace-members", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });

  const createInviteMutation = useMutation({
    mutationFn: (values: InviteMemberFormValues) => createWorkspaceInvitation(workspaceId, values),
    onSuccess: async (res) => {
      setIssuedToken(res.inviteToken);
      setCopiedToken(false);
      inviteForm.reset({ email: "", role: "DEVELOPER" });
      await queryClient.invalidateQueries({ queryKey: ["workspace-invitations", workspaceId] });
    },
  });

  const revokeInviteMutation = useMutation({
    mutationFn: (invitationId: string) => revokeWorkspaceInvitation(workspaceId, invitationId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace-invitations", workspaceId] });
    },
  });

  const acceptInviteMutation = useMutation({
    mutationFn: ({ token }: AcceptInvitationFormValues) => acceptWorkspaceInvitation(token),
    onSuccess: async (res) => {
      acceptForm.reset({ token: "" });
      setActiveWorkspaceId(res.workspace.id);
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });

  const handleCopyToken = async () => {
    if (!issuedToken || typeof navigator === "undefined") return;
    await navigator.clipboard.writeText(issuedToken);
    setCopiedToken(true);
  };

  if (tab === "design") {
    return (
      <section className="space-y-5">
        <div className="flex justify-end">
          <SegmentedTabs
            items={SETTINGS_TABS}
            value={tab}
            onChange={setTab}
            ariaLabel="Settings section"
          />
        </div>
        <DesignSystemShowcase />
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[26px] font-medium tracking-tight text-txt-primary">
              Workspace Settings
            </h1>
            {activeWorkspace ? (
              <Badge tone="accent" className="font-mono text-[10px]">
                {activeWorkspace.role}
              </Badge>
            ) : null}
          </div>
          <p className="text-xs text-txt-muted">
            Manage workspace identity, RBAC team roles, and invitation tokens.
          </p>
        </div>

        <SegmentedTabs
          items={SETTINGS_TABS}
          value={tab}
          onChange={setTab}
          ariaLabel="Settings section"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* General Workspace Details */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Settings2 className="h-4 w-4 text-accent-hover" />
              General Configuration
            </CardTitle>
            <CardDescription>
              {isAdmin
                ? "Update workspace name and slug."
                : "Only Workspace Admins can modify workspace configuration."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={workspaceForm.handleSubmit((values) => {
                setWorkspaceSaved(false);
                updateWorkspaceMutation.mutate(values);
              })}
              className="space-y-4"
            >
              {updateWorkspaceMutation.isError ? (
                <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger">
                  {getApiErrorMessage(updateWorkspaceMutation.error)}
                </div>
              ) : null}

              {workspaceSaved ? (
                <div className="rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">
                  Workspace settings saved.
                </div>
              ) : null}

              <Input
                label="Workspace Name"
                disabled={!isAdmin}
                {...workspaceForm.register("name")}
                {...(workspaceForm.formState.errors.name?.message
                  ? { error: workspaceForm.formState.errors.name.message }
                  : {})}
              />

              <Input
                label="Workspace Slug"
                disabled={!isAdmin}
                className="font-mono"
                {...workspaceForm.register("slug")}
                {...(workspaceForm.formState.errors.slug?.message
                  ? { error: workspaceForm.formState.errors.slug.message }
                  : {})}
              />

              {isAdmin ? (
                <Button type="submit" variant="primary" loading={updateWorkspaceMutation.isPending}>
                  Save Changes
                </Button>
              ) : null}
            </form>
          </CardContent>
        </Card>

        {/* Accept Invitation Token */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-accent-hover" />
              Join Another Workspace
            </CardTitle>
            <CardDescription>
              Paste an invitation token issued for your email ({user?.email ?? "signed-in account"}
              ).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={acceptForm.handleSubmit((values) => acceptInviteMutation.mutate(values))}
              className="space-y-4"
            >
              {acceptInviteMutation.isError ? (
                <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger">
                  {getApiErrorMessage(acceptInviteMutation.error)}
                </div>
              ) : null}

              {acceptInviteMutation.isSuccess ? (
                <div className="rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">
                  Joined workspace and switched context!
                </div>
              ) : null}

              <Input
                label="Invitation Token"
                placeholder="Paste invitation token..."
                className="font-mono"
                {...acceptForm.register("token")}
                {...(acceptForm.formState.errors.token?.message
                  ? { error: acceptForm.formState.errors.token.message }
                  : {})}
              />

              <Button
                type="submit"
                variant="secondary"
                leftIcon={<UserPlus className="h-3.5 w-3.5" />}
                loading={acceptInviteMutation.isPending}
              >
                Accept Invitation
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Team Members Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-accent-hover" />
            Workspace Members ({membersQuery.data?.length ?? 0})
          </CardTitle>
          <CardDescription>
            Roles enforced by backend RBAC (`ADMIN`, `MANAGER`, `DEVELOPER`).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {roleMutation.isError || removeMutation.isError ? (
            <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger">
              {getApiErrorMessage(roleMutation.error ?? removeMutation.error)}
            </div>
          ) : null}

          {membersQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <div className="overflow-x-auto rounded-inner border border-border-subtle">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border-subtle bg-sidebar text-[11px] font-medium text-txt-muted">
                    <th className="py-2.5 pl-4 pr-3">Member</th>
                    <th className="px-3 py-2.5">Email</th>
                    <th className="px-3 py-2.5">Role</th>
                    {isAdmin ? <th className="py-2.5 pl-3 pr-4 text-right">Actions</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {(membersQuery.data ?? []).map((member) => (
                    <tr key={member.id}>
                      <td className="py-3 pl-4 pr-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={member.user.name} size="sm" />
                          <span className="font-medium text-txt-primary">{member.user.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-txt-secondary">{member.user.email}</td>
                      <td className="px-3 py-3">
                        {isAdmin ? (
                          <select
                            aria-label={`Role for ${member.user.name}`}
                            value={member.role}
                            disabled={roleMutation.isPending}
                            onChange={(e) =>
                              roleMutation.mutate({
                                memberId: member.id,
                                role: e.target.value as WorkspaceRole,
                              })
                            }
                            className="h-8 rounded-full border border-border-subtle bg-sidebar px-3 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                          >
                            {WORKSPACE_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <Badge tone="neutral" className="font-mono text-[10px]">
                            {member.role}
                          </Badge>
                        )}
                      </td>
                      {isAdmin ? (
                        <td className="py-3 pl-3 pr-4 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Remove ${member.user.name}`}
                            disabled={removeMutation.isPending}
                            onClick={() => removeMutation.mutate(member.id)}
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
        </CardContent>
      </Card>

      {/* Invitations (ADMIN only) */}
      {isAdmin ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MailPlus className="h-4 w-4 text-accent-hover" />
              Invite Teammates
            </CardTitle>
            <CardDescription>
              Create secure email-bound invitations expiring in 7 days.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={inviteForm.handleSubmit((values) => createInviteMutation.mutate(values))}
              className="grid gap-3 sm:grid-cols-4 sm:items-end"
            >
              <div className="sm:col-span-2">
                <Input
                  label="Teammate Email"
                  type="email"
                  placeholder="teammate@company.dev"
                  {...inviteForm.register("email")}
                  {...(inviteForm.formState.errors.email?.message
                    ? { error: inviteForm.formState.errors.email.message }
                    : {})}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="invite-role-select"
                  className="block text-xs font-medium text-txt-secondary"
                >
                  Role
                </label>
                <select
                  id="invite-role-select"
                  className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-3 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                  {...inviteForm.register("role")}
                >
                  {WORKSPACE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <Button type="submit" variant="primary" loading={createInviteMutation.isPending}>
                Send Invite
              </Button>
            </form>

            {createInviteMutation.isError ? (
              <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger">
                {getApiErrorMessage(createInviteMutation.error)}
              </div>
            ) : null}

            {issuedToken ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent-primary/40 bg-elevated px-3.5 py-2.5 text-xs">
                <div className="space-y-0.5">
                  <p className="font-medium text-txt-primary">
                    Invitation token created (share with teammate):
                  </p>
                  <p className="break-all font-mono text-[11px] text-accent-hover">{issuedToken}</p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={
                    copiedToken ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )
                  }
                  onClick={() => void handleCopyToken()}
                >
                  {copiedToken ? "Copied" : "Copy"}
                </Button>
              </div>
            ) : null}

            {(invitationsQuery.data ?? []).length > 0 ? (
              <div className="overflow-x-auto rounded-inner border border-border-subtle">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-border-subtle bg-sidebar text-[11px] font-medium text-txt-muted">
                      <th className="py-2.5 pl-4 pr-3">Email</th>
                      <th className="px-3 py-2.5">Role</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="py-2.5 pl-3 pr-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {(invitationsQuery.data ?? []).map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-2.5 pl-4 pr-3 text-txt-primary">{inv.email}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px]">{inv.role}</td>
                        <td className="px-3 py-2.5">
                          <Badge
                            tone={
                              inv.status === "ACCEPTED"
                                ? "success"
                                : inv.status === "PENDING"
                                  ? "accent"
                                  : "neutral"
                            }
                          >
                            {inv.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 pl-3 pr-4 text-right">
                          {inv.status === "PENDING" ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={revokeInviteMutation.isPending}
                              onClick={() => revokeInviteMutation.mutate(inv.id)}
                            >
                              Revoke
                            </Button>
                          ) : (
                            <span className="text-[11px] text-txt-muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </section>
  );
}

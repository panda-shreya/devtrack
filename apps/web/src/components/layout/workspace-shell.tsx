"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Bell, Building2, KeyRound, Plus, RefreshCw, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { QuickActionsModal } from "@/components/layout/quick-actions-modal";
import { TopNav } from "@/components/layout/top-nav";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";
import { useWorkspaceRealtime } from "@/hooks/use-workspace-realtime";
import {
  acceptWorkspaceInvitation,
  createWorkspace,
  listWorkspaces,
} from "@/lib/api/workspaces.api";
import { getApiErrorMessage } from "@/lib/api-client";
import {
  acceptInvitationFormSchema,
  createWorkspaceFormSchema,
  type AcceptInvitationFormValues,
  type CreateWorkspaceFormValues,
} from "@/lib/schemas";
import type { WorkspaceDto } from "@/lib/types";
import { useAuth } from "@/providers/app-providers";

interface WorkspaceContextValue {
  workspaces: readonly WorkspaceDto[];
  activeWorkspace: WorkspaceDto | null;
  isLoadingWorkspaces: boolean;
  openCreateWorkspaceModal: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspaceContext(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspaceContext must be used inside WorkspaceShell");
  }
  return ctx;
}

export function WorkspaceShell({ children }: Readonly<{ children: ReactNode }>) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, status, activeWorkspaceId, setActiveWorkspaceId, logout } = useAuth();

  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);
  const [acceptInviteOpen, setAcceptInviteOpen] = useState(false);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [router, status]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setQuickActionsOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const workspacesQuery = useQuery({
    queryKey: ["workspaces"],
    queryFn: listWorkspaces,
    enabled: status === "authenticated",
  });

  const workspaces = useMemo(() => workspacesQuery.data ?? [], [workspacesQuery.data]);

  const activeWorkspace = useMemo(() => {
    if (workspaces.length === 0) return null;
    if (activeWorkspaceId) {
      const found = workspaces.find((ws) => ws.id === activeWorkspaceId);
      if (found) return found;
    }
    return workspaces[0] ?? null;
  }, [activeWorkspaceId, workspaces]);

  useEffect(() => {
    if (activeWorkspace && activeWorkspace.id !== activeWorkspaceId) {
      setActiveWorkspaceId(activeWorkspace.id);
    }
  }, [activeWorkspace, activeWorkspaceId, setActiveWorkspaceId]);

  const { realtimeStatus, liveBanner, dismissLiveBanner } = useWorkspaceRealtime(
    activeWorkspace?.id ?? null,
    status === "authenticated",
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateWorkspaceFormValues>({
    resolver: zodResolver(createWorkspaceFormSchema),
    defaultValues: { name: "", slug: "" },
  });

  const createWorkspaceMutation = useMutation({
    mutationFn: createWorkspace,
    onSuccess: async (created) => {
      setActiveWorkspaceId(created.id);
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      reset();
      setCreateWorkspaceOpen(false);
    },
  });

  const acceptInviteForm = useForm<AcceptInvitationFormValues>({
    resolver: zodResolver(acceptInvitationFormSchema),
    defaultValues: { token: "" },
  });

  const acceptInviteMutation = useMutation({
    mutationFn: ({ token }: AcceptInvitationFormValues) => acceptWorkspaceInvitation(token),
    onSuccess: async (res) => {
      setActiveWorkspaceId(res.workspace.id);
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      acceptInviteForm.reset();
      setAcceptInviteOpen(false);
    },
  });

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div className="min-h-screen bg-canvas text-txt-primary">
        <div className="mx-auto max-w-[1440px] space-y-6 px-3 py-3 sm:px-5 lg:px-6">
          <Skeleton className="h-14 w-full rounded-[20px]" />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        activeWorkspace,
        isLoadingWorkspaces: workspacesQuery.isLoading,
        openCreateWorkspaceModal: () => {
          createWorkspaceMutation.reset();
          reset();
          setCreateWorkspaceOpen(true);
        },
      }}
    >
      <div className="min-h-screen bg-canvas text-txt-primary">
        <div className="mx-auto max-w-[1440px] px-3 py-3 sm:px-5 lg:px-6">
          <TopNav
            workspaces={workspaces}
            activeWorkspace={activeWorkspace}
            user={user}
            realtimeConnected={realtimeStatus === "connected"}
            onSelectWorkspace={(ws) => setActiveWorkspaceId(ws.id)}
            onOpenCreateWorkspace={() => {
              createWorkspaceMutation.reset();
              reset();
              setCreateWorkspaceOpen(true);
            }}
            onOpenQuickActions={() => setQuickActionsOpen(true)}
            onLogout={() => void handleLogout()}
          />

          <main className="pt-6 pb-10">
            {workspacesQuery.isLoading ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                <CardSkeleton />
                <CardSkeleton />
                <CardSkeleton />
                <CardSkeleton />
              </div>
            ) : workspacesQuery.isError ? (
              <EmptyState
                icon={AlertTriangle}
                title="Unable to load workspaces"
                description={getApiErrorMessage(workspacesQuery.error)}
                action={
                  <Button
                    variant="secondary"
                    leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                    onClick={() => void workspacesQuery.refetch()}
                  >
                    Retry
                  </Button>
                }
              />
            ) : !activeWorkspace ? (
              <EmptyState
                icon={Building2}
                title="Create or join a workspace"
                description="Workspaces isolate teams, projects, issues, and analytics for your engineering organization."
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <Button
                      variant="primary"
                      size="lg"
                      leftIcon={<Plus className="h-4 w-4" />}
                      onClick={() => setCreateWorkspaceOpen(true)}
                    >
                      Create Workspace
                    </Button>
                    <Button
                      variant="secondary"
                      size="lg"
                      leftIcon={<KeyRound className="h-4 w-4" />}
                      onClick={() => {
                        acceptInviteMutation.reset();
                        acceptInviteForm.reset();
                        setAcceptInviteOpen(true);
                      }}
                    >
                      Accept Invite Token
                    </Button>
                  </div>
                }
              />
            ) : (
              children
            )}
          </main>
        </div>

        <QuickActionsModal open={quickActionsOpen} onClose={() => setQuickActionsOpen(false)} />

        <Modal
          open={createWorkspaceOpen}
          onClose={() => setCreateWorkspaceOpen(false)}
          title="Create Workspace"
          description="Sets up an isolated engineering workspace with you as Workspace Admin."
          footer={
            <>
              <Button variant="ghost" onClick={() => setCreateWorkspaceOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="create-workspace-form"
                variant="primary"
                loading={createWorkspaceMutation.isPending}
              >
                Create Workspace
              </Button>
            </>
          }
        >
          <form
            id="create-workspace-form"
            onSubmit={handleSubmit((values) => createWorkspaceMutation.mutate(values))}
            className="space-y-4"
          >
            {createWorkspaceMutation.isError ? (
              <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger">
                {getApiErrorMessage(createWorkspaceMutation.error)}
              </div>
            ) : null}

            <Input
              label="Workspace Name"
              placeholder="e.g. Acme Engineering"
              {...register("name")}
              {...(errors.name?.message ? { error: errors.name.message } : {})}
            />

            <Input
              label="URL Slug (optional)"
              placeholder="e.g. acme-eng"
              hint="Auto-generated from workspace name if left blank."
              {...register("slug")}
              {...(errors.slug?.message ? { error: errors.slug.message } : {})}
            />
          </form>
        </Modal>

        <Modal
          open={acceptInviteOpen}
          onClose={() => setAcceptInviteOpen(false)}
          title="Accept Workspace Invitation"
          description="Paste the invitation token issued by your workspace administrator."
          footer={
            <>
              <Button variant="ghost" onClick={() => setAcceptInviteOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="accept-invite-shell-form"
                variant="primary"
                loading={acceptInviteMutation.isPending}
              >
                Join Workspace
              </Button>
            </>
          }
        >
          <form
            id="accept-invite-shell-form"
            onSubmit={acceptInviteForm.handleSubmit((values) =>
              acceptInviteMutation.mutate(values),
            )}
            className="space-y-4"
          >
            {acceptInviteMutation.isError ? (
              <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger">
                {getApiErrorMessage(acceptInviteMutation.error)}
              </div>
            ) : null}

            <Input
              label="Invitation Token"
              placeholder="Paste token..."
              className="font-mono"
              {...acceptInviteForm.register("token")}
              {...(acceptInviteForm.formState.errors.token?.message
                ? { error: acceptInviteForm.formState.errors.token.message }
                : {})}
            />
          </form>
        </Modal>

        {liveBanner ? (
          <div
            role="status"
            className="fixed bottom-4 right-4 z-50 flex max-w-sm items-start gap-2.5 rounded-xl border border-border-strong bg-surface p-3.5 shadow-drag"
          >
            <Bell className="mt-0.5 h-4 w-4 shrink-0 text-accent-hover" />
            <div className="min-w-0 flex-1 text-xs">
              <p className="font-medium text-txt-primary">{liveBanner.title}</p>
              <p className="mt-0.5 text-txt-secondary">{liveBanner.body}</p>
              {liveBanner.issueKey ? (
                <Link
                  href={`/issues/${liveBanner.issueKey}`}
                  onClick={dismissLiveBanner}
                  className="mt-1.5 inline-block font-mono text-[11px] text-accent-hover hover:underline"
                >
                  Open {liveBanner.issueKey} &rarr;
                </Link>
              ) : null}
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={dismissLiveBanner}
              className="text-txt-muted hover:text-txt-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}
      </div>
    </WorkspaceContext.Provider>
  );
}

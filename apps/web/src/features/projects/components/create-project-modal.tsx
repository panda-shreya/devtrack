"use client";

import { PROJECT_STATUSES } from "@devtrack/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { createProject } from "@/lib/api/projects.api";
import { listWorkspaceMembers } from "@/lib/api/workspaces.api";
import { getApiErrorMessage } from "@/lib/api-client";
import { createProjectFormSchema, type CreateProjectFormValues } from "@/lib/schemas";

export function CreateProjectModal({
  workspaceId,
  open,
  onClose,
}: {
  workspaceId: string;
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();

  const membersQuery = useQuery({
    queryKey: ["workspace-members", workspaceId],
    queryFn: () => listWorkspaceMembers(workspaceId),
    enabled: open && workspaceId.length > 0,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateProjectFormValues>({
    resolver: zodResolver(createProjectFormSchema),
    defaultValues: {
      name: "",
      key: "",
      description: "",
      status: "ACTIVE",
      deadline: "",
      leadId: "",
    },
  });

  const {
    mutate,
    reset: resetMutation,
    isPending,
    isError,
    error,
  } = useMutation({
    mutationFn: (values: CreateProjectFormValues) => createProject(workspaceId, values),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["projects", workspaceId] });
      onClose();
    },
  });

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    resetMutation();
    reset();
  }, [open, reset, resetMutation]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Project"
      description="Create a workspace-scoped engineering project with a unique issue key prefix."
      maxWidthClass="max-w-lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="create-project-form" variant="primary" loading={isPending}>
            Create Project
          </Button>
        </>
      }
    >
      <form
        id="create-project-form"
        onSubmit={handleSubmit((values) => mutate(values))}
        className="space-y-4"
      >
        {isError ? (
          <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger">
            {getApiErrorMessage(error)}
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              label="Project Name"
              placeholder="e.g. Core API Platform"
              {...register("name")}
              {...(errors.name?.message ? { error: errors.name.message } : {})}
            />
          </div>

          <Input
            label="Key Prefix"
            placeholder="e.g. CORE"
            className="font-mono uppercase"
            {...register("key")}
            {...(errors.key?.message ? { error: errors.key.message } : {})}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="create-project-desc"
            className="block text-xs font-medium tracking-tight text-txt-secondary"
          >
            Description
          </label>
          <textarea
            id="create-project-desc"
            rows={3}
            placeholder="Scope, goals, and key deliverables..."
            className="w-full rounded-xl border border-border-subtle bg-sidebar p-3 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none"
            {...register("description")}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label
              htmlFor="create-project-status"
              className="block text-xs font-medium text-txt-secondary"
            >
              Status
            </label>
            <select
              id="create-project-status"
              className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
              {...register("status")}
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
              htmlFor="create-project-lead"
              className="block text-xs font-medium text-txt-secondary"
            >
              Project Manager
            </label>
            <select
              id="create-project-lead"
              className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
              {...register("leadId")}
            >
              <option value="">Unassigned</option>
              {(membersQuery.data ?? []).map((member) => (
                <option key={member.userId} value={member.userId}>
                  {member.user.name} ({member.role})
                </option>
              ))}
            </select>
          </div>

          <Input label="Target Deadline" type="date" {...register("deadline")} />
        </div>
      </form>
    </Modal>
  );
}

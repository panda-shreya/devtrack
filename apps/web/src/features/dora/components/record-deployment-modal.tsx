"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { DEPLOYMENT_ENVIRONMENTS, DEPLOYMENT_STATUSES } from "@devtrack/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Rocket } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { recordDeploymentEvent } from "@/lib/api/dora.api";
import { getApiErrorMessage } from "@/lib/api-client";
import type { ProjectDto } from "@/lib/types";

const recordDeploymentSchema = z.object({
  projectId: z.string().uuid("Select a target project"),
  environment: z.string().trim().min(1, "Environment is required").max(40),
  commitSha: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{7,40}$/, "Enter a 7-40 character hex git SHA (e.g. a1b2c3d)"),
  versionTag: z.string().trim().max(64).optional(),
  status: z.enum(DEPLOYMENT_STATUSES),
  commitTimestamp: z.string().optional(),
  deployedAt: z.string().optional(),
  recoveredAt: z.string().optional(),
});

type RecordDeploymentValues = z.infer<typeof recordDeploymentSchema>;

function toLocalDateTimeInput(date: Date): string {
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

export function RecordDeploymentModal({
  open,
  onClose,
  workspaceId,
  projects,
}: {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  projects: readonly ProjectDto[];
}) {
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<RecordDeploymentValues>({
    resolver: zodResolver(recordDeploymentSchema),
    defaultValues: {
      projectId: projects[0]?.id ?? "",
      environment: "production",
      commitSha: "",
      versionTag: "",
      status: "SUCCESS",
      commitTimestamp: toLocalDateTimeInput(new Date(Date.now() - 45 * 60_000)),
      deployedAt: toLocalDateTimeInput(new Date()),
      recoveredAt: "",
    },
  });

  const selectedStatus = watch("status");

  const mutation = useMutation({
    mutationFn: (values: RecordDeploymentValues) =>
      recordDeploymentEvent(workspaceId, {
        projectId: values.projectId,
        environment: values.environment,
        commitSha: values.commitSha,
        ...(values.versionTag ? { versionTag: values.versionTag } : {}),
        status: values.status,
        ...(values.commitTimestamp
          ? { commitTimestamp: new Date(values.commitTimestamp).toISOString() }
          : {}),
        ...(values.deployedAt ? { deployedAt: new Date(values.deployedAt).toISOString() } : {}),
        ...(values.status !== "SUCCESS" && values.recoveredAt
          ? { recoveredAt: new Date(values.recoveredAt).toISOString() }
          : {}),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["dora", workspaceId] });
      reset();
      onClose();
    },
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record Deployment Event"
      description="Log an actual production or staging release to compute real DORA engineering metrics."
    >
      <form onSubmit={handleSubmit((values) => mutation.mutate(values))} className="space-y-4">
        {mutation.isError ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
            {getApiErrorMessage(mutation.error)}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-txt-secondary">Project</label>
            <select
              {...register("projectId")}
              className="h-10 w-full rounded-xl border border-border-subtle bg-sidebar px-3 text-xs text-txt-primary outline-none focus:border-accent-primary"
            >
              <option value="">Select project...</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key} — {p.name}
                </option>
              ))}
            </select>
            {errors.projectId ? (
              <p className="text-[11px] text-status-urgent">{errors.projectId.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-txt-secondary">Environment</label>
            <select
              {...register("environment")}
              className="h-10 w-full rounded-xl border border-border-subtle bg-sidebar px-3 text-xs text-txt-primary outline-none focus:border-accent-primary"
            >
              {DEPLOYMENT_ENVIRONMENTS.map((envName) => (
                <option key={envName} value={envName}>
                  {envName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-medium text-txt-secondary">Git Commit SHA</label>
            <Input
              {...register("commitSha")}
              placeholder="e.g. a1b2c3d4"
              error={errors.commitSha?.message}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-txt-secondary">Version Tag</label>
            <Input {...register("versionTag")} placeholder="e.g. v1.4.0" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-txt-secondary">Status</label>
            <select
              {...register("status")}
              className="h-10 w-full rounded-xl border border-border-subtle bg-sidebar px-3 text-xs text-txt-primary outline-none focus:border-accent-primary"
            >
              {DEPLOYMENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-txt-secondary">Commit Time</label>
            <input
              type="datetime-local"
              {...register("commitTimestamp")}
              className="h-10 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary outline-none focus:border-accent-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-txt-secondary">Deployed At</label>
            <input
              type="datetime-local"
              {...register("deployedAt")}
              className="h-10 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary outline-none focus:border-accent-primary"
            />
          </div>
        </div>

        {selectedStatus !== "SUCCESS" ? (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-txt-secondary">
              Recovered At (optional — leave blank if incident is still open)
            </label>
            <input
              type="datetime-local"
              {...register("recoveredAt")}
              className="h-10 w-full rounded-xl border border-border-subtle bg-sidebar px-3 text-xs text-txt-primary outline-none focus:border-accent-primary"
            />
          </div>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={mutation.isPending}
            leftIcon={
              mutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Rocket className="h-3.5 w-3.5" />
              )
            }
          >
            Save Deployment
          </Button>
        </div>
      </form>
    </Modal>
  );
}

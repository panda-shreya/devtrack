import { z } from "zod";

export const workspaceParamsSchema = z.object({
  workspaceId: z.string().uuid(),
});

export type WorkspaceParams = z.infer<typeof workspaceParamsSchema>;

export const isoDateInputSchema = z
  .string()
  .trim()
  .min(1, "Date cannot be empty")
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "Must be a valid ISO date or datetime string",
  })
  .transform((value) => new Date(value));

export const booleanQueryFlagSchema = z
  .enum(["true", "false"])
  .optional()
  .transform((value) => value === "true");

export const sortOrderSchema = z.enum(["asc", "desc"]).default("desc");

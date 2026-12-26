import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load monorepo root .env in local dev/test without overriding already-set env vars
dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
    ENABLE_EMBEDDED_WORKER: z.enum(["true", "false"]).default("false"),
    CORS_ORIGIN: z.string().min(1).default("http://localhost:3000"),
    LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).optional(),
    REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
    RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(120),
    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(900000),
    AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(20),
    DATABASE_URL: z.string().min(1).optional(),
    REDIS_URL: z.string().min(1).optional(),
    JWT_ACCESS_SECRET: z.string().min(32).optional(),
    JWT_REFRESH_SECRET: z.string().min(32).optional(),
    JWT_ACCESS_TTL: z.string().min(2).default("15m"),
    JWT_REFRESH_TTL: z.string().min(2).default("7d"),
    COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).optional(),
    COOKIE_SECURE: z.enum(["true", "false"]).optional(),
    COOKIE_DOMAIN: z.string().min(1).optional(),
    ATTACHMENT_STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
    ATTACHMENT_LOCAL_DIR: z.string().min(1).default(".storage"),
    ATTACHMENT_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),
    S3_ENDPOINT: z.string().optional(),
    S3_REGION: z.string().default("us-east-1"),
    S3_BUCKET: z.string().default("devtrack-attachments"),
    S3_ACCESS_KEY: z.string().optional(),
    S3_SECRET_KEY: z.string().optional(),
    AI_SERVICE_URL: z.string().url().default("http://localhost:8000"),
    AI_SERVICE_SECRET: z.string().min(16).optional(),
    AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(35000),
    GITHUB_WEBHOOK_SECRET: z.string().min(16).optional(),
  })
  .superRefine((data, ctx) => {
    const resolvedSameSite =
      data.COOKIE_SAME_SITE ?? (data.NODE_ENV === "production" ? "none" : "lax");
    const resolvedSecure =
      data.COOKIE_SECURE !== undefined
        ? data.COOKIE_SECURE === "true"
        : data.NODE_ENV === "production";

    if (resolvedSameSite === "none" && !resolvedSecure) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["COOKIE_SECURE"],
        message: "COOKIE_SECURE must be true when COOKIE_SAME_SITE is 'none'",
      });
    }

    if (data.NODE_ENV === "production") {
      const requiredInProd: Array<keyof typeof data> = [
        "DATABASE_URL",
        "REDIS_URL",
        "JWT_ACCESS_SECRET",
        "JWT_REFRESH_SECRET",
        "AI_SERVICE_SECRET",
      ];

      for (const key of requiredInProd) {
        const value = data[key];
        if (!value) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: `${key} is required in production environment`,
          });
          continue;
        }

        if (
          typeof value === "string" &&
          (value.startsWith("replace_with_") || value.startsWith("devtrack_local_only_"))
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: `${key} must not use a development placeholder in production`,
          });
        }
      }

      if (data.ATTACHMENT_STORAGE_DRIVER === "s3") {
        const requiredS3: Array<keyof typeof data> = [
          "S3_ENDPOINT",
          "S3_BUCKET",
          "S3_ACCESS_KEY",
          "S3_SECRET_KEY",
        ];
        for (const key of requiredS3) {
          if (!data[key]) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: [key],
              message: `${key} is required when ATTACHMENT_STORAGE_DRIVER is 's3'`,
            });
          }
        }
      }
    }
  });

export type EnvConfig = z.infer<typeof envSchema> & {
  corsOrigins: string[];
  resolvedLogLevel: "debug" | "info" | "warn" | "error" | "silent";
  resolvedCookieSameSite: "lax" | "strict" | "none";
  resolvedCookieSecure: boolean;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  aiServiceSecret: string;
};

const DEV_FALLBACK_ACCESS_SECRET = "devtrack_local_only_access_secret_minimum_32_chars";
const DEV_FALLBACK_REFRESH_SECRET = "devtrack_local_only_refresh_secret_minimum_32_chars";
const DEV_FALLBACK_AI_SECRET = "devtrack_local_only_ai_service_secret_minimum_32";

/**
 * Parses and validates environment variables. Throws a descriptive error on startup
 * if required variables or production secrets are missing or malformed.
 */
export function parseEnv(raw: Record<string, string | undefined>): EnvConfig {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const corsOrigins = parsed.data.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  const resolvedLogLevel =
    parsed.data.LOG_LEVEL ?? (parsed.data.NODE_ENV === "test" ? "silent" : "info");
  const resolvedCookieSameSite =
    parsed.data.COOKIE_SAME_SITE ?? (parsed.data.NODE_ENV === "production" ? "none" : "lax");
  const resolvedCookieSecure =
    parsed.data.COOKIE_SECURE !== undefined
      ? parsed.data.COOKIE_SECURE === "true"
      : parsed.data.NODE_ENV === "production";

  // Production already enforces presence in superRefine above; fallback applies strictly to dev/test.
  const jwtAccessSecret = parsed.data.JWT_ACCESS_SECRET ?? DEV_FALLBACK_ACCESS_SECRET;
  const jwtRefreshSecret = parsed.data.JWT_REFRESH_SECRET ?? DEV_FALLBACK_REFRESH_SECRET;
  const aiServiceSecret = parsed.data.AI_SERVICE_SECRET ?? DEV_FALLBACK_AI_SECRET;

  return {
    ...parsed.data,
    corsOrigins,
    resolvedLogLevel,
    resolvedCookieSameSite,
    resolvedCookieSecure,
    jwtAccessSecret,
    jwtRefreshSecret,
    aiServiceSecret,
  };
}

export const env = parseEnv(process.env);

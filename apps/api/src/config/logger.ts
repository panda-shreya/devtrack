import { env } from "./env.js";

type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_RANK: Record<LogLevel | "silent", number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

export interface LogMetadata {
  requestId?: string;
  [key: string]: unknown;
}

function shouldLog(level: LogLevel): boolean {
  return LEVEL_RANK[level] >= LEVEL_RANK[env.resolvedLogLevel];
}

function writeLog(level: LogLevel, message: string, meta?: LogMetadata): void {
  if (!shouldLog(level)) return;

  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: "devtrack-api",
    message,
    ...(meta ?? {}),
  };

  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug: (message: string, meta?: LogMetadata) => writeLog("debug", message, meta),
  info: (message: string, meta?: LogMetadata) => writeLog("info", message, meta),
  warn: (message: string, meta?: LogMetadata) => writeLog("warn", message, meta),
  error: (message: string, meta?: LogMetadata) => writeLog("error", message, meta),
};

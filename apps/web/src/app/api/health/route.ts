import type { HealthCheckResponse } from "@devtrack/shared";
import { NextResponse } from "next/server";

export function GET() {
  const payload: HealthCheckResponse = {
    service: "devtrack-web",
    status: "ok",
    version: "0.1.0",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
  };

  return NextResponse.json(payload, { status: 200 });
}

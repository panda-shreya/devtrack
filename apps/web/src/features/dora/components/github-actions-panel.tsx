"use client";

import { Check, Copy, GitBranch, KeyRound } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function GitHubActionsPanel({
  webhookPath,
  signatureHeader,
  secretConfigured,
  defaultProjectKey,
}: {
  webhookPath: string;
  signatureHeader: string;
  secretConfigured: boolean;
  defaultProjectKey: string;
}) {
  const [copied, setCopied] = useState(false);

  const workflowSnippet = `- name: Report Deployment to DevTrack
  if: always()
  env:
    DEVTRACK_WEBHOOK_URL: \${{ secrets.DEVTRACK_API_URL }}${webhookPath}
    GITHUB_WEBHOOK_SECRET: \${{ secrets.DEVTRACK_WEBHOOK_SECRET }}
  run: |
    PAYLOAD=$(cat <<'JSON'
    {
      "projectKey": "${defaultProjectKey || "CORE"}",
      "environment": "production",
      "commitSha": "\${{ github.sha }}",
      "versionTag": "\${{ github.ref_name }}",
      "status": "\${{ job.status == 'success' && 'SUCCESS' || 'FAILED' }}",
      "commitTimestamp": "\${{ github.event.head_commit.timestamp }}",
      "deployedAt": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
    }
    JSON
    )
    SIG="sha256=$(printf '%s' "$PAYLOAD" | openssl dgst -sha256 -hmac "$GITHUB_WEBHOOK_SECRET" -hex | sed 's/^.* //')"
    curl -sS -X POST "$DEVTRACK_WEBHOOK_URL" \\
      -H "Content-Type: application/json" \\
      -H "${signatureHeader}: $SIG" \\
      -d "$PAYLOAD"`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(workflowSnippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Card className="flex flex-col">
      <CardHeader className="items-center pb-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-accent-hover" />
            <CardTitle>GitHub Actions Webhook Ingestion</CardTitle>
          </div>
          <CardDescription>
            Automate DORA deployment tracking from CI/CD pipelines using HMAC-SHA256 verification
          </CardDescription>
        </div>

        <Badge tone={secretConfigured ? "success" : "warning"}>
          <KeyRound className="mr-1 h-3 w-3" />
          {secretConfigured ? "Webhook secret configured" : "Set GITHUB_WEBHOOK_SECRET"}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-sidebar/70 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 overflow-hidden">
            <Badge tone="accent">POST</Badge>
            <code className="truncate font-mono text-[11px] text-txt-primary">{webhookPath}</code>
          </div>
          <span className="font-mono text-[11px] text-txt-muted">{signatureHeader}</span>
        </div>

        <div className="relative rounded-xl border border-border-subtle bg-sidebar p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-medium text-txt-secondary">
              .github/workflows/deploy.yml step
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleCopy()}
              leftIcon={
                copied ? (
                  <Check className="h-3.5 w-3.5 text-status-done" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )
              }
            >
              {copied ? "Copied" : "Copy snippet"}
            </Button>
          </div>
          <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-txt-secondary">
            {workflowSnippet}
          </pre>
        </div>
      </CardContent>
    </Card>
  );
}

from dataclasses import dataclass
from app.schemas.analyze import IssueCategoryValue


@dataclass(frozen=True)
class LabeledIssueSample:
    sample_id: str
    title: str
    description: str
    expected_category: IssueCategoryValue
    labels: tuple[str, ...] = ()


# 45 labeled engineering issue descriptions (5 per category across all 9 categories)
CATEGORIZATION_BENCHMARK: tuple[LabeledIssueSample, ...] = (
    # --- AUTHENTICATION (5) ---
    LabeledIssueSample(
        "AUTH-01",
        "Refresh token rotation fails silently on expired JWT",
        "When the short-lived access token expires after 15 minutes, the /auth/refresh cookie handler fails to rotate the refresh token and kicks users back to login with 401.",
        "AUTHENTICATION",
    ),
    LabeledIssueSample(
        "AUTH-02",
        "Google OAuth callback fails with state mismatch after signup",
        "Users signing in with SSO OAuth2 experience invalid session state during login redirect.",
        "AUTHENTICATION",
    ),
    LabeledIssueSample(
        "AUTH-03",
        "Password reset link expires immediately on click",
        "Forgot password recovery tokens generated via bcrypt are rejected as invalid credentials when submitting the new password.",
        "AUTHENTICATION",
    ),
    LabeledIssueSample(
        "AUTH-04",
        "Logout does not clear HTTP-only session cookie in Chrome",
        "Clicking sign out invalidates server state partially, leaving stale credentials in the auth cookie.",
        "AUTHENTICATION",
    ),
    LabeledIssueSample(
        "AUTH-05",
        "2FA TOTP authenticator code rejected on valid clock skew",
        "Users with MFA enabled receive 401 Unauthorized errors when signing in within 30 seconds of code rollover.",
        "AUTHENTICATION",
    ),
    # --- SECURITY (5) ---
    LabeledIssueSample(
        "SEC-01",
        "Stored XSS payload executes inside issue markdown comment",
        "Unsanitized script tags entered in comment bodies render raw HTML when opened by other workspace members.",
        "SECURITY",
    ),
    LabeledIssueSample(
        "SEC-02",
        "Cross-workspace IDOR exposes another tenant's private project",
        "Passing another workspace's project UUID bypasses RBAC tenant isolation checks on the attachment download endpoint.",
        "SECURITY",
    ),
    LabeledIssueSample(
        "SEC-03",
        "Missing CSRF protection on workspace role update endpoint",
        "State-changing member privilege escalation requests succeed from third-party origins without CSRF tokens.",
        "SECURITY",
    ),
    LabeledIssueSample(
        "SEC-04",
        "Webhook payload accepts forged requests without HMAC signature verification",
        "Incoming deployment events are trusted without validating the X-Hub-Signature-256 HMAC secret header.",
        "SECURITY",
    ),
    LabeledIssueSample(
        "SEC-05",
        "Add strict Content-Security-Policy and escape HTML previews",
        "Harden CSP headers and fix SQL injection risk flagged in dynamic search query audit.",
        "SECURITY",
    ),
    # --- DATABASE (5) ---
    LabeledIssueSample(
        "DB-01",
        "Prisma migration fails due to composite foreign key mismatch",
        "Adding composite unique constraint on workspace_id and project_id fails during Postgres migration apply.",
        "DATABASE",
    ),
    LabeledIssueSample(
        "DB-02",
        "pgvector cosine index missing on issue_embeddings table",
        "PostgreSQL performs a full seq scan across embedding columns because the HNSW vector index is absent in schema.",
        "DATABASE",
    ),
    LabeledIssueSample(
        "DB-03",
        "Concurrent issue updates trigger PostgreSQL deadlock",
        "Parallel transactions updating issue sequence counters rollback with serialization failure and connection pool exhaustion.",
        "DATABASE",
    ),
    LabeledIssueSample(
        "DB-04",
        "Unique constraint violation P2002 on duplicate workspace slug",
        "Prisma create query crashes without mapping P2002 unique constraint violation on workspaces table.",
        "DATABASE",
    ),
    LabeledIssueSample(
        "DB-05",
        "N+1 Prisma join query loads comments per issue card",
        "EXPLAIN ANALYZE shows hundreds of separate SQL SELECT statements instead of eager relational join loading.",
        "DATABASE",
    ),
    # --- API (5) ---
    LabeledIssueSample(
        "API-01",
        "GET /issues endpoint ignores status and priority query params",
        "REST API pagination and filter query parameters are stripped by Zod request validation schema.",
        "API",
    ),
    LabeledIssueSample(
        "API-02",
        "PATCH /projects/:id returns 500 instead of 400 Bad Request on invalid UUID",
        "Route handler misses Zod params validation and returns inconsistent HTTP status code outside the API envelope.",
        "API",
    ),
    LabeledIssueSample(
        "API-03",
        "OpenAPI documentation schema drifts from JSON response contract",
        "Cursor pagination metadata fields in API responses do not match documented OpenAPI endpoint schema.",
        "API",
    ),
    LabeledIssueSample(
        "API-04",
        "Rate limiter headers missing on public invitation route",
        "Express route handler does not emit X-RateLimit-Remaining headers or 429 JSON error envelope.",
        "API",
    ),
    LabeledIssueSample(
        "API-05",
        "Webhook POST endpoint rejects valid application/json content-type",
        "REST payload serialization fails Pydantic validation when optional fields are omitted.",
        "API",
    ),
    # --- FRONTEND (5) ---
    LabeledIssueSample(
        "FE-01",
        "Next.js hydration mismatch error on sidebar workspace switcher",
        "Client component reading localStorage during initial render diverges from App Router SSR output in React.",
        "FRONTEND",
    ),
    LabeledIssueSample(
        "FE-02",
        "TanStack Query cache does not invalidate after Kanban card drag",
        "Optimistic update with dnd-kit reverts momentarily because React Query key excludes active projectId.",
        "FRONTEND",
    ),
    LabeledIssueSample(
        "FE-03",
        "React Hook Form resets issue modal inputs while typing",
        "useEffect dependency array triggers form reset on every parent re-render inside CreateIssueModal.",
        "FRONTEND",
    ),
    LabeledIssueSample(
        "FE-04",
        "Browser console throws window is not defined during build",
        "Client WebSocket hook executes outside useEffect during Next.js server component prerendering.",
        "FRONTEND",
    ),
    LabeledIssueSample(
        "FE-05",
        "Kanban dnd-kit state freezes after dropping card into empty column",
        "Client state reconciliation fails when dropping the last item out of the In Progress column.",
        "FRONTEND",
    ),
    # --- UI_UX (5) ---
    LabeledIssueSample(
        "UX-01",
        "Kanban filter toolbar overlaps drawer on 375px mobile viewport",
        "Responsive layout breaks on narrow screens due to missing flex-wrap and Tailwind container padding.",
        "UI_UX",
    ),
    LabeledIssueSample(
        "UX-02",
        "Low contrast muted grey labels fail WCAG AA accessibility check",
        "Dark theme badge text contrast falls below 4.5:1 ratio and lacks keyboard focus ring for screen readers.",
        "UI_UX",
    ),
    LabeledIssueSample(
        "UX-03",
        "Table header alignment shifts when long issue titles truncate",
        "CSS grid columns lack consistent spacing and text-overflow truncation inside the issues list view.",
        "UI_UX",
    ),
    LabeledIssueSample(
        "UX-04",
        "Empty state skeleton flashes abruptly instead of smooth transition",
        "Loading skeleton height differs from populated card height, causing cumulative layout shift and hover glitch.",
        "UI_UX",
    ),
    LabeledIssueSample(
        "UX-05",
        "Typography hierarchy in project overview feels cramped",
        "Increase vertical spacing, refine ARIA labels on modal dialogs, and align icon button padding.",
        "UI_UX",
    ),
    # --- PERFORMANCE (5) ---
    LabeledIssueSample(
        "PERF-01",
        "Dashboard analytics p99 latency exceeds 4.2 seconds under load",
        "Cold Redis cache miss triggers repeated heavy aggregations instead of serving cached TTL responses under 80 ms.",
        "PERFORMANCE",
    ),
    LabeledIssueSample(
        "PERF-02",
        "Memory leak in live activity feed increases browser heap size",
        "Subscribing without cleanup causes JS heap growth and noticeable frame drops during scrolling.",
        "PERFORMANCE",
    ),
    LabeledIssueSample(
        "PERF-03",
        "Rendering 1,500 issues freezes Kanban board UI",
        "Excessive React re-renders per keystroke need search debouncing and list virtualization to remove lag.",
        "PERFORMANCE",
    ),
    LabeledIssueSample(
        "PERF-04",
        "Next.js First Load JS bundle size exceeds 500 kB on /dashboard",
        "Chart dependencies bloat client bundle size and increase sluggish initial page load timing.",
        "PERFORMANCE",
    ),
    LabeledIssueSample(
        "PERF-05",
        "High CPU usage and queue backlog bottleneck during bulk import",
        "Benchmark shows worker throughput drops to 5 req/s when Redis caching is bypassed.",
        "PERFORMANCE",
    ),
    # --- INFRASTRUCTURE (5) ---
    LabeledIssueSample(
        "INFRA-01",
        "Docker Compose startup fails because Redis container is unreachable",
        "Express health check fails inside Docker network due to wrong service hostname and port binding.",
        "INFRASTRUCTURE",
    ),
    LabeledIssueSample(
        "INFRA-02",
        "GitHub Actions CI workflow fails during production Docker build",
        "Multi-stage Dockerfile build cache step fails when deploying container image in CI/CD pipeline.",
        "INFRASTRUCTURE",
    ),
    LabeledIssueSample(
        "INFRA-03",
        "SSL certificate renewal breaks Nginx reverse proxy WebSockets",
        "TLS termination behind load balancer drops upgrade headers and fails readiness probe checks.",
        "INFRASTRUCTURE",
    ),
    LabeledIssueSample(
        "INFRA-04",
        "S3 object storage bucket policy blocks production CORS uploads",
        "Managed cloud bucket environment variables are missing in Kubernetes deployment manifest.",
        "INFRASTRUCTURE",
    ),
    LabeledIssueSample(
        "INFRA-05",
        "Terraform managed PostgreSQL provisioning fails on private subnet",
        "DNS resolution inside ECS cluster blocks container startup before healthcheck passes.",
        "INFRASTRUCTURE",
    ),
    # --- BACKEND (5) ---
    LabeledIssueSample(
        "BE-01",
        "BullMQ background worker crashes with unhandled promise rejection",
        "AI notification dispatch job moves repeatedly to dead-letter queue after worker runtime exception.",
        "BACKEND",
    ),
    LabeledIssueSample(
        "BE-02",
        "Profile image multipart upload crashes Express server above 5 MB",
        "Multipart stream parser buffers entire payload in Node.js server memory and throws 500 Internal Server Error.",
        "BACKEND",
    ),
    LabeledIssueSample(
        "BE-03",
        "Signed attachment download URL expires before SMTP email delivery",
        "Notification service and object storage signed URL generator use mismatched TTL constants in Express service layer.",
        "BACKEND",
    ),
    LabeledIssueSample(
        "BE-04",
        "Socket.IO workspace broadcast emits duplicate activity events",
        "Repository event emitter hooks inside Express backend service dispatch notifications twice per update.",
        "BACKEND",
    ),
    LabeledIssueSample(
        "BE-05",
        "Cron cleanup worker stalls on orphaned attachment metadata records",
        "Background job processor hangs without releasing job lock inside BullMQ queue worker.",
        "BACKEND",
    ),
)

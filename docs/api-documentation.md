# DevTrack API Documentation

## Response Envelope & Conventions

All `/api/v1/*` JSON endpoints return structured envelopes correlated via `X-Request-Id`:

```json
// Success (2xx)
{
  "success": true,
  "data": {},
  "meta": { "requestId": "req_..." }
}

// Error (4xx / 5xx)
{
  "success": false,
  "error": {
    "code": "FORBIDDEN_INSUFFICIENT_ROLE",
    "message": "Human-safe summary",
    "details": []
  },
  "meta": { "requestId": "req_..." }
}
```

Unauthenticated root probes outside `/api/v1`:

- `GET /health` — fast container liveness probe (`200 OK`)
- `GET /health/ready` — verifies PostgreSQL (`SELECT 1`) and Redis (`PING`), returning `200 ready` or `503 degraded`

---

## Core Express REST Endpoints (`/api/v1`)

| Domain        | Base Route                                                               | Key Operations                                                                                                                                             |
| :------------ | :----------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health        | `/api/v1/health`                                                         | Envelope-wrapped health payload                                                                                                                            |
| Auth          | `/api/v1/auth`                                                           | `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `POST /logout-all`, `GET /me` (`Cache-Control: no-store`)                                |
| Workspaces    | `/api/v1/workspaces`                                                     | List/create/update workspaces, invitations, accept invite, role updates (`ADMIN`, `MANAGER`, `DEVELOPER`), member removal                                  |
| Dashboard     | `/api/v1/workspaces/:workspaceId/dashboard`                              | KPI metrics, heatmap, completion trends, workload snapshots                                                                                                |
| Projects      | `/api/v1/workspaces/:workspaceId/projects`                               | Create, list, detail, update, archive, project member management                                                                                           |
| Issues        | `/api/v1/workspaces/:workspaceId/issues`                                 | Paginated filter/sort/search, create, update, delete, status & fractional Kanban `position` updates                                                        |
| Comments      | `/api/v1/workspaces/:workspaceId/issues/:issueId/comments`               | List, add, edit, delete comments with author + audit trail                                                                                                 |
| Attachments   | `/api/v1/workspaces/:workspaceId/issues/:issueId/attachments`            | Upload validation (`multipart`), signed download link generation (`/api/v1/attachments/signed/:id`), delete                                                |
| Activities    | `/api/v1/workspaces/:workspaceId/activities`                             | Issue and workspace audit history                                                                                                                          |
| Notifications | `/api/v1/notifications`, `/api/v1/workspaces/:workspaceId/notifications` | User notification inbox, mark single/all read                                                                                                              |
| AI Proxy      | `/api/v1/workspaces/:workspaceId/ai`                                     | `POST /draft` (structured issue preview), `POST /categorize`, `POST /duplicates`, `POST /issues/:issueId/summarize`, `POST /assistant`, `POST /prioritize` |
| Jobs          | `/api/v1/workspaces/:workspaceId/jobs`                                   | Trigger/inspect BullMQ async jobs                                                                                                                          |
| Analytics     | `/api/v1/workspaces/:workspaceId/analytics`                              | Overdue analysis, developer workload imbalance, weekly summary, project health                                                                             |
| DORA          | `/api/v1/workspaces/:workspaceId/dora`                                   | Record/resolve `DeploymentEvent`, compute DORA metrics, `POST /webhooks/github` (HMAC-SHA256 verified)                                                     |

---

## Internal FastAPI AI Service Endpoints (`services/ai`)

Secured by `X-Service-Secret` header on `/api/v1/*`:

- `GET /health` — liveness & model configuration summary
- `POST /api/v1/ai/analyze` — parses unstructured bug report into typed `title`, `type`, `category`, `severity`, `priority`, `reproductionSteps`, `expectedBehavior`, `actualBehavior`
- `POST /api/v1/ai/categorize` — classifies issue across 9 categories (`FRONTEND`, `BACKEND`, `DATABASE`, `API`, `AUTHENTICATION`, `SECURITY`, `PERFORMANCE`, `INFRASTRUCTURE`, `UI_UX`)
- `POST /api/v1/ai/duplicates` — generates query embedding and searches workspace-scoped `pgvector` matches
- `POST /api/v1/ai/summarize` — distills comment discussion into findings, decisions, questions, and next actions
- `POST /api/v1/ai/assistant` — grounded Q&A separating verified database facts from AI recommendations
- `POST /api/v1/ai/prioritize` — multi-factor prioritization recommendation (`severity`, blockers, deadlines, urgency)

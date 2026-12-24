# DevTrack Database Design

DevTrack uses **PostgreSQL 16 + `pgvector`** managed through **Prisma ORM** as the single source of truth for DDL and migrations.

## Entity-Relationship Overview

```mermaid
erDiagram
    User ||--o{ RefreshToken : "sessions"
    User ||--o{ WorkspaceMember : "joins"
    User ||--o{ Notification : "receives"
    User ||--o{ Comment : "writes"
    User ||--o{ Activity : "performs"
    User ||--o{ Issue : "reports_or_assigned"
    User ||--o{ DeploymentEvent : "triggers"

    Workspace ||--o{ WorkspaceMember : "contains"
    Workspace ||--o{ Invitation : "sends"
    Workspace ||--o{ Project : "owns"
    Workspace ||--o{ IssueLabel : "defines"
    Workspace ||--o{ DeploymentEvent : "tracks"

    WorkspaceMember ||--o{ ProjectMember : "assigned_to"

    Project ||--o{ ProjectMember : "has"
    Project ||--o{ Issue : "contains"
    Project ||--o{ DeploymentEvent : "records"

    Issue ||--o{ IssueLabelOnIssue : "tagged"
    IssueLabel ||--o{ IssueLabelOnIssue : "applied"
    Issue ||--o{ Comment : "has"
    Issue ||--o{ Attachment : "has"
    Issue ||--o{ Activity : "logs"
    Issue ||--o| IssueEmbedding : "indexed_by"
```

## Multi-Tenant Composite Foreign Key Isolation

Every workspace-owned entity (`Project`, `WorkspaceMember`, `Issue`, `IssueLabel`) defines `@@unique([id, workspaceId])` alongside its UUID primary key. Child tables (`ProjectMember`, `Issue`, `IssueLabelOnIssue`, `Comment`, `Attachment`, `DeploymentEvent`, `IssueEmbedding`) reference parents using composite foreign keys:

```prisma
project Project @relation(fields: [projectId, workspaceId], references: [id, workspaceId], onDelete: Cascade)
```

This guarantees **at the PostgreSQL constraint level** that an `Issue`, `Comment`, or `ProjectMember` in Workspace A can never be linked to a `Project` or `WorkspaceMember` in Workspace B—even if application logic had a bug.

## Query-Driven Indexing Strategy

| Table               | Index                                                   | Purpose                                          |
| :------------------ | :------------------------------------------------------ | :----------------------------------------------- |
| `issues`            | `(workspace_id, project_id, status, position)`          | Fast Kanban column load & drag-drop ordering     |
| `issues`            | `(workspace_id, assignee_id, status)`                   | "My Tasks" and developer workload distribution   |
| `issues`            | `(workspace_id, due_date)`                              | Overdue issue detection & deadline notifications |
| `comments`          | `(issue_id, created_at)`                                | Chronological discussion loading                 |
| `activities`        | `(issue_id, created_at)` / `(workspace_id, created_at)` | Issue audit trail & dashboard activity ledger    |
| `notifications`     | `(user_id, is_read, created_at)`                        | Unread count badge & notification dropdown       |
| `deployment_events` | `(workspace_id, project_id, environment, deployed_at)`  | DORA delivery metrics aggregation                |
| `refresh_tokens`    | `(user_id, revoked_at)` / `(family_id)`                 | Active session lookup & token-family revocation  |

## `pgvector` Semantic Index

`issue_embeddings` stores `vector(768)` embeddings with an HNSW cosine similarity index (`issue_embeddings_embedding_hnsw_idx`) created in `20261209000000_init_schema/migration.sql`. Every semantic similarity query from `services/ai` filters strictly by `workspace_id`.

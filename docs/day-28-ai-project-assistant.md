# Day 28 — AI Project Assistant Interface (Week 4 Milestone)

## Overview

Day 28 completes **Module 13: AI Project Assistant** and the **Week 4 AI Integration Milestone**. Workspace members can ask natural-language engineering delivery questions (_Which issues are most urgent?_, _Which tasks are overdue?_, _Which developers have the highest workload?_, _What should the team prioritize this week?_) grounded strictly in workspace-authorized database records.

## Key Changes

- **Express Grounded Context Builder (`apps/api`)**:
  - `src/modules/ai/project-context.ts`: Aggregates real active issues and projects inside `:workspaceId` (and verified optional `projectId`) into a deterministic `ProjectContextSnapshotRecord` (`totalIssues`, `openIssues`, `completedIssues`, `overdueIssuesCount`, `statusCounts`, `urgentIssues`, `overdueIssues`, `workloadByDeveloper`, `projects`).
  - `src/modules/ai/routes.ts`: Exposed rate-limited `POST /api/v1/workspaces/:workspaceId/ai/assistant` enforcing RBAC (`ACCESS_WORKSPACE`) and cross-workspace project checks (`404`).
- **FastAPI Assistant Service (`services/ai`)**:
  - `app/schemas/assistant.py`, `app/services/project_assistant.py`, `app/routes/assistant.py`: Added `POST /api/v1/ai/assistant`, distinguishing `verifiedFacts` from advisory `recommendations`, filtering hallucinated issue keys not present in the authorized snapshot, and providing a grounded `heuristic` mode alongside structured LLM responses.
- **Next.js Assistant Workspace (`apps/web`)**:
  - `src/app/(workspace)/assistant/page.tsx` & `src/features/assistant/components/project-assistant-view.tsx`: Dedicated AI Project Assistant workspace with project scope selector, 7 suggested engineering queries, fact-vs-recommendation separation, clickable `/issues/[key]` references, and a live grounded snapshot panel.
  - Added the **Assistant** tab in `TopNav` and command entry in `QuickActionsModal`.

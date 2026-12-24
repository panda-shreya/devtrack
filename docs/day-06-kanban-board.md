# Day 6 — Interactive Kanban Board (`@dnd-kit`)

## Goals Completed

1. Installed `@dnd-kit/core`, `@dnd-kit/sortable`, and `@dnd-kit/utilities` in `apps/web`.
2. Built the 5-column Kanban board (`BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`) under `apps/web/src/features/kanban/` with status-tinted column headers matching the dark SaaS reference theme.
3. Implemented `KanbanCardContent` and `SortableKanbanCard` displaying priority badges, category chips, monospace issue keys, subtask progress bars, due dates, avatar stacks, and attachment/comment counts.
4. Added `DragOverlay` for elevated card dragging, `PointerSensor` (6px distance threshold) + `KeyboardSensor` for accessible keyboard sorting, and pure `moveKanbanIssue` transitions in `board-utils.ts`.
5. Implemented search, priority filter, empty state reset, `Kanban` / `List` view switcher, and `QuickTaskModal` to add tasks directly into any column.
6. Wired `/projects` (`apps/web/src/app/(workspace)/projects/page.tsx`) to `KanbanBoardView`.

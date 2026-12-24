# Day 4 — Obsidian Graphite Design System & Workspace Shell

## Goals Completed

1. Refined dark-first CSS tokens (`#111216` canvas, `#0d0e12` sidebar, `#17181e` surface, `#242630` 1px borders, `#6d4aff` electric indigo-violet primary CTA) plus an accessible light theme in `apps/web/src/app/globals.css` and `apps/web/tailwind.config.ts`.
2. Implemented `ThemeProvider` and `ThemeToggle` persisted to `localStorage`.
3. Built reusable UI component primitives in `apps/web/src/components/ui/`:
   - `Button` (5 variants + loading state)
   - `Input` (label, icon, hint, error states)
   - `Card` (`default`, `elevated`, `danger` alert surface)
   - `Badge`, `StatusBadge`, `PriorityBadge` (driven by `@devtrack/shared` enums)
   - `Avatar` & `AvatarStack`
   - `Modal` (keyboard `Escape` + backdrop dismissal + ARIA attributes)
   - `Skeleton`, `CardSkeleton`, and `EmptyState`
4. Upgraded the workspace shell (`WorkspaceShell`, `AppNav`, `QuickActionsModal`) with workspace switching, responsive mobile drawer, `Ctrl+K` quick actions palette, spaces list, and topbar controls.
5. Added an interactive Design System & Theme Showcase on `/settings`.

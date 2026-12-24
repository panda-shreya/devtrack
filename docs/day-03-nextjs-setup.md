# Day 3 — Next.js App Router Foundation & Initial Routes

## Goals Completed

1. Scaffolded `apps/web` (`@devtrack/web`) with Next.js 15 App Router, React 19, TypeScript strict mode, Tailwind CSS v3, and `lucide-react`.
2. Configured self-hosted fonts (`@fontsource-variable/inter`, `@fontsource-variable/jetbrains-mono`) and initial Obsidian Graphite color variables in `src/app/globals.css`.
3. Created route groups and pages:
   - Auth routes (`src/app/(auth)/`): `/login`, `/register`
   - Workspace routes (`src/app/(workspace)/`): `/dashboard`, `/projects`, `/issues`, `/analytics`, `/settings`
   - Health endpoint: `GET /api/health` (`src/app/api/health/route.ts`)
4. Added reusable `AppNav` sidebar navigation (`src/components/layout/app-nav.tsx`) and `RouteShell` (`src/components/layout/route-shell.tsx`).
5. Verified `next build`, `tsc --noEmit`, `eslint`, `prettier --check`, and route existence tests.

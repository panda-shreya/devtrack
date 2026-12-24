"use client";

import {
  ArrowRight,
  CheckCircle2,
  FolderKanban,
  GitBranch,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, PriorityBadge } from "@/components/ui/badge";
import {
  ARCHITECTURE_LAYERS,
  ArchitectureStackVisual,
  type ArchitectureLayerSpec,
} from "./architecture-stack-visual";
import { ScrollReveal, TiltSurface } from "./motion-primitives";
import { PublicNavbar } from "./public-navbar";
import { SpatialPipeline3D } from "./spatial-pipeline-3d";

const AI_PRESETS = [
  {
    id: "auth",
    label: "Login Drop Bug",
    input:
      "Users get signed out unexpectedly when two browser tabs refresh an expired session at once.",
    title: "Keep user sessions stable during concurrent tab refreshes",
    category: "AUTHENTICATION",
    severity: "CRITICAL",
    priority: "URGENT" as const,
    duplicate: "Similar to API-089 (89% match)",
  },
  {
    id: "upload",
    label: "Avatar Upload Fail",
    input: "Uploading profile photos larger than 5MB intermittently fails with a server error.",
    title: "Handle oversized image uploads cleanly with size limits",
    category: "BACKEND",
    severity: "HIGH",
    priority: "HIGH" as const,
    duplicate: "Similar to DEV-118 (76% match)",
  },
  {
    id: "sql",
    label: "Slow Issue Search",
    input: "Filtering large backlogs by updated date stalls for over a second on team boards.",
    title: "Speed up workspace issue filtering and board queries",
    category: "PERFORMANCE",
    severity: "HIGH",
    priority: "HIGH" as const,
    duplicate: "Unique issue — ready to save",
  },
] as const;

const RBAC_ROLES = [
  {
    role: "ADMIN" as const,
    badgeTone: "accent" as const,
    scope: "Workspace owner controls, invitations & team governance",
    permissions: [
      { action: "Archive projects or delete workspace issues", allowed: true },
      { action: "Invite teammates & manage Admin / Manager / Dev roles", allowed: true },
      { action: "Configure automated release & deployment tracking", allowed: true },
    ],
  },
  {
    role: "MANAGER" as const,
    badgeTone: "success" as const,
    scope: "Sprint planning, deadlines & workload balancing across projects",
    permissions: [
      { action: "Create projects & assign sprint priorities", allowed: true },
      { action: "Review AI bug drafts & update Kanban workflows", allowed: true },
      { action: "Remove workspace admins or delete tenant workspace", allowed: false },
    ],
  },
  {
    role: "DEVELOPER" as const,
    badgeTone: "neutral" as const,
    scope: "Daily issue resolution, discussion threads & file uploads",
    permissions: [
      { action: "Move assigned tasks & upload logs or screenshots", allowed: true },
      { action: "Run duplicate checks & summarize long threads", allowed: true },
      { action: "Archive projects or modify team member roles", allowed: false },
    ],
  },
];

const WORKFLOW_STEPS = [
  {
    id: "triage",
    step: "01",
    title: "Capture & Triage",
    summary:
      "Convert messy bug reports into clear, categorized issues with reproduction steps and duplicate alerts — reviewed by humans before saving.",
    href: "/demo?tab=ai",
  },
  {
    id: "execute",
    step: "02",
    title: "Plan & Ship",
    summary:
      "Move work cleanly across Backlog, Todo, In Progress, Review, and Done while collaborating through comments, attachments, and live notifications.",
    href: "/demo?tab=kanban",
  },
  {
    id: "measure",
    step: "03",
    title: "Measure & Unblock",
    summary:
      "Spot overdue risks, overloaded engineers, sprint blockers, and real deployment cadence through project analytics and DORA telemetry.",
    href: "/demo?tab=dora",
  },
] as const;

export function LandingView() {
  const [presetId, setPresetId] = useState<(typeof AI_PRESETS)[number]["id"]>("auth");
  const [rbacIndex, setRbacIndex] = useState(0);
  const [archLayerId, setArchLayerId] = useState<ArchitectureLayerSpec["id"]>("workspaces");

  const activePreset = AI_PRESETS.find((item) => item.id === presetId) ?? AI_PRESETS[0];
  const activeRole = RBAC_ROLES[rbacIndex] ?? {
    role: "ADMIN" as const,
    badgeTone: "accent" as const,
    scope: "Workspace owner controls, invitations & team governance",
    permissions: [],
  };

  return (
    <div className="min-h-screen bg-canvas text-txt-primary">
      <PublicNavbar />

      <main>
        {/* 1. Centered Product Hero + Full-Width Interactive 3D Product Constellation */}
        <section id="hero" className="relative overflow-hidden border-b border-border-subtle/60">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(139,124,246,0.16),transparent_60%)]"
          />

          <div className="relative mx-auto max-w-7xl space-y-10 px-4 pb-16 pt-12 sm:px-6 lg:pt-16">
            <div className="mx-auto max-w-3xl space-y-5 text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-txt-secondary">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-hover" />
                <span>AI-Powered Developer Collaboration Platform</span>
              </div>

              <h1 className="text-4xl font-semibold tracking-tight text-txt-primary sm:text-5xl lg:text-[56px] lg:leading-[1.06]">
                Clarity for developer teams{" "}
                <span className="text-txt-muted">&amp; delivery metrics.</span>
              </h1>

              <p className="mx-auto max-w-2xl text-sm leading-relaxed text-txt-secondary sm:text-base">
                Turn raw bug reports into structured, duplicate-checked issues, coordinate sprints
                on live Kanban boards, catch team bottlenecks early, and measure real shipping
                performance — all in one focused workspace.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Link
                  href="/demo"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-black transition-opacity hover:opacity-90"
                >
                  <span>Explore Live Demo</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <Link
                  href="/login"
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-border-strong bg-surface px-5 text-sm font-medium text-txt-primary transition-colors hover:bg-elevated"
                >
                  <Lock className="h-3.5 w-3.5 text-txt-muted" />
                  <span>Sign In</span>
                </Link>

                <Link
                  href="#capabilities"
                  className="inline-flex h-11 items-center px-3 text-sm font-medium text-txt-secondary transition-colors hover:text-txt-primary"
                >
                  Explore Features
                </Link>
              </div>
            </div>

            <SpatialPipeline3D />
          </div>
        </section>

        {/* 2. Interactive 3-Column Feature Workbench */}
        <section id="capabilities" className="bg-sidebar/30 py-20">
          <div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6">
            <ScrollReveal>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-2">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-txt-muted">
                    What DevTrack Does
                  </p>
                  <h2 className="text-2xl font-semibold tracking-tight text-txt-primary sm:text-3xl">
                    Built for how engineering teams actually triage, ship, and review work.
                  </h2>
                </div>
                <Link
                  href="/demo"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-txt-secondary hover:text-txt-primary"
                >
                  <span>Try all 5 tools in the interactive sandbox</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </ScrollReveal>

            <div className="grid gap-4 lg:grid-cols-3">
              {/* Column 1: AI Bug Structuring & Duplicate Detection */}
              <TiltSurface className="flex flex-col justify-between rounded-[20px] border border-border-subtle bg-surface p-6 hover:border-border-strong">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-txt-primary">
                      <Sparkles className="h-4 w-4 text-accent-hover" />
                      <span>Smart Bug Triage &amp; Duplicates</span>
                    </div>
                    <Badge tone="accent">Human-Reviewed</Badge>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {AI_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setPresetId(preset.id)}
                        className={`rounded-full border px-3 py-1 text-[11px] transition-colors ${
                          presetId === preset.id
                            ? "border-white bg-white font-medium text-black"
                            : "border-border-subtle bg-sidebar text-txt-secondary hover:text-txt-primary"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2.5 rounded-xl border border-border-subtle bg-sidebar p-3.5">
                    <p className="text-[11px] italic text-txt-muted">
                      &ldquo;{activePreset.input}&rdquo;
                    </p>
                    <div className="border-t border-border-subtle pt-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-medium text-txt-primary">
                          {activePreset.title}
                        </span>
                        <PriorityBadge priority={activePreset.priority} />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                        <Badge tone="accent">{activePreset.category}</Badge>
                        <Badge tone="warning">{activePreset.severity}</Badge>
                        <span className="font-mono text-txt-secondary">
                          {activePreset.duplicate}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-border-subtle pt-4">
                  <span className="text-[11px] text-txt-muted">You confirm before saving</span>
                  <Link
                    href="/demo?tab=ai"
                    className="inline-flex items-center gap-1 text-xs font-medium text-txt-primary hover:underline"
                  >
                    <span>Try Bug Triage</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </TiltSurface>

              {/* Column 2: Interactive Team Roles & Workspace Safety */}
              <TiltSurface className="flex flex-col justify-between rounded-[20px] border border-border-subtle bg-surface p-6 hover:border-border-strong">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-txt-primary">
                      <ShieldCheck className="h-4 w-4 text-status-done" />
                      <span>Workspaces &amp; Team Roles</span>
                    </div>
                    <Badge tone={activeRole.badgeTone}>{activeRole.role}</Badge>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {RBAC_ROLES.map((item, idx) => (
                      <button
                        key={item.role}
                        type="button"
                        onClick={() => setRbacIndex(idx)}
                        className={`rounded-full border px-3 py-1 font-mono text-[11px] transition-colors ${
                          rbacIndex === idx
                            ? "border-white bg-white font-semibold text-black"
                            : "border-border-subtle bg-sidebar text-txt-secondary hover:text-txt-primary"
                        }`}
                      >
                        {item.role}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2 rounded-xl border border-border-subtle bg-sidebar p-3.5">
                    <p className="text-[11px] text-txt-secondary">{activeRole.scope}</p>
                    <ul className="space-y-1.5 border-t border-border-subtle pt-2.5 text-[11px]">
                      {activeRole.permissions.map((perm) => (
                        <li key={perm.action} className="flex items-center justify-between gap-2">
                          <span className="text-txt-primary">{perm.action}</span>
                          <span
                            className={`shrink-0 font-mono text-[10px] ${
                              perm.allowed ? "text-status-done" : "text-danger"
                            }`}
                          >
                            {perm.allowed ? "ALLOW" : "RESTRICTED"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-border-subtle pt-4">
                  <span className="text-[11px] text-txt-muted">Private workspace boundaries</span>
                  <Link
                    href="/register"
                    className="inline-flex items-center gap-1 text-xs font-medium text-txt-primary hover:underline"
                  >
                    <span>Create Workspace</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </TiltSurface>

              {/* Column 3: Sprint Health & Delivery Velocity */}
              <TiltSurface className="flex flex-col justify-between rounded-[20px] border border-border-subtle bg-surface p-6 hover:border-border-strong">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-txt-primary">
                      <GitBranch className="h-4 w-4 text-status-progress" />
                      <span>Sprint Health &amp; DORA Velocity</span>
                    </div>
                    <Badge tone="neutral">Live Metrics</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-border-subtle bg-sidebar p-3">
                      <span className="text-[10px] text-txt-muted">Deploy Frequency</span>
                      <p className="mt-1 text-lg font-medium tabular-nums text-txt-primary">
                        9.3 / wk
                      </p>
                    </div>
                    <div className="rounded-xl border border-border-subtle bg-sidebar p-3">
                      <span className="text-[10px] text-txt-muted">Lead Time</span>
                      <p className="mt-1 text-lg font-medium tabular-nums text-txt-primary">
                        1.4 hrs
                      </p>
                    </div>
                    <div className="rounded-xl border border-border-subtle bg-sidebar p-3">
                      <span className="text-[10px] text-txt-muted">Overdue Issues</span>
                      <p className="mt-1 text-lg font-medium tabular-nums text-danger">2 issues</p>
                    </div>
                    <div className="rounded-xl border border-border-subtle bg-sidebar p-3">
                      <span className="text-[10px] text-txt-muted">Recovery Speed</span>
                      <p className="mt-1 text-lg font-medium tabular-nums text-status-done">
                        28 min
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-sidebar px-3 py-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-txt-secondary">
                      <FolderKanban className="h-3.5 w-3.5 text-txt-muted" />
                      Workload alerts + real release tracking
                    </span>
                    <span className="font-mono text-status-done">ACTIVE</span>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-border-subtle pt-4">
                  <span className="text-[11px] text-txt-muted">Real release &amp; sprint data</span>
                  <Link
                    href="/demo?tab=dora"
                    className="inline-flex items-center gap-1 text-xs font-medium text-txt-primary hover:underline"
                  >
                    <span>Explore Analytics</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </TiltSurface>
            </div>
          </div>
        </section>

        {/* 3. Four Workspace Pillars & End-to-End Delivery Flow */}
        <section
          id="pillars"
          className="mx-auto max-w-7xl border-t border-border-subtle px-4 py-20 sm:px-6"
        >
          <ScrollReveal>
            <div className="space-y-10">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-2">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-txt-muted">
                    Inside Every Workspace
                  </p>
                  <h2 className="text-2xl font-semibold tracking-tight text-txt-primary sm:text-3xl">
                    From first bug report to production recovery metrics.
                  </h2>
                </div>
                <span className="font-mono text-xs text-txt-muted">
                  Triage · Kanban · AI Assistant · DORA
                </span>
              </div>

              <div className="grid items-stretch gap-6 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <ArchitectureStackVisual
                    activeLayerId={archLayerId}
                    onSelectLayer={setArchLayerId}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
                  {ARCHITECTURE_LAYERS.map((layer) => {
                    const Icon = layer.icon;
                    const selected = layer.id === archLayerId;
                    return (
                      <button
                        key={layer.id}
                        type="button"
                        onClick={() => setArchLayerId(layer.id)}
                        onMouseEnter={() => setArchLayerId(layer.id)}
                        className={`flex flex-col justify-between space-y-3 rounded-[20px] border p-5 text-left transition-all duration-200 ${
                          selected
                            ? "border-accent-hover bg-elevated/80 shadow-[0_0_0_1px_rgba(139,124,246,0.25)]"
                            : "border-border-subtle bg-surface hover:border-border-strong"
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <Icon
                              className={`h-5 w-5 ${
                                selected ? "text-accent-hover" : "text-txt-secondary"
                              }`}
                            />
                            <span className="font-mono text-[10px] text-txt-muted">
                              {layer.step}
                            </span>
                          </div>
                          <h3 className="text-sm font-medium text-txt-primary">{layer.title}</h3>
                          <p className="text-xs leading-relaxed text-txt-secondary">
                            {layer.summary}
                          </p>
                        </div>
                        <span className="font-mono text-[10px] text-accent-hover">
                          {layer.protocol}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div id="workflow" className="grid gap-4 pt-2 md:grid-cols-3">
                {WORKFLOW_STEPS.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="group flex flex-col justify-between rounded-[18px] border border-border-subtle bg-surface p-5 transition-colors hover:border-border-strong"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-semibold text-accent-hover">
                          {item.step} · {item.title.toUpperCase()}
                        </span>
                        <CheckCircle2 className="h-3.5 w-3.5 text-status-done" />
                      </div>
                      <p className="text-xs leading-relaxed text-txt-secondary">{item.summary}</p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-txt-primary group-hover:underline">
                      <span>Open {item.title} Demo</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* 4. Bottom CTA Banner */}
        <section className="border-t border-border-subtle bg-sidebar/40 py-16">
          <div className="mx-auto flex max-w-5xl flex-col items-center space-y-5 px-4 text-center sm:px-6">
            <Badge tone="neutral">No account required to preview</Badge>
            <h2 className="text-2xl font-semibold tracking-tight text-txt-primary sm:text-3xl">
              Explore the interactive DevTrack workspace, then sign in with your team.
            </h2>
            <p className="max-w-xl text-sm text-txt-secondary">
              Test live Kanban boards, AI bug structuring, project analytics, and DORA metrics
              immediately — or create a workspace to invite your engineers.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                href="/demo"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-black transition-opacity hover:opacity-90"
              >
                <span>Launch Interactive Demo</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/register"
                className="inline-flex h-11 items-center rounded-full border border-border-strong bg-surface px-5 text-sm font-medium text-txt-primary transition-colors hover:bg-elevated"
              >
                Create Team Workspace
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border-subtle py-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-txt-muted sm:px-6">
          <div className="flex items-center gap-3">
            <span className="font-medium text-txt-primary">DevTrack</span>
            <span>·</span>
            <span>AI-Powered Developer Collaboration Platform</span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <Link href="/demo" className="hover:text-txt-primary">
              Interactive Demo
            </Link>
            <Link href="/login" className="hover:text-txt-primary">
              Log In
            </Link>
            <Link href="/register" className="hover:text-txt-primary">
              Sign Up
            </Link>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-status-done">
              <span className="h-1.5 w-1.5 rounded-full bg-status-done" />
              Workspace Ready
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

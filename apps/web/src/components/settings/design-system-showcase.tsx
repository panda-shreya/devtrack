"use client";

import { ISSUE_PRIORITIES, ISSUE_STATUSES } from "@devtrack/shared";
import { ArrowUpRight, FolderPlus, Moon, Plus, Search, Sparkles, Sun } from "lucide-react";
import { useState } from "react";
import { useTheme } from "@/components/theme/theme-provider";
import { AiCallout } from "@/components/ui/ai-callout";
import { AvatarStack } from "@/components/ui/avatar";
import { Badge, PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconCircleButton } from "@/components/ui/icon-circle-button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { RadialGauge } from "@/components/ui/radial-gauge";
import { SegmentedProgress } from "@/components/ui/segmented-progress";
import { SegmentedTabs, type SegmentedTabItem } from "@/components/ui/segmented-tabs";
import { CardSkeleton } from "@/components/ui/skeleton";
import { TrendPill } from "@/components/ui/trend-pill";

const TEAM_SAMPLE = [
  { id: "1", name: "Shrey Dev" },
  { id: "2", name: "Ananya Rao" },
  { id: "3", name: "Rahul Verma" },
  { id: "4", name: "Maya Lin" },
  { id: "5", name: "Alex Chen" },
] as const;

const THEME_TABS: readonly SegmentedTabItem<"dark" | "light">[] = [
  { value: "dark", label: "Dark", icon: Moon },
  { value: "light", label: "Light", icon: Sun },
];

export function DesignSystemShowcase() {
  const { theme, setTheme } = useTheme();
  const [modalOpen, setModalOpen] = useState(false);
  const [sampleInput, setSampleInput] = useState("");

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[26px] font-medium tracking-tight text-txt-primary">
            Settings &amp; Design System
          </h1>
          <p className="text-xs text-txt-muted">
            Insighta dark violet tokens, pill controls, radial gauges, and theme polarity.
          </p>
        </div>

        <SegmentedTabs
          items={THEME_TABS}
          value={theme}
          onChange={setTheme}
          ariaLabel="Theme polarity"
        />
      </div>

      {/* Buttons & Inputs */}
      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Pill Controls &amp; Trend Badges</CardTitle>
              <CardDescription>
                Violet gradient primary CTA, rounded pills, and directional trend indicators.
              </CardDescription>
            </div>
            <IconCircleButton
              onClick={() => setModalOpen(true)}
              label="Open preview modal"
              icon={ArrowUpRight}
            />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary">Share report</Button>
              <Button variant="secondary">Customize</Button>
              <Button variant="outline">Filter</Button>
              <Button variant="ghost">Cancel</Button>
              <Button variant="danger">Delete</Button>
              <Button variant="primary" loading>
                Saving
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 border-t border-border-subtle pt-3">
              <TrendPill value={6} />
              <TrendPill value={12} />
              <TrendPill value={-4} />
              <TrendPill value={0} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Inputs &amp; Validation</CardTitle>
              <CardDescription>Rounded 12px inputs inside surface containers.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Quick search"
              placeholder="DEV-104..."
              value={sampleInput}
              onChange={(e) => setSampleInput(e.target.value)}
              leftIcon={<Search className="h-3.5 w-3.5" />}
            />
            <Input
              label="Project key"
              defaultValue="INVALID KEY"
              error="Use 2–6 uppercase letters only."
            />
          </CardContent>
        </Card>
      </div>

      {/* Gauge, Progress & AI Callout */}
      <div className="grid gap-3 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Radial Score Gauge</CardTitle>
              <CardDescription>26-segment SVG arc with violet ramp.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col items-center">
            <div className="relative flex w-full items-center justify-center">
              <RadialGauge value={64} />
              <div className="pointer-events-none absolute bottom-2 text-center">
                <div className="text-3xl font-normal tracking-tight tabular-nums text-txt-primary">
                  64%
                </div>
                <div className="text-[11px] text-txt-muted">Average score</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Semantic Badges, Segmented Bar &amp; AI Callout</CardTitle>
              <CardDescription>
                Shared contracts from <code className="font-mono">@devtrack/shared</code>.
              </CardDescription>
            </div>
            <AvatarStack members={TEAM_SAMPLE} maxVisible={4} />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {ISSUE_STATUSES.map((status) => (
                <StatusBadge key={status} status={status} />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {ISSUE_PRIORITIES.map((priority) => (
                <PriorityBadge key={priority} priority={priority} />
              ))}
              <Badge tone="accent">#ai-triage</Badge>
            </div>
            <SegmentedProgress total={14} filled={8} tone="violet" />
            <AiCallout icon={Sparkles} lead="AI note:">
              Structured callout box used for forecasts, warnings, and triage explanations.
            </AiCallout>
          </CardContent>
        </Card>
      </div>

      {/* Loading Skeleton & Empty State */}
      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Skeleton Loading State</CardTitle>
          </CardHeader>
          <CardContent>
            <CardSkeleton />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Empty State Pattern</CardTitle>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={FolderPlus}
              title="No issues match this filter"
              description="Adjust your active filters or create a new issue to populate the board."
              action={
                <Button
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => setModalOpen(true)}
                >
                  Create Issue
                </Button>
              }
            />
          </CardContent>
        </Card>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Reusable Modal Primitive"
        description="Supports Escape key, backdrop dismissal, and accessible ARIA dialog roles."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => setModalOpen(false)}>
              Confirm
            </Button>
          </>
        }
      >
        <p className="text-xs text-txt-secondary">
          This dialog shares the exact 20px surface, hairline border, and violet pill controls used
          across the DevTrack application.
        </p>
      </Modal>
    </section>
  );
}

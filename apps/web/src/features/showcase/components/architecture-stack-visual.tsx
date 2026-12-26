"use client";

import { BarChart3, FolderKanban, Layers, Sparkles } from "lucide-react";

export interface ArchitectureLayerSpec {
  id: "workspaces" | "boards" | "intelligence" | "telemetry";
  step: string;
  title: string;
  protocol: string;
  summary: string;
  icon: typeof Layers;
}

export const ARCHITECTURE_LAYERS: ArchitectureLayerSpec[] = [
  {
    id: "workspaces",
    step: "PILLAR 01",
    title: "Workspaces & Team Roles",
    protocol: "Admin · Manager · Developer",
    summary:
      "Separate team workspaces with email invitations, clear role permissions, project deadlines, and isolated project boundaries.",
    icon: Layers,
  },
  {
    id: "boards",
    step: "PILLAR 02",
    title: "Kanban & Collaboration",
    protocol: "Drag-and-Drop · Threads · Files",
    summary:
      "Real-time Kanban boards across Backlog, Todo, In Progress, Review, and Done with comments, attachments, and activity feeds.",
    icon: FolderKanban,
  },
  {
    id: "intelligence",
    step: "PILLAR 03",
    title: "AI Triage & Assistant",
    protocol: "Intake · Duplicates · Summaries",
    summary:
      "Turns unstructured bug reports into structured issues, checks for similar existing bugs, summarizes discussions, and flags urgent blockers.",
    icon: Sparkles,
  },
  {
    id: "telemetry",
    step: "PILLAR 04",
    title: "Health Analytics & DORA",
    protocol: "Overdue · Load · Delivery Speed",
    summary:
      "Highlights overdue tasks, developer workload imbalances, completion trends, and real deployment performance via DORA metrics.",
    icon: BarChart3,
  },
];

interface ArchitectureStackVisualProps {
  activeLayerId: ArchitectureLayerSpec["id"];
  onSelectLayer: (id: ArchitectureLayerSpec["id"]) => void;
}

export function ArchitectureStackVisual({
  activeLayerId,
  onSelectLayer,
}: ArchitectureStackVisualProps) {
  const activeIndex = ARCHITECTURE_LAYERS.findIndex((item) => item.id === activeLayerId);

  return (
    <div className="relative flex flex-col justify-between rounded-[22px] border border-border-strong bg-[#090909] bg-dot-matrix p-6">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-txt-secondary">
          <span className="h-1.5 w-1.5 rounded-full bg-accent-hover" />
          <span>Four Core Workspace Layers</span>
        </span>
        <span className="font-mono text-[10px] text-txt-muted">Click layer to inspect</span>
      </div>

      {/* Interactive Layered Staircase Stack (unobstructed clickable bands) */}
      <div className="relative my-5 flex h-[310px] items-center justify-center overflow-hidden">
        <svg
          aria-hidden="true"
          viewBox="0 0 40 280"
          className="pointer-events-none absolute inset-y-0 left-7 h-full w-10 opacity-70"
        >
          <line
            x1="20"
            y1="24"
            x2="20"
            y2="256"
            stroke="#333333"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <line
            x1="20"
            y1="24"
            x2="20"
            y2="256"
            stroke="#8b7cf6"
            strokeWidth="1.5"
            strokeDasharray="6 22"
            className="animate-dt-signal"
          />
        </svg>

        <div
          className="relative flex w-full max-w-[330px] flex-col gap-2.5 pl-6"
          style={{ perspective: "960px" }}
        >
          {ARCHITECTURE_LAYERS.map((layer) => {
            const isSelected = layer.id === activeLayerId;

            return (
              <button
                key={layer.id}
                type="button"
                onClick={() => onSelectLayer(layer.id)}
                onMouseEnter={() => onSelectLayer(layer.id)}
                style={{
                  transform: isSelected
                    ? "rotateX(12deg) rotateY(-8deg) translateX(10px) scale(1.02)"
                    : "rotateX(14deg) rotateY(-10deg)",
                  transition:
                    "transform 320ms cubic-bezier(0.22, 1, 0.36, 1), border-color 220ms ease, background-color 220ms ease",
                }}
                className={`relative flex items-center justify-between rounded-[14px] border px-4 py-3 text-left ${
                  isSelected
                    ? "z-10 border-accent-hover bg-[#16161b] shadow-[0_10px_24px_rgba(139,124,246,0.18)]"
                    : "border-border-strong bg-[#101010] hover:border-white/40"
                }`}
              >
                <div className="min-w-0 pr-2">
                  <span
                    className={`block font-mono text-[9px] ${
                      isSelected ? "text-accent-hover" : "text-txt-muted"
                    }`}
                  >
                    {layer.step}
                  </span>
                  <p className="truncate text-xs font-semibold text-txt-primary">{layer.title}</p>
                </div>

                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[9px] ${
                    isSelected ? "bg-accent-soft text-accent-hover" : "bg-elevated text-txt-muted"
                  }`}
                >
                  {layer.protocol.split("·")[0]?.trim()}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Active Layer Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3.5 text-xs">
        <span className="font-medium text-txt-primary">
          {ARCHITECTURE_LAYERS[activeIndex]?.title}
        </span>
        <span className="font-mono text-[11px] text-accent-hover">
          {ARCHITECTURE_LAYERS[activeIndex]?.protocol}
        </span>
      </div>
    </div>
  );
}

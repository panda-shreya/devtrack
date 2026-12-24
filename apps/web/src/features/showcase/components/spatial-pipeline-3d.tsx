"use client";

import { ArrowRight, Play, RotateCcw, Sparkles, Terminal } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";

export type TopologyNodeId =
  | "workspace"
  | "triage"
  | "duplicates"
  | "kanban"
  | "collab"
  | "summaries"
  | "assistant"
  | "workload"
  | "dora"
  | "releases";

interface TopologyNodeSpec {
  id: TopologyNodeId;
  label: string;
  shortTag: string;
  pillar: string;
  capability: string;
  summary: string;
  accent: string;
  demoHref: string;
  pos: [number, number, number];
}

const TOPOLOGY_NODES: TopologyNodeSpec[] = [
  {
    id: "workspace",
    label: "Team Workspaces",
    shortTag: "TEAMS",
    pillar: "Project & Access Control",
    capability: "Workspaces · Projects · Roles",
    summary:
      "Organize separate team workspaces, invite teammates, assign Admin, Manager, or Developer roles, and track project deadlines.",
    accent: "#fafafa",
    demoHref: "/demo",
    pos: [0, 0, 0],
  },
  {
    id: "triage",
    label: "AI Bug Structuring",
    shortTag: "TRIAGE",
    pillar: "Smart Intake",
    capability: "Unstructured Text -> Clean Issue",
    summary:
      "Paste messy bug reports or support messages and turn them into structured tickets with reproduction steps, category, and priority.",
    accent: "#8b7cf6",
    demoHref: "/demo?tab=ai",
    pos: [-115, -62, 55],
  },
  {
    id: "duplicates",
    label: "Duplicate Finder",
    shortTag: "DUPES",
    pillar: "Semantic Matching",
    capability: "Detects Similar Open Issues",
    summary:
      "Spots issues describing the same underlying bug in different words and highlights matches so humans decide before saving.",
    accent: "#a594ff",
    demoHref: "/demo?tab=ai",
    pos: [-138, 48, -32],
  },
  {
    id: "kanban",
    label: "Kanban Boards",
    shortTag: "BOARD",
    pillar: "Sprint Execution",
    capability: "Backlog -> Todo -> Progress -> Done",
    summary:
      "Plan and move tasks across workflow columns with priority tags, assignees, due dates, filters, and instant board updates.",
    accent: "#4ade80",
    demoHref: "/demo?tab=kanban",
    pos: [108, -72, 48],
  },
  {
    id: "collab",
    label: "Comments & Activity",
    shortTag: "LIVE",
    pillar: "Team Collaboration",
    capability: "Threads · Attachments · Alerts",
    summary:
      "Discuss edge cases right inside issues, attach logs or screenshots, trace complete change history, and receive real-time notifications.",
    accent: "#4ade80",
    demoHref: "/demo?tab=kanban",
    pos: [142, 34, 62],
  },
  {
    id: "summaries",
    label: "Thread Summaries",
    shortTag: "RECAP",
    pillar: "AI Clarity",
    capability: "Main Problem · Decisions · Actions",
    summary:
      "Condenses long debugging discussions into key findings, agreed decisions, open questions, and recommended next steps.",
    accent: "#f5b544",
    demoHref: "/demo?tab=ai",
    pos: [-52, 118, 68],
  },
  {
    id: "assistant",
    label: "Project Assistant",
    shortTag: "ASK AI",
    pillar: "Grounded Answers",
    capability: "Blockers · Priorities · Risks",
    summary:
      "Ask which tasks are urgent, why a sprint is slipping, or what to prioritize this week — grounded strictly in real project data.",
    accent: "#f5b544",
    demoHref: "/demo?tab=ai",
    pos: [58, 122, -46],
  },
  {
    id: "workload",
    label: "Workload & Deadlines",
    shortTag: "HEALTH",
    pillar: "Team Analytics",
    capability: "Overdue Risk · Load Balance",
    summary:
      "Surfaces overdue tasks, completion trends, and teammates carrying too many active issues before delivery deadlines slip.",
    accent: "#a3a3a3",
    demoHref: "/demo?tab=analytics",
    pos: [0, 32, -132],
  },
  {
    id: "dora",
    label: "DORA Delivery Metrics",
    shortTag: "DORA",
    pillar: "Shipping Velocity",
    capability: "Frequency · Lead Time · CFR · MTTR",
    summary:
      "Tracks how fast and reliably your team ships to production using real deployment and incident recovery metrics.",
    accent: "#4ade80",
    demoHref: "/demo?tab=dora",
    pos: [95, -24, -108],
  },
  {
    id: "releases",
    label: "Release Log & CI Sync",
    shortTag: "SHIP",
    pillar: "Deployment Tracking",
    capability: "Deployment History & Recovery",
    summary:
      "Logs production deployments manually or straight from your CI pipeline so delivery trends reflect actual releases.",
    accent: "#8b7cf6",
    demoHref: "/demo?tab=dora",
    pos: [-68, -118, -74],
  },
];

const TOPOLOGY_EDGES: Array<[TopologyNodeId, TopologyNodeId]> = [
  ["workspace", "kanban"],
  ["workspace", "triage"],
  ["workspace", "workload"],
  ["workspace", "assistant"],
  ["workspace", "collab"],
  ["triage", "duplicates"],
  ["triage", "summaries"],
  ["duplicates", "workload"],
  ["kanban", "collab"],
  ["kanban", "workload"],
  ["summaries", "assistant"],
  ["releases", "dora"],
  ["releases", "workload"],
  ["dora", "workload"],
  ["dora", "workspace"],
];

const DEFAULT_NODE: TopologyNodeSpec = {
  id: "workspace",
  label: "Team Workspaces",
  shortTag: "TEAMS",
  pillar: "Project & Access Control",
  capability: "Workspaces · Projects · Roles",
  summary:
    "Organize separate team workspaces, invite teammates, assign Admin, Manager, or Developer roles, and track project deadlines.",
  accent: "#fafafa",
  demoHref: "/demo",
  pos: [0, 0, 0],
};

interface TravelingPacket {
  from: TopologyNodeId;
  to: TopologyNodeId;
  progress: number;
  speed: number;
  color: string;
}

interface ProjectedPoint {
  id: TopologyNodeId;
  sx: number;
  sy: number;
  z: number;
  scale: number;
}

const SHELL_VERTICES: Array<[number, number, number]> = (() => {
  const pts: Array<[number, number, number]> = [];
  const rings = 4;
  const segments = 10;
  const r = 178;
  for (let i = 1; i < rings; i++) {
    const phi = (Math.PI * i) / rings;
    for (let j = 0; j < segments; j++) {
      const theta = (Math.PI * 2 * j) / segments;
      pts.push([
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta),
      ]);
    }
  }
  return pts;
})();

function rotatePoint(
  [x, y, z]: [number, number, number],
  pitchRad: number,
  yawRad: number,
): [number, number, number] {
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);
  const x1 = x * cosY - z * sinY;
  const z1 = x * sinY + z * cosY;

  const cosX = Math.cos(pitchRad);
  const sinX = Math.sin(pitchRad);
  const y2 = y * cosX - z1 * sinX;
  const z2 = y * sinX + z1 * cosX;

  return [x1, y2, z2];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function SpatialPipeline3D() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLSpanElement>(null);
  const projectedRef = useRef<ProjectedPoint[]>([]);

  const rotRef = useRef({ pitch: 0.28, yaw: -0.45 });
  const velRef = useRef({ vPitch: 0, vYaw: 0 });
  const draggingRef = useRef(false);
  const dragPrevRef = useRef({ x: 0, y: 0, movedDist: 0 });
  const hoveredIdRef = useRef<TopologyNodeId | null>(null);
  const selectedIdRef = useRef<TopologyNodeId>("triage");
  const packetsRef = useRef<TravelingPacket[]>([
    { from: "triage", to: "duplicates", progress: 0.15, speed: 0.0085, color: "#8b7cf6" },
    { from: "kanban", to: "collab", progress: 0.55, speed: 0.01, color: "#4ade80" },
    { from: "releases", to: "dora", progress: 0.35, speed: 0.0075, color: "#8b7cf6" },
    { from: "workspace", to: "workload", progress: 0.75, speed: 0.008, color: "#fafafa" },
  ]);

  const [selectedId, setSelectedId] = useState<TopologyNodeId>("triage");
  const [hoveredId, setHoveredId] = useState<TopologyNodeId | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [lastPulseLabel, setLastPulseLabel] = useState("Live team workflow stream");

  const activeNode = TOPOLOGY_NODES.find((node) => node.id === selectedId) ?? DEFAULT_NODE;

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let frameId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const nodeIndex = new Map<TopologyNodeId, TopologyNodeSpec>();
    for (const n of TOPOLOGY_NODES) nodeIndex.set(n.id, n);

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      const width = rect.width || 600;
      const height = rect.height || 400;
      const cx = width / 2;
      const cy = height / 2;
      const fov = 460;

      if (!draggingRef.current) {
        rotRef.current.pitch = clamp(rotRef.current.pitch + velRef.current.vPitch, -1.15, 1.15);
        rotRef.current.yaw += velRef.current.vYaw;

        velRef.current.vPitch *= 0.93;
        velRef.current.vYaw *= 0.94;

        if (!prefersReduced && Math.abs(velRef.current.vYaw) < 0.001) {
          rotRef.current.yaw += 0.0022;
        }
      }

      if (hudRef.current) {
        const yawDeg = ((((rotRef.current.yaw * 180) / Math.PI) % 360) + 360) % 360;
        const pitchDeg = (rotRef.current.pitch * 180) / Math.PI;
        hudRef.current.textContent = `YAW ${yawDeg.toFixed(0)}° · PITCH ${pitchDeg.toFixed(0)}°`;
      }

      ctx.clearRect(0, 0, width, height);

      ctx.save();
      const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, Math.min(width, height) * 0.56);
      grad.addColorStop(0, "rgba(139, 124, 246, 0.12)");
      grad.addColorStop(0.55, "rgba(139, 124, 246, 0.03)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      const { pitch, yaw } = rotRef.current;

      const shellProj = SHELL_VERTICES.map((pt) => {
        const [rx, ry, rz] = rotatePoint(pt, pitch, yaw);
        const scale = fov / (fov + rz + 80);
        return { sx: cx + rx * scale, sy: cy + ry * scale, z: rz };
      });

      ctx.strokeStyle = "rgba(255, 255, 255, 0.055)";
      ctx.lineWidth = 1;
      for (let i = 0; i < shellProj.length; i++) {
        const a = shellProj[i];
        const nextRingIndex = i % 10 === 9 ? i - 9 : i + 1;
        const b = shellProj[nextRingIndex];
        if (!a || !b) continue;

        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();

        const down = shellProj[i + 10];
        if (down) {
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(down.sx, down.sy);
          ctx.stroke();
        }
      }

      const projMap = new Map<TopologyNodeId, ProjectedPoint>();
      const projectedList: ProjectedPoint[] = TOPOLOGY_NODES.map((node) => {
        const [rx, ry, rz] = rotatePoint(node.pos, pitch, yaw);
        const scale = fov / (fov + rz + 80);
        const item: ProjectedPoint = {
          id: node.id,
          sx: cx + rx * scale,
          sy: cy + ry * scale,
          z: rz,
          scale,
        };
        projMap.set(node.id, item);
        return item;
      });
      projectedRef.current = projectedList;

      const currentSelected = selectedIdRef.current;
      const currentHovered = hoveredIdRef.current;

      for (const [fromId, toId] of TOPOLOGY_EDGES) {
        const a = projMap.get(fromId);
        const b = projMap.get(toId);
        if (!a || !b) continue;

        const isHighlighted =
          fromId === currentSelected ||
          toId === currentSelected ||
          fromId === currentHovered ||
          toId === currentHovered;
        const avgZ = (a.z + b.z) / 2;
        const depthAlpha = clamp(0.45 - avgZ / 420, 0.1, 0.65);

        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.strokeStyle = isHighlighted
          ? `rgba(139, 124, 246, ${Math.min(0.85, depthAlpha + 0.35).toFixed(2)})`
          : `rgba(255, 255, 255, ${(depthAlpha * 0.4).toFixed(2)})`;
        ctx.lineWidth = isHighlighted ? 1.5 : 1;
        ctx.stroke();
      }

      const nextPackets: TravelingPacket[] = [];
      for (const packet of packetsRef.current) {
        const a = projMap.get(packet.from);
        const b = projMap.get(packet.to);
        if (a && b) {
          const px = a.sx + (b.sx - a.sx) * packet.progress;
          const py = a.sy + (b.sy - a.sy) * packet.progress;
          const tailProgress = Math.max(0, packet.progress - 0.14);
          const tx = a.sx + (b.sx - a.sx) * tailProgress;
          const ty = a.sy + (b.sy - a.sy) * tailProgress;

          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(px, py);
          ctx.strokeStyle = packet.color;
          ctx.lineWidth = 2.2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(px, py, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
        }

        const updatedProgress = packet.progress + (prefersReduced ? 0 : packet.speed);
        if (updatedProgress < 1) {
          nextPackets.push({ ...packet, progress: updatedProgress });
        } else if (packetsRef.current.length <= 6) {
          nextPackets.push({ ...packet, progress: 0 });
        }
      }
      if (nextPackets.length < 4) {
        nextPackets.push(
          { from: "triage", to: "duplicates", progress: 0, speed: 0.0085, color: "#8b7cf6" },
          { from: "kanban", to: "collab", progress: 0.4, speed: 0.01, color: "#4ade80" },
          { from: "releases", to: "dora", progress: 0.2, speed: 0.0075, color: "#8b7cf6" },
          { from: "workspace", to: "workload", progress: 0.7, speed: 0.008, color: "#fafafa" },
        );
      }
      packetsRef.current = nextPackets;

      const sortedNodes = [...projectedList].sort((a, b) => b.z - a.z);

      for (const proj of sortedNodes) {
        const spec = nodeIndex.get(proj.id);
        if (!spec) continue;

        const isSelected = proj.id === currentSelected;
        const isHovered = proj.id === currentHovered;
        const radius = (proj.id === "workspace" ? 13 : 8.5) * proj.scale;
        const alpha = clamp(1 - (proj.z + 40) / 380, 0.38, 1);

        if (isSelected || isHovered) {
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, radius + 8, 0, Math.PI * 2);
          ctx.strokeStyle = isSelected ? "#8b7cf6" : "rgba(255, 255, 255, 0.5)";
          ctx.lineWidth = 1.25;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, radius + 14, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(139, 124, 246, 0.14)";
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(proj.sx, proj.sy, radius, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? "#ffffff" : "#111111";
        ctx.globalAlpha = alpha;
        ctx.fill();
        ctx.lineWidth = isSelected ? 2 : 1.4;
        ctx.strokeStyle = isSelected ? "#8b7cf6" : spec.accent;
        ctx.stroke();

        if (!isSelected) {
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, Math.max(2, radius * 0.34), 0, Math.PI * 2);
          ctx.fillStyle = spec.accent;
          ctx.fill();
        }

        ctx.font = `${isSelected ? "600" : "500"} ${Math.round(10.5 * clamp(proj.scale, 0.85, 1.12))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle =
          isSelected || isHovered ? "#fafafa" : `rgba(212, 212, 216, ${alpha.toFixed(2)})`;
        ctx.fillText(spec.shortTag, proj.sx + radius + 7, proj.sy);
        ctx.globalAlpha = 1;
      }

      frameId = window.requestAnimationFrame(render);
    };

    frameId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  const findNearestNode = (clientX: number, clientY: number): TopologyNodeId | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    let closest: { id: TopologyNodeId; dist: number } | null = null;
    for (const pt of projectedRef.current) {
      const dist = Math.hypot(pt.sx - x, pt.sy - y);
      if (dist <= 26 && (!closest || dist < closest.dist)) {
        closest = { id: pt.id, dist };
      }
    }
    return closest?.id ?? null;
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    draggingRef.current = true;
    velRef.current = { vPitch: 0, vYaw: 0 };
    dragPrevRef.current = { x: event.clientX, y: event.clientY, movedDist: 0 };
    setIsDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingRef.current) {
      const dx = event.clientX - dragPrevRef.current.x;
      const dy = event.clientY - dragPrevRef.current.y;
      dragPrevRef.current.x = event.clientX;
      dragPrevRef.current.y = event.clientY;
      dragPrevRef.current.movedDist += Math.hypot(dx, dy);

      rotRef.current.yaw += dx * 0.0075;
      rotRef.current.pitch = clamp(rotRef.current.pitch + dy * 0.0065, -1.15, 1.15);

      velRef.current.vYaw = clamp(dx * 0.004, -0.06, 0.06);
      velRef.current.vPitch = clamp(dy * 0.003, -0.04, 0.04);
      return;
    }

    const hit = findNearestNode(event.clientX, event.clientY);
    if (hit !== hoveredIdRef.current) {
      hoveredIdRef.current = hit;
      setHoveredId(hit);
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (dragPrevRef.current.movedDist < 6) {
      const hit = findNearestNode(event.clientX, event.clientY);
      if (hit) {
        setSelectedId(hit);
      }
    }
  };

  const dispatchBugFlow = () => {
    setSelectedId("triage");
    setLastPulseLabel("Bug Report -> Duplicate Scan -> Kanban Board -> Team Alert");
    packetsRef.current.push(
      { from: "triage", to: "duplicates", progress: 0, speed: 0.018, color: "#a594ff" },
      { from: "triage", to: "summaries", progress: 0, speed: 0.015, color: "#f5b544" },
      { from: "workspace", to: "kanban", progress: 0, speed: 0.016, color: "#4ade80" },
      { from: "kanban", to: "collab", progress: 0, speed: 0.019, color: "#4ade80" },
    );
  };

  const dispatchReleaseFlow = () => {
    setSelectedId("dora");
    setLastPulseLabel("Production Release -> DORA Metrics -> Workload Health -> Team");
    packetsRef.current.push(
      { from: "releases", to: "dora", progress: 0, speed: 0.018, color: "#8b7cf6" },
      { from: "releases", to: "workload", progress: 0, speed: 0.016, color: "#fafafa" },
      { from: "dora", to: "workload", progress: 0, speed: 0.015, color: "#4ade80" },
      { from: "dora", to: "workspace", progress: 0, speed: 0.017, color: "#4ade80" },
    );
  };

  const resetCamera = () => {
    rotRef.current = { pitch: 0.28, yaw: -0.45 };
    velRef.current = { vPitch: 0, vYaw: 0 };
  };

  return (
    <div className="overflow-hidden rounded-[24px] border border-border-strong bg-[#070707] shadow-drag">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-surface/70 px-5 py-3">
        <div className="flex items-center gap-2.5">
          <Terminal className="h-3.5 w-3.5 text-accent-hover" />
          <span className="font-mono text-[11px] uppercase tracking-wider text-txt-primary">
            Interactive Product Constellation
          </span>
          <Badge tone="accent">End-to-End Delivery</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-txt-muted">
          <span ref={hudRef}>YAW 334° · PITCH 16°</span>
          <span>·</span>
          <span>{lastPulseLabel}</span>
          <button
            type="button"
            onClick={resetCamera}
            className="inline-flex h-6 items-center gap-1 rounded-full border border-border-subtle bg-sidebar px-2.5 text-txt-secondary transition-colors hover:border-border-strong hover:text-txt-primary"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            <span>Reset View</span>
          </button>
        </div>
      </div>

      {/* Main Split 3D Canvas + Product Feature Inspector */}
      <div className="grid lg:grid-cols-12">
        <div className="relative border-b border-border-subtle bg-dot-matrix lg:col-span-8 lg:border-b-0 lg:border-r">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={() => {
              hoveredIdRef.current = null;
              setHoveredId(null);
            }}
            aria-label="Interactive 3D map of DevTrack product workflows. Drag to orbit or click any node."
            className={`block h-[370px] w-full touch-none select-none sm:h-[420px] ${
              isDragging ? "cursor-grabbing" : hoveredId ? "cursor-pointer" : "cursor-grab"
            }`}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-canvas/80 px-4 py-2.5">
            <div className="flex flex-wrap gap-1">
              {TOPOLOGY_NODES.map((node) => {
                const active = node.id === selectedId;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setSelectedId(node.id)}
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] transition-colors ${
                      active
                        ? "border-white bg-white font-semibold text-black"
                        : "border-border-subtle bg-surface text-txt-secondary hover:border-border-strong hover:text-txt-primary"
                    }`}
                  >
                    {node.shortTag}
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-[10px] text-txt-muted">
              Drag to orbit · Click any workflow node
            </span>
          </div>
        </div>

        {/* Right 4 Columns: Feature Explorer & Interactive Flow Triggers */}
        <div className="flex flex-col justify-between bg-surface/60 p-5 lg:col-span-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-txt-muted">
                Platform Capability
              </span>
              <Badge tone="neutral">{activeNode.pillar}</Badge>
            </div>

            <div className="space-y-2 rounded-2xl border border-border-strong bg-sidebar p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-txt-primary">{activeNode.label}</h2>
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: activeNode.accent }}
                />
              </div>
              <p className="font-mono text-[11px] text-accent-hover">{activeNode.capability}</p>
              <p className="text-xs leading-relaxed text-txt-secondary">{activeNode.summary}</p>
            </div>

            <div className="space-y-2 pt-1">
              <p className="font-mono text-[10px] uppercase tracking-wider text-txt-muted">
                Watch A Team Workflow Move
              </p>
              <div className="grid gap-2">
                <button
                  type="button"
                  onClick={dispatchBugFlow}
                  className="flex h-9 items-center justify-between rounded-xl border border-border-subtle bg-sidebar px-3 text-xs font-medium text-txt-primary transition-colors hover:border-accent-hover"
                >
                  <span className="flex items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-accent-hover" />
                    Trace Bug Report to Kanban
                  </span>
                  <Play className="h-3 w-3 text-txt-muted" />
                </button>
                <button
                  type="button"
                  onClick={dispatchReleaseFlow}
                  className="flex h-9 items-center justify-between rounded-xl border border-border-subtle bg-sidebar px-3 text-xs font-medium text-txt-primary transition-colors hover:border-status-done"
                >
                  <span className="flex items-center gap-2">
                    <Play className="h-3.5 w-3.5 text-status-done" />
                    Trace Release to DORA Metrics
                  </span>
                  <Play className="h-3 w-3 text-txt-muted" />
                </button>
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-border-subtle pt-4">
            <span className="font-mono text-[10px] text-txt-muted">10 connected capabilities</span>
            <Link
              href={activeNode.demoHref}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-txt-primary hover:underline"
            >
              <span>Try in Live Demo</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

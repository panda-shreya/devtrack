# Editorial Minimalist Redesign — Understated Luxury

## Design System Decisions

1. **Surface & Border Hierarchy:** Replaced generic mid-grey/purple-tinted SaaS styling with deep obsidian/charcoal surfaces (`#09090b` canvas, `#0c0d10` sidebar, `#111216` cards, `#17191f` elevated states) separated strictly by `1px` hairlines (`#1f212a` / `#2e313d`) rather than drop shadows.
2. **Monochrome Primary Controls:** Primary CTAs use crisp off-white (`#f4f4f5`) with deep obsidian ink (`#09090b`) in dark mode and inverted monochrome in light mode.
3. **Functional Semantic Accents:** Muted emerald (`#34d399`), steel blue (`#60a5fa`), warm amber (`#e5a93c`), and restrained crimson (`#e56b6f`) are reserved strictly for trends, delivery status, health indicators, and overdue escalations—always paired with icons or signed labels so meaning never relies solely on color.
4. **Asymmetrical Dashboard Architecture:**
   - **Band 1:** Unified 4-cell hairline-divided KPI telemetry strip with signed trend indicators.
   - **Band 2 (8/4 Split):** Primary Delivery Velocity (`ComposedChart` with horizontal-only dashed gridlines, inline Throughput & Net Flow counters) paired with the Attention Queue deadlines rail (`2px` left urgency rule).
   - **Band 3 (5/7 Split):** Team Allocation horizontal bar chart paired with a tabular Project Portfolio table.
   - **Band 4:** Full-width chronological Activity Ledger.
5. **Cross-App Parity:** Applied the exact same monochrome controls, hairline cards, and restrained semantic pills across Workspace Shell, Auth screens, Kanban Board, List View, and Settings Showcase.

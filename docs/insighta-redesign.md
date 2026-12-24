# Insighta-Inspired Dark Violet Design System & Dashboard Redesign

## Token Palette (`apps/web/src/app/globals.css`)

| Token              | Dark Mode                          | Light Mode | Role                                    |
| :----------------- | :--------------------------------- | :--------- | :-------------------------------------- |
| `--bg-canvas`      | `#000000`                          | `#f4f4f5`  | Page canvas                             |
| `--bg-sidebar`     | `#0a0a0a`                          | `#fafafa`  | Pill container & input surface          |
| `--bg-surface`     | `#121212`                          | `#ffffff`  | 18px rounded card & header bar          |
| `--bg-elevated`    | `#1a1a1a`                          | `#f4f4f5`  | Nested cards, AI callouts, Kanban cards |
| `--border-subtle`  | `#232323`                          | `#e4e4e7`  | 1px card & bar borders                  |
| `--accent-primary` | `#8b7cf6`                          | `#7b61ff`  | Violet brand accent & active indicators |
| `--btn-primary-bg` | `#7b61ff` (`#a594ff` -> `#7b61ff`) | `#7b61ff`  | Primary pill CTA gradient               |
| `--success-pill`   | `#4ade80` (`#052e16` text)         | `#4ade80`  | Positive trend pill & health bar        |
| `--danger`         | `#f0532d`                          | `#dc2626`  | Negative trend pill & risk bar          |

## Reference Mapping to DevTrack Engineering Data

| Insighta Reference Block | DevTrack Component                                                              | Live Engineering Data Mapped                                                                                                                   |
| :----------------------- | :------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------- |
| Top Navigation Header    | `TopNav`                                                                        | Brand + Workspace switcher, pill tabs (`Overview`, `Projects`, `Issues`, `Analytics`), Search/Bell/Settings circle cluster, `SD` square avatar |
| Top 3 KPI Cards          | `KpiCard`                                                                       | `Open Issues`, `Completed Tasks`, `Overdue Issues` (with `positiveIsGood={false}`) + `TrendPill` & `IconCircleLink`                            |
| Right Tall Heatmap       | `ActivityHeatmapCard`                                                           | 7x7 commit/update density matrix (`00h`–`22h` × `Sun`–`Sat`), Night/Daytime/Evening split bar, AI forecast callout                             |
| Active Users Line Chart  | `VelocityChartCard`                                                             | Recharts `ComposedChart` with dotted violet pattern fill (`#velocityDots`), glowing Completed curve, dashed Opened line, white pill tooltip    |
| AI-derived Comparison    | `DeliveryHealthCard`                                                            | `Throughput` (green equalizer) vs `Risk index` (red-orange equalizer) + Warning `AiCallout`                                                    |
| Violet Insight Card      | `InsightHighlightCard`                                                          | Gradient card highlighting sprint velocity lift + white `SegmentedProgress` bar                                                                |
| Audience Donut           | `IssueDistributionCard`                                                         | Recharts `PieChart` with violet slices + `#distHatch` slice, dotted-leader legend, By status / By priority switcher, AI note                   |
| Quality Score Gauge      | `HealthScoreCard`                                                               | 26-segment SVG `RadialGauge` displaying Delivery Health Score %                                                                                |
| Supporting Rows          | `WorkloadChartCard`, `ProjectProgressCard`, `DeadlinesCard`, `ActivityFeedCard` | Team allocation, project portfolio table, attention queue, and activity ledger                                                                 |

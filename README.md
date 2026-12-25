# System Design Simulator

Design distributed architectures on an interactive whiteboard and simulate whether they pass your scale, data size, latency, availability, and topology requirements.

## What you can do

- **Place and wire components**: Add Clients, DNS, CDN, Load Balancers, API Gateways, Rate Limiters, App Services, Redis Caches, SQL/NoSQL Databases, Message Queues, Async Workers, Object Storage, and Search Indexes.
- **Edit in place**: Double-click any component label or canvas note to edit directly on the whiteboard. No modal prompts required.
- **Simulate requirements**: Configure read/write RPS, peak multiplier, data size, average payload size, p95 latency budget, availability SLA, and optional async/CDN policies. Run a simulation to see pass/warn/fail checks, bottleneck utilization bars, critical path latency, storage capacity (sharded vs replicated), estimated bandwidth, and monthly cost.
- **Starter challenges**: New whiteboards start clean and empty. Use 1-click presets (URL Shortener, Social Media Feed, Realtime Chat App) to load requirements with either a starter architecture or a blank canvas.
- **Auto-save & JSON export/import**: Changes auto-save automatically to `localStorage` via an explicit `SaveState` machine, and diagrams can be exported or imported as JSON.
- **Light & dark mode + mobile parity**: Full light/dark styling and responsive slide-over drawers for desktop, iPad, and iPhone viewports.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `V` | Select tool |
| `C` | Connect tool |
| `T` | Sticky note tool |
| `⌘Z` / `Ctrl+Z` | Undo |
| `⌘⇧Z` / `Ctrl+Shift+Z` | Redo |
| `Del` / `Backspace` | Delete selected node or connection |
| `Esc` | Cancel connect mode and return to Select |

## Development

```sh
npm install
npm run typecheck
npm test
npm run build
npm run test:e2e
```

# Strata

Interactive system design whiteboard and simulation studio. Place architecture components, wire connections, model schemas, and simulate whether your design passes scale, data size, latency, availability, and topology requirements. Runs locally with auto-save — no account or internet connection required.

[Download v0.3.1](https://github.com/samadaderinto/system-design-simulator/releases/tag/v0.3.1) · [Explore the presets](#explore-the-presets) · [Run a simulation](#run-a-simulation) · [Build from source](#build-from-source)

![Strata design library in light mode showing four diagram previews and a pinned URL Shortener](docs/screenshots/home-grid.png)

## Download

| Platform | Direct download | Installation |
| --- | --- | --- |
| macOS · Apple silicon | [Mac ZIP](https://github.com/samadaderinto/system-design-simulator/releases/download/v0.3.1/Strata-0.3.1-mac-arm64.zip) | Unzip, then drag **Strata** into Applications. |
| Windows · x64 | [Windows installer](https://github.com/samadaderinto/system-design-simulator/releases/download/v0.3.1/Strata-Setup-0.3.1-x64.exe) | Run Setup, then open **Strata** from Start. |
| Debian / Ubuntu · x64 | [Linux package](https://github.com/samadaderinto/system-design-simulator/releases/download/v0.3.1/strata_0.3.1_amd64.deb) | Run `sudo apt install ./strata_0.3.1_amd64.deb` in your downloads folder. |

The Mac build is ad hoc signed and hasn't been notarized. Windows and Linux packages are unsigned and were checked at the package level only. Your OS may display a warning. You can compare your download with the [SHA-256 checksums](https://github.com/samadaderinto/system-design-simulator/releases/download/v0.3.1/SHA256SUMS.txt).

## Your design library

Choose **New design** for a blank whiteboard or start from one of four templates. Each design saves independently on this device. Use **Home** to return to your library. You can also import a JSON file as a separate design.

Search by design title or component label, pin frequently used designs, duplicate a board to explore alternatives, or restore deleted work from **Trash**. Switch to **List view** for a compact view of names and edit times.

![Strata homepage in dark mode with a compact list of saved designs](docs/screenshots/home-list.png)

In the editor, use **Search components** above the palette to find a component by name, category or tool. Try Redis, then press Escape to clear the search.

## Learning lab

Open **Learning lab** next to **Simulate**. Send a request twice to compare cache misses and hits, replay incidents with autoscaling, explore ten distributed systems playgrounds, or save a snapshot to compare designs. Six challenges build on your whiteboard. Metrics are model estimates.

## Explore the presets

![URL Shortener simulated in dark mode showing peak load, p95 latency, storage capacity, availability, and passing requirement checks](docs/screenshots/url-shortener-dark.png)

### URL Shortener · Will it hit sub-50ms p95?

Click **Try URL Shortener** from the clean whiteboard (or load it from **Challenge Presets** in the left palette). Click **Simulate** to propagate 21k peak RPS (2× peak multiplier) through the Load Balancer, Shortener API, Redis cache, and sharded NoSQL links store. Every component displays utilization, incoming RPS, and estimated latency directly on the canvas.

### Social Media Feed · Catch bottlenecks before scaling

Load **Social Media Feed** (`50k` read RPS, `5k` write RPS, `40 TB` storage, async fan-out queue, and CDN policy). Click **Simulate** to inspect warnings when a compute tier crosses 75% utilization, then select the node to raise replicas or tune latency and re-run.

![Social Media Feed in light mode showing a utilization warning on Feed Service with storage, latency, and availability checks](docs/screenshots/social-feed-light.png)

<details>
<summary>Explore selected components and challenge presets</summary>

| Category | Components |
| --- | --- |
| Traffic & Edge | Client / Users, DNS, CDN Edge |
| Compute & Routing | Load Balancer, API Gateway, Rate Limiter, App Service |
| Databases & Caching | Redis Cache, SQL Database, NoSQL Database |
| Queues & Workers | Message Queue, Async Worker |
| Storage & Search | Object Storage, Search Index |

| Preset | Difficulty | Scale & Constraints |
| --- | --- | --- |
| URL Shortener | Starter | 10k read / 500 write RPS, 5 TB, ≤ 50ms p95, 99.95% SLA |
| Social Media Feed | Intermediate | 50k read / 5k write RPS, 40 TB, ≤ 120ms p95, CDN + async queue required |
| Realtime Chat App | Advanced | 30k read / 15k write RPS, 15 TB, ≤ 80ms p95, 99.95% SLA, async queue required |

</details>

## Run a simulation

1. Start from a clean empty whiteboard or load a preset (either with starter nodes or blank).
2. Add components from the left **Components** palette. Double-click any node label or canvas note to edit directly in place.
3. Switch to **Connect** (`C`) or select a node and click **Connect** to wire traffic flows.
4. Open the **Reqs** tab to set read/write RPS, payload size, total data size (GB), p95 latency budget, availability SLA, peak multiplier, and required CDN / async queue policies.
5. Click **Simulate** to evaluate scale, storage (sharded vs. non-sharded replicas), queueing-adjusted p95 latency, availability, single points of failure, bandwidth, and estimated monthly cost.
6. Changes auto-save locally via an explicit `SaveState` machine, and diagrams can be exported or imported as JSON.

![Clean empty whiteboard starter screen with one-click challenge presets and keyboard shortcut hints](docs/screenshots/empty-whiteboard.png)

| Shortcut | Action |
| --- | --- |
| `V` | Select tool |
| `C` | Connect tool |
| `T` | Sticky note tool |
| `⌘Z` / `Ctrl+Z` | Undo |
| `⌘⇧Z` / `Ctrl+Shift+Z` | Redo |
| `Del` / `Backspace` | Delete selected node or connection |
| `Esc` | Cancel connect mode and return to Select |

## Build from source

With Node.js and pnpm (or npm) installed, run the following from the repository root.

```sh
pnpm install --frozen-lockfile
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Use `npm run dev` for web development or `npm start` to launch the Electron desktop shell. The tests cover unit, integration, and Playwright end-to-end workflows.

| Build host | Command | Output in `release/` |
| --- | --- | --- |
| macOS | `npm run pack:mac` | `Strata-0.3.1-mac-arm64.zip` |
| Windows | `npm run pack:win` | `Strata-Setup-0.3.1-x64.exe` |
| Linux | `npm run pack:linux` | `strata_0.3.1_amd64.deb` |

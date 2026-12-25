# System Design Simulator Engineering & Agent Guidelines (`AGENTS.md`)

System Design Simulator is a local-first interactive whiteboard and simulation studio where engineers place architecture components, wire connections, edit properties in place, and simulate whether a design passes functional and non-functional requirements (scale/RPS, data size/storage, latency, availability, and throughput).

## 1. Explicit Typing (Mandatory)
- **Every** function, method, parameter, return type, variable (where not trivially inferred from an explicit constructor/literal, and always for module exports, state, configs, and callbacks), and configuration object **must be explicitly typed**.
- TypeScript compiler flags must keep `strict: true`, `noImplicitAny: true`, `strictNullChecks: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, and `noImplicitReturns: true`.
- `any` is forbidden. Use `unknown` with explicit type guards/narrowing when handling untyped external data (e.g., `localStorage` payloads, imported JSON files, URL state).
- All persistence and simulation contracts between the storage layer, pure engines, and UI must share strictly typed interfaces in `src/shared/`.

## 2. Proper Error Handling
- Never swallow errors silently (`catch {}` is forbidden).
- Domain, storage, and simulation engine functions must return explicit `Result<T, AppError>` values (`{ ok: true; value: T } | { ok: false; error: AppError }`) rather than throwing untyped exceptions.
- `AppError` must carry a typed `code: AppErrorCode`, human-readable `message: string`, and optional `cause?: unknown`.
- React UI must wrap major workspace views in typed Error Boundaries and surface actionable error banners/toasts to the user.

## 3. Explicit State Machines (No Implicit State)
- Multi-step workflows, async operations, and UI modes **must** use explicit discriminated-union state types and pure transition functions (`transition(state, event): Result<NextState, InvalidTransitionError>`).
- Never represent state with loose combinations of boolean flags (e.g., `isSimulating && hasError && isDirty`).
- Required explicit state machines:
  - `SaveState`: `'idle' | 'dirty' | 'saving' | 'saved' | 'error'`
  - `SimulationState`: `'idle' | 'validating' | 'running' | 'completed' | 'failed'`
  - `CanvasToolMode`: `'select' | 'connect' | 'pan' | 'text'`
  - `WorkspaceTab`: `'whiteboard' | 'requirements' | 'report'`

## 4. Auto-Save Architecture
- Users must never need to press `Cmd+S` / `Ctrl+S` to persist work.
- All editable diagrams and custom requirements use a debounced auto-save controller driven by the explicit `SaveState` machine (`idle -> dirty -> saving -> saved | error`).
- Writes must validate payloads and persist safely to `localStorage` via a typed storage adapter, with JSON export/import for backups and sharing.

## 5. Clean, Manageable Codebase
- Organize code by domain and layer:
  - `src/shared/`: Pure, environment-agnostic types, `Result`, `AppError`, state machines, component catalog definitions, and preset challenge schemas.
  - `src/engines/`: Pure simulation, topology validation, capacity/latency/storage calculation, and graph layout engines with zero React dependencies so they are fast and easy to unit-test.
  - `src/services/`: Typed storage/auto-save controller and JSON import/export helpers.
  - `src/components/`: Reusable UI shell, theme provider (light/dark), logo, error boundary, and status indicators.
  - `src/modules/`: Feature workspaces (`whiteboard`, `inspector`, `requirements`, `simulation`, `palette`).
- Keep files focused and single-purpose. Extract shared logic instead of duplicating code.

## 6. Testing Standards (Unit, Integration & E2E — No Fake Tests)
- Every new feature, engine function, state machine, UI workflow, or bug fix must include real automated tests covering **all three layers** upon changes:
  1. **Unit tests** (`tests/*.test.ts`): Pure simulation engine, latency/RPS/storage/availability calculators, graph validators, state machines, and storage serialization round-trips.
  2. **Integration tests** (`tests/integration.*.test.tsx`): Multi-component UI + state-machine + auto-save workflows rendered with React Testing Library (node placement, wiring, in-place editing, running simulations, sidebar toggling, theme toggle, undo/redo).
  3. **End-to-End (E2E) tests** (`tests/e2e/*.e2e.mjs` / `npm run test:e2e`): Real browser launch via Playwright against the built bundle verifying whiteboard interactions, running a simulation against requirements, pass/fail diagnostics, persistence across reloads, theme switching, and mobile viewport layout.
- **Zero fake tests & never force tests to pass**: Never mock away the core logic under test, never assert `expect(true).toBe(true)`, and never relax assertions, weaken expected values, stub real code paths, or skip tests to make a failing suite pass. If a test fails because the implementation is wrong, **fix the code — never bend or force the test to pass broken code**.
- Before concluding any task, run `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e`.

## 7. In-Place Editing & Clean Defaults (UX Rules)
- **In-place text creation & editing**: Never use a separate modal, top-bar input, or prompt to collect node labels or canvas annotations and then drop them onto the whiteboard. Users must be able to double-click directly on a node label or whiteboard canvas note and type in place immediately.
- **No pre-filled boilerplate defaults**: New whiteboards start clean and empty (zero nodes, zero edges) unless the user explicitly loads a preset challenge or starter architecture template.

## 8. Dark & Light Mode Parity (Mandatory)
- Every workspace, toolbar, canvas grid, node card, edge label, inspector, modal, dropdown, badge, and simulation report **must** be explicitly styled for **both Light Mode and Dark Mode** (using Tailwind `dark:` variants or theme-aware tokens).
- Never leave hard-coded light-only backgrounds (`bg-white`, `text-slate-900`) or dark-only surfaces without matching `dark:` counterparts (`dark:bg-slate-900`, `dark:text-slate-100`, `dark:border-slate-700`, etc.) and readable contrast in both themes.

## 9. UX-First Design & Clarity (Mandatory)
- **Progressive disclosure (Zero Clutter)**: Keep the whiteboard primary and uncluttered. Show node-specific configuration controls inside the inspector only when a node or edge is selected, and group toolbar actions logically with visual dividers.
- **Closable sidebars**: Give every palette, inspector, and requirements panel a visible, keyboard- and touch-accessible close button inside the panel and a discoverable way to reopen it outside the panel. Closing must preserve the current diagram, selection, and drafts. Cover closing and reopening in regression tests.
- **No overlapping controls**: Collapsed sidebar toggles, floating toolbars, zoom controls, and badges must sit in dedicated layout slots or safe margins so they never cover nodes, titles, inputs, or buttons.
- **Clear empty states & discoverability**: Empty whiteboards must remain clean (no fake boilerplate nodes), while offering clear, concise micro-copy, optional 1-click starter/challenge buttons (e.g., URL Shortener, Social Feed, Chat App), and visible keyboard shortcut hints (`⌘Z`, `⌘⇧Z`, `V`, `C`, `T`, `Space`, `Del`).
- **Predictable navigation & undo**: `Cmd+Z` / `Cmd+Shift+Z` (and `Ctrl+Z` / `Ctrl+Shift+Z`) must work consistently across canvas edits (add/move/delete/connect/edit nodes and edges), with smooth zoom/pan navigation.

## 10. iPhone & iPad (Mobile & Tablet) Parity (Mandatory)
- **Always build and port for iPhone and iPad too**: Every new feature, UI change, workspace, or layout update must be designed and tested to work cleanly on iPhone (`< 768px`), iPad (`768px–1024px`), and desktop — never desktop-only.
- **Mobile-first ergonomics**:
  - Use compact, horizontally scrollable toolbars on small screens (`flex-nowrap overflow-x-auto md:flex-wrap`) instead of tall multi-row wrapped button walls.
  - Render palette/inspector/requirements sidebars as slide-over drawers on `< 768px` (`absolute inset-y-0 ... z-30 md:static`) and default them collapsed on phones so the whiteboard keeps full width.
  - Respect safe-area insets (`env(safe-area-inset-top)`, `env(safe-area-inset-bottom)`) and never rely solely on `:hover` to reveal essential touch actions (keep connect/delete/edit actions accessible on touch).

## Bug Audits

When asked to audit this app, find and fix reproducible bugs. Add regression tests for the affected workflows and run the verification checks required above. Report what was fixed and any findings that remain unverified.

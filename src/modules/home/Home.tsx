import { useState, useRef, type ReactElement, type ChangeEvent } from 'react';
import {
  Link2, Newspaper, MessagesSquare, Files, FolderOpen, Layers3, type LucideIcon,
  LayoutGrid,
  List,
  Pin,
  Trash2,
  RotateCcw,
  Plus,
  Upload,
  Search,
  Moon,
  Sun,
  Copy,
  Network,
} from 'lucide-react';
import { createEmptyDiagram, CHALLENGE_PRESETS } from '../../shared/presets';
import { createDesign, writeDesign, readLibrary, type Design } from '../../services/library';
import { parseDiagramJson } from '../../services/storage';
import type { DiagramState, ThemeMode } from '../../shared/types';
import './home.css';
export const templateIcons: Readonly<Record<string, LucideIcon>> = {
  'url-shortener': Link2,
  'social-feed': Newspaper,
  'realtime-chat': MessagesSquare,
  'airbnb-documents': Files,
};
function Preview({ d }: { d: DiagramState }): ReactElement {
  const nodes = new Map(d.nodes.map((n) => [n.id, n]));
  const pts = [...d.nodes, ...d.notes];
  if (!pts.length)
    return (
      <div className="mini">
        <Network size={36} />
      </div>
    );
  const xs = pts.map((p) => p.x),
    ys = pts.map((p) => p.y);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return (
    <div className="mini">
      <svg
        aria-hidden="true"
        viewBox={[x - 30, y - 30, Math.max(...xs) - x + 220, Math.max(...ys) - y + 130].join(' ')}
      >
        {d.edges.map((e) => {
          const a = nodes.get(e.sourceId),
            b = nodes.get(e.targetId);
          return a && b ? (
            <path
              key={e.id}
              d={`M${a.x + 80},${a.y + 35} L${b.x + 80},${b.y + 35}`}
              stroke="currentColor"
              strokeWidth="5"
            />
          ) : null;
        })}
        {pts.map((p) => (
          <g key={p.id} transform={`translate(${p.x},${p.y})`}>
            <rect
              width="160"
              height="70"
              rx="12"
              fill={
                'label' in p
                  ? p.kind.includes('database')
                    ? '#0f766e'
                    : p.kind === 'client'
                      ? '#475569'
                      : '#4f46e5'
                  : '#a16207'
              }
            />
            <text x="80" y="41" textAnchor="middle" fill="white" fontSize="16">
              {('label' in p ? p.label : p.text).slice(0, 16)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
interface Props {
  open: (file: Design) => void;
  theme: ThemeMode;
  toggle: () => void;
}
export function Home({ open, theme, toggle }: Props): ReactElement {
  const [data, refresh] = useState(readLibrary);
  const [query, search] = useState<string>('');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [scope, filter] = useState<'My designs' | 'Pinned' | 'Trash'>('My designs');
  const [error, warn] = useState<string>('');
  const input = useRef<HTMLInputElement>(null);
  function change(file: Design): void {
    const result = writeDesign(file);
    if (!result.ok) {
      warn(result.error.message);
      return;
    }
    warn('');
    refresh(readLibrary());
  }
  function create(d: DiagramState): void {
    const result = createDesign(d);
    if (result.ok) open(result.value);
    else warn(result.error.message);
  }
  async function importFile(e: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const r = parseDiagramJson(await file.text());
      if (!r.ok) warn(r.error.message);
      else create(r.value);
    } catch (cause: unknown) {
      warn('Cannot read this file. ' + String(cause));
    }
  }
  const files = (data.ok ? data.value.files : [])
    .filter(
      (f) =>
        f.trashed === (scope === 'Trash') &&
        (scope !== 'Pinned' || f.pinned) &&
        [f.diagram.title || 'Untitled design', ...f.diagram.nodes.map((n) => n.label)]
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase().trim()),
    )
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated);
  return (
    <main className="library">
      <div className="wrap">
        <header>
          <strong>
            <span><Layers3 aria-hidden="true" /></span> Strata
          </strong>
          <button
            onClick={toggle}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun /> : <Moon />}
          </button>
        </header>
        <section>
          <h1>Design library</h1>
          <div className="actions">
            <input hidden ref={input} type="file" accept=".json" onChange={importFile} />
            <button onClick={() => input.current?.click()}>
              <Upload /> Import JSON
            </button>
            <button className="primary" onClick={() => create(createEmptyDiagram())}>
              <Plus /> New design
            </button>
          </div>
        </section>
        <div className="starters">
          {CHALLENGE_PRESETS.map((p) => {
            const Icon: LucideIcon = templateIcons[p.id] ?? Network;
            return (
            <button
              key={p.id}
              onClick={() =>
                create({
                  ...createEmptyDiagram(),
                  activeChallengeId: p.id,
                  title: p.title,
                  requirements: p.requirements,
                  nodes: p.starterNodes,
                  edges: p.starterEdges,
                })
              }
            >
              <Icon aria-hidden="true" />
              <div>
                {p.title}
                <small>{p.difficulty} template</small>
              </div>
            </button>
          );})}
        </div>
        <section>
          <div className="actions">
            {(['My designs', 'Pinned', 'Trash'] as const).map((v) => (
              <button key={v} aria-pressed={scope === v} onClick={() => filter(v)}>
                {v === 'My designs' ? <FolderOpen /> : v === 'Pinned' ? <Pin /> : <Trash2 />}
                {v}
              </button>
            ))}
          </div>
          <div className="actions">
            <label>
              <Search />
              <input
                type="search"
                placeholder="Search designs"
                aria-label="Search designs"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <button
              aria-label="Grid view"
              aria-pressed={view === 'grid'}
              onClick={() => setView('grid')}
            >
              <LayoutGrid />
            </button>
            <button
              aria-label="List view"
              aria-pressed={view === 'list'}
              onClick={() => setView('list')}
            >
              <List />
            </button>
          </div>
        </section>
        {!data.ok ? (
          <p role="alert">{data.error.message}</p>
        ) : data.value.invalid > 0 ? (
          <p role="alert">{data.value.invalid} unreadable designs were left untouched.</p>
        ) : null}
        {error && <p role="alert">{error}</p>}
        {!files.length ? (
          <p>
            {query
              ? 'No matching designs.'
              : scope === 'My designs'
                ? 'Create a design or pick a template. Your work saves on this device.'
                : scope === 'Trash'
                  ? 'Trash is empty.'
                  : 'Pin a design to keep it here.'}
          </p>
        ) : null}
        <div className={view}>
          {files.map((f) => {
            const name = f.diagram.title?.trim() || 'Untitled design';
            return (
              <article key={f.id}>
                <button
                  className="open"
                  aria-label={(f.trashed ? 'Restore ' : 'Open ') + name}
                  onClick={() => (f.trashed ? change({ ...f, trashed: false }) : open(f))}
                >
                  <Preview d={f.diagram} />
                  <div className="info">
                    <b>{name}</b>
                    <small>
                      {f.diagram.nodes.length} components ·{' '}
                      {f.updated
                        ? new Date(f.updated).toLocaleString(undefined, {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })
                        : 'Previous workspace'}
                    </small>
                  </div>
                </button>
                <div className="actions">
                  {f.trashed ? (
                    <button onClick={() => change({ ...f, trashed: false })}>
                      <RotateCcw /> Restore
                    </button>
                  ) : (
                    <>
                      <button
                        aria-label={(f.pinned ? 'Unpin ' : 'Pin ') + name}
                        title="Pin"
                        aria-pressed={f.pinned}
                        onClick={() => change({ ...f, pinned: !f.pinned })}
                      >
                        <Pin />
                      </button>
                      <button
                        title="Duplicate"
                        aria-label={'Duplicate ' + name}
                        onClick={() => create({ ...f.diagram, title: name + ' copy' })}
                      >
                        <Copy />
                      </button>
                      <button
                        title="Move to trash"
                        aria-label={'Trash ' + name}
                        onClick={() => change({ ...f, trashed: true })}
                      >
                        <Trash2 />
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </main>
  );
}

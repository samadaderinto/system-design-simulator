import { useState, type ReactElement } from 'react';
import { runSimulation } from '../../engines/simulationEngine';
import { COMPONENT_LIST, COMPONENT_SPECS } from '../../shared/catalog';
import { getToolsForKind } from '../../shared/architectureProfiles';
import type { DiagramState } from '../../shared/types';
import { versions, persist } from '../../services/versions';
import type { Version } from '../../shared/lab';
const metrics = [
  ['estimatedMonthlyCostUsd', 'Monthly cost ($)'],
  ['estimatedP95LatencyMs', 'p95 (ms)'],
  ['estimatedAvailabilityPct', 'Availability (%)'],
  ['peakTotalRps', 'Peak requests/s'],
  ['totalStorageCapacityGb', 'Storage (GB)'],
  ['scorePct', 'Score (%)'],
] as const;
export function History({
  d,
  restore,
}: {
  d: DiagramState;
  restore: (d: DiagramState) => void;
}): ReactElement {
  const [list, set] = useState(versions);
  const [index, select] = useState<number>(0);
  const [name, edit] = useState<string>('');
  const [error, warn] = useState<string>('');
  if (!list.ok) return <p role="alert">{list.error.message}</p>;
  const entries = list.value;
  const old = entries[index]?.diagram;
  const before = old ? runSimulation(old) : null;
  const now = runSimulation(d);
  function save(next: Version[]): void {
    const r = persist(next);
    if (!r.ok) {
      warn(r.error.message);
      return;
    }
    set(r);
    select(0);
    edit('');
    warn('');
  }
  return (
    <>
      <div className="tools">
        <input
          placeholder="Version name"
          aria-label="Version name"
          value={name}
          onChange={(e) => edit(e.target.value)}
        />
        <button
          className="primary"
          disabled={!name.trim()}
          onClick={() => save([{ name: name.trim(), diagram: d, saved: Date.now() }, ...entries])}
        >
          Save snapshot
        </button>
      </div>
      <p>
        Snapshots stay on this device. Save a baseline, edit your board, then return here to
        compare.
      </p>
      {error && <p role="alert">{error}</p>}
      {old && (
        <>
          <div className="tools">
            <select
              aria-label="Saved version"
              value={index}
              onChange={(e) => select(+e.target.value)}
            >
              {entries.map((v, i) => (
                <option key={i} value={i}>
                  {v.name} · {new Date(v.saved).toLocaleString()}
                </option>
              ))}
            </select>
            <button onClick={() => restore(old)}>Restore to board</button>
            <button
              onClick={() => {
                if (window.confirm('Delete this saved snapshot?'))
                  save(entries.filter((_, i) => i !== index));
              }}
            >
              Delete snapshot
            </button>
          </div>
          <article>
            <h3>Before / after</h3>
            <table>
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Saved</th>
                  <th>Current</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Components</td>
                  <td>{old.nodes.length}</td>
                  <td>{d.nodes.length}</td>
                </tr>
                <tr>
                  <td>Connections</td>
                  <td>{old.edges.length}</td>
                  <td>{d.edges.length}</td>
                </tr>
                {metrics.map(([k, label]) => (
                  <tr key={k}>
                    <td>{label}</td>
                    <td>{before?.ok ? before.value[k] : '—'}</td>
                    <td>{now.ok ? now.value[k] : '—'}</td>
                  </tr>
                ))}
                <tr>
                  <td>Highest load (%)</td>
                  {[before, now].map((r, i) => (
                    <td key={i}>
                      {r?.ok
                        ? Math.round(Math.max(...r.value.nodeMetrics.map((m) => m.utilizationPct)))
                        : '—'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
            {JSON.stringify(old.requirements) !== JSON.stringify(d.requirements) && (
              <p>Workload or requirements differ. Each column uses its own targets.</p>
            )}
          </article>
          <h3>Changes</h3>
          {(['nodes', 'edges', 'notes', 'clusters', 'schemas', 'apiEndpoints'] as const).map(
            (k) => {
              const left = new Map((old[k] ?? []).map((n) => [n.id, n] as const));
              const right = new Map((d[k] ?? []).map((n) => [n.id, n] as const));
              return Array.from(new Set([...left.keys(), ...right.keys()])).map((id) => {
                const a = left.get(id),
                  b = right.get(id);
                if (JSON.stringify(a) === JSON.stringify(b)) return null;
                return (
                  <details key={id}>
                    <summary>
                      {!a ? 'Added' : !b ? 'Removed' : 'Changed'} · {k} · {id}
                    </summary>
                    <div className="tiles">
                      <pre>{JSON.stringify(a, null, 2)}</pre>
                      <pre>{JSON.stringify(b, null, 2)}</pre>
                    </div>
                  </details>
                );
              });
            },
          )}
        </>
      )}
    </>
  );
}
export function Explain({
  d,
  selected,
}: {
  d: DiagramState;
  selected: string | null;
}): ReactElement {
  const [id, pick] = useState<string>(selected ?? d.nodes[0]?.id ?? '');
  const n = d.nodes.find((x) => x.id === id);
  if (!n) return <p>Select a component on the whiteboard, then open Explain.</p>;
  const spec = COMPONENT_SPECS[n.kind];
  const r = runSimulation(d);
  const m = r.ok ? r.value.nodeMetrics.find((x) => x.nodeId === id) : undefined;
  const neighbours = d.edges.filter((e) => e.sourceId === id || e.targetId === id);
  const removed = runSimulation({
    ...d,
    nodes: d.nodes.filter((x) => x.id !== id),
    edges: d.edges.filter((e) => !neighbours.includes(e)),
  });
  return (
    <>
      <select aria-label="Explain component" value={id} onChange={(e) => pick(e.target.value)}>
        {d.nodes.map((x) => (
          <option key={x.id} value={x.id}>
            {x.label}
          </option>
        ))}
      </select>
      <article>
        <h3>{spec.displayName}</h3>
        {spec.description}
        <p>{n.config.tradeOffNote}</p>
      </article>
      <div className="tiles">
        <article>
          <b>Without this component</b>
          <p>
            {neighbours.length} connections disappear.{' '}
            {removed.ok
              ? 'Remaining design scores ' + removed.value.scorePct + '%. ' + removed.value.summary
              : removed.error.message}
          </p>
        </article>
        <article>
          <b>Capacity</b>
          <p>
            {m
              ? Math.round(m.incomingRps) +
                ' of ' +
                m.capacityRps +
                ' rps · ' +
                (m.bottleneckReason ?? 'No current bottleneck')
              : 'Run with valid traffic for estimates.'}
          </p>
          One more replica adds ${n.config.costPerReplicaUsd}/month before discounts.
        </article>
      </div>
      <h3>Alternatives</h3>
      {getToolsForKind(n.kind)
        .filter((t) => t.id !== n.config.toolId)
        .map((t) => (
          <article key={t.id}>
            <b>{t.name}</b> · ${t.costPerReplicaUsd}/month per replica<p>{t.note}</p>
          </article>
        ))}
      <p>
        Related components ·{' '}
        {COMPONENT_LIST.filter((t) => t.kind !== n.kind && t.category === spec.category)
          .map((t) => t.displayName)
          .join(', ') || 'No direct peers'}
      </p>
    </>
  );
}
const levels = [
  '100 active users',
  '10,000 active users',
  'Viral traffic · 5×',
  'Lose a database replica',
  'Two regions',
  'Cut monthly cost by 40%',
];
export function Challenges({ d }: { d: DiagramState }): ReactElement {
  const [progress, set] = useState(versions);
  if (!progress.ok) return <p role="alert">{progress.error.message}</p>;
  const entries = progress.value;
  const cleared = levels.findIndex((_, i) => !entries.some((e) => e.level === i + 1));
  const budget = entries.find((v) => v.level === 5);
  const baseline = budget && runSimulation(budget.diagram);
  const current = runSimulation(d);
  const cap = baseline?.ok ? baseline.value.estimatedMonthlyCostUsd * 0.6 : 0;
  return (
    <>
      <p>
        Build on your board, then verify each level. Passing saves a named checkpoint in Versions.
        Progress is shared locally. Workload assumes one request per active user per second, 90%
        reads.
      </p>
      {levels.map((v, i) => {
        const load = i === 0 ? 100 : 10000;
        const db = d.nodes.find((n) => n.kind.startsWith('database'));
        const r = runSimulation({
          ...d,
          requirements: {
            ...d.requirements,
            targetReadRps: load * 0.9,
            targetWriteRps: load * 0.1,
            peakMultiplier: i >= 2 ? 5 : 1,
          },
          nodes: d.nodes.map((n) =>
            i === 3 && n === db
              ? { ...n, config: { ...n.config, replicas: Math.max(1, n.config.replicas - 1) } }
              : n,
          ),
        });
        const regions =
          d.clusters?.filter(
            (c) =>
              c.kind === 'region' &&
              d.nodes.some(
                (n) =>
                  n.kind !== 'client' &&
                  n.x >= c.x &&
                  n.x < c.x + c.width &&
                  n.y >= c.y &&
                  n.y < c.y + c.height,
              ),
          ).length ?? 0;
        const reason = !r.ok
          ? r.error.message
          : !d.nodes.some((n) => n.kind === 'client' && d.edges.some((e) => e.sourceId === n.id))
            ? 'Connect a client to your design.'
            : i >= 3 && (!db || db.config.replicas < 2 || !db.config.replicated)
              ? 'Provide a replicated database with at least two copies.'
              : i >= 4 && regions < 2
                ? 'Place infrastructure in two region zones.'
                : i === 5 && (!current.ok || current.value.estimatedMonthlyCostUsd > cap)
                  ? 'Reduce monthly cost to $' + cap.toFixed(2) + ' or less.'
                  : r.value.checks
                      .filter((c) => c.status === 'fail')
                      .map((c) => c.title)
                      .join(' · ');
        const title = 'Level ' + (i + 1) + ' · ' + v;
        return (
          <article key={v}>
            <b>{title}</b>
            {cleared === i ? (
              <>
                <p>{reason || 'All required checks passed.'}</p>
                <button
                  disabled={!!reason}
                  onClick={() =>
                    set(
                      persist([
                        { name: title, level: i + 1, diagram: d, saved: Date.now() },
                        ...entries,
                      ]),
                    )
                  }
                >
                  Complete level
                </button>
              </>
            ) : (
              <small>{cleared < 0 || i < cleared ? 'Completed' : 'Locked'}</small>
            )}
          </article>
        );
      })}
    </>
  );
}

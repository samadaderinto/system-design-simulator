import { it, expect } from 'vitest';
import { advance, replay, trace } from '../src/engines/lab';
import { CHALLENGE_PRESETS, createEmptyDiagram } from '../src/shared/presets';
import type { DiagramState } from '../src/shared/types';
import { versions, persist } from '../src/services/versions';
const p = CHALLENGE_PRESETS[0]!;
const d: DiagramState = {
  ...createEmptyDiagram(),
  nodes: p.starterNodes,
  edges: p.starterEdges,
  requirements: p.requirements,
  activeChallengeId: p.id,
};
it('fills only successful reads and invalidates on writes', () => {
  const a = trace(d, 'GET', '/a', [], 'n-client');
  if (!a.ok) throw Error(a.error.message);
  expect(a.value.hops.map((h) => h.action)).toContain('MISS');
  const b = trace(d, 'GET', '/a', a.value.cache, 'n-client');
  if (!b.ok) throw Error(b.error.message);
  expect(b.value.elapsed).toBeLessThan(a.value.elapsed);
  expect(b.value.hops.map((h) => h.action)).not.toContain('Lookup');
  const c = trace(d, 'POST', '/a', b.value.cache, 'n-client');
  expect(c.ok && c.value.cache).toEqual([]);
  const fail = trace({ ...d, killedNodeIds: ['n-db'] }, 'GET', '/b', [], 'n-client');
  expect(fail.ok && fail.value.status).toBe(503);
  expect(fail.ok && fail.value.cache).toEqual([]);
});
it('stops at the final tick and restarts at zero', () => {
  expect(advance({ kind: 'playing', index: 39 }, 'next', 40)).toEqual({
    ok: true,
    value: { kind: 'paused', index: 40 },
  });
  expect(advance({ kind: 'paused', index: 40 }, 'toggle', 40)).toEqual({
    ok: true,
    value: { kind: 'playing', index: 0 },
  });
});
it('models retries, cascade, recovery and stampede without editing the source', () => {
  const original = JSON.stringify(d);
  for (const incident of [
    'Retry storm',
    'Cascading outage',
    'Cache stampede',
    'Flash crowd',
  ] as const) {
    const res = replay(d, incident, true);
    if (!res.ok) throw Error(res.error.message);
    const f = res.value;
    expect(f).toHaveLength(41);
    expect(f[22]?.phase).toBe('Recovery');
    expect(f[22]?.report.peakTotalRps).toBe(21000);
    if (incident === 'Retry storm') expect(f[7]!.report.peakTotalRps).toBeGreaterThan(21000);
    if (incident === 'Cascading outage') expect(f[12]!.changes.length).toBeGreaterThan(1);
    if (incident === 'Flash crowd') expect(f[6]!.report.peakTotalRps).toBe(105000);
    if (incident === 'Cache stampede')
      expect(
        f[6]!.report.nodeMetrics.find((m) => m.nodeId === 'n-cache')!.incomingRps,
      ).toBeGreaterThan(0);
  }
  expect(JSON.stringify(d)).toBe(original);
});
it('scales a constrained service and respects disabled scaling', () => {
  const small = {
    ...d,
    nodes: d.nodes.map((n) =>
      n.kind === 'service'
        ? { ...n, config: { ...n.config, replicas: 1, rpsPerReplica: 30000 } }
        : n,
    ),
  };
  for (const on of [true, false]) {
    const r = replay(small, 'Flash crowd', on);
    if (!r.ok) throw Error(r.error.message);
    expect(r.value[10]!.replicas > r.value[0]!.replicas).toBe(on);
  }
});
it('persists named diagrams and reports bad data', () => {
  const saved = [{ diagram: d, saved: 1, name: 'A' }];
  expect(persist(saved).ok).toBe(true);
  expect(versions()).toEqual({ ok: true, value: saved });
  window.localStorage.setItem('strata:versions:1', '[');
  expect(versions().ok).toBe(false);
  window.localStorage.clear();
});

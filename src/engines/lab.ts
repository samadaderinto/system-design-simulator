import { runSimulation } from './simulationEngine';
import { COMPONENT_SPECS } from '../shared/catalog';
import type {
  ArchitectureNode,
  DiagramState,
  SimulationReport,
  NodeSimulationMetric,
} from '../shared/types';
import type { Clock, Tick, Hop, Journey, Frame, Incident } from '../shared/lab';
import { ok, err, makeError, type Result } from '../shared/result';

export function advance(clock: Clock, event: Tick, last: number): Result<Clock> {
  if (last < 0) return err(makeError('INVALID_TRANSITION', 'Run a simulation first.'));
  if (event === 'toggle')
    return ok({
      kind: clock.kind === 'playing' ? 'paused' : 'playing',
      index: clock.index === last ? 0 : clock.index,
    });
  const index: number = Math.max(0, Math.min(last, event === 'next' ? clock.index + 1 : event));
  return ok({ kind: event === 'next' && index < last ? clock.kind : 'paused', index });
}

function offline(d: DiagramState, n: ArchitectureNode): boolean {
  return (
    !!d.killedNodeIds?.includes(n.id) ||
    !!d.clusters?.some(
      (c) =>
        d.killedClusterIds?.includes(c.id) &&
        n.x >= c.x &&
        n.y >= c.y &&
        n.x < c.x + c.width &&
        n.y < c.y + c.height,
    )
  );
}
export function trace(
  d: DiagramState,
  method: 'GET' | 'POST',
  key: string,
  warm: readonly string[],
  start: string,
): Result<Journey> {
  const first: ArchitectureNode | undefined = d.nodes.find((n) => n.id === start);
  if (!first || !key.trim())
    return err(
      makeError('VALIDATION_ERROR', 'Select a starting component and enter a request path.'),
    );
  const hops: Hop[] = [];
  const seen: Set<string> = new Set();
  const missed: ArchitectureNode[] = [];
  let status = 200;
  function visit(node: ArchitectureNode, via: string): boolean {
    if (seen.has(node.id)) return false;
    seen.add(node.id);
    const spec = COMPONENT_SPECS[node.kind];
    const cacheable = spec.canCache && node.kind !== 'dns';
    const id: string = JSON.stringify([node.id, key]);
    const hit: boolean =
      method === 'GET' && cacheable && node.config.cacheHitRate > 0 && warm.includes(id);
    const failed: boolean = offline(d, node);
    const action: string = failed
      ? 'Unavailable'
      : cacheable
        ? method === 'POST'
          ? 'Invalidate'
          : hit
            ? 'HIT'
            : 'MISS'
        : node.kind.startsWith('database')
          ? method === 'GET'
            ? 'Lookup'
            : 'Insert'
          : spec.isAsync
            ? 'Enqueue'
            : spec.shortName;
    hops.push({
      node: node.label,
      action,
      ms: node.config.latencyMs,
      detail: [
        via,
        method + ' ' + key,
        d.requirements.avgPayloadKb + ' KB',
        node.kind.startsWith('database')
          ? (method === 'GET' ? 'Read key ' : 'Write key ') + key
          : '',
      ]
        .filter(Boolean)
        .join(' · '),
    });
    if (failed) {
      status = 503;
      return true;
    }
    if (hit) return true;
    if (cacheable && node.config.cacheHitRate > 0) missed.push(node);
    const edges = d.edges.filter((e) => e.sourceId === node.id);
    const priority = (id: string): number =>
      COMPONENT_SPECS[d.nodes.find((n) => n.id === id)?.kind ?? 'client'].canCache ? 0 : 1;
    for (const edge of edges.sort((a, b) => priority(a.targetId) - priority(b.targetId))) {
      const child = d.nodes.find((n) => n.id === edge.targetId);
      if (
        child &&
        visit(child, [edge.protocol, edge.label, edge.payloadSchema].filter(Boolean).join(' · '))
      )
        return true;
    }
    return !cacheable && !edges.length && node.kind !== 'client';
  }
  if (!visit(first, 'Request')) status = 502;
  const cache: string[] = warm.filter(
    (k) =>
      method === 'GET' || status !== 200 || !d.nodes.some((n) => k === JSON.stringify([n.id, key])),
  );
  if (status === 200 && method === 'GET')
    for (const n of missed.reverse()) {
      cache.push(JSON.stringify([n.id, key]));
      hops.push({
        node: n.label,
        action: 'Fill',
        ms: n.config.latencyMs,
        detail: 'Store ' + key + ' for the next read',
      });
    }
  if (status === 200)
    status = method === 'POST' ? 201 : d.activeChallengeId === 'url-shortener' ? 302 : 200;
  hops.push({
    node: first.label,
    action: 'HTTP ' + status,
    ms: 0,
    detail: status >= 500 ? 'Check connectivity and failed nodes.' : 'Response delivered',
  });
  return ok({
    hops,
    cache: cache.slice(-500),
    status,
    elapsed: hops.reduce((a, h) => a + h.ms, 0),
  });
}

export function replay(d: DiagramState, incident: Incident, auto: boolean): Result<Frame[]> {
  const frames: Frame[] = [];
  let queue = 0,
    retries = 0;
  let nodes = d.nodes.slice();
  const base = d.requirements;
  const target = nodes.find((n) => n.kind === 'service') ?? nodes.find((n) => n.kind !== 'client');
  if (incident === 'Cache stampede' && !nodes.some((n) => COMPONENT_SPECS[n.kind].canCache))
    return err(makeError('VALIDATION_ERROR', 'Add a cache or CDN to model a stampede.'));
  for (let second = 0; second <= 40; second++) {
    const active = second >= 6 && second < 22;
    const changes: string[] = [];
    const killed: string[] = nodes.filter((n) => offline(d, n)).map((n) => n.id);
    if (active && target && (incident === 'Cascading outage' || incident === 'Retry storm')) {
      if (incident === 'Cascading outage' || second < 11) killed.push(target.id);
      if (incident === 'Cascading outage' && second >= 12)
        for (const edge of d.edges) if (edge.targetId === target.id) killed.push(edge.sourceId);
    }
    const factor: number = active && incident === 'Flash crowd' ? 5 : 1;
    const result = runSimulation({
      ...d,
      killedNodeIds: killed,
      nodes: nodes.map((n) =>
        active && incident === 'Cache stampede' && COMPONENT_SPECS[n.kind].canCache
          ? { ...n, config: { ...n.config, cacheHitRate: 0 } }
          : n,
      ),
      requirements: {
        ...base,
        targetReadRps: base.targetReadRps * factor + (active ? retries / base.peakMultiplier : 0),
        targetWriteRps: base.targetWriteRps * factor,
      },
    });
    if (!result.ok) return result;
    const report: SimulationReport = result.value;
    const metrics = report.nodeMetrics;
    const peak: number = Math.max(0, ...metrics.map((m) => m.utilizationPct));
    const errors: number = Math.min(
      100,
      Math.max(
        report.errorRatePct ?? 0,
        peak > 100 ? 100 - 10000 / peak : 0,
        metrics.some((m) => killed.includes(m.nodeId) && m.incomingRps > 0) ? 100 : 0,
      ),
    );
    retries =
      active && incident === 'Retry storm'
        ? Math.round(((report.peakTotalRps * errors) / 100) * 0.8)
        : 0;
    const consumers = metrics.filter((m) => m.kind === 'worker');
    const producers = metrics.filter((m) => m.kind === 'message_queue');
    const arrivals = producers.reduce((a, m) => a + m.incomingRps, 0);
    const capacity = consumers.reduce(
      (a, m) => a + (killed.includes(m.nodeId) ? 0 : m.capacityRps),
      0,
    );
    queue = Math.max(0, queue + arrivals - capacity);
    const counts: Record<string, number> = Object.fromEntries(
      nodes.map((n) => [n.id, n.config.replicas]),
    );
    const replicas = nodes.reduce((a, n) => a + n.config.replicas, 0);
    if (auto && second % 3 === 2)
      nodes = nodes.map((n: ArchitectureNode): ArchitectureNode => {
        if (!['service', 'worker', 'stream_processor'].includes(n.kind) || killed.includes(n.id))
          return n;
        const m: NodeSimulationMetric | undefined = metrics.find((x) => x.nodeId === n.id);
        const floor = d.nodes.find((x) => x.id === n.id)?.config.replicas ?? 1;
        if (!m) return n;
        const count =
          m.utilizationPct > 75
            ? Math.min(floor * 10, Math.ceil((n.config.replicas * m.utilizationPct) / 70))
            : m.utilizationPct < 45
              ? Math.max(floor, n.config.replicas - 1)
              : n.config.replicas;
        if (count === n.config.replicas) return n;
        changes.push(n.label + ' ' + n.config.replicas + ' → ' + count + ' next second');
        return { ...n, config: { ...n.config, replicas: count } };
      });
    frames.push({
      second,
      phase: active ? incident : second < 6 ? 'Baseline' : 'Recovery',
      cpu: Math.min(100, peak),
      memory: Math.min(
        100,
        20 + Math.min(100, peak) * 0.55 + (queue * base.avgPayloadKb) / 10485.76,
      ),
      throughput: Math.round(report.peakTotalRps * (1 - errors / 100)),
      errors,
      queue,
      latency: report.estimatedP95LatencyMs,
      replicas,
      counts,
      report,
      changes: [
        ...nodes.filter((n) => killed.includes(n.id)).map((n) => n.label + ' offline'),
        ...changes,
      ],
    });
  }
  return ok(frames);
}

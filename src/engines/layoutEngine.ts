import { COMPONENT_SPECS } from '../shared/catalog';
import type { AutoFixSuggestion, RubricDimension } from '../shared/extendedTypes';
import type { ArchitectureNode, DiagramState, SimulationReport } from '../shared/types';

export function autoLayoutDiagram(
  diagram: DiagramState,
  direction: 'LR' | 'TB' = 'LR',
): readonly ArchitectureNode[] {
  const nodes = diagram.nodes;
  if (nodes.length === 0) {
    return nodes;
  }

  const outgoing = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  for (const node of nodes) {
    outgoing.set(node.id, []);
    inDegree.set(node.id, 0);
  }
  for (const edge of diagram.edges) {
    if (outgoing.has(edge.sourceId) && inDegree.has(edge.targetId)) {
      outgoing.get(edge.sourceId)?.push(edge.targetId);
      inDegree.set(edge.targetId, (inDegree.get(edge.targetId) ?? 0) + 1);
    }
  }

  // BFS layering
  const levelById = new Map<string, number>();
  const queue: string[] = [];
  for (const node of nodes) {
    if ((inDegree.get(node.id) ?? 0) === 0 || node.kind === 'client') {
      levelById.set(node.id, 0);
      queue.push(node.id);
    }
  }
  if (queue.length === 0 && nodes[0]) {
    levelById.set(nodes[0].id, 0);
    queue.push(nodes[0].id);
  }

  while (queue.length > 0) {
    const cur = queue.shift();
    if (!cur) break;
    const curLevel = levelById.get(cur) ?? 0;
    for (const nxt of outgoing.get(cur) ?? []) {
      const existing = levelById.get(nxt);
      if (existing === undefined || curLevel + 1 > existing) {
        if (curLevel + 1 <= nodes.length) {
          levelById.set(nxt, curLevel + 1);
          queue.push(nxt);
        }
      }
    }
  }

  const groups = new Map<number, ArchitectureNode[]>();
  for (const node of nodes) {
    const level = levelById.get(node.id) ?? 0;
    const bucket = groups.get(level) ?? [];
    bucket.push(node);
    groups.set(level, bucket);
  }

  const laidOut: ArchitectureNode[] = [];
  const gapX = direction === 'LR' ? 240 : 210;
  const gapY = direction === 'LR' ? 140 : 160;

  for (const [level, bucket] of groups.entries()) {
    bucket.forEach((node, idx) => {
      const x = direction === 'LR' ? 60 + level * gapX : 80 + idx * gapX;
      const y = direction === 'LR' ? 80 + idx * gapY : 80 + level * gapY;
      laidOut.push({ ...node, x, y });
    });
  }

  return laidOut;
}

export function generateRubricScorecard(
  diagram: DiagramState,
  report: SimulationReport,
): readonly RubricDimension[] {
  const scaleCheck = report.checks.find((c) => c.category === 'scale');
  const storageCheck = report.checks.find((c) => c.category === 'storage');
  const latencyCheck = report.checks.find((c) => c.category === 'latency');
  const availCheck = report.checks.find((c) => c.category === 'availability');

  const toScore = (status: 'pass' | 'warn' | 'fail' | undefined): number =>
    status === 'pass' ? 20 : status === 'warn' ? 13 : 6;

  const hasPatterns = diagram.nodes.some((n) => (n.config.patterns?.length ?? 0) > 0);
  const hasTools = diagram.nodes.some((n) => Boolean(n.config.toolId));
  const hasNotes = diagram.notes.length > 0;

  return [
    {
      name: 'Scalability & Throughput',
      score: toScore(scaleCheck?.status),
      maxScore: 20,
      note: scaleCheck?.detail ?? 'Run simulation to evaluate.',
    },
    {
      name: 'Data Model & Storage',
      score: toScore(storageCheck?.status),
      maxScore: 20,
      note: storageCheck?.detail ?? 'Verify storage capacity and sharding.',
    },
    {
      name: 'Latency & Performance',
      score: toScore(latencyCheck?.status),
      maxScore: 20,
      note: latencyCheck?.detail ?? 'Check critical path latency budget.',
    },
    {
      name: 'Reliability & Availability',
      score: toScore(availCheck?.status),
      maxScore: 20,
      note: availCheck?.detail ?? 'Eliminate SPOFs with multi-replica nodes.',
    },
    {
      name: 'Trade-offs & Patterns',
      score: (hasPatterns ? 8 : 3) + (hasTools ? 7 : 3) + (hasNotes ? 5 : 2),
      maxScore: 20,
      note:
        hasPatterns && hasTools
          ? 'Strong articulation of real tools and distributed patterns.'
          : 'Select concrete tools (Kafka/Postgres/Redis), patterns, or add trade-off notes.',
    },
  ];
}

export function generateAutoFixes(
  diagram: DiagramState,
  report: SimulationReport,
): readonly AutoFixSuggestion[] {
  const suggestions: AutoFixSuggestion[] = [];

  for (const metric of report.nodeMetrics) {
    if (metric.utilizationPct > 75 && metric.kind !== 'client') {
      suggestions.push({
        id: `fix-scale-${metric.nodeId}`,
        label: `Scale ${metric.label} ×2`,
        description: `Doubles replicas to bring utilization under 75%.`,
        actionType: 'scale_replicas',
        targetNodeId: metric.nodeId,
      });
    }
  }

  const storageCheck = report.checks.find((c) => c.category === 'storage');
  if (storageCheck && storageCheck.status !== 'pass') {
    const firstDb = diagram.nodes.find((n) => COMPONENT_SPECS[n.kind].canStoreData && !n.config.sharded);
    if (firstDb) {
      suggestions.push({
        id: `fix-shard-${firstDb.id}`,
        label: `Shard ${firstDb.label}`,
        description: 'Enables hash sharding across replicas to multiply usable storage.',
        actionType: 'enable_sharding',
        targetNodeId: firstDb.id,
      });
    }
  }

  if (!diagram.nodes.some((n) => n.kind === 'cache') && diagram.requirements.targetReadRps >= 5000) {
    suggestions.push({
      id: 'fix-add-cache',
      label: 'Add Redis Cache',
      description: 'Absorbs hot reads and lowers database load & p95 latency.',
      actionType: 'add_cache',
    });
  }

  if (!diagram.nodes.some((n) => n.kind === 'message_queue') && diagram.requirements.requireAsyncWrite) {
    suggestions.push({
      id: 'fix-add-queue',
      label: 'Add Kafka Queue',
      description: 'Buffers writes asynchronously to satisfy policy.',
      actionType: 'add_queue',
    });
  }

  if (!diagram.nodes.some((n) => n.kind === 'cdn') && diagram.requirements.requireCdnForRead) {
    suggestions.push({
      id: 'fix-add-cdn',
      label: 'Add CDN Edge',
      description: 'Offloads static and read-heavy traffic close to users.',
      actionType: 'add_cdn',
    });
  }

  return suggestions;
}

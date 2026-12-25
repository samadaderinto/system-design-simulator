import type {
  BackpressureStrategy,
  ReplicationMode,
} from '../shared/extendedTypes';
import type { DiagramState, SimulationReport } from '../shared/types';

export interface ReplicationTradeoffSpec {
  readonly mode: ReplicationMode;
  readonly label: string;
  readonly topology: string;
  readonly rpoLabel: string;
  readonly rtoLabel: string;
  readonly writeLatencyImpact: string;
  readonly splitBrainRisk: 'Low' | 'Medium' | 'High';
  readonly pros: string;
  readonly cons: string;
  readonly bestFor: string;
}

export const REPLICATION_TRADEOFFS: readonly ReplicationTradeoffSpec[] = [
  {
    mode: 'single_leader_async',
    label: 'Master–Slave (Async)',
    topology: '1 Primary → N Replicas',
    rpoLabel: 'Seconds (recent writes can be lost)',
    rtoLabel: '30–120 s (promote replica)',
    writeLatencyImpact: 'Lowest',
    splitBrainRisk: 'Low',
    pros: 'Fast writes, easy horizontal read scaling, simple conflict model.',
    cons: 'Replication lag causes stale reads; primary failover can lose un-replicated writes.',
    bestFor: 'Social feeds, analytics dashboards, content sites.',
  },
  {
    mode: 'single_leader_sync',
    label: 'Master–Slave (Sync)',
    topology: '1 Primary → Sync Replica',
    rpoLabel: '0 (zero data loss)',
    rtoLabel: '10–30 s (auto-promote)',
    writeLatencyImpact: 'High (waits for ack)',
    splitBrainRisk: 'Low',
    pros: 'Zero data loss on primary failure; strong durability.',
    cons: 'One slow/dead replica stalls writes; lower throughput.',
    bestFor: 'Banking ledgers, billing, financial transactions.',
  },
  {
    mode: 'semi_sync',
    label: 'Semi-Sync Replication',
    topology: '1 Primary → 1 Sync + N Async',
    rpoLabel: '0 (at least 1 replica has write)',
    rtoLabel: '15–45 s',
    writeLatencyImpact: 'Moderate',
    splitBrainRisk: 'Low',
    pros: 'Balances durability with read scalability (falls back if follower lags).',
    cons: 'Slightly slower than pure async; more failover configuration.',
    bestFor: 'E-commerce orders, user accounts, SaaS core DBs.',
  },
  {
    mode: 'multi_leader',
    label: 'Master–Master (Multi-Leader)',
    topology: 'Multiple Writable Primaries',
    rpoLabel: 'Low (async between regions)',
    rtoLabel: '< 5 s (route to peer)',
    writeLatencyImpact: 'Low (local writes)',
    splitBrainRisk: 'High',
    pros: 'Local write latency across regions; survives entire region outage.',
    cons: 'Write conflicts require CRDTs, LWW, or manual resolution; auto-increment IDs collide.',
    bestFor: 'Multi-region collaborative apps, calendars, global carts.',
  },
  {
    mode: 'leaderless',
    label: 'Leaderless (Quorum N/W/R)',
    topology: 'Ring of Peer Nodes',
    rpoLabel: '0 when W + R > N',
    rtoLabel: '< 1 s (no leader needed)',
    writeLatencyImpact: 'Tunable (depends on W)',
    splitBrainRisk: 'Medium',
    pros: 'No single leader bottleneck; high write availability (Dynamo / Cassandra).',
    cons: 'Eventual consistency edge cases; needs read repair, Merkle trees, and hinted handoff.',
    bestFor: 'Time-series, chat history, shopping carts, global KV stores.',
  },
];

export const REPLICATION_BY_MODE: Readonly<Record<ReplicationMode, ReplicationTradeoffSpec>> =
  Object.fromEntries(REPLICATION_TRADEOFFS.map((r) => [r.mode, r])) as Record<
    ReplicationMode,
    ReplicationTradeoffSpec
  >;

export const BACKPRESSURE_LABELS: Readonly<
  Record<BackpressureStrategy, { readonly label: string; readonly note: string }>
> = {
  buffer_disk: {
    label: 'Buffer to Disk (Kafka)',
    note: 'Absorbs bursts safely until retention disk fills up.',
  },
  shed_429: {
    label: 'Shed Load (HTTP 429)',
    note: 'Protects consumers by rejecting excess traffic with retry-after.',
  },
  block: {
    label: 'Block Producer',
    note: 'Applies TCP/memory backpressure; can cascade latency upstream.',
  },
  drop: {
    label: 'Drop Oldest/Excess',
    note: 'Keeps latency low for telemetry/metrics where sampling is acceptable.',
  },
};

export interface FailurePlaybookCard {
  readonly id: string;
  readonly scenario: string;
  readonly severity: 'healthy' | 'warn' | 'critical';
  readonly impact: string;
  readonly tradeOff: string;
  readonly mitigation: string;
}

export interface ProducerConsumerAnalysis {
  readonly queueId: string;
  readonly queueLabel: string;
  readonly producerRps: number;
  readonly consumerRps: number;
  readonly lagPerSec: number;
  readonly status: 'healthy' | 'warn' | 'critical';
  readonly backpressure: BackpressureStrategy;
  readonly note: string;
}

export function analyzeProducerConsumerLag(
  diagram: DiagramState,
  report: SimulationReport | null,
): readonly ProducerConsumerAnalysis[] {
  const queues = diagram.nodes.filter((n) => n.kind === 'message_queue');
  const results: ProducerConsumerAnalysis[] = [];

  for (const queue of queues) {
    const outTargets = diagram.edges
      .filter((e) => e.sourceId === queue.id)
      .map((e) => diagram.nodes.find((n) => n.id === e.targetId))
      .filter((n): n is NonNullable<typeof n> => n !== undefined);

    const consumers = outTargets.filter((n) => n.kind === 'worker' || n.kind === 'service');
    const consumerRps = consumers.reduce(
      (sum, c) => sum + c.config.replicas * c.config.rpsPerReplica,
      0,
    );
    const metric = report?.nodeMetrics.find((m) => m.nodeId === queue.id);
    const producerRps = Math.round(
      metric ? metric.incomingRps : diagram.requirements.targetWriteRps * diagram.requirements.peakMultiplier,
    );
    const lagPerSec = Math.max(0, producerRps - consumerRps);
    const backpressure: BackpressureStrategy = queue.config.backpressure ?? 'buffer_disk';

    let status: 'healthy' | 'warn' | 'critical' = 'healthy';
    let note = `Consumers keep up with producers (${consumerRps.toLocaleString()} vs ${producerRps.toLocaleString()} msg/s).`;

    if (consumers.length === 0) {
      status = 'critical';
      note = 'No consumers connected — queue will accumulate unbounded backlog until retention expires.';
    } else if (lagPerSec > 0) {
      status = 'critical';
      note = `Slow consumer! Backlog grows by +${lagPerSec.toLocaleString()} msg/s. Strategy: ${BACKPRESSURE_LABELS[backpressure].label}.`;
    } else if (producerRps > consumerRps * 0.8) {
      status = 'warn';
      note = `Consumer headroom is tight (>80% utilized). A small traffic burst will trigger queue lag.`;
    }

    results.push({
      queueId: queue.id,
      queueLabel: queue.label,
      producerRps,
      consumerRps,
      lagPerSec,
      status,
      backpressure,
      note,
    });
  }

  return results;
}

export function generateFailurePlaybooks(
  diagram: DiagramState,
  report: SimulationReport | null,
): readonly FailurePlaybookCard[] {
  const cards: FailurePlaybookCard[] = [];

  // 1. Database Down
  const dbNodes = diagram.nodes.filter(
    (n) => n.kind === 'database_sql' || n.kind === 'database_nosql',
  );
  for (const db of dbNodes) {
    const mode: ReplicationMode =
      db.config.replicationMode ??
      (db.kind === 'database_nosql' ? 'leaderless' : 'single_leader_async');
    const spec = REPLICATION_BY_MODE[mode];
    const isSingle = db.config.replicas <= 1;

    cards.push({
      id: `db-down-${db.id}`,
      scenario: `What if "${db.label}" goes down?`,
      severity: isSingle ? 'critical' : mode === 'single_leader_async' ? 'warn' : 'healthy',
      impact: isSingle
        ? 'Total outage (SPOF): only 1 replica exists — both reads and writes fail until restored.'
        : `Mode: ${spec.label}. RPO: ${spec.rpoLabel}. RTO: ${spec.rtoLabel}.`,
      tradeOff: `Pros: ${spec.pros} Cons: ${spec.cons}`,
      mitigation: isSingle
        ? 'Add at least 2–3 replicas, pick a replication mode, and enable automated failover (e.g. Patroni / Raft).'
        : spec.splitBrainRisk === 'High'
          ? 'Use fencing tokens / ZooKeeper lease or conflict resolution (CRDT / LWW) to prevent split-brain.'
          : 'Monitor replication lag and test replica promotion drills regularly.',
    });
  }

  // 2. Server / Replica Down
  const serviceNodes = diagram.nodes.filter(
    (n) => n.kind === 'service' || n.kind === 'api_gateway',
  );
  for (const svc of serviceNodes) {
    const metric = report?.nodeMetrics.find((m) => m.nodeId === svc.id);
    const currentRps = metric?.incomingRps ?? diagram.requirements.targetReadRps;
    const survivingReplicas = Math.max(0, svc.config.replicas - 1);
    const survivingCapacity = survivingReplicas * svc.config.rpsPerReplica;
    const newUtil =
      survivingReplicas === 0 ? 999 : Math.round((currentRps / Math.max(1, survivingCapacity)) * 100);

    cards.push({
      id: `svc-down-${svc.id}`,
      scenario: `What if 1 instance of "${svc.label}" crashes?`,
      severity: survivingReplicas === 0 || newUtil > 95 ? 'critical' : newUtil > 75 ? 'warn' : 'healthy',
      impact:
        survivingReplicas === 0
          ? '100% downtime — no surviving instance left behind the Load Balancer.'
          : `Surviving ${survivingReplicas} replica(s) absorb traffic at ~${Math.min(newUtil, 999)}% utilization.`,
      tradeOff: 'Running N+1 headroom raises cloud cost but prevents cascading overload during deploys or crashes.',
      mitigation:
        survivingReplicas === 0 || newUtil > 95
          ? `Scale "${svc.label}" up so losing 1 replica keeps utilization under 75%.`
          : 'Pair with active health checks, connection draining, and graceful shutdown.',
    });
  }

  // 3. Cache Down (Cold-Cache Stampede)
  const caches = diagram.nodes.filter((n) => n.kind === 'cache');
  for (const cache of caches) {
    cards.push({
      id: `cache-down-${cache.id}`,
      scenario: `What if "${cache.label}" fails or flushes?`,
      severity: 'warn',
      impact: `Cache hit rate drops from ${Math.round(cache.config.cacheHitRate * 100)}% to 0% — full read storm hits downstream DB.`,
      tradeOff: 'Caching saves DB cost & cuts latency, but creates a hidden dependency on cache warmth.',
      mitigation: 'Use Sentinel/Cluster failover, L1 in-memory fallback, singleflight locks, and rate shedding on misses.',
    });
  }

  return cards;
}

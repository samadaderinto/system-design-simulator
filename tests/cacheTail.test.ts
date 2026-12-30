import { describe, expect, it } from 'vitest';
import { runSimulation } from '../src/engines/simulationEngine';
import { createNode } from '../src/shared/catalog';
import type { DiagramState } from '../src/shared/types';

const baseRequirements = {
  name: 'Cache tail test',
  targetReadRps: 12000,
  targetWriteRps: 0,
  avgPayloadKb: 4,
  totalDataSizeGb: 1000,
  maxP95LatencyMs: 100,
  minAvailabilityPct: 99.9,
  peakMultiplier: 1,
  requireAsyncWrite: false,
  requireCdnForRead: false,
};

function cacheNode(hitRate: number) {
  return createNode('cache', 'cache', 420, 0, {
    config: {
      replicas: 2,
      cacheHitRate: hitRate,
      cacheStrategy: 'cache_aside',
      evictionPolicy: 'lru',
      latencyMs: 2,
    },
  });
}

function storageNode() {
  return createNode('db', 'database_sql', 420, 140, {
    config: { replicas: 2, rpsPerReplica: 20000, storageGbPerReplica: 4000, latencyMs: 20 },
  });
}

function serviceNode() {
  return createNode('svc', 'service', 200, 0, { config: { replicas: 4, rpsPerReplica: 20000 } });
}

function clientNode() {
  return createNode('c', 'client', 0, 0);
}

function diagram(
  nodes: DiagramState['nodes'],
  edges: DiagramState['edges'],
  requirements: Partial<typeof baseRequirements> = {},
): DiagramState {
  return {
    version: 1,
    title: 'Cache tail',
    activeChallengeId: null,
    nodes,
    edges,
    notes: [],
    requirements: { ...baseRequirements, ...requirements },
  };
}

const https = { id: 'e1', sourceId: 'c', targetId: 'svc', label: 'HTTPS', protocol: 'HTTPS' as const };
const toCache = { id: 'e2', sourceId: 'svc', targetId: 'cache', label: 'TCP', protocol: 'TCP' as const };
const toDb = { id: 'e3', sourceId: 'svc', targetId: 'db', label: 'TCP', protocol: 'TCP' as const };
const cacheToDb = { id: 'e4', sourceId: 'cache', targetId: 'db', label: 'TCP', protocol: 'TCP' as const };

describe('cache-weighted p95', () => {
  it('weights the p95 tail by cache hit rate instead of always taking the slowest path', () => {
    const noCache = runSimulation(diagram([clientNode(), serviceNode(), storageNode()], [https, toDb]));
    const lowHit = runSimulation(
      diagram([clientNode(), serviceNode(), cacheNode(0.6), storageNode()], [https, toCache, toDb]),
    );
    const highHit = runSimulation(
      diagram([clientNode(), serviceNode(), cacheNode(0.97), storageNode()], [https, toCache, toDb]),
    );

    expect(noCache.ok && lowHit.ok && highHit.ok).toBe(true);
    if (!noCache.ok || !lowHit.ok || !highHit.ok) return;

    // A cache that misses 40% of reads cannot move the tail: one read in 2.5 still pays the DB path.
    expect(lowHit.value.estimatedP95LatencyMs).toBe(noCache.value.estimatedP95LatencyMs);
    // Absorb 97% of reads and the p95 sits on the cache path instead of the storage path.
    expect(highHit.value.estimatedP95LatencyMs).toBeLessThan(noCache.value.estimatedP95LatencyMs);
    expect(highHit.value.estimatedP50LatencyMs).toBeLessThanOrEqual(
      highHit.value.estimatedP95LatencyMs,
    );
    expect(highHit.value.estimatedP99LatencyMs).toBeGreaterThan(
      highHit.value.estimatedP95LatencyMs,
    );
    const latencyCheck = highHit.value.checks.find((c) => c.id === 'check-latency');
    expect(latencyCheck?.detail).toContain('97% of reads');
    expect(latencyCheck?.detail).toContain('cache-hit path');
  });

  it('keeps a write-heavy workload on the storage path however high the hit rate is', () => {
    const requirements = { targetReadRps: 100, targetWriteRps: 9900 };
    const noCache = runSimulation(
      diagram([clientNode(), serviceNode(), storageNode()], [https, toDb], requirements),
    );
    const highHit = runSimulation(
      diagram([clientNode(), serviceNode(), cacheNode(0.97), storageNode()], [https, toCache, toDb], requirements),
    );

    expect(noCache.ok && highHit.ok).toBe(true);
    if (!noCache.ok || !highHit.ok) return;

    // Only 1% of traffic is a read, so 97% of reads still leaves the p95 on the storage path.
    expect(highHit.value.estimatedP95LatencyMs).toBe(noCache.value.estimatedP95LatencyMs);
    const latencyCheck = highHit.value.checks.find((c) => c.id === 'check-latency');
    expect(latencyCheck?.detail).toContain('cache-miss path');
  });

  it('treats a cache inline in front of storage as a hit/miss split', () => {
    const seriesNoCache = runSimulation(
      diagram([clientNode(), serviceNode(), storageNode()], [https, toDb]),
    );
    const seriesHighHit = runSimulation(
      diagram([clientNode(), serviceNode(), cacheNode(0.97), storageNode()], [https, toCache, cacheToDb]),
    );
    const seriesLowHit = runSimulation(
      diagram([clientNode(), serviceNode(), cacheNode(0.9), storageNode()], [https, toCache, cacheToDb]),
    );

    expect(seriesNoCache.ok && seriesHighHit.ok && seriesLowHit.ok).toBe(true);
    if (!seriesNoCache.ok || !seriesHighHit.ok || !seriesLowHit.ok) return;

    // service -> cache -> db, 97% of reads stop at the cache: the p95 clears the DB hop.
    expect(seriesHighHit.value.estimatedP95LatencyMs).toBeLessThan(
      seriesNoCache.value.estimatedP95LatencyMs,
    );
    // With 97% of reads on the cache path, both p50 and p95 sit there.
    expect(seriesHighHit.value.estimatedP50LatencyMs).toBeLessThanOrEqual(
      seriesHighHit.value.estimatedP95LatencyMs,
    );
    const latencyCheck = seriesHighHit.value.checks.find((c) => c.id === 'check-latency');
    expect(latencyCheck?.detail).toContain('97% of reads');
    expect(latencyCheck?.detail).toContain('cache-hit path');

    // At 90% the one read in ten still misses, and a miss pays the extra cache hop: the p95
    // must not improve, and the report must say so instead of claiming a cache win.
    expect(seriesLowHit.value.estimatedP95LatencyMs).toBeGreaterThanOrEqual(
      seriesNoCache.value.estimatedP95LatencyMs,
    );
    const lowHitCheck = seriesLowHit.value.checks.find((c) => c.id === 'check-latency');
    expect(lowHitCheck?.detail).toContain('cache-miss path');
  });

  it('reports availability below 100% for a graph whose latencies are all zero', () => {
    const zero = (id: string, kind: 'service' | 'database_sql') =>
      createNode(id, kind, 200, 0, {
        config: { replicas: 2, rpsPerReplica: 20000, storageGbPerReplica: 100, latencyMs: 0 },
      });
    const result = runSimulation(
      diagram(
        [clientNode(), zero('svc', 'service'), zero('db', 'database_sql')],
        [https, toDb],
        { maxP95LatencyMs: 100 },
      ),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // The path exists even at 0 ms, so the two 99.9%-ish nodes still multiply in.
    expect(result.value.estimatedAvailabilityPct).toBeLessThan(100);
  });
});

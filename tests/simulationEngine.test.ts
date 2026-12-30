import { describe, expect, it } from 'vitest';
import { runSimulation } from '../src/engines/simulationEngine';
import { exportDiagramJson, parseDiagramJson } from '../src/services/storage';
import { createNode } from '../src/shared/catalog';
import { CHALLENGE_PRESETS, createEmptyDiagram } from '../src/shared/presets';
import type { DiagramState } from '../src/shared/types';

describe('simulationEngine', () => {
  it('returns a validation error for an empty whiteboard', () => {
    const result = runSimulation(createEmptyDiagram());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('evaluates the URL Shortener starter architecture as passing', () => {
    const preset = CHALLENGE_PRESETS.find((p) => p.id === 'url-shortener');
    expect(preset).toBeDefined();
    if (!preset) return;

    const diagram: DiagramState = {
      version: 1,
      title: preset.title,
      activeChallengeId: preset.id,
      nodes: preset.starterNodes,
      edges: preset.starterEdges,
      notes: [],
      requirements: preset.requirements,
    };

    const result = runSimulation(diagram, '2026-12-25T12:00:00.000Z');
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.overallStatus).toBe('pass');
    expect(result.value.failedCount).toBe(0);
    expect(result.value.peakTotalRps).toBe(21000);
    expect(result.value.estimatedP95LatencyMs).toBeLessThanOrEqual(
      preset.requirements.maxP95LatencyMs,
    );
    expect(result.value.totalStorageCapacityGb).toBeGreaterThanOrEqual(
      preset.requirements.totalDataSizeGb,
    );
  });

  it('flags overloaded services, insufficient non-sharded storage, and SPOFs', () => {
    const diagram: DiagramState = {
      version: 1,
      title: 'Under-provisioned Design',
      activeChallengeId: null,
      nodes: [
        createNode('c', 'client', 0, 0),
        createNode('s', 'service', 200, 0, {
          config: { replicas: 1, rpsPerReplica: 1000, latencyMs: 40 },
        }),
        createNode('d', 'database_sql', 400, 0, {
          config: { replicas: 3, sharded: false, storageGbPerReplica: 2000, latencyMs: 30 },
        }),
      ],
      edges: [
        { id: 'e1', sourceId: 'c', targetId: 's', label: 'HTTPS', protocol: 'HTTPS' },
        { id: 'e2', sourceId: 's', targetId: 'd', label: 'SQL', protocol: 'TCP' },
      ],
      notes: [],
      requirements: {
        name: 'Heavy App',
        targetReadRps: 10000,
        targetWriteRps: 2000,
        avgPayloadKb: 10,
        totalDataSizeGb: 5000,
        maxP95LatencyMs: 60,
        minAvailabilityPct: 99.95,
        peakMultiplier: 2,
        requireAsyncWrite: true,
        requireCdnForRead: true,
      },
    };

    const result = runSimulation(diagram);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.overallStatus).toBe('fail');
    // Non-sharded 3x 2000GB SQL DB only provides 2000GB usable storage
    expect(result.value.totalStorageCapacityGb).toBe(2000);
    expect(result.value.singlePointOfFailureIds).toContain('s');

    const storageCheck = result.value.checks.find((c) => c.category === 'storage');
    const scaleCheck = result.value.checks.find((c) => c.category === 'scale');
    const topologyCheck = result.value.checks.find((c) => c.category === 'topology');
    expect(storageCheck?.status).toBe('fail');
    expect(scaleCheck?.status).toBe('fail');
    expect(topologyCheck?.status).toBe('fail');
  });

  it('round-trips diagrams through JSON export and import safely', () => {
    const preset = CHALLENGE_PRESETS[0];
    if (!preset) return;
    const diagram: DiagramState = {
      version: 1,
      title: 'Export Test',
      activeChallengeId: preset.id,
      nodes: preset.starterNodes,
      edges: preset.starterEdges,
      notes: [{ id: 'note-1', text: 'Check hot keys', x: 10, y: 20 }],
      requirements: preset.requirements,
    };

    const json = exportDiagramJson(diagram);
    const parsed = parseDiagramJson(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.title).toBe('Export Test');
    expect(parsed.value.nodes).toHaveLength(preset.starterNodes.length);
    expect(parsed.value.notes[0]?.text).toBe('Check hot keys');

    const bad = parseDiagramJson('{not valid json');
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.error.code).toBe('IMPORT_PARSE_ERROR');
    }

    const corruptNode = parseDiagramJson(
      JSON.stringify({
        version: 1,
        title: 'Corrupt',
        activeChallengeId: null,
        nodes: [{ id: 'bad' }],
        edges: [],
        notes: [],
        requirements: preset.requirements,
      }),
    );
    expect(corruptNode.ok).toBe(false);
    if (!corruptNode.ok) {
      expect(corruptNode.error.code).toBe('IMPORT_PARSE_ERROR');
    }
  });

  it('marks killed nodes and nodes inside killed clusters as failed with zero capacity', () => {
    const diagram: DiagramState = {
      ...createEmptyDiagram(),
      nodes: [
        createNode('c', 'client', 0, 0),
        createNode('svc', 'service', 200, 100),
      ],
      edges: [{ id: 'e1', sourceId: 'c', targetId: 'svc', label: 'HTTPS', protocol: 'HTTPS' }],
      clusters: [{ id: 'z1', name: 'AZ-1', kind: 'az', x: 150, y: 50, width: 300, height: 220 }],
      killedClusterIds: ['z1'],
      requirements: {
        name: 'Zone Fault',
        targetReadRps: 1000,
        targetWriteRps: 100,
        avgPayloadKb: 4,
        totalDataSizeGb: 100,
        maxP95LatencyMs: 100,
        minAvailabilityPct: 99.9,
        peakMultiplier: 1,
        requireAsyncWrite: false,
        requireCdnForRead: false,
      },
    };
    const res = runSimulation(diagram);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const svcMetric = res.value.nodeMetrics.find((m) => m.nodeId === 'svc');
    expect(svcMetric?.status).toBe('fail');
    expect(svcMetric?.capacityRps).toBe(0);
    expect(svcMetric?.availabilityPct).toBe(0);
    expect(svcMetric?.bottleneckReason).toContain('Offline');
  });

  it('models sharding skew, shard count storage, cross-region latency, and Bloom filters', () => {
    const baseReq = {
      name: 'Sharding & Zones Test',
      targetReadRps: 6000,
      targetWriteRps: 2000,
      avgPayloadKb: 4,
      totalDataSizeGb: 10000,
      maxP95LatencyMs: 120,
      minAvailabilityPct: 99.9,
      peakMultiplier: 1,
      requireAsyncWrite: false,
      requireCdnForRead: false,
    };

    const hashDiagram: DiagramState = {
      version: 1,
      title: 'Hash Sharded',
      activeChallengeId: null,
      nodes: [
        createNode('c', 'client', 0, 0),
        createNode('db', 'database_nosql', 300, 0, {
          config: {
            replicas: 4,
            rpsPerReplica: 2500,
            storageGbPerReplica: 3000,
            sharded: true,
            shardingStrategy: 'hash',
            shardCount: 6,
            patterns: [],
          },
        }),
      ],
      edges: [{ id: 'e1', sourceId: 'c', targetId: 'db', label: 'TCP', protocol: 'TCP' }],
      notes: [],
      clusters: [],
      requirements: baseReq,
    };

    const rangeDiagram: DiagramState = {
      ...hashDiagram,
      nodes: [
        createNode('c', 'client', 0, 0),
        createNode('db', 'database_nosql', 300, 0, {
          config: {
            replicas: 4,
            rpsPerReplica: 2500,
            storageGbPerReplica: 3000,
            sharded: true,
            shardingStrategy: 'numeric_range',
            shardCount: 6,
            patterns: ['bloom_filter'],
          },
        }),
      ],
      clusters: [
        { id: 'r1', name: 'US-East', kind: 'region', x: -40, y: -40, width: 260, height: 200 },
        { id: 'r2', name: 'EU-West', kind: 'region', x: 260, y: -40, width: 260, height: 200 },
      ],
    };

    const hashRes = runSimulation(hashDiagram);
    const rangeRes = runSimulation(rangeDiagram);
    expect(hashRes.ok && rangeRes.ok).toBe(true);
    if (!hashRes.ok || !rangeRes.ok) return;

    // 6 shards * 3000 GB = 18000 GB
    expect(hashRes.value.totalStorageCapacityGb).toBe(18000);
    // Cross-region hop adds ~35ms latency before p95 multiplier
    expect(rangeRes.value.estimatedP95LatencyMs).toBeGreaterThan(
      hashRes.value.estimatedP95LatencyMs + 30,
    );
    // Bloom filter reduces read traffic on storage node by 15%
    const dbHash = hashRes.value.nodeMetrics.find((m) => m.nodeId === 'db');
    const dbRange = rangeRes.value.nodeMetrics.find((m) => m.nodeId === 'db');
    expect(dbRange?.readRps).toBeCloseTo((dbHash?.readRps ?? 0) * 0.85, 1);
    // Numeric range skew raises utilization relative to hash even with bloom filter
    expect(dbRange?.utilizationPct).toBeGreaterThan(dbHash?.utilizationPct ?? 0);
  });

  it('models hot vs warm vs cold storage tier latency and cost trade-offs', () => {
    const req = {
      name: 'Tier Test',
      targetReadRps: 1000,
      targetWriteRps: 200,
      avgPayloadKb: 16,
      totalDataSizeGb: 5000,
      maxP95LatencyMs: 200,
      minAvailabilityPct: 99.9,
      peakMultiplier: 1,
      requireAsyncWrite: false,
      requireCdnForRead: false,
    };
    const make = (tier: 'hot' | 'warm' | 'cold'): DiagramState => ({
      version: 1,
      title: `Tier ${tier}`,
      activeChallengeId: null,
      nodes: [
        createNode('c', 'client', 0, 0),
        createNode('s3', 'object_storage', 240, 0, {
          config: { replicas: 1, costPerReplicaUsd: 1000, latencyMs: 20, storageTier: tier },
        }),
      ],
      edges: [{ id: 'e1', sourceId: 'c', targetId: 's3', label: 'HTTPS', protocol: 'HTTPS' }],
      notes: [],
      requirements: req,
    });

    const hot = runSimulation(make('hot'));
    const warm = runSimulation(make('warm'));
    const cold = runSimulation(make('cold'));
    expect(hot.ok && warm.ok && cold.ok).toBe(true);
    if (!hot.ok || !warm.ok || !cold.ok) return;

    expect(cold.value.estimatedMonthlyCostUsd).toBeLessThan(warm.value.estimatedMonthlyCostUsd);
    expect(warm.value.estimatedMonthlyCostUsd).toBeLessThan(hot.value.estimatedMonthlyCostUsd);
    expect(cold.value.estimatedP95LatencyMs).toBeGreaterThan(hot.value.estimatedP95LatencyMs + 200);
  });

  it('weights the p95 tail by cache hit rate instead of always taking the slowest path', () => {
    const requirements = {
      name: 'Cache tail test',
      targetReadRps: 12000,
      targetWriteRps: 2000,
      avgPayloadKb: 4,
      totalDataSizeGb: 1000,
      maxP95LatencyMs: 100,
      minAvailabilityPct: 99.9,
      peakMultiplier: 1,
      requireAsyncWrite: false,
      requireCdnForRead: false,
    };
    const build = (cacheHitRate: number | null): DiagramState => ({
      version: 1,
      title: 'Cache tail',
      activeChallengeId: null,
      nodes: [
        createNode('c', 'client', 0, 0),
        createNode('svc', 'service', 200, 0, { config: { replicas: 4, rpsPerReplica: 20000 } }),
        ...(cacheHitRate === null
          ? []
          : [
              createNode('cache', 'cache', 420, 0, {
                config: {
                  replicas: 2,
                  cacheHitRate,
                  cacheStrategy: 'cache_aside',
                  evictionPolicy: 'lru',
                  latencyMs: 2,
                },
              }),
            ]),
        createNode('db', 'database_sql', 420, 140, {
          config: { replicas: 2, rpsPerReplica: 20000, storageGbPerReplica: 4000, latencyMs: 20 },
        }),
      ],
      edges: [
        { id: 'e1', sourceId: 'c', targetId: 'svc', label: 'HTTPS', protocol: 'HTTPS' },
        ...(cacheHitRate === null
          ? []
          : [{ id: 'e2', sourceId: 'svc', targetId: 'cache', label: 'TCP', protocol: 'TCP' as const }]),
        { id: 'e3', sourceId: 'svc', targetId: 'db', label: 'TCP', protocol: 'TCP' },
      ],
      notes: [],
      requirements,
    });

    const noCache = runSimulation(build(null));
    const lowHit = runSimulation(build(0.6));
    const highHit = runSimulation(build(0.97));

    expect(noCache.ok && lowHit.ok && highHit.ok).toBe(true);
    if (!noCache.ok || !lowHit.ok || !highHit.ok) return;

    // A cache that misses 40% of reads cannot move the tail: one read in 2.5 still pays the DB path.
    expect(lowHit.value.estimatedP95LatencyMs).toBe(noCache.value.estimatedP95LatencyMs);
    // Absorb 97% of reads and the p95 sits on the cache path instead of the storage path.
    expect(highHit.value.estimatedP95LatencyMs).toBeLessThan(noCache.value.estimatedP95LatencyMs);
    // The median follows the same mixture, so p50 is never above p95.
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

  it('models caching strategies (cache-aside, read-through, write-through, write-behind, write-around) and eviction policies', () => {
    const req = {
      name: 'Cache Strategy Test',
      targetReadRps: 10000,
      targetWriteRps: 6000,
      avgPayloadKb: 4,
      totalDataSizeGb: 1000,
      maxP95LatencyMs: 100,
      minAvailabilityPct: 99.9,
      peakMultiplier: 1,
      requireAsyncWrite: false,
      requireCdnForRead: false,
    };
    const build = (
      cacheStrategy: 'cache_aside' | 'read_through' | 'write_through' | 'write_behind' | 'write_around',
      evictionPolicy: 'lru' | 'lfu' | 'tinylfu' | 'fifo' | 'random' = 'lru',
      replicas = 1,
    ): DiagramState => ({
      version: 1,
      title: `Cache ${cacheStrategy}`,
      activeChallengeId: null,
      nodes: [
        createNode('c', 'client', 0, 0),
        createNode('svc', 'service', 200, 0, { config: { replicas: 4, rpsPerReplica: 10000 } }),
        createNode('cache', 'cache', 420, 0, {
          config: { replicas, cacheHitRate: 0.75, cacheStrategy, evictionPolicy, latencyMs: 2 },
        }),
        createNode('db', 'database_sql', 420, 140, {
          config: { replicas: 2, rpsPerReplica: 10000, storageGbPerReplica: 2000 },
        }),
      ],
      edges: [
        { id: 'e1', sourceId: 'c', targetId: 'svc', label: 'HTTPS', protocol: 'HTTPS' },
        { id: 'e2', sourceId: 'svc', targetId: 'cache', label: 'TCP', protocol: 'TCP' },
        { id: 'e3', sourceId: 'svc', targetId: 'db', label: 'TCP', protocol: 'TCP' },
      ],
      notes: [],
      requirements: req,
    });

    const lazy = runSimulation(build('cache_aside', 'lru'));
    const writeThru = runSimulation(build('write_through', 'lru'));
    const writeBack = runSimulation(build('write_behind', 'lru', 1));
    const writeAround = runSimulation(build('write_around', 'random'));
    const tinylfu = runSimulation(build('read_through', 'tinylfu'));

    expect(lazy.ok && writeThru.ok && writeBack.ok && writeAround.ok && tinylfu.ok).toBe(true);
    if (!lazy.ok || !writeThru.ok || !writeBack.ok || !writeAround.ok || !tinylfu.ok) return;

    const getMetric = (res: typeof lazy, id: string) =>
      res.ok ? res.value.nodeMetrics.find((m) => m.nodeId === id) : undefined;

    // Cache-Aside sends 0 writes to cache; Write-Through & Write-Behind forward writes to cache
    expect(getMetric(lazy, 'cache')?.writeRps).toBe(0);
    expect(getMetric(writeThru, 'cache')?.writeRps).toBeCloseTo(6000, 1);
    expect(getMetric(writeBack, 'cache')?.writeRps).toBeCloseTo(6000, 1);

    // Write-Behind batches DB flushes (0.65x write load on DB)
    expect(getMetric(writeBack, 'db')?.writeRps).toBeCloseTo(3900, 1);

    // Write-Through adds sync dual-write latency and emits high-write warning
    expect(getMetric(writeThru, 'cache')?.estimatedLatencyMs).toBeGreaterThan(
      getMetric(lazy, 'cache')?.estimatedLatencyMs ?? 0,
    );
    expect(writeThru.value.cacheRisks?.some((r) => r.includes('Write-Through'))).toBe(true);

    // Write-Behind with 1 replica flags data-loss risk
    expect(writeBack.value.cacheRisks?.some((r) => r.includes('Write-Behind') && r.includes('losing unflushed writes'))).toBe(true);

    // Write-Around + Random eviction causes significantly more DB read misses than Read-Through + TinyLFU
    expect(getMetric(writeAround, 'db')?.readRps ?? 0).toBeGreaterThan(
      getMetric(tinylfu, 'db')?.readRps ?? 0,
    );
    expect(writeAround.value.cacheRisks?.some((r) => r.includes('Write-Around'))).toBe(true);
  });
});

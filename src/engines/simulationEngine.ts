import {
  CACHE_STRATEGIES,
  EVICTION_POLICIES,
  LOAD_BALANCING_ALGORITHMS,
  PATTERN_BY_ID,
  SHARDING_STRATEGIES,
} from '../shared/architectureProfiles';
import { COMPONENT_SPECS } from '../shared/catalog';
import { validateGraphConnectionRules } from '../shared/connectionRules';
import { err, makeError, ok, type AppError, type Result } from '../shared/result';
import type {
  ArchitectureNode,
  CheckStatus,
  ClusterZone,
  ConnectionEdge,
  DiagramState,
  NodeSimulationMetric,
  RequirementCheck,
  SimulationReport,
  SystemRequirements,
} from '../shared/types';
import {
  formatBandwidthMbps,
  formatLatencyMs,
  formatPct,
  formatRps,
  formatStorageGb,
} from './format';

interface TrafficLoad {
  readRps: number;
  writeRps: number;
}

function validateInputs(
  diagram: DiagramState,
): Result<{ readonly nodes: readonly ArchitectureNode[]; readonly edges: readonly ConnectionEdge[] }, AppError> {
  if (diagram.nodes.length === 0) {
    return err(
      makeError(
        'VALIDATION_ERROR',
        'Add at least one component to the whiteboard before running a simulation.',
      ),
    );
  }
  const req: SystemRequirements = diagram.requirements;
  if (req.targetReadRps < 0 || req.targetWriteRps < 0) {
    return err(makeError('VALIDATION_ERROR', 'Target read/write RPS cannot be negative.'));
  }
  if (req.targetReadRps === 0 && req.targetWriteRps === 0) {
    return err(makeError('VALIDATION_ERROR', 'Specify at least some read or write traffic to simulate.'));
  }
  if (req.totalDataSizeGb < 0 || req.avgPayloadKb <= 0) {
    return err(makeError('VALIDATION_ERROR', 'Data size must be >= 0 and payload size must be > 0 KB.'));
  }
  if (req.maxP95LatencyMs <= 0) {
    return err(makeError('VALIDATION_ERROR', 'Target p95 latency must be greater than 0 ms.'));
  }
  if (req.minAvailabilityPct <= 0 || req.minAvailabilityPct >= 100) {
    return err(
      makeError('VALIDATION_ERROR', 'Target availability must be strictly between 0% and 100%.'),
    );
  }
  if (req.peakMultiplier < 1) {
    return err(makeError('VALIDATION_ERROR', 'Peak traffic multiplier must be at least 1x.'));
  }

  return ok({ nodes: diagram.nodes, edges: diagram.edges });
}

function computeEffectiveAvailabilityPct(node: ArchitectureNode): number {
  const patterns = node.config.patterns ?? [];
  let patternBoost = 0;
  for (const patternId of patterns) {
    patternBoost += PATTERN_BY_ID[patternId].availabilityBoostPct;
  }
  const single = Math.min(Math.max(node.config.availabilityPct, 50), 99.999) / 100;
  if (node.kind === 'client' || node.kind === 'object_storage') {
    return Math.min(99.999, node.config.availabilityPct + patternBoost);
  }
  const copies = Math.max(1, Math.min(node.config.replicas, 3));
  const failureProb = Math.pow(1 - single, copies);
  return Math.min(99.999, (1 - failureProb) * 100 + patternBoost);
}

function computeNodeStorageCapacityGb(node: ArchitectureNode): number {
  const spec = COMPONENT_SPECS[node.kind];
  if (!spec.canStoreData) {
    return 0;
  }
  if (node.kind === 'object_storage') {
    return node.config.storageGbPerReplica;
  }
  const shardStrategy = node.config.shardingStrategy;
  const isSharded = node.config.sharded || (shardStrategy !== undefined && shardStrategy !== 'none');
  if (isSharded) {
    const shards = Math.max(1, node.config.shardCount ?? node.config.replicas);
    return node.config.storageGbPerReplica * shards;
  }
  return node.config.storageGbPerReplica;
}

function computeSkewFactor(node: ArchitectureNode): number {
  let skew = 1;
  const strategy = node.config.shardingStrategy;
  if (strategy && strategy !== 'none') {
    skew = Math.max(skew, SHARDING_STRATEGIES[strategy].skewFactor);
  }
  const lbAlgo = node.config.loadBalancingAlgorithm;
  if (node.kind === 'load_balancer' && lbAlgo) {
    skew = Math.max(skew, LOAD_BALANCING_ALGORITHMS[lbAlgo].skewFactor);
  }
  return skew;
}

function computePatternAndAlgoLatencyMs(node: ArchitectureNode): number {
  let overhead = 0;
  const strategy = node.config.shardingStrategy;
  if (strategy && strategy !== 'none') {
    overhead += SHARDING_STRATEGIES[strategy].latencyOverheadMs;
  }
  const lbAlgo = node.config.loadBalancingAlgorithm;
  if (node.kind === 'load_balancer' && lbAlgo) {
    overhead += LOAD_BALANCING_ALGORITHMS[lbAlgo].latencyDeltaMs;
  }
  const patterns = node.config.patterns ?? [];
  for (const patternId of patterns) {
    overhead += PATTERN_BY_ID[patternId].latencyDeltaMs;
  }
  if (node.kind === 'cache' && node.config.cacheStrategy) {
    overhead += CACHE_STRATEGIES[node.config.cacheStrategy].latencyDeltaMs;
  }
  return overhead;
}

function getEffectiveCacheHitRate(node: ArchitectureNode): number {
  const strategy = CACHE_STRATEGIES[node.config.cacheStrategy ?? 'cache_aside'];
  const eviction = EVICTION_POLICIES[node.config.evictionPolicy ?? 'lru'];
  return Math.min(
    0.98,
    Math.max(0, node.config.cacheHitRate * strategy.hitRateMultiplier + eviction.hitRateBonus),
  );
}

function findClusterForNode(
  node: ArchitectureNode,
  clusters: readonly ClusterZone[],
): ClusterZone | undefined {
  const cx = node.x + 88;
  const cy = node.y + 44;
  return clusters.find(
    (c) => cx >= c.x && cx <= c.x + c.width && cy >= c.y && cy <= c.y + c.height,
  );
}

function computeCrossZoneLatencyMs(
  sourceCluster: ClusterZone | undefined,
  targetCluster: ClusterZone | undefined,
): number {
  if (!sourceCluster || !targetCluster || sourceCluster.id === targetCluster.id) {
    return 0;
  }
  if (sourceCluster.kind === 'region' || targetCluster.kind === 'region') {
    return 35;
  }
  return 3;
}

function computeQueueingLatencyMs(baseLatencyMs: number, utilizationPct: number): number {
  if (baseLatencyMs <= 0) {
    return 0;
  }
  if (utilizationPct <= 60) {
    return baseLatencyMs;
  }
  if (utilizationPct < 95) {
    const ratio = (utilizationPct - 60) / 35;
    return baseLatencyMs * (1 + ratio * ratio * 1.4);
  }
  const overloadRatio = Math.min((utilizationPct - 95) / 100, 3);
  return baseLatencyMs * (2.4 + overloadRatio * 3.2);
}

function propagateTraffic(
  nodes: readonly ArchitectureNode[],
  edges: readonly ConnectionEdge[],
  peakReadRps: number,
  peakWriteRps: number,
): {
  readonly loads: ReadonlyMap<string, TrafficLoad>;
  readonly reachableIds: ReadonlySet<string>;
} {
  const nodeMap = new Map<string, ArchitectureNode>();
  const outgoing = new Map<string, ConnectionEdge[]>();
  const incomingCount = new Map<string, number>();

  for (const node of nodes) {
    nodeMap.set(node.id, node);
    outgoing.set(node.id, []);
    incomingCount.set(node.id, 0);
  }

  for (const edge of edges) {
    if (!nodeMap.has(edge.sourceId) || !nodeMap.has(edge.targetId)) {
      continue;
    }
    outgoing.get(edge.sourceId)?.push(edge);
    incomingCount.set(edge.targetId, (incomingCount.get(edge.targetId) ?? 0) + 1);
  }

  const clientNodes = nodes.filter((n) => n.kind === 'client');
  const entryNodes =
    clientNodes.length > 0
      ? clientNodes
      : nodes.filter((n) => (incomingCount.get(n.id) ?? 0) === 0);
  const effectiveEntries = entryNodes.length > 0 ? entryNodes : nodes.slice(0, 1);

  const loads = new Map<string, TrafficLoad>();
  const reachableIds = new Set<string>();
  const perEntryRead = peakReadRps / Math.max(1, effectiveEntries.length);
  const perEntryWrite = peakWriteRps / Math.max(1, effectiveEntries.length);

  for (const entry of effectiveEntries) {
    loads.set(entry.id, { readRps: perEntryRead, writeRps: perEntryWrite });
    reachableIds.add(entry.id);
  }

  const remainingIn = new Map<string, number>(incomingCount);
  const queue: string[] = effectiveEntries.map((n) => n.id);
  const processed = new Set<string>();
  const maxSteps = nodes.length * 4;
  let steps = 0;

  while (queue.length > 0 && steps < maxSteps) {
    steps += 1;
    const currentId = queue.shift();
    if (!currentId || processed.has(currentId)) {
      continue;
    }
    processed.add(currentId);

    const currentNode = nodeMap.get(currentId);
    const currentLoad = loads.get(currentId);
    const outEdges = outgoing.get(currentId) ?? [];
    if (!currentNode || !currentLoad || outEdges.length === 0) {
      continue;
    }

    const spec = COMPONENT_SPECS[currentNode.kind];
    let passThroughRead = currentLoad.readRps;
    let passThroughWrite = currentLoad.writeRps;

    if (spec.canCache) {
      const hitRate = getEffectiveCacheHitRate(currentNode);
      passThroughRead = currentLoad.readRps * (1 - hitRate);
    }

    if (currentNode.kind === 'message_queue') {
      passThroughWrite = currentLoad.writeRps * 0.72;
    }

    const childNodes = outEdges
      .map((e) => nodeMap.get(e.targetId))
      .filter((n): n is ArchitectureNode => n !== undefined);

    const cacheChildren = childNodes.filter((n) => n.kind === 'cache' || n.kind === 'cdn');
    const storageChildren = childNodes.filter((n) => COMPONENT_SPECS[n.kind].canStoreData);
    const hasCacheAndStorage = cacheChildren.length > 0 && storageChildren.length > 0;

    for (const edge of outEdges) {
      const targetNode = nodeMap.get(edge.targetId);
      if (!targetNode) {
        continue;
      }
      reachableIds.add(targetNode.id);

      let edgeRead = passThroughRead / outEdges.length;
      let edgeWrite = passThroughWrite / outEdges.length;

      if (hasCacheAndStorage) {
        if (targetNode.kind === 'cache' || targetNode.kind === 'cdn') {
          const targetStrategy =
            CACHE_STRATEGIES[targetNode.config.cacheStrategy ?? 'cache_aside'];
          edgeRead = passThroughRead / cacheChildren.length;
          edgeWrite =
            targetNode.kind === 'cache'
              ? (passThroughWrite * targetStrategy.writeForwardRatio) / cacheChildren.length
              : 0;
        } else if (COMPONENT_SPECS[targetNode.kind].canStoreData) {
          const avgHitRate =
            cacheChildren.reduce((sum, c) => sum + getEffectiveCacheHitRate(c), 0) /
            Math.max(1, cacheChildren.length);
          const avgDbWriteFactor =
            cacheChildren.reduce(
              (sum, c) =>
                sum +
                (c.kind === 'cache'
                  ? CACHE_STRATEGIES[c.config.cacheStrategy ?? 'cache_aside'].dbWriteFactor
                  : 1),
              0,
            ) / Math.max(1, cacheChildren.length);
          edgeRead = (passThroughRead * (1 - avgHitRate)) / storageChildren.length;
          edgeWrite = (passThroughWrite * avgDbWriteFactor) / storageChildren.length;
        } else {
          edgeRead = 0;
          edgeWrite = passThroughWrite / Math.max(1, childNodes.length - cacheChildren.length);
        }
      } else if (targetNode.kind === 'message_queue' || edge.protocol === 'Async Queue') {
        edgeRead = 0;
        edgeWrite = passThroughWrite;
      } else if (targetNode.kind === 'cdn') {
        edgeRead = passThroughRead * 0.7;
        edgeWrite = 0;
      }

      const existing = loads.get(targetNode.id) ?? { readRps: 0, writeRps: 0 };
      loads.set(targetNode.id, {
        readRps: existing.readRps + edgeRead,
        writeRps: existing.writeRps + edgeWrite,
      });

      const nextIn = (remainingIn.get(targetNode.id) ?? 1) - 1;
      remainingIn.set(targetNode.id, nextIn);
      if (nextIn <= 0 && !processed.has(targetNode.id)) {
        queue.push(targetNode.id);
      }
    }

    for (const edge of outEdges) {
      if (!processed.has(edge.targetId) && !queue.includes(edge.targetId)) {
        queue.push(edge.targetId);
      }
    }
  }

  return { loads, reachableIds };
}

interface LatencySample {
  readonly latencyMs: number;
  readonly pathIds: readonly string[];
  readonly readWeight: number;
  readonly writeWeight: number;
}

interface LatencyProfile {
  readonly p50LatencyMs: number;
  readonly p95LatencyMs: number;
  readonly p99LatencyMs: number;
  readonly p95PathIds: readonly string[];
  readonly worstLatencyMs: number;
  readonly worstPathIds: readonly string[];
  readonly cacheHitSharePct: number;
}

function averageEffectiveCacheHitRate(cacheNodes: readonly ArchitectureNode[]): number {
  if (cacheNodes.length === 0) {
    return 0;
  }
  const total = cacheNodes.reduce((sum, node) => sum + getEffectiveCacheHitRate(node), 0);
  return total / cacheNodes.length;
}

function sampleWeight(sample: LatencySample): number {
  return sample.readWeight + sample.writeWeight;
}

function weightedPercentile(samples: readonly LatencySample[], percentile: number): LatencySample {
  const sorted = [...samples].sort((a, b) => a.latencyMs - b.latencyMs);
  const totalWeight = sorted.reduce((sum, sample) => sum + sampleWeight(sample), 0);
  const target = totalWeight * percentile;
  let cumulative = 0;
  for (const sample of sorted) {
    cumulative += sampleWeight(sample);
    if (cumulative >= target) {
      return sample;
    }
  }
  return sorted[sorted.length - 1] ?? { latencyMs: 0, pathIds: [], readWeight: 0, writeWeight: 0 };
}

/**
 * Builds the latency distribution of a request, not just its slowest path.
 *
 * Two things decide which path a request takes. A read either stops at a cache (hit) or
 * continues to storage (miss), and only reads can hit at all: writes always pay the storage
 * path. So the mixture is weighted by the read/write split of the target traffic, and the hit
 * rate is applied to the read share only. That keeps the percentiles honest in both
 * directions: 97% of reads served from cache moves the p95 onto the cache path when the
 * workload is mostly reads, and leaves it on the storage path when writes dominate.
 *
 * A cache is honoured whether it sits beside storage (service -> cache and service -> db) or
 * inline in front of it (service -> cache -> db); the inline case treats the cache node as the
 * end of a hit and the rest of the chain as the miss.
 */
function findLatencyProfile(
  nodes: readonly ArchitectureNode[],
  edges: readonly ConnectionEdge[],
  metricMap: ReadonlyMap<string, NodeSimulationMetric>,
  reachableIds: ReadonlySet<string>,
  clusters: readonly ClusterZone[],
  readShare: number,
): LatencyProfile {
  const outgoing = new Map<string, string[]>();
  const nodeMap = new Map<string, ArchitectureNode>();
  const clusterByNode = new Map<string, ClusterZone>();
  for (const node of nodes) {
    nodeMap.set(node.id, node);
    outgoing.set(node.id, []);
    const c = findClusterForNode(node, clusters);
    if (c) {
      clusterByNode.set(node.id, c);
    }
  }
  for (const edge of edges) {
    if (edge.protocol === 'Async Queue') {
      continue;
    }
    if (nodeMap.has(edge.sourceId) && nodeMap.has(edge.targetId)) {
      outgoing.get(edge.sourceId)?.push(edge.targetId);
    }
  }

  const clientStarts = nodes.filter((n) => n.kind === 'client' && reachableIds.has(n.id));
  const starts =
    clientStarts.length > 0
      ? clientStarts
      : nodes.filter((n) => reachableIds.has(n.id)).slice(0, 1);

  const samples: LatencySample[] = [];
  let worstLatencyMs = -1;
  let worstPathIds: readonly string[] = [];
  let cacheHitReadWeight = 0;
  let totalReadWeight = 0;
  let totalWeight = 0;

  const hopLatency = (fromId: string, toId: string): number =>
    computeCrossZoneLatencyMs(clusterByNode.get(fromId), clusterByNode.get(toId));

  const record = (
    latencyMs: number,
    pathIds: readonly string[],
    readWeight: number,
    writeWeight: number,
  ): void => {
    if (readWeight + writeWeight <= 0) {
      return;
    }
    samples.push({ latencyMs, pathIds, readWeight, writeWeight });
    totalReadWeight += readWeight;
    totalWeight += readWeight + writeWeight;
  };

  const visit = (
    currentId: string,
    accLatency: number,
    path: readonly string[],
    readWeight: number,
    writeWeight: number,
    visited: Set<string>,
  ): void => {
    const metric = metricMap.get(currentId);
    const node = nodeMap.get(currentId);
    if (!metric || !node || readWeight + writeWeight <= 0) {
      return;
    }
    const latency = accLatency + metric.estimatedLatencyMs;
    const nextPath = [...path, currentId];
    // A zero-latency graph still has a path: take the first node, and on ties prefer the
    // deeper path so a chain of 0 ms hops is not recorded as its client alone.
    if (
      worstPathIds.length === 0 ||
      latency > worstLatencyMs ||
      (latency === worstLatencyMs && nextPath.length > worstPathIds.length)
    ) {
      worstLatencyMs = latency;
      worstPathIds = nextPath;
    }
    const children = (outgoing.get(currentId) ?? []).filter((id) => {
      if (visited.has(id)) {
        return false;
      }
      const target = nodeMap.get(id);
      return target !== undefined && target.kind !== 'worker';
    });
    if (children.length === 0) {
      record(latency, nextPath, readWeight, writeWeight);
      return;
    }
    const childNodes = children
      .map((id) => nodeMap.get(id))
      .filter((n): n is ArchitectureNode => n !== undefined);
    const cacheChildren = childNodes.filter((n) => COMPONENT_SPECS[n.kind].canCache);
    const storageChildren = childNodes.filter((n) => COMPONENT_SPECS[n.kind].canStoreData);
    visited.add(currentId);
    if (cacheChildren.length > 0 && storageChildren.length > 0) {
      // Cache beside storage: reads split hit/miss, writes only ever take the storage path.
      const hitRate = Math.min(0.99, Math.max(0, averageEffectiveCacheHitRate(cacheChildren)));
      const hitReadWeight = readWeight * hitRate;
      cacheHitReadWeight += hitReadWeight;
      for (const cacheNode of cacheChildren) {
        const cacheMetric = metricMap.get(cacheNode.id);
        const hitLatency =
          latency + (cacheMetric?.estimatedLatencyMs ?? 0) + hopLatency(currentId, cacheNode.id);
        const hitPath = [...nextPath, cacheNode.id];
        record(hitLatency, hitPath, hitReadWeight / cacheChildren.length, 0);
        if (hitLatency > worstLatencyMs) {
          worstLatencyMs = hitLatency;
          worstPathIds = hitPath;
        }
      }
      const missReadWeight = readWeight - hitReadWeight;
      for (const storageNode of storageChildren) {
        visit(
          storageNode.id,
          latency + hopLatency(currentId, storageNode.id),
          nextPath,
          missReadWeight / storageChildren.length,
          writeWeight / storageChildren.length,
          visited,
        );
      }
    } else if (COMPONENT_SPECS[node.kind].canCache && storageChildren.length > 0) {
      // Cache inline in front of storage: a hit ends at this node, a miss (and every write)
      // carries on down the chain and pays the storage hop.
      const hitRate = Math.min(0.99, Math.max(0, getEffectiveCacheHitRate(node)));
      const hitReadWeight = readWeight * hitRate;
      cacheHitReadWeight += hitReadWeight;
      record(latency, nextPath, hitReadWeight, 0);
      const missReadWeight = readWeight - hitReadWeight;
      for (const childId of children) {
        visit(
          childId,
          latency + hopLatency(currentId, childId),
          nextPath,
          missReadWeight / children.length,
          writeWeight / children.length,
          visited,
        );
      }
    } else {
      for (const childId of children) {
        visit(
          childId,
          latency + hopLatency(currentId, childId),
          nextPath,
          readWeight / children.length,
          writeWeight / children.length,
          visited,
        );
      }
    }
    visited.delete(currentId);
  };

  const startReadWeight = Math.min(1, Math.max(0, readShare));
  for (const start of starts) {
    const share = 1 / Math.max(1, starts.length);
    visit(start.id, 0, [], startReadWeight * share, (1 - startReadWeight) * share, new Set<string>());
  }

  if (samples.length === 0 || totalWeight <= 0) {
    const fallbackLatencyMs = Math.max(0, worstLatencyMs);
    return {
      p50LatencyMs: fallbackLatencyMs,
      p95LatencyMs: fallbackLatencyMs,
      p99LatencyMs: fallbackLatencyMs,
      p95PathIds: worstPathIds,
      worstLatencyMs: fallbackLatencyMs,
      worstPathIds,
      cacheHitSharePct: 0,
    };
  }

  return {
    p50LatencyMs: weightedPercentile(samples, 0.5).latencyMs,
    p95LatencyMs: weightedPercentile(samples, 0.95).latencyMs,
    p99LatencyMs: weightedPercentile(samples, 0.99).latencyMs,
    p95PathIds: weightedPercentile(samples, 0.95).pathIds,
    worstLatencyMs,
    worstPathIds,
    cacheHitSharePct:
      totalReadWeight > 0 ? Math.round((cacheHitReadWeight / totalReadWeight) * 100) : 0,
  };
}

function worstStatus(statuses: readonly CheckStatus[]): CheckStatus {
  if (statuses.includes('fail')) {
    return 'fail';
  }
  if (statuses.includes('warn')) {
    return 'warn';
  }
  return 'pass';
}

export function runSimulation(
  diagram: DiagramState,
  nowIso: string = new Date().toISOString(),
): Result<SimulationReport, AppError> {
  const validated = validateInputs(diagram);
  if (!validated.ok) {
    return validated;
  }

  const { nodes, edges } = validated.value;
  const req = diagram.requirements;
  const peakReadRps = req.targetReadRps * req.peakMultiplier;
  const peakWriteRps = req.targetWriteRps * req.peakMultiplier;
  const peakTotalRps = peakReadRps + peakWriteRps;

  const { loads, reachableIds } = propagateTraffic(nodes, edges, peakReadRps, peakWriteRps);
  const clusters = diagram.clusters ?? [];
  const killedNodeSet = new Set<string>(diagram.killedNodeIds ?? []);
  const killedClusterSet = new Set<string>(diagram.killedClusterIds ?? []);
  for (const node of nodes) {
    const cluster = findClusterForNode(node, clusters);
    if (cluster && killedClusterSet.has(cluster.id)) {
      killedNodeSet.add(node.id);
    }
  }

  const nodeMetrics: NodeSimulationMetric[] = [];
  const metricMap = new Map<string, NodeSimulationMetric>();
  const singlePointOfFailureIds: string[] = [];

  let totalStorageCapacityGb = 0;
  let estimatedMonthlyCostUsd = 0;

  for (const node of nodes) {
    const isKilled = killedNodeSet.has(node.id);
    const rawLoad = loads.get(node.id) ?? { readRps: 0, writeRps: 0 };
    const hasBloom = (node.config.patterns ?? []).includes('bloom_filter');
    const effectiveRead = hasBloom && COMPONENT_SPECS[node.kind].canStoreData
      ? rawLoad.readRps * 0.85
      : rawLoad.readRps;
    const load: TrafficLoad = { readRps: effectiveRead, writeRps: rawLoad.writeRps };
    const incomingRps = load.readRps + load.writeRps;
    const skewFactor = computeSkewFactor(node);
    const capacityRps = isKilled
      ? 0
      : node.kind === 'client'
        ? Math.max(peakTotalRps, node.config.rpsPerReplica)
        : node.config.replicas * node.config.rpsPerReplica;
    const utilizationPct =
      node.kind === 'client'
        ? 0
        : isKilled
          ? 100
          : Math.min(999, ((incomingRps * skewFactor) / Math.max(1, capacityRps)) * 100);
    const storageTier = node.config.storageTier ?? 'hot';
    const tierLatencyMs =
      COMPONENT_SPECS[node.kind].canStoreData
        ? storageTier === 'cold'
          ? 250
          : storageTier === 'warm'
            ? 25
            : 0
        : 0;
    const tierCostMultiplier =
      COMPONENT_SPECS[node.kind].canStoreData
        ? storageTier === 'cold'
          ? 0.15
          : storageTier === 'warm'
            ? 0.55
            : 1
        : 1;
    const baseLatencyWithOverhead = Math.max(
      0,
      node.config.latencyMs + computePatternAndAlgoLatencyMs(node) + tierLatencyMs,
    );
    const estimatedLatencyMs = computeQueueingLatencyMs(baseLatencyWithOverhead, utilizationPct);
    const storageCapacityGb = computeNodeStorageCapacityGb(node);
    const availabilityPct = isKilled ? 0 : computeEffectiveAvailabilityPct(node);
    const monthlyCostUsd = Math.round(
      node.config.replicas * node.config.costPerReplicaUsd * tierCostMultiplier,
    );

    totalStorageCapacityGb += storageCapacityGb;
    estimatedMonthlyCostUsd += monthlyCostUsd;

    let status: CheckStatus = 'pass';
    let bottleneckReason: string | null = null;

    if (node.kind !== 'client' && node.kind !== 'object_storage' && reachableIds.has(node.id)) {
      if (node.config.replicas <= 1) {
        singlePointOfFailureIds.push(node.id);
      }
    }

    if (isKilled) {
      status = 'fail';
      bottleneckReason = 'Offline due to injected fault (node or zone down).';
    } else if (utilizationPct > 95) {
      status = 'fail';
      const skewNote =
        skewFactor >= 1.3 ? ` (skew ${skewFactor.toFixed(2)}x from sharding/LB strategy)` : '';
      bottleneckReason = `Overloaded at ${formatPct(utilizationPct, 0)} capacity${skewNote} (${formatRps(incomingRps)} vs ${formatRps(capacityRps)}).`;
    } else if (utilizationPct > 75) {
      status = 'warn';
      const skewNote =
        skewFactor >= 1.3 ? ` (includes ${skewFactor.toFixed(2)}x skew)` : '';
      bottleneckReason = `High utilization (${formatPct(utilizationPct, 0)})${skewNote}; latency may spike under bursts.`;
    } else if (node.kind !== 'client' && !reachableIds.has(node.id)) {
      status = 'warn';
      bottleneckReason = 'Not connected to traffic flow.';
    }

    const metric: NodeSimulationMetric = {
      nodeId: node.id,
      label: node.label,
      kind: node.kind,
      incomingRps,
      readRps: load.readRps,
      writeRps: load.writeRps,
      capacityRps,
      utilizationPct,
      estimatedLatencyMs,
      storageCapacityGb,
      availabilityPct,
      monthlyCostUsd,
      status,
      bottleneckReason,
    };
    nodeMetrics.push(metric);
    metricMap.set(node.id, metric);
  }

  const targetTotalRps = req.targetReadRps + req.targetWriteRps;
  const readShare = targetTotalRps > 0 ? req.targetReadRps / targetTotalRps : 1;
  const latencyProfile = findLatencyProfile(nodes, edges, metricMap, reachableIds, clusters, readShare);
  const estimatedP95LatencyMs = Math.round(latencyProfile.p95LatencyMs * 1.15);

  let availabilityFactor = 1;
  for (const nodeId of latencyProfile.worstPathIds) {
    const metric = metricMap.get(nodeId);
    if (metric && metric.kind !== 'client') {
      availabilityFactor *= metric.availabilityPct / 100;
    }
  }
  const estimatedAvailabilityPct = Number((availabilityFactor * 100).toFixed(3));
  const estimatedBandwidthMbps = (peakTotalRps * req.avgPayloadKb * 8) / 1000;

  const overloadedNodes = nodeMetrics.filter((m) => m.utilizationPct > 95);
  const nearLimitNodes = nodeMetrics.filter((m) => m.utilizationPct > 75 && m.utilizationPct <= 95);
  const storageNodes = nodes.filter((n) => COMPONENT_SPECS[n.kind].canStoreData);
  const hasCdn = nodes.some((n) => n.kind === 'cdn' && reachableIds.has(n.id));
  const hasQueue = nodes.some((n) => n.kind === 'message_queue' && reachableIds.has(n.id));
  const hasDisconnected = nodes.some((n) => !reachableIds.has(n.id));

  const checks: RequirementCheck[] = [];

  // 1. Scale / RPS Throughput
  checks.push({
    id: 'check-scale',
    category: 'scale',
    title: 'Peak Traffic & Scale',
    status: overloadedNodes.length > 0 ? 'fail' : nearLimitNodes.length > 0 ? 'warn' : 'pass',
    targetLabel: `${formatRps(peakTotalRps)} peak (${req.peakMultiplier}x)`,
    actualLabel:
      overloadedNodes.length > 0
        ? `${overloadedNodes.length} overloaded node${overloadedNodes.length === 1 ? '' : 's'}`
        : nearLimitNodes.length > 0
          ? `${nearLimitNodes.length} near limit (>75%)`
          : 'All nodes healthy',
    detail:
      overloadedNodes.length > 0
        ? `Bottleneck at ${overloadedNodes.map((n) => n.label).join(', ')}.`
        : nearLimitNodes.length > 0
          ? `Watch utilization on ${nearLimitNodes.map((n) => n.label).join(', ')}.`
          : `All reachable components have headroom at ${formatRps(peakTotalRps)}.`,
    recommendation:
      overloadedNodes.length > 0 || nearLimitNodes.length > 0
        ? 'Increase replica count, raise per-replica RPS capacity, or add a cache / load balancer ahead of the bottleneck.'
        : 'Current replica sizing handles peak traffic comfortably.',
    affectedNodeIds: [...overloadedNodes, ...nearLimitNodes].map((n) => n.nodeId),
  });

  // 2. Data Size / Storage Capacity
  const storageStatus: CheckStatus =
    storageNodes.length === 0
      ? 'fail'
      : totalStorageCapacityGb >= req.totalDataSizeGb
        ? totalStorageCapacityGb >= req.totalDataSizeGb * 1.2
          ? 'pass'
          : 'warn'
        : 'fail';
  checks.push({
    id: 'check-storage',
    category: 'storage',
    title: 'Data Size & Storage Capacity',
    status: storageStatus,
    targetLabel: `${formatStorageGb(req.totalDataSizeGb)} required`,
    actualLabel:
      storageNodes.length === 0
        ? 'No storage layer'
        : `${formatStorageGb(totalStorageCapacityGb)} usable`,
    detail:
      storageNodes.length === 0
        ? 'No persistent database, object storage, or search index is in the architecture.'
        : totalStorageCapacityGb < req.totalDataSizeGb
          ? `Short by ${formatStorageGb(req.totalDataSizeGb - totalStorageCapacityGb)}. Remember: non-sharded replicas duplicate data rather than increasing capacity.`
          : 'Persistent storage capacity covers the required dataset size.',
    recommendation:
      storageStatus === 'pass'
        ? 'Leave at least 20% headroom for index growth and backups.'
        : 'Enable sharding, increase storage per replica, or add Object Storage for large blobs.',
    affectedNodeIds: storageNodes.map((n) => n.id),
  });

  // 3. p95 Latency
  // A hit path ends at the cache it was served from, so read the attribution off the p95 path
  // itself rather than comparing latencies: another slow branch can make a storage path the
  // worst path without the p95 having landed on it.
  const p95EndNode = nodes.find(
    (n) => n.id === latencyProfile.p95PathIds[latencyProfile.p95PathIds.length - 1],
  );
  const p95EndsAtCache = p95EndNode !== undefined && COMPONENT_SPECS[p95EndNode.kind].canCache;
  const cacheTailNote =
    latencyProfile.cacheHitSharePct > 0
      ? ` Cache hits cover ${latencyProfile.cacheHitSharePct}% of reads, so the p95 sits on the ${
          p95EndsAtCache ? 'cache-hit' : 'cache-miss'
        } path.`
      : '';

  const latencyStatus: CheckStatus =
    latencyProfile.p95PathIds.length === 0
      ? 'warn'
      : estimatedP95LatencyMs <= req.maxP95LatencyMs
        ? 'pass'
        : estimatedP95LatencyMs <= req.maxP95LatencyMs * 1.25
          ? 'warn'
          : 'fail';
  checks.push({
    id: 'check-latency',
    category: 'latency',
    title: 'p95 Latency Budget',
    status: latencyStatus,
    targetLabel: `<= ${formatLatencyMs(req.maxP95LatencyMs)}`,
    actualLabel:
      latencyProfile.p95PathIds.length === 0
        ? 'Unconnected path'
        : formatLatencyMs(estimatedP95LatencyMs),
    detail:
      latencyProfile.p95PathIds.length === 0
        ? 'Connect traffic sources through compute and data nodes to measure end-to-end latency.'
        : `Estimated p95 path spans ${latencyProfile.p95PathIds.length} hop${latencyProfile.p95PathIds.length === 1 ? '' : 's'} including queueing overhead.${cacheTailNote}`,
    recommendation:
      latencyStatus === 'pass'
        ? 'Latency is within the target SLA.'
        : latencyProfile.cacheHitSharePct > 0 && !p95EndsAtCache
          ? `Caching absorbs ${latencyProfile.cacheHitSharePct}% of reads, so the tail still reaches storage: raise the hit rate (larger cache, better eviction) or add read replicas.`
          : 'Add Redis caching/CDN on the read path, reduce sync hops, or scale overloaded nodes.',
    affectedNodeIds: latencyProfile.p95PathIds,
  });

  // 4. Availability & SPOF
  const availStatus: CheckStatus =
    estimatedAvailabilityPct < req.minAvailabilityPct
      ? 'fail'
      : singlePointOfFailureIds.length > 0
        ? 'warn'
        : 'pass';
  checks.push({
    id: 'check-availability',
    category: 'availability',
    title: 'Availability & Fault Tolerance',
    status: availStatus,
    targetLabel: `${formatPct(req.minAvailabilityPct, 2)}`,
    actualLabel:
      singlePointOfFailureIds.length > 0
        ? `${formatPct(estimatedAvailabilityPct, 2)} (${singlePointOfFailureIds.length} SPOF)`
        : formatPct(estimatedAvailabilityPct, 2),
    detail:
      singlePointOfFailureIds.length > 0
        ? `Single-replica components risk downtime: ${singlePointOfFailureIds
            .map((id) => nodes.find((n) => n.id === id)?.label ?? id)
            .join(', ')}.`
        : 'No single points of failure detected on the traffic path.',
    recommendation:
      availStatus === 'pass'
        ? 'Redundancy meets the availability target.'
        : 'Run at least 2 replicas for every critical routing, compute, cache, and database component.',
    affectedNodeIds: singlePointOfFailureIds,
  });

  // 5. Topology & Real-World Connection Rules
  const topologyIssues: string[] = [];
  const ruleIssues = validateGraphConnectionRules(nodes, edges);
  const hasRuleFailure = ruleIssues.some((issue) => issue.severity === 'fail');

  if (hasDisconnected) {
    topologyIssues.push('One or more components are disconnected from the traffic flow.');
  }
  if (req.requireAsyncWrite && !hasQueue) {
    topologyIssues.push('Async write buffering is required, but no Message Queue is reachable.');
  }
  if (req.requireCdnForRead && !hasCdn) {
    topologyIssues.push('CDN edge caching is required, but no CDN node is reachable.');
  }
  for (const issue of ruleIssues) {
    topologyIssues.push(issue.message);
  }

  checks.push({
    id: 'check-topology',
    category: 'topology',
    title: 'Architecture Topology',
    status:
      (req.requireAsyncWrite && !hasQueue) || (req.requireCdnForRead && !hasCdn) || hasRuleFailure
        ? 'fail'
        : hasDisconnected || ruleIssues.length > 0
          ? 'warn'
          : 'pass',
    targetLabel: 'Connected & policy-compliant',
    actualLabel:
      topologyIssues.length === 0
        ? 'Valid graph'
        : `${topologyIssues.length} issue${topologyIssues.length === 1 ? '' : 's'}`,
    detail:
      topologyIssues.length === 0
        ? 'Every component participates in the flow and follows realistic wiring rules.'
        : topologyIssues.join(' '),
    recommendation:
      topologyIssues.length === 0
        ? 'Graph structure looks clean.'
        : 'Fix unrealistic direct links (e.g. Client/LB → DB), wire discovery/coordination nodes to real targets, and add required CDN/Queue layers.',
    affectedNodeIds: Array.from(
      new Set([
        ...nodes.filter((n) => !reachableIds.has(n.id)).map((n) => n.id),
        ...ruleIssues.flatMap((i) => i.nodeIds),
      ]),
    ),
  });

  // 6. Bandwidth estimate
  checks.push({
    id: 'check-bandwidth',
    category: 'bandwidth',
    title: 'Network Bandwidth',
    status: estimatedBandwidthMbps > 10000 ? 'warn' : 'pass',
    targetLabel: `${req.avgPayloadKb} KB avg payload`,
    actualLabel: formatBandwidthMbps(estimatedBandwidthMbps),
    detail: `Peak egress across ${formatRps(peakTotalRps)} is approximately ${formatBandwidthMbps(estimatedBandwidthMbps)}.`,
    recommendation:
      estimatedBandwidthMbps > 10000
        ? 'Enable compression, pagination, and CDN offloading to lower origin egress.'
        : 'Network bandwidth sits well within standard cloud egress tiers.',
    affectedNodeIds: [],
  });

  // 7. Concurrency, Race Conditions & Cache Risks
  const raceConditionRisks: string[] = [];
  const multiReplicaWriters = nodes.filter(
    (n) => (n.kind === 'service' || n.kind === 'worker') && n.config.replicas > 1,
  );
  const dbNodes = nodes.filter((n) => COMPONENT_SPECS[n.kind].canStoreData);
  const hasLockOrIdempotency = nodes.some(
    (n) =>
      (n.config.patterns ?? []).includes('idempotency_keys') ||
      (n.config.lockingStrategy !== undefined && n.config.lockingStrategy !== 'none'),
  );
  if (req.requireIdempotency && !hasLockOrIdempotency) {
    raceConditionRisks.push('Idempotency keys or locking strategy required for concurrent writes.');
  } else if (multiReplicaWriters.length > 0 && dbNodes.length > 0 && peakWriteRps >= 2000 && !hasLockOrIdempotency) {
    raceConditionRisks.push(
      'Multiple stateless replicas write concurrently without idempotency keys or optimistic/pessimistic locks.',
    );
  }

  const cacheRisks: string[] = [];
  const cacheNodes = nodes.filter((n) => n.kind === 'cache');
  if (cacheNodes.length > 0 && dbNodes.length > 0 && !nodes.some((n) => (n.config.patterns ?? []).includes('bloom_filter'))) {
    if (peakReadRps >= 20000) {
      cacheRisks.push('Cache penetration / stampede risk at high read QPS without Bloom Filter or singleflight mutex.');
    }
  }
  for (const cacheNode of cacheNodes) {
    const strat = cacheNode.config.cacheStrategy ?? 'cache_aside';
    if (strat === 'write_behind') {
      if (cacheNode.config.replicas <= 1) {
        cacheRisks.push(
          `${cacheNode.label} uses Write-Behind with 1 replica: high risk of losing unflushed writes on crash.`,
        );
      } else {
        cacheRisks.push(
          `${cacheNode.label} uses Write-Behind: monitor async flush lag to avoid data loss on failover.`,
        );
      }
    } else if (strat === 'write_around' && peakReadRps >= 5000) {
      cacheRisks.push(
        `${cacheNode.label} uses Write-Around: recently written keys bypass cache and miss on first read.`,
      );
    } else if (strat === 'write_through' && peakWriteRps >= 5000) {
      cacheRisks.push(
        `${cacheNode.label} uses Write-Through: synchronous dual writes add latency under heavy write traffic.`,
      );
    }
  }

  if (raceConditionRisks.length > 0 || req.requireIdempotency) {
    checks.push({
      id: 'check-concurrency',
      category: 'concurrency',
      title: 'Concurrency & Race Conditions',
      status: req.requireIdempotency && !hasLockOrIdempotency ? 'fail' : raceConditionRisks.length > 0 ? 'warn' : 'pass',
      targetLabel: req.requireIdempotency ? 'Protected writes' : 'Low contention',
      actualLabel: raceConditionRisks.length === 0 ? 'Safe' : `${raceConditionRisks.length} risk`,
      detail:
        raceConditionRisks.length === 0
          ? 'Idempotency keys or locking strategies protect concurrent writes.'
          : raceConditionRisks.join(' '),
      recommendation: 'Enable Idempotency Keys, optimistic locking (version col), or distributed locks on write paths.',
      affectedNodeIds: multiReplicaWriters.map((n) => n.id),
    });
  }

  // 8. Chaos / Fault Injection
  const killedIds = diagram.killedNodeIds ?? [];
  const killedClusterIds = diagram.killedClusterIds ?? [];
  if (killedIds.length > 0 || killedClusterIds.length > 0) {
    const affectedKilled = nodes.filter((n) => killedIds.includes(n.id));
    checks.push({
      id: 'check-chaos',
      category: 'chaos',
      title: 'Chaos / Fault Injection',
      status: affectedKilled.some((n) => n.config.replicas <= 1) ? 'fail' : 'warn',
      targetLabel: 'Graceful degradation',
      actualLabel: `${killedIds.length} node(s), ${killedClusterIds.length} zone(s) faulted`,
      detail:
        affectedKilled.length > 0
          ? `Fault injected on: ${affectedKilled.map((n) => n.label).join(', ')}. Verify failover & circuit breakers.`
          : `${killedClusterIds.length} zone(s) marked down for failover simulation.`,
      recommendation: 'Add Circuit Breaker & Retry, multi-AZ replicas, and graceful fallback paths.',
      affectedNodeIds: killedIds,
    });
  }

  // 9. Cost ceiling check (if configured)
  if (req.maxMonthlyCostUsd !== undefined && req.maxMonthlyCostUsd > 0) {
    const overBudget = estimatedMonthlyCostUsd > req.maxMonthlyCostUsd;
    checks.push({
      id: 'check-cost',
      category: 'cost',
      title: 'Monthly Cost Budget',
      status: overBudget ? 'fail' : 'pass',
      targetLabel: `<= $${Math.round(req.maxMonthlyCostUsd).toLocaleString('en-US')}/mo`,
      actualLabel: `$${Math.round(estimatedMonthlyCostUsd).toLocaleString('en-US')}/mo`,
      detail: overBudget
        ? `Estimated bill exceeds target budget by $${Math.round(estimatedMonthlyCostUsd - req.maxMonthlyCostUsd).toLocaleString('en-US')}/mo.`
        : 'Architecture stays within the target monthly cloud budget.',
      recommendation: 'Right-size replicas, pick higher-RPS runtimes (Go/Rust), or increase cache hit rates.',
      affectedNodeIds: [],
    });
  }

  // 10. Data Freshness / Staleness SLA & Out-of-order streaming sinks
  const hasStreamProc = nodes.some(
    (n) => n.kind === 'stream_processor' || n.kind === 'cdc_connector',
  );
  const hasBatchProc = nodes.some((n) => n.kind === 'batch_processor');
  const unsafeStreamSink = nodes.filter(
    (n) =>
      n.kind === 'stream_processor' &&
      !(n.config.patterns ?? []).includes('idempotency_keys'),
  );
  if (req.maxFreshnessSec !== undefined || unsafeStreamSink.length > 0) {
    const estimatedFreshnessSec = hasStreamProc ? 5 : hasBatchProc ? 3600 : 1;
    const staleViolation =
      req.maxFreshnessSec !== undefined && estimatedFreshnessSec > req.maxFreshnessSec;
    checks.push({
      id: 'check-freshness',
      category: 'freshness',
      title: 'Data Freshness & Out-of-Order Sinks',
      status: staleViolation ? 'fail' : unsafeStreamSink.length > 0 ? 'warn' : 'pass',
      targetLabel:
        req.maxFreshnessSec !== undefined ? `<= ${req.maxFreshnessSec}s lag` : 'Idempotent sinks',
      actualLabel: staleViolation
        ? `~${estimatedFreshnessSec}s (batch lag)`
        : unsafeStreamSink.length > 0
          ? `${unsafeStreamSink.length} non-idempotent processor(s)`
          : `~${estimatedFreshnessSec}s`,
      detail: staleViolation
        ? 'Batch-only pipeline cannot meet the freshness SLA without a CDC / Streaming lane.'
        : unsafeStreamSink.length > 0
          ? 'Stream processor writes without Idempotency Keys — out-of-order retries may overwrite newer documents.'
          : 'Pipeline meets freshness SLA and protects sinks from out-of-order events.',
      recommendation:
        'Add a CDC Connector + Stream Processor (Flink/Kafka Streams) for low staleness and enable Idempotency Keys on sink writers.',
      affectedNodeIds: unsafeStreamSink.map((n) => n.id),
    });
  }

  const estimatedP50LatencyMs = Math.round(latencyProfile.p50LatencyMs * 1.15);
  // The model has no per-request jitter, so p99 keeps a spread above p95 on top of the mixture.
  const estimatedP99LatencyMs = Math.max(
    Math.round(latencyProfile.p99LatencyMs * 1.15),
    Math.round(estimatedP95LatencyMs * 1.35),
  );
  const hasSql = nodes.some((n) => n.kind === 'database_sql');
  const hasNoSql = nodes.some((n) => n.kind === 'database_nosql');
  const hasRaft = nodes.some((n) => (n.config.patterns ?? []).includes('raft_leader'));
  const capClassification = hasRaft || (hasSql && !hasNoSql)
    ? 'CP (Consistency + Partition Tolerance)'
    : hasNoSql
      ? 'AP (Availability + Partition Tolerance)'
      : 'Stateless / Balanced';

  const maxUtil = nodeMetrics.reduce((max, m) => Math.max(max, m.utilizationPct), 0);
  const saturationPct = Number(Math.min(100, maxUtil).toFixed(1));
  const errorRatePct = Number(
    (overloadedNodes.length > 0 ? Math.min(25, (maxUtil - 95) * 0.4 + 1) : killedIds.length > 0 ? 2.5 : 0.01).toFixed(2),
  );

  const passedCount = checks.filter((c) => c.status === 'pass').length;
  const warnedCount = checks.filter((c) => c.status === 'warn').length;
  const failedCount = checks.filter((c) => c.status === 'fail').length;
  const scorePct = Math.round(((passedCount + warnedCount * 0.6) / checks.length) * 100);
  const overallStatus = worstStatus(checks.map((c) => c.status));

  const summary =
    overallStatus === 'pass'
      ? `Architecture passed all ${checks.length} checks (${scorePct}%) at ${formatRps(peakTotalRps)} peak.`
      : overallStatus === 'warn'
        ? `Architecture passed with ${warnedCount} warning${warnedCount === 1 ? '' : 's'} (${scorePct}%). Address warnings before scaling further.`
        : `Architecture failed ${failedCount} requirement${failedCount === 1 ? '' : 's'} (${scorePct}%). Review highlighted bottlenecks and recommendations.`;

  return ok({
    timestampIso: nowIso,
    overallStatus,
    scorePct,
    passedCount,
    warnedCount,
    failedCount,
    peakTotalRps,
    effectiveReadRps: peakReadRps,
    effectiveWriteRps: peakWriteRps,
    totalStorageCapacityGb,
    estimatedP50LatencyMs,
    estimatedP95LatencyMs,
    estimatedP99LatencyMs,
    estimatedAvailabilityPct,
    estimatedBandwidthMbps,
    estimatedMonthlyCostUsd,
    capClassification,
    errorRatePct,
    saturationPct,
    raceConditionRisks,
    cacheRisks,
    singlePointOfFailureIds,
    criticalPathNodeIds: latencyProfile.p95PathIds,
    checks,
    nodeMetrics,
    summary,
  });
}

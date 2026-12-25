export type ThemeMode = 'light' | 'dark';

export type ComponentKind =
  | 'client'
  | 'dns'
  | 'cdn'
  | 'load_balancer'
  | 'api_gateway'
  | 'rate_limiter'
  | 'service'
  | 'cache'
  | 'database_sql'
  | 'database_nosql'
  | 'message_queue'
  | 'object_storage'
  | 'search_index'
  | 'worker';

export type ComponentCategory =
  | 'entry'
  | 'compute'
  | 'data'
  | 'async'
  | 'storage';

export interface ComponentSpec {
  readonly kind: ComponentKind;
  readonly displayName: string;
  readonly shortName: string;
  readonly category: ComponentCategory;
  readonly description: string;
  readonly defaultReplicas: number;
  readonly defaultRpsPerReplica: number;
  readonly defaultLatencyMs: number;
  readonly defaultStorageGbPerReplica: number;
  readonly defaultAvailabilityPct: number;
  readonly defaultCacheHitRate: number;
  readonly defaultCostPerReplicaUsd: number;
  readonly canCache: boolean;
  readonly canStoreData: boolean;
  readonly isAsync: boolean;
  readonly isEntryPoint: boolean;
}

export interface NodeConfig {
  readonly replicas: number;
  readonly rpsPerReplica: number;
  readonly latencyMs: number;
  readonly storageGbPerReplica: number;
  readonly availabilityPct: number;
  readonly cacheHitRate: number;
  readonly costPerReplicaUsd: number;
  readonly replicated: boolean;
  readonly sharded: boolean;
}

export interface ArchitectureNode {
  readonly id: string;
  readonly kind: ComponentKind;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly config: NodeConfig;
}

export type EdgeProtocol = 'HTTPS' | 'gRPC' | 'TCP' | 'Async Queue' | 'Read Replica';

export interface ConnectionEdge {
  readonly id: string;
  readonly sourceId: string;
  readonly targetId: string;
  readonly label: string;
  readonly protocol: EdgeProtocol;
}

export interface CanvasNote {
  readonly id: string;
  readonly text: string;
  readonly x: number;
  readonly y: number;
}

export interface DiagramState {
  readonly version: 1;
  readonly title: string;
  readonly activeChallengeId: string | null;
  readonly nodes: readonly ArchitectureNode[];
  readonly edges: readonly ConnectionEdge[];
  readonly notes: readonly CanvasNote[];
  readonly requirements: SystemRequirements;
}

export interface SystemRequirements {
  readonly name: string;
  readonly targetReadRps: number;
  readonly targetWriteRps: number;
  readonly avgPayloadKb: number;
  readonly totalDataSizeGb: number;
  readonly maxP95LatencyMs: number;
  readonly minAvailabilityPct: number;
  readonly peakMultiplier: number;
  readonly requireAsyncWrite: boolean;
  readonly requireCdnForRead: boolean;
}

export type CheckStatus = 'pass' | 'warn' | 'fail';

export type CheckCategory =
  | 'scale'
  | 'storage'
  | 'latency'
  | 'availability'
  | 'topology'
  | 'bandwidth';

export interface RequirementCheck {
  readonly id: string;
  readonly category: CheckCategory;
  readonly title: string;
  readonly status: CheckStatus;
  readonly targetLabel: string;
  readonly actualLabel: string;
  readonly detail: string;
  readonly recommendation: string;
  readonly affectedNodeIds: readonly string[];
}

export interface NodeSimulationMetric {
  readonly nodeId: string;
  readonly label: string;
  readonly kind: ComponentKind;
  readonly incomingRps: number;
  readonly readRps: number;
  readonly writeRps: number;
  readonly capacityRps: number;
  readonly utilizationPct: number;
  readonly estimatedLatencyMs: number;
  readonly storageCapacityGb: number;
  readonly availabilityPct: number;
  readonly monthlyCostUsd: number;
  readonly status: CheckStatus;
  readonly bottleneckReason: string | null;
}

export interface SimulationReport {
  readonly timestampIso: string;
  readonly overallStatus: CheckStatus;
  readonly scorePct: number;
  readonly passedCount: number;
  readonly warnedCount: number;
  readonly failedCount: number;
  readonly peakTotalRps: number;
  readonly effectiveReadRps: number;
  readonly effectiveWriteRps: number;
  readonly totalStorageCapacityGb: number;
  readonly estimatedP95LatencyMs: number;
  readonly estimatedAvailabilityPct: number;
  readonly estimatedBandwidthMbps: number;
  readonly estimatedMonthlyCostUsd: number;
  readonly singlePointOfFailureIds: readonly string[];
  readonly criticalPathNodeIds: readonly string[];
  readonly checks: readonly RequirementCheck[];
  readonly nodeMetrics: readonly NodeSimulationMetric[];
  readonly summary: string;
}

export interface ChallengePreset {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly difficulty: 'Starter' | 'Intermediate' | 'Advanced';
  readonly requirements: SystemRequirements;
  readonly starterNodes: readonly ArchitectureNode[];
  readonly starterEdges: readonly ConnectionEdge[];
}

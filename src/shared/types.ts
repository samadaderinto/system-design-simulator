import type {
  AuthMode,
  BackpressureStrategy,
  CacheStrategy,
  ConsistencyMode,
  DeliveryGuarantee,
  EvictionPolicy,
  LockingStrategy,
  ReplicationMode,
  StorageEngine,
  TableSchema,
} from './extendedTypes';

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
  | 'worker'
  | 'zookeeper'
  | 'service_discovery'
  | 'service_mesh'
  | 'ingress_controller'
  | 'secrets_kms'
  | 'config_flags'
  | 'connection_pooler'
  | 'scheduler'
  | 'metrics_tsdb'
  | 'tracing'
  | 'log_aggregator'
  | 'identity_provider'
  | 'waf_ddos'
  | 'k8s_control_plane'
  | 'id_generator'
  | 'data_warehouse'
  | 'batch_processor'
  | 'stream_processor'
  | 'cdc_connector'
  | 'block_storage'
  | 'forward_proxy'
  | 'reverse_proxy';

export type ComponentCategory =
  | 'entry'
  | 'compute'
  | 'coordination'
  | 'security'
  | 'observability'
  | 'data'
  | 'async'
  | 'pipelines'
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

export type ShardingStrategy =
  | 'none'
  | 'hash'
  | 'numeric_range'
  | 'alpha_range'
  | 'directory';

export type LoadBalancingAlgorithm =
  | 'round_robin'
  | 'weighted_round_robin'
  | 'least_connections'
  | 'ip_hash'
  | 'consistent_hash';

export type ServiceRuntime =
  | 'go'
  | 'rust'
  | 'cpp'
  | 'nodejs'
  | 'python'
  | 'php'
  | 'ruby'
  | 'java'
  | 'csharp';

export type DistributedPattern =
  | 'consistent_hashing'
  | 'token_bucket'
  | 'sliding_window'
  | 'leaky_bucket'
  | 'circuit_breaker'
  | 'saga_2pc'
  | 'bloom_filter'
  | 'raft_leader'
  | 'idempotency_keys';

export type ClusterKind = 'region' | 'vpc' | 'az' | 'k8s_cluster';

export interface ClusterZone {
  readonly id: string;
  readonly name: string;
  readonly kind: ClusterKind;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type StorageTier = 'hot' | 'warm' | 'cold';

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
  readonly toolId?: string;
  readonly shardingStrategy?: ShardingStrategy;
  readonly shardCount?: number;
  readonly loadBalancingAlgorithm?: LoadBalancingAlgorithm;
  readonly runtime?: ServiceRuntime;
  readonly patterns?: readonly DistributedPattern[];
  readonly cacheStrategy?: CacheStrategy;
  readonly evictionPolicy?: EvictionPolicy;
  readonly deliveryGuarantee?: DeliveryGuarantee;
  readonly backpressure?: BackpressureStrategy;
  readonly replicationMode?: ReplicationMode;
  readonly storageEngine?: StorageEngine;
  readonly storageTier?: StorageTier;
  readonly lockingStrategy?: LockingStrategy;
  readonly consistencyMode?: ConsistencyMode;
  readonly authMode?: AuthMode;
  readonly encryptionAtRest?: boolean;
  readonly dataResidency?: string;
  readonly tag?: string;
  readonly tradeOffNote?: string;
  readonly runbook?: string;
}

export interface ArchitectureNode {
  readonly id: string;
  readonly kind: ComponentKind;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly config: NodeConfig;
}

export type EdgeProtocol =
  | 'HTTPS'
  | 'gRPC'
  | 'gRPC Stream'
  | 'TCP'
  | 'Short Polling'
  | 'Long Polling'
  | 'SSE'
  | 'WebSocket'
  | 'WebRTC'
  | 'GraphQL Sub'
  | 'Webhook'
  | 'CDC (Debezium)'
  | 'Async Queue'
  | 'Read Replica';

export interface ConnectionEdge {
  readonly id: string;
  readonly sourceId: string;
  readonly targetId: string;
  readonly label: string;
  readonly protocol: EdgeProtocol;
  readonly payloadSchema?: string;
}

export interface CanvasNote {
  readonly id: string;
  readonly text: string;
  readonly x: number;
  readonly y: number;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiEndpoint {
  readonly id: string;
  readonly method: HttpMethod;
  readonly path: string;
  readonly description: string;
  readonly requestPayload: string;
  readonly responsePayload: string;
}

export interface DiagramState {
  readonly version: 1;
  readonly title: string;
  readonly activeChallengeId: string | null;
  readonly nodes: readonly ArchitectureNode[];
  readonly edges: readonly ConnectionEdge[];
  readonly notes: readonly CanvasNote[];
  readonly clusters?: readonly ClusterZone[];
  readonly schemas?: readonly TableSchema[];
  readonly apiEndpoints?: readonly ApiEndpoint[];
  readonly killedNodeIds?: readonly string[];
  readonly killedClusterIds?: readonly string[];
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
  readonly maxMonthlyCostUsd?: number;
  readonly maxFreshnessSec?: number;
  readonly requireIdempotency?: boolean;
  readonly requireEncryption?: boolean;
}

export type CheckStatus = 'pass' | 'warn' | 'fail';

export type CheckCategory =
  | 'scale'
  | 'storage'
  | 'latency'
  | 'availability'
  | 'topology'
  | 'bandwidth'
  | 'concurrency'
  | 'cost'
  | 'chaos'
  | 'freshness';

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
  readonly estimatedP50LatencyMs?: number;
  readonly estimatedP95LatencyMs: number;
  readonly estimatedP99LatencyMs?: number;
  readonly estimatedAvailabilityPct: number;
  readonly estimatedBandwidthMbps: number;
  readonly estimatedMonthlyCostUsd: number;
  readonly capClassification?: string;
  readonly errorRatePct?: number;
  readonly saturationPct?: number;
  readonly raceConditionRisks?: readonly string[];
  readonly cacheRisks?: readonly string[];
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

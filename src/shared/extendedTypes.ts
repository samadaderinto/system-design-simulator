export type RealtimeTransport =
  | 'https'
  | 'grpc'
  | 'grpc_stream'
  | 'tcp'
  | 'short_poll'
  | 'long_poll'
  | 'sse'
  | 'websocket'
  | 'webrtc'
  | 'graphql_sub'
  | 'webhook'
  | 'cdc_debezium'
  | 'async_queue'
  | 'read_replica';

export type CacheStrategy =
  | 'cache_aside'
  | 'read_through'
  | 'write_through'
  | 'write_behind'
  | 'write_around';

export type EvictionPolicy = 'lru' | 'lfu' | 'fifo' | 'random' | 'tinylfu';

export type DeliveryGuarantee = 'at_most_once' | 'at_least_once' | 'exactly_once';

export type BackpressureStrategy = 'drop' | 'block' | 'buffer_disk' | 'shed_429';

export type ReplicationMode =
  | 'single_leader_sync'
  | 'single_leader_async'
  | 'semi_sync'
  | 'multi_leader'
  | 'leaderless';

export type StorageEngine = 'btree' | 'lsm_tree';

export type LockingStrategy =
  | 'none'
  | 'optimistic'
  | 'pessimistic'
  | 'distributed_lock'
  | 'serializable';

export type ConsistencyMode = 'strong' | 'eventual' | 'causal' | 'read_your_writes';

export type AuthMode = 'none' | 'jwt' | 'opaque_session' | 'oauth2_oidc' | 'api_key';

export type MultiTenantMode = 'shared_schema' | 'schema_per_tenant' | 'db_per_tenant';

export type ColumnType =
  | 'uuid'
  | 'bigint'
  | 'int'
  | 'varchar'
  | 'text'
  | 'boolean'
  | 'timestamp'
  | 'decimal'
  | 'jsonb'
  | 'blob';

export type IndexType = 'btree' | 'hash' | 'gin' | 'gist' | 'lsm' | 'ttl' | 'partial' | 'covering';

export interface SchemaColumn {
  readonly id: string;
  readonly name: string;
  readonly type: ColumnType;
  readonly nullable: boolean;
  readonly isPrimaryKey: boolean;
  readonly isPartitionKey: boolean;
  readonly isSortKey: boolean;
  readonly referencesTable?: string;
}

export interface SchemaIndex {
  readonly id: string;
  readonly name: string;
  readonly type: IndexType;
  readonly columns: readonly string[];
  readonly unique: boolean;
}

export interface TableSchema {
  readonly id: string;
  readonly name: string;
  readonly engine: 'sql' | 'nosql';
  readonly estimatedRows: number;
  readonly annualGrowthPct: number;
  readonly multiTenant: MultiTenantMode;
  readonly softDelete: boolean;
  readonly columns: readonly SchemaColumn[];
  readonly indexes: readonly SchemaIndex[];
  readonly sampleQueries: readonly string[];
}

export interface SchemaAnalysisResult {
  readonly totalBytesPerRow: number;
  readonly currentStorageGb: number;
  readonly fiveYearStorageGb: number;
  readonly indexOverheadPct: number;
  readonly writeAmplificationFactor: number;
  readonly warnings: readonly string[];
}

export interface BackOfEnvelopeInput {
  readonly dau: number;
  readonly readsPerUserPerDay: number;
  readonly writesPerUserPerDay: number;
  readonly avgRecordBytes: number;
  readonly peakFactor: number;
  readonly retentionYears: number;
  readonly targetAvailabilityPct: number;
  readonly cacheWorkingSetPct: number;
  readonly replicationFactor: number;
  readonly avgLatencyMs: number;
  readonly pollingIntervalSec: number;
  readonly activeClients: number;
  readonly changeEventRatePerSec: number;
}

export interface PollingComparisonRow {
  readonly mode: 'Short Polling' | 'Long Polling' | 'SSE' | 'WebSocket';
  readonly requestsPerSec: number;
  readonly wastedRatioPct: number;
  readonly openConnections: number;
  readonly estMemoryMb: number;
  readonly recommendedFor: string;
}

export interface BackOfEnvelopeOutput {
  readonly avgReadQps: number;
  readonly avgWriteQps: number;
  readonly peakReadQps: number;
  readonly peakWriteQps: number;
  readonly dailyStorageGb: number;
  readonly totalStorageTb: number;
  readonly egressMbps: number;
  readonly cacheRamGb: number;
  readonly littlesLawConcurrency: number;
  readonly annualDowntimeMinutes: number;
  readonly monthlyDowntimeMinutes: number;
  readonly pollingMatrix: readonly PollingComparisonRow[];
}

export interface InterviewScenario {
  readonly id: string;
  readonly title: string;
  readonly difficulty: 'Junior' | 'Mid' | 'Senior' | 'Staff';
  readonly category: string;
  readonly prompt: string;
  readonly targetReadRps: number;
  readonly targetWriteRps: number;
  readonly totalDataSizeGb: number;
  readonly maxP95LatencyMs: number;
  readonly minAvailabilityPct: number;
  readonly avgPayloadKb: number;
  readonly requireAsyncWrite: boolean;
  readonly requireCdnForRead: boolean;
  readonly clarifyingQuestions: readonly { readonly q: string; readonly a: string }[];
  readonly hints: readonly string[];
  readonly twist: string;
  readonly keyComponents: readonly string[];
}

export interface RubricDimension {
  readonly name: string;
  readonly score: number;
  readonly maxScore: number;
  readonly note: string;
}

export interface AutoFixSuggestion {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly actionType: 'scale_replicas' | 'enable_sharding' | 'add_cache' | 'add_queue' | 'add_cdn';
  readonly targetNodeId?: string;
}

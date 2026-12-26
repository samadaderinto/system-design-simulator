import type { CacheStrategy, EvictionPolicy } from './extendedTypes';
import type {
  ClusterKind,
  ComponentKind,
  DistributedPattern,
  LoadBalancingAlgorithm,
  ServiceRuntime,
  ShardingStrategy,
} from './types';

export interface ToolProfile {
  readonly id: string;
  readonly name: string;
  readonly kinds: readonly ComponentKind[];
  readonly rpsPerReplica: number;
  readonly latencyMs: number;
  readonly storageGbPerReplica?: number;
  readonly cacheHitRate?: number;
  readonly availabilityPct?: number;
  readonly costPerReplicaUsd: number;
  readonly note: string;
}

export const TOOL_PROFILES: readonly ToolProfile[] = [
  // Message Queues & Streams
  {
    id: 'kafka',
    name: 'Apache Kafka',
    kinds: ['message_queue'],
    rpsPerReplica: 60000,
    latencyMs: 5,
    availabilityPct: 99.99,
    costPerReplicaUsd: 160,
    note: 'Partitioned commit log, high throughput, replayable consumer groups.',
  },
  {
    id: 'rabbitmq',
    name: 'RabbitMQ',
    kinds: ['message_queue'],
    rpsPerReplica: 15000,
    latencyMs: 4,
    availabilityPct: 99.95,
    costPerReplicaUsd: 110,
    note: 'Flexible AMQP routing, ack/nack, dead-letter queues.',
  },
  {
    id: 'sqs',
    name: 'AWS SQS',
    kinds: ['message_queue'],
    rpsPerReplica: 25000,
    latencyMs: 18,
    availabilityPct: 99.99,
    costPerReplicaUsd: 60,
    note: 'Fully managed queue, higher per-message latency, zero ops.',
  },
  {
    id: 'redis_streams',
    name: 'Redis Streams',
    kinds: ['message_queue'],
    rpsPerReplica: 45000,
    latencyMs: 2,
    availabilityPct: 99.95,
    costPerReplicaUsd: 120,
    note: 'Sub-2ms in-memory stream with consumer groups; limited retention.',
  },
  // SQL Databases
  {
    id: 'postgres',
    name: 'PostgreSQL',
    kinds: ['database_sql'],
    rpsPerReplica: 4000,
    latencyMs: 16,
    storageGbPerReplica: 4000,
    availabilityPct: 99.95,
    costPerReplicaUsd: 260,
    note: 'Strong ACID relational DB with rich indexing & JSONB.',
  },
  {
    id: 'mysql',
    name: 'MySQL',
    kinds: ['database_sql'],
    rpsPerReplica: 4500,
    latencyMs: 14,
    storageGbPerReplica: 4000,
    availabilityPct: 99.95,
    costPerReplicaUsd: 240,
    note: 'Battle-tested OLTP relational store with fast read replicas.',
  },
  {
    id: 'cockroachdb',
    name: 'CockroachDB',
    kinds: ['database_sql'],
    rpsPerReplica: 6000,
    latencyMs: 22,
    storageGbPerReplica: 6000,
    availabilityPct: 99.99,
    costPerReplicaUsd: 340,
    note: 'Distributed SQL using Raft consensus; higher write latency for global ACID.',
  },
  // NoSQL Databases
  {
    id: 'dynamodb',
    name: 'DynamoDB',
    kinds: ['database_nosql'],
    rpsPerReplica: 20000,
    latencyMs: 6,
    storageGbPerReplica: 10000,
    availabilityPct: 99.99,
    costPerReplicaUsd: 230,
    note: 'Serverless key-value & document store with single-digit ms latency.',
  },
  {
    id: 'cassandra',
    name: 'Apache Cassandra',
    kinds: ['database_nosql'],
    rpsPerReplica: 16000,
    latencyMs: 10,
    storageGbPerReplica: 12000,
    availabilityPct: 99.99,
    costPerReplicaUsd: 210,
    note: 'Leaderless AP wide-column store built for massive write scale.',
  },
  {
    id: 'mongodb',
    name: 'MongoDB',
    kinds: ['database_nosql'],
    rpsPerReplica: 8000,
    latencyMs: 12,
    storageGbPerReplica: 6000,
    availabilityPct: 99.95,
    costPerReplicaUsd: 220,
    note: 'Document database with flexible schemas and shard keys.',
  },
  // Caches
  {
    id: 'redis',
    name: 'Redis',
    kinds: ['cache'],
    rpsPerReplica: 50000,
    latencyMs: 2,
    cacheHitRate: 0.82,
    availabilityPct: 99.95,
    costPerReplicaUsd: 110,
    note: 'In-memory data structures, pub/sub, Lua scripting, and locks.',
  },
  {
    id: 'memcached',
    name: 'Memcached',
    kinds: ['cache'],
    rpsPerReplica: 75000,
    latencyMs: 1,
    cacheHitRate: 0.78,
    availabilityPct: 99.95,
    costPerReplicaUsd: 90,
    note: 'Multi-threaded pure key-value cache with ultra-low overhead.',
  },
  // CDN
  {
    id: 'cloudfront',
    name: 'CloudFront / Fastly',
    kinds: ['cdn'],
    rpsPerReplica: 80000,
    latencyMs: 10,
    cacheHitRate: 0.72,
    availabilityPct: 99.99,
    costPerReplicaUsd: 130,
    note: 'Global edge PoPs with TLS offload and stale-while-revalidate.',
  },
  {
    id: 'varnish',
    name: 'Varnish Edge',
    kinds: ['cdn'],
    rpsPerReplica: 45000,
    latencyMs: 6,
    cacheHitRate: 0.65,
    availabilityPct: 99.95,
    costPerReplicaUsd: 95,
    note: 'Self-hosted HTTP accelerator with VCL rules.',
  },
  // Load Balancers
  {
    id: 'nginx',
    name: 'NGINX / Envoy',
    kinds: ['load_balancer'],
    rpsPerReplica: 45000,
    latencyMs: 3,
    availabilityPct: 99.95,
    costPerReplicaUsd: 45,
    note: 'L7 reverse proxy with HTTP/2, gRPC, and active health checks.',
  },
  {
    id: 'alb',
    name: 'Cloud ALB / NLB',
    kinds: ['load_balancer'],
    rpsPerReplica: 80000,
    latencyMs: 4,
    availabilityPct: 99.99,
    costPerReplicaUsd: 60,
    note: 'Managed elastic load balancer with cross-AZ failover.',
  },
  // Coordination & Consensus
  {
    id: 'zookeeper_tool',
    name: 'Apache ZooKeeper',
    kinds: ['zookeeper'],
    rpsPerReplica: 12000,
    latencyMs: 5,
    availabilityPct: 99.99,
    costPerReplicaUsd: 65,
    note: 'Zab consensus for leader election, config, and distributed locks.',
  },
  {
    id: 'etcd',
    name: 'etcd',
    kinds: ['zookeeper'],
    rpsPerReplica: 20000,
    latencyMs: 3,
    availabilityPct: 99.99,
    costPerReplicaUsd: 60,
    note: 'Raft-backed KV store powering Kubernetes control plane & leases.',
  },
  // Service Discovery
  {
    id: 'consul',
    name: 'HashiCorp Consul',
    kinds: ['service_discovery'],
    rpsPerReplica: 50000,
    latencyMs: 2,
    availabilityPct: 99.99,
    costPerReplicaUsd: 45,
    note: 'DNS & HTTP registry with active health checks and KV store.',
  },
  {
    id: 'coredns',
    name: 'CoreDNS / Cloud Map',
    kinds: ['service_discovery'],
    rpsPerReplica: 80000,
    latencyMs: 2,
    availabilityPct: 99.99,
    costPerReplicaUsd: 35,
    note: 'Lightweight DNS-based discovery ideal for Kubernetes & VPCs.',
  },
  // Service Mesh
  {
    id: 'istio',
    name: 'Istio (Envoy)',
    kinds: ['service_mesh'],
    rpsPerReplica: 45000,
    latencyMs: 3,
    availabilityPct: 99.99,
    costPerReplicaUsd: 60,
    note: 'Full-featured L7 mesh: mTLS, canary splits, circuit breakers, OTel.',
  },
  {
    id: 'linkerd',
    name: 'Linkerd',
    kinds: ['service_mesh'],
    rpsPerReplica: 70000,
    latencyMs: 1,
    availabilityPct: 99.99,
    costPerReplicaUsd: 35,
    note: 'Ultra-light Rust micro-proxy with automatic mTLS and low tail latency.',
  },
  // CDC Connectors
  {
    id: 'debezium',
    name: 'Debezium',
    kinds: ['cdc_connector'],
    rpsPerReplica: 25000,
    latencyMs: 7,
    availabilityPct: 99.95,
    costPerReplicaUsd: 65,
    note: 'Open-source log-based CDC streaming Postgres/MySQL WAL to Kafka.',
  },
  {
    id: 'aws_dms',
    name: 'AWS DMS',
    kinds: ['cdc_connector'],
    rpsPerReplica: 18000,
    latencyMs: 15,
    availabilityPct: 99.95,
    costPerReplicaUsd: 90,
    note: 'Managed database migration & continuous replication stream.',
  },
  // Stream Processors
  {
    id: 'flink',
    name: 'Apache Flink',
    kinds: ['stream_processor'],
    rpsPerReplica: 30000,
    latencyMs: 12,
    availabilityPct: 99.95,
    costPerReplicaUsd: 165,
    note: 'True event-at-a-time stateful joins, watermarks, and enrichment.',
  },
  {
    id: 'kafka_streams',
    name: 'Kafka Streams',
    kinds: ['stream_processor'],
    rpsPerReplica: 22000,
    latencyMs: 10,
    availabilityPct: 99.95,
    costPerReplicaUsd: 120,
    note: 'Lightweight JVM library embedded inside microservices using RocksDB.',
  },
  // Batch Processors
  {
    id: 'spark',
    name: 'Apache Spark',
    kinds: ['batch_processor'],
    rpsPerReplica: 15000,
    latencyMs: 45,
    availabilityPct: 99.9,
    costPerReplicaUsd: 140,
    note: 'Distributed batch engine for large joins, backfills, and ETL.',
  },
  {
    id: 'dbt',
    name: 'dbt (SQL Batch)',
    kinds: ['batch_processor'],
    rpsPerReplica: 8000,
    latencyMs: 60,
    availabilityPct: 99.9,
    costPerReplicaUsd: 75,
    note: 'Warehouse-native SQL transformations and materialized views.',
  },
  // Data Warehouses
  {
    id: 'snowflake',
    name: 'Snowflake',
    kinds: ['data_warehouse'],
    rpsPerReplica: 10000,
    latencyMs: 35,
    storageGbPerReplica: 50000,
    availabilityPct: 99.99,
    costPerReplicaUsd: 320,
    note: 'Elastic cloud warehouse separating storage from compute.',
  },
  {
    id: 'bigquery',
    name: 'BigQuery',
    kinds: ['data_warehouse'],
    rpsPerReplica: 12000,
    latencyMs: 40,
    storageGbPerReplica: 100000,
    availabilityPct: 99.99,
    costPerReplicaUsd: 290,
    note: 'Serverless columnar analytics warehouse for petabyte scans.',
  },
  {
    id: 'clickhouse',
    name: 'ClickHouse',
    kinds: ['data_warehouse'],
    rpsPerReplica: 25000,
    latencyMs: 15,
    storageGbPerReplica: 40000,
    availabilityPct: 99.95,
    costPerReplicaUsd: 240,
    note: 'Blazing-fast real-time OLAP columnar store for event analytics.',
  },
  // Block Storage
  {
    id: 'aws_ebs',
    name: 'AWS EBS (gp3/io2)',
    kinds: ['block_storage'],
    rpsPerReplica: 25000,
    latencyMs: 2,
    storageGbPerReplica: 16000,
    availabilityPct: 99.99,
    costPerReplicaUsd: 160,
    note: 'AZ-scoped SSD block volumes ideal for DBs, video chunks, and transcoding workers.',
  },
  {
    id: 'ceph_rbd',
    name: 'Ceph RBD',
    kinds: ['block_storage'],
    rpsPerReplica: 18000,
    latencyMs: 4,
    storageGbPerReplica: 32000,
    availabilityPct: 99.95,
    costPerReplicaUsd: 110,
    note: 'Self-hosted replicated block storage for bare-metal & Kubernetes clusters.',
  },
  // Forward & Reverse Proxies
  {
    id: 'squid_proxy',
    name: 'Squid / Envoy Egress',
    kinds: ['forward_proxy'],
    rpsPerReplica: 30000,
    latencyMs: 4,
    cacheHitRate: 0.25,
    availabilityPct: 99.95,
    costPerReplicaUsd: 40,
    note: 'Outbound forward proxy for client anonymity, filtering, and egress auditing.',
  },
  {
    id: 'nat_proxy',
    name: 'NAT / SOCKS5 Proxy',
    kinds: ['forward_proxy'],
    rpsPerReplica: 45000,
    latencyMs: 2,
    cacheHitRate: 0,
    availabilityPct: 99.99,
    costPerReplicaUsd: 35,
    note: 'High-throughput L4 egress gateway with shared public IP pools.',
  },
  {
    id: 'haproxy',
    name: 'NGINX / HAProxy',
    kinds: ['reverse_proxy'],
    rpsPerReplica: 50000,
    latencyMs: 2,
    cacheHitRate: 0.3,
    availabilityPct: 99.95,
    costPerReplicaUsd: 45,
    note: 'Edge reverse proxy for TLS termination, gzip/Brotli compression, and caching.',
  },
  {
    id: 'caddy',
    name: 'Caddy / Traefik',
    kinds: ['reverse_proxy'],
    rpsPerReplica: 35000,
    latencyMs: 3,
    cacheHitRate: 0.2,
    availabilityPct: 99.95,
    costPerReplicaUsd: 40,
    note: 'Auto-TLS modern reverse proxy with simple routing rules.',
  },
  // Object Storage Hot / Warm / Cold Tiers
  {
    id: 's3_standard_hot',
    name: 'S3 Standard (Hot)',
    kinds: ['object_storage'],
    rpsPerReplica: 25000,
    latencyMs: 25,
    storageGbPerReplica: 1000000,
    availabilityPct: 99.99,
    costPerReplicaUsd: 110,
    note: 'Frequent access, low ms latency, highest storage $/GB.',
  },
  {
    id: 's3_ia_warm',
    name: 'S3 IA (Warm)',
    kinds: ['object_storage'],
    rpsPerReplica: 15000,
    latencyMs: 65,
    storageGbPerReplica: 1000000,
    availabilityPct: 99.9,
    costPerReplicaUsd: 60,
    note: 'Infrequent access tier (~45% cheaper); small retrieval fee & latency.',
  },
  {
    id: 's3_glacier_cold',
    name: 'S3 Glacier (Cold)',
    kinds: ['object_storage'],
    rpsPerReplica: 5000,
    latencyMs: 300,
    storageGbPerReplica: 5000000,
    availabilityPct: 99.99,
    costPerReplicaUsd: 20,
    note: 'Deep archive for compliance, backups, and rarely read media (~85% cheaper).',
  },
];

export function getToolsForKind(kind: ComponentKind): readonly ToolProfile[] {
  return TOOL_PROFILES.filter((tool) => tool.kinds.includes(kind));
}

export function getToolProfileById(id: string | undefined): ToolProfile | undefined {
  if (!id) {
    return undefined;
  }
  return TOOL_PROFILES.find((tool) => tool.id === id);
}

export interface ShardingStrategySpec {
  readonly id: ShardingStrategy;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly skewFactor: number;
  readonly latencyOverheadMs: number;
}

export const SHARDING_STRATEGIES: Readonly<Record<ShardingStrategy, ShardingStrategySpec>> = {
  none: {
    id: 'none',
    label: 'None (Single Partition)',
    shortLabel: 'Unsharded',
    description: 'All reads and writes hit a single primary partition.',
    skewFactor: 1,
    latencyOverheadMs: 0,
  },
  hash: {
    id: 'hash',
    label: 'Hash / Consistent Hashing',
    shortLabel: 'Hash',
    description: 'Evenly distributes keys across shards with minimal rebalancing.',
    skewFactor: 1.05,
    latencyOverheadMs: 1,
  },
  numeric_range: {
    id: 'numeric_range',
    label: 'Numeric Range (e.g. 1–1M)',
    shortLabel: 'Num Range',
    description: 'Fast range scans, but sequential IDs/timestamps create hot shards.',
    skewFactor: 1.45,
    latencyOverheadMs: 1,
  },
  alpha_range: {
    id: 'alpha_range',
    label: 'Alphabetical Range (A–M, N–Z)',
    shortLabel: 'A–Z Range',
    description: 'Human-readable partitions, prone to skew on common starting letters.',
    skewFactor: 1.35,
    latencyOverheadMs: 1,
  },
  directory: {
    id: 'directory',
    label: 'Directory / Lookup Table',
    shortLabel: 'Directory',
    description: 'Flexible placement via lookup service; adds one extra hop.',
    skewFactor: 1.15,
    latencyOverheadMs: 4,
  },
};

export interface LoadBalancingSpec {
  readonly id: LoadBalancingAlgorithm;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly skewFactor: number;
  readonly latencyDeltaMs: number;
}

export const LOAD_BALANCING_ALGORITHMS: Readonly<
  Record<LoadBalancingAlgorithm, LoadBalancingSpec>
> = {
  round_robin: {
    id: 'round_robin',
    label: 'Round Robin',
    shortLabel: 'RR',
    description: 'Cycles through healthy replicas evenly regardless of request cost.',
    skewFactor: 1.1,
    latencyDeltaMs: 1,
  },
  weighted_round_robin: {
    id: 'weighted_round_robin',
    label: 'Weighted Round Robin',
    shortLabel: 'Weighted RR',
    description: 'Routes proportionally to replica capacity weights.',
    skewFactor: 1.02,
    latencyDeltaMs: 0,
  },
  least_connections: {
    id: 'least_connections',
    label: 'Least Connections',
    shortLabel: 'Least Conn',
    description: 'Sends traffic to the replica with the fewest active requests.',
    skewFactor: 1.0,
    latencyDeltaMs: 0,
  },
  ip_hash: {
    id: 'ip_hash',
    label: 'IP Hash (Sticky)',
    shortLabel: 'IP Hash',
    description: 'Pins clients to the same backend; can skew under NAT/mobile traffic.',
    skewFactor: 1.3,
    latencyDeltaMs: 2,
  },
  consistent_hash: {
    id: 'consistent_hash',
    label: 'Consistent Hashing',
    shortLabel: 'CHash',
    description: 'Maximizes cache locality and minimizes reshuffling during scaling.',
    skewFactor: 1.08,
    latencyDeltaMs: 1,
  },
};

export interface ServiceRuntimeSpec {
  readonly id: ServiceRuntime;
  readonly label: string;
  readonly rpsPerReplica: number;
  readonly latencyMs: number;
  readonly costPerReplicaUsd: number;
  readonly note: string;
}

export const SERVICE_RUNTIMES: Readonly<Record<ServiceRuntime, ServiceRuntimeSpec>> = {
  go: {
    id: 'go',
    label: 'Go',
    rpsPerReplica: 6500,
    latencyMs: 14,
    costPerReplicaUsd: 80,
    note: 'Lightweight goroutines, low GC pause, strong RPS per dollar.',
  },
  rust: {
    id: 'rust',
    label: 'Rust',
    rpsPerReplica: 9000,
    latencyMs: 9,
    costPerReplicaUsd: 75,
    note: 'Zero GC overhead, predictable p99 tail latency, peak throughput.',
  },
  cpp: {
    id: 'cpp',
    label: 'C++',
    rpsPerReplica: 10000,
    latencyMs: 7,
    costPerReplicaUsd: 80,
    note: 'Zero GC, bare-metal speed; ideal for HFT, video engines, and game servers.',
  },
  nodejs: {
    id: 'nodejs',
    label: 'Node.js',
    rpsPerReplica: 3800,
    latencyMs: 20,
    costPerReplicaUsd: 85,
    note: 'Fast I/O event loop; CPU-heavy work can block requests.',
  },
  python: {
    id: 'python',
    label: 'Python',
    rpsPerReplica: 1800,
    latencyMs: 28,
    costPerReplicaUsd: 95,
    note: 'Rapid iteration & ML ecosystem; lower concurrency per replica.',
  },
  php: {
    id: 'php',
    label: 'PHP',
    rpsPerReplica: 2400,
    latencyMs: 24,
    costPerReplicaUsd: 80,
    note: 'Shared-nothing request model (FPM / Octane / Laravel); simple scaling, higher per-req overhead.',
  },
  ruby: {
    id: 'ruby',
    label: 'Ruby',
    rpsPerReplica: 1600,
    latencyMs: 30,
    costPerReplicaUsd: 100,
    note: 'Fast product iteration (Rails / Puma); higher memory usage and lower concurrency.',
  },
  java: {
    id: 'java',
    label: 'Java / JVM',
    rpsPerReplica: 5500,
    latencyMs: 18,
    costPerReplicaUsd: 115,
    note: 'High steady-state throughput with higher memory footprint & GC spikes.',
  },
  csharp: {
    id: 'csharp',
    label: 'C# / .NET',
    rpsPerReplica: 5800,
    latencyMs: 16,
    costPerReplicaUsd: 105,
    note: 'Strong Kestrel async performance with balanced memory usage.',
  },
};

export interface DistributedPatternSpec {
  readonly id: DistributedPattern;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly latencyDeltaMs: number;
  readonly availabilityBoostPct: number;
}

export const DISTRIBUTED_PATTERNS: readonly DistributedPatternSpec[] = [
  {
    id: 'consistent_hashing',
    label: 'Consistent Hashing',
    shortLabel: 'CHash',
    description: 'Minimizes key remapping when nodes join or leave.',
    latencyDeltaMs: 1,
    availabilityBoostPct: 0.02,
  },
  {
    id: 'token_bucket',
    label: 'Token Bucket',
    shortLabel: 'Token Bucket',
    description: 'Allows short traffic bursts while enforcing sustained rate limits.',
    latencyDeltaMs: 1,
    availabilityBoostPct: 0.03,
  },
  {
    id: 'sliding_window',
    label: 'Sliding Window',
    shortLabel: 'Slide Win',
    description: 'Accurate rolling-window rate limiting without boundary spikes.',
    latencyDeltaMs: 2,
    availabilityBoostPct: 0.02,
  },
  {
    id: 'leaky_bucket',
    label: 'Leaky Bucket',
    shortLabel: 'Leaky Bucket',
    description: 'Smooths bursty traffic into a steady outflow rate.',
    latencyDeltaMs: 3,
    availabilityBoostPct: 0.02,
  },
  {
    id: 'circuit_breaker',
    label: 'Circuit Breaker & Retry',
    shortLabel: 'CB+Retry',
    description: 'Fails fast when downstreams degrade and retries with backoff.',
    latencyDeltaMs: 1,
    availabilityBoostPct: 0.04,
  },
  {
    id: 'saga_2pc',
    label: 'Saga / 2PC',
    shortLabel: 'Saga/2PC',
    description: 'Coordinates multi-service transactions with compensation or commit.',
    latencyDeltaMs: 8,
    availabilityBoostPct: 0.01,
  },
  {
    id: 'bloom_filter',
    label: 'Bloom Filter',
    shortLabel: 'Bloom',
    description: 'Filters non-existent keys in memory to cut database miss traffic.',
    latencyDeltaMs: 1,
    availabilityBoostPct: 0.01,
  },
  {
    id: 'raft_leader',
    label: 'Raft / Paxos Consensus',
    shortLabel: 'Raft',
    description: 'Quorum-based leader election for strongly consistent metadata.',
    latencyDeltaMs: 5,
    availabilityBoostPct: 0.04,
  },
  {
    id: 'idempotency_keys',
    label: 'Idempotency Keys',
    shortLabel: 'Idempotent',
    description: 'Prevents duplicate writes on retries and network timeouts.',
    latencyDeltaMs: 2,
    availabilityBoostPct: 0.02,
  },
];

export const PATTERN_BY_ID: Readonly<Record<DistributedPattern, DistributedPatternSpec>> =
  Object.fromEntries(DISTRIBUTED_PATTERNS.map((p) => [p.id, p])) as Record<
    DistributedPattern,
    DistributedPatternSpec
  >;

export const CLUSTER_KIND_LABELS: Readonly<Record<ClusterKind, string>> = {
  region: 'Region',
  vpc: 'VPC',
  az: 'Availability Zone',
  k8s_cluster: 'K8s Cluster',
};

export interface CacheStrategySpec {
  readonly id: CacheStrategy;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly latencyDeltaMs: number;
  readonly writeForwardRatio: number;
  readonly dbWriteFactor: number;
  readonly hitRateMultiplier: number;
  readonly stalenessRisk: 'Low' | 'Medium' | 'High';
  readonly dataLossRisk: 'None' | 'High';
}

export const CACHE_STRATEGIES: Readonly<Record<CacheStrategy, CacheStrategySpec>> = {
  cache_aside: {
    id: 'cache_aside',
    label: 'Cache-Aside (Lazy Loading)',
    shortLabel: 'Lazy',
    description:
      'App checks cache first; on miss, reads DB and populates cache. Resilient to cache failure, but cold misses pay DB RTT.',
    latencyDeltaMs: 0,
    writeForwardRatio: 0,
    dbWriteFactor: 1,
    hitRateMultiplier: 1.0,
    stalenessRisk: 'Medium',
    dataLossRisk: 'None',
  },
  read_through: {
    id: 'read_through',
    label: 'Read-Through (Pass-Through Read)',
    shortLabel: 'Read-Thru',
    description:
      'Cache sits inline and transparently loads misses from DB on behalf of the app. Cleaner app code and slightly fewer duplicate fills.',
    latencyDeltaMs: 1,
    writeForwardRatio: 0,
    dbWriteFactor: 1,
    hitRateMultiplier: 1.03,
    stalenessRisk: 'Medium',
    dataLossRisk: 'None',
  },
  write_through: {
    id: 'write_through',
    label: 'Write-Through (Sync)',
    shortLabel: 'Write-Thru',
    description:
      'Writes update cache and DB synchronously before returning. Keeps cache warm and fresh, but adds write latency and cache write load.',
    latencyDeltaMs: 6,
    writeForwardRatio: 1.0,
    dbWriteFactor: 1,
    hitRateMultiplier: 1.08,
    stalenessRisk: 'Low',
    dataLossRisk: 'None',
  },
  write_behind: {
    id: 'write_behind',
    label: 'Write-Behind (Write-Back / Async)',
    shortLabel: 'Write-Back',
    description:
      'Writes hit cache immediately and batch-flush to DB asynchronously. Lowest write latency, but unflushed writes risk loss if cache crashes.',
    latencyDeltaMs: -1,
    writeForwardRatio: 1.0,
    dbWriteFactor: 0.65,
    hitRateMultiplier: 1.1,
    stalenessRisk: 'Low',
    dataLossRisk: 'High',
  },
  write_around: {
    id: 'write_around',
    label: 'Write-Around',
    shortLabel: 'Write-Around',
    description:
      'Writes bypass cache straight to DB to prevent churn from rarely read data, but recently written keys miss on first read.',
    latencyDeltaMs: 0,
    writeForwardRatio: 0,
    dbWriteFactor: 1,
    hitRateMultiplier: 0.88,
    stalenessRisk: 'High',
    dataLossRisk: 'None',
  },
};

export interface EvictionPolicySpec {
  readonly id: EvictionPolicy;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly hitRateBonus: number;
}

export const EVICTION_POLICIES: Readonly<Record<EvictionPolicy, EvictionPolicySpec>> = {
  lru: {
    id: 'lru',
    label: 'LRU (Least Recently Used)',
    shortLabel: 'LRU',
    description: 'Evicts oldest-accessed keys; strong default for temporal locality.',
    hitRateBonus: 0,
  },
  lfu: {
    id: 'lfu',
    label: 'LFU (Least Frequently Used)',
    shortLabel: 'LFU',
    description: 'Evicts lowest-hit keys; excels for stable hot-item workloads.',
    hitRateBonus: 0.04,
  },
  tinylfu: {
    id: 'tinylfu',
    label: 'TinyLFU (W-TinyLFU)',
    shortLabel: 'TinyLFU',
    description: 'Frequency-sketch admission filter + LRU/LFU; resistant to one-hit scans.',
    hitRateBonus: 0.06,
  },
  fifo: {
    id: 'fifo',
    label: 'FIFO (First-In First-Out)',
    shortLabel: 'FIFO',
    description: 'Evicts oldest-inserted keys regardless of read popularity.',
    hitRateBonus: -0.05,
  },
  random: {
    id: 'random',
    label: 'Random',
    shortLabel: 'Random',
    description: 'Zero tracking overhead, lowest hit ratio under skewed traffic.',
    hitRateBonus: -0.08,
  },
};

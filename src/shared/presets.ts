import { createNode } from './catalog';
import type { ChallengePreset, DiagramState, SystemRequirements } from './types';

export const DEFAULT_REQUIREMENTS: SystemRequirements = {
  name: 'Custom Architecture',
  targetReadRps: 5000,
  targetWriteRps: 1000,
  avgPayloadKb: 8,
  totalDataSizeGb: 2000,
  maxP95LatencyMs: 100,
  minAvailabilityPct: 99.9,
  peakMultiplier: 2,
  requireAsyncWrite: false,
  requireCdnForRead: false,
};

export function createEmptyDiagram(): DiagramState {
  return {
    version: 1,
    title: '',
    activeChallengeId: null,
    nodes: [],
    edges: [],
    notes: [],
    clusters: [],
    requirements: DEFAULT_REQUIREMENTS,
  };
}

export const CHALLENGE_PRESETS: readonly ChallengePreset[] = [
  {
    id: 'url-shortener',
    title: 'URL Shortener',
    subtitle: 'Read-heavy link redirection at 10k RPS with sub-50ms p95 latency.',
    difficulty: 'Starter',
    requirements: {
      name: 'URL Shortener',
      targetReadRps: 10000,
      targetWriteRps: 500,
      avgPayloadKb: 2,
      totalDataSizeGb: 5000,
      maxP95LatencyMs: 50,
      minAvailabilityPct: 99.95,
      peakMultiplier: 2,
      requireAsyncWrite: false,
      requireCdnForRead: false,
    },
    starterNodes: [
      createNode('n-client', 'client', 60, 210, { label: 'Web & Mobile Users' }),
      createNode('n-lb', 'load_balancer', 290, 210, { label: 'Load Balancer' }),
      createNode('n-app', 'service', 530, 210, {
        label: 'Shortener API',
        config: { replicas: 8, latencyMs: 12 },
      }),
      createNode('n-cache', 'cache', 790, 110, {
        label: 'Hot Links Cache',
        config: { replicas: 2, cacheHitRate: 0.85, latencyMs: 2 },
      }),
      createNode('n-db', 'database_nosql', 790, 310, {
        label: 'Links Store',
        config: { replicas: 3, sharded: true, storageGbPerReplica: 4000, latencyMs: 8 },
      }),
    ],
    starterEdges: [
      { id: 'e-1', sourceId: 'n-client', targetId: 'n-lb', label: 'HTTPS', protocol: 'HTTPS' },
      { id: 'e-2', sourceId: 'n-lb', targetId: 'n-app', label: 'Route', protocol: 'HTTPS' },
      { id: 'e-3', sourceId: 'n-app', targetId: 'n-cache', label: 'Lookup', protocol: 'TCP' },
      { id: 'e-4', sourceId: 'n-app', targetId: 'n-db', label: 'Miss / Write', protocol: 'TCP' },
    ],
  },
  {
    id: 'social-feed',
    title: 'Social Media Feed',
    subtitle: '50k read RPS, 5k write RPS with fan-out queues and 40 TB storage.',
    difficulty: 'Intermediate',
    requirements: {
      name: 'Social Media Feed',
      targetReadRps: 50000,
      targetWriteRps: 5000,
      avgPayloadKb: 16,
      totalDataSizeGb: 40000,
      maxP95LatencyMs: 120,
      minAvailabilityPct: 99.9,
      peakMultiplier: 2,
      requireAsyncWrite: true,
      requireCdnForRead: true,
    },
    starterNodes: [
      createNode('f-client', 'client', 40, 220, { label: 'App Clients' }),
      createNode('f-cdn', 'cdn', 240, 100, {
        label: 'Media CDN',
        config: { replicas: 4, cacheHitRate: 0.65 },
      }),
      createNode('f-lb', 'load_balancer', 240, 290, {
        label: 'Edge LB',
        config: { replicas: 3, rpsPerReplica: 50000 },
      }),
      createNode('f-api', 'service', 460, 290, {
        label: 'Feed Service',
        config: { replicas: 12, rpsPerReplica: 6000, latencyMs: 18 },
      }),
      createNode('f-cache', 'cache', 700, 150, {
        label: 'Timeline Cache',
        config: { replicas: 4, cacheHitRate: 0.8 },
      }),
      createNode('f-queue', 'message_queue', 700, 320, {
        label: 'Fan-out Queue',
        config: { replicas: 3 },
      }),
      createNode('f-worker', 'worker', 930, 320, {
        label: 'Fan-out Workers',
        config: { replicas: 5, rpsPerReplica: 4000 },
      }),
      createNode('f-db', 'database_nosql', 930, 150, {
        label: 'Posts Store',
        config: { replicas: 6, storageGbPerReplica: 10000, sharded: true },
      }),
    ],
    starterEdges: [
      { id: 'fe-1', sourceId: 'f-client', targetId: 'f-cdn', label: 'Media', protocol: 'HTTPS' },
      { id: 'fe-2', sourceId: 'f-client', targetId: 'f-lb', label: 'API', protocol: 'HTTPS' },
      { id: 'fe-3', sourceId: 'f-lb', targetId: 'f-api', label: 'Forward', protocol: 'HTTPS' },
      { id: 'fe-4', sourceId: 'f-api', targetId: 'f-cache', label: 'Read', protocol: 'TCP' },
      { id: 'fe-5', sourceId: 'f-api', targetId: 'f-queue', label: 'Publish', protocol: 'Async Queue' },
      { id: 'fe-6', sourceId: 'f-queue', targetId: 'f-worker', label: 'Consume', protocol: 'Async Queue' },
      { id: 'fe-7', sourceId: 'f-worker', targetId: 'f-db', label: 'Persist', protocol: 'TCP' },
      { id: 'fe-8', sourceId: 'f-cache', targetId: 'f-db', label: 'Fallback', protocol: 'Read Replica' },
    ],
  },
  {
    id: 'realtime-chat',
    title: 'Realtime Chat App',
    subtitle: 'High-concurrency messaging with durable persistence and low latency.',
    difficulty: 'Advanced',
    requirements: {
      name: 'Realtime Chat App',
      targetReadRps: 30000,
      targetWriteRps: 15000,
      avgPayloadKb: 4,
      totalDataSizeGb: 15000,
      maxP95LatencyMs: 80,
      minAvailabilityPct: 99.95,
      peakMultiplier: 2,
      requireAsyncWrite: true,
      requireCdnForRead: false,
    },
    starterNodes: [
      createNode('c-client', 'client', 50, 220, { label: 'Chat Clients' }),
      createNode('c-lb', 'load_balancer', 270, 220, {
        label: 'WS Load Balancer',
        config: { replicas: 3 },
      }),
      createNode('c-gw', 'api_gateway', 490, 220, {
        label: 'Realtime Gateway',
        config: { replicas: 6, rpsPerReplica: 20000, latencyMs: 6 },
      }),
      createNode('c-mq', 'message_queue', 720, 140, {
        label: 'Message Broker',
        config: { replicas: 4 },
      }),
      createNode('c-cache', 'cache', 720, 310, {
        label: 'Presence Cache',
        config: { replicas: 3, cacheHitRate: 0.75 },
      }),
      createNode('c-db', 'database_nosql', 950, 220, {
        label: 'Messages DB',
        config: { replicas: 5, storageGbPerReplica: 6000, sharded: true, rpsPerReplica: 15000 },
      }),
    ],
    starterEdges: [
      { id: 'ce-1', sourceId: 'c-client', targetId: 'c-lb', label: 'WSS', protocol: 'HTTPS' },
      { id: 'ce-2', sourceId: 'c-lb', targetId: 'c-gw', label: 'Sticky', protocol: 'TCP' },
      { id: 'ce-3', sourceId: 'c-gw', targetId: 'c-mq', label: 'Deliver', protocol: 'Async Queue' },
      { id: 'ce-4', sourceId: 'c-gw', targetId: 'c-cache', label: 'Presence', protocol: 'TCP' },
      { id: 'ce-5', sourceId: 'c-mq', targetId: 'c-db', label: 'Persist', protocol: 'Async Queue' },
    ],
  },
  {
    id: 'airbnb-documents',
    title: 'Airbnb Document Pipeline',
    subtitle: '350M pre-computed documents/day via dual CDC Streaming + Spark Batch lanes.',
    difficulty: 'Advanced',
    requirements: {
      name: 'Airbnb Pre-Computed Documents (350M/day)',
      targetReadRps: 45000,
      targetWriteRps: 4100,
      avgPayloadKb: 12,
      totalDataSizeGb: 35000,
      maxP95LatencyMs: 140,
      minAvailabilityPct: 99.95,
      peakMultiplier: 2,
      requireAsyncWrite: true,
      requireCdnForRead: false,
      maxFreshnessSec: 30,
    },
    starterNodes: [
      createNode('ab-src', 'database_sql', 40, 120, { label: 'Data Sources (OLTP)', config: { replicas: 3, toolId: 'mysql' } }),
      createNode('ab-cdc', 'cdc_connector', 260, 120, { label: 'CDC Kafka Stream', config: { replicas: 3, toolId: 'debezium' } }),
      createNode('ab-proc', 'stream_processor', 480, 120, { label: 'Source Processing', config: { replicas: 4, toolId: 'flink' } }),
      createNode('ab-kafka', 'message_queue', 700, 120, { label: 'Notification Stream', config: { replicas: 4, toolId: 'kafka' } }),
      createNode('ab-enrich', 'stream_processor', 920, 120, { label: 'Enrich Documents', config: { replicas: 4, toolId: 'flink', patterns: ['idempotency_keys'] } }),
      createNode('ab-sink', 'database_nosql', 1140, 190, { label: 'Documents Sink', config: { replicas: 6, storageGbPerReplica: 8000, sharded: true, toolId: 'dynamodb' } }),
      createNode('ab-dw', 'data_warehouse', 260, 320, { label: 'Offline Warehouse', config: { replicas: 2, toolId: 'snowflake', storageGbPerReplica: 50000 } }),
      createNode('ab-spark', 'batch_processor', 540, 320, { label: 'Apache Spark', config: { replicas: 4, toolId: 'spark' } }),
      createNode('ab-biz', 'worker', 820, 320, { label: 'Business Logic', config: { replicas: 4, rpsPerReplica: 3500 } }),
    ],
    starterEdges: [
      { id: 'abe-1', sourceId: 'ab-src', targetId: 'ab-cdc', label: 'WAL', protocol: 'CDC (Debezium)' },
      { id: 'abe-2', sourceId: 'ab-cdc', targetId: 'ab-proc', label: 'CDC Events', protocol: 'Async Queue' },
      {
        id: 'abe-3',
        sourceId: 'ab-proc',
        targetId: 'ab-kafka',
        label: 'Notify',
        protocol: 'Async Queue',
        payloadSchema:
          'NotificationEvent {\n  document_id\n  primary_source_id\n  source_timestamp\n  notification_type\n  mutation_metadata\n}',
      },
      { id: 'abe-4', sourceId: 'ab-kafka', targetId: 'ab-enrich', label: 'Consume', protocol: 'Async Queue' },
      { id: 'abe-5', sourceId: 'ab-enrich', targetId: 'ab-sink', label: 'Upsert Docs', protocol: 'TCP' },
      { id: 'abe-6', sourceId: 'ab-src', targetId: 'ab-dw', label: 'ETL Sync', protocol: 'Async Queue' },
      { id: 'abe-7', sourceId: 'ab-dw', targetId: 'ab-spark', label: 'Batch Read', protocol: 'TCP' },
      { id: 'abe-8', sourceId: 'ab-spark', targetId: 'ab-biz', label: 'Transform', protocol: 'TCP' },
      { id: 'abe-9', sourceId: 'ab-biz', targetId: 'ab-sink', label: 'Backfill', protocol: 'TCP' },
    ],
  },
];

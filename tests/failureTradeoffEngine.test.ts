import { describe, expect, it } from 'vitest';
import {
  analyzeProducerConsumerLag,
  generateFailurePlaybooks,
  REPLICATION_TRADEOFFS,
} from '../src/engines/failureTradeoffEngine';
import { createNode } from '../src/shared/catalog';
import { createEmptyDiagram } from '../src/shared/presets';
import type { DiagramState } from '../src/shared/types';

describe('failureTradeoffEngine', () => {
  it('exposes master-slave, semi-sync, master-master, and leaderless trade-offs', () => {
    const labels = REPLICATION_TRADEOFFS.map((r) => r.label);
    expect(labels.some((l) => l.includes('Master–Slave (Async)'))).toBe(true);
    expect(labels.some((l) => l.includes('Master–Slave (Sync)'))).toBe(true);
    expect(labels.some((l) => l.includes('Master–Master'))).toBe(true);
    expect(labels.some((l) => l.includes('Leaderless'))).toBe(true);
  });

  it('detects slow consumer vs fast producer queue lag', () => {
    const diagram: DiagramState = {
      ...createEmptyDiagram(),
      nodes: [
        createNode('q', 'message_queue', 0, 0, { config: { backpressure: 'buffer_disk' } }),
        createNode('w', 'worker', 240, 0, {
          config: { replicas: 1, rpsPerReplica: 1000 },
        }),
      ],
      edges: [{ id: 'e1', sourceId: 'q', targetId: 'w', label: 'Consume', protocol: 'Async Queue' }],
      requirements: {
        ...createEmptyDiagram().requirements,
        targetWriteRps: 2500,
        peakMultiplier: 2,
      },
    };

    const lag = analyzeProducerConsumerLag(diagram, null);
    expect(lag).toHaveLength(1);
    expect(lag[0]?.producerRps).toBe(5000);
    expect(lag[0]?.consumerRps).toBe(1000);
    expect(lag[0]?.lagPerSec).toBe(4000);
    expect(lag[0]?.status).toBe('critical');
  });

  it('generates DB down, server down, and cache down interview playbooks', () => {
    const diagram: DiagramState = {
      ...createEmptyDiagram(),
      nodes: [
        createNode('svc', 'service', 0, 0, { config: { replicas: 1, rpsPerReplica: 4000 } }),
        createNode('cache', 'cache', 220, 0),
        createNode('db', 'database_sql', 440, 0, {
          config: { replicas: 1, replicationMode: 'multi_leader' },
        }),
      ],
      edges: [],
    };

    const cards = generateFailurePlaybooks(diagram, null);
    expect(cards.some((c) => c.id === 'db-down-db' && c.severity === 'critical')).toBe(true);
    expect(cards.some((c) => c.id === 'svc-down-svc' && c.severity === 'critical')).toBe(true);
    expect(cards.some((c) => c.id === 'cache-down-cache')).toBe(true);
  });
});

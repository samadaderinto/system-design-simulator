import { describe, expect, it } from 'vitest';
import { formatAvailabilityPct } from '../src/engines/format';
import { runSimulation } from '../src/engines/simulationEngine';
import { createNode } from '../src/shared/catalog';

describe('formatAvailabilityPct', () => {
  it('keeps two decimals for ordinary availability', () => {
    expect(formatAvailabilityPct(99.9)).toBe('99.90%');
    expect(formatAvailabilityPct(99.994)).toBe('99.99%');
  });

  it('adds decimals rather than rounding a real value up to a perfect score', () => {
    expect(formatAvailabilityPct(99.997)).toBe('99.997%');
    expect(formatAvailabilityPct(99.9999)).toBe('99.9999%');
    expect(formatAvailabilityPct(99.99999999)).toBe('<100%');
  });

  it('leaves an exactly-100 input visible as 100', () => {
    expect(formatAvailabilityPct(100)).toBe('100.00%');
  });
});

describe('availability of a zero-latency graph', () => {
  it('walks the path even when every hop is 0 ms', () => {
    const zero = (id: string, kind: 'service' | 'database_sql') =>
      createNode(id, kind, 200, 0, {
        config: { replicas: 2, rpsPerReplica: 20000, storageGbPerReplica: 100, latencyMs: 0 },
      });
    const result = runSimulation({
      version: 1,
      title: 'Zero latency',
      activeChallengeId: null,
      notes: [],
      nodes: [createNode('c', 'client', 0, 0), zero('svc', 'service'), zero('db', 'database_sql')],
      edges: [
        { id: 'e1', sourceId: 'c', targetId: 'svc', label: 'HTTPS', protocol: 'HTTPS' },
        { id: 'e3', sourceId: 'svc', targetId: 'db', label: 'TCP', protocol: 'TCP' },
      ],
      requirements: {
        name: 'Zero latency',
        targetReadRps: 12000,
        targetWriteRps: 0,
        avgPayloadKb: 4,
        totalDataSizeGb: 1000,
        maxP95LatencyMs: 100,
        minAvailabilityPct: 99.9,
        peakMultiplier: 1,
        requireAsyncWrite: false,
        requireCdnForRead: false,
      },
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.estimatedAvailabilityPct).toBeLessThan(100);
    const availabilityCheck = result.value.checks.find((c) => c.id === 'check-availability');
    expect(availabilityCheck?.actualLabel).not.toBe('100.00%');
  });
});

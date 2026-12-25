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
  });
});

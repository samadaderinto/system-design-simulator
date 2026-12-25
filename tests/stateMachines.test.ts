import { describe, expect, it } from 'vitest';
import { makeError } from '../src/shared/result';
import {
  transitionSaveState,
  transitionSimulationState,
  type SaveState,
  type SimulationState,
} from '../src/shared/stateMachines';
import { CHALLENGE_PRESETS, createEmptyDiagram } from '../src/shared/presets';
import { runSimulation } from '../src/engines/simulationEngine';

describe('SaveState machine', () => {
  it('follows the valid auto-save lifecycle', () => {
    const idle: SaveState = { kind: 'idle' };
    const dirty = transitionSaveState(idle, { type: 'MARK_DIRTY', nowMs: 100 });
    expect(dirty.ok).toBe(true);
    if (!dirty.ok) return;
    expect(dirty.value.kind).toBe('dirty');

    const saving = transitionSaveState(dirty.value, { type: 'START_SAVE', nowMs: 200 });
    expect(saving.ok).toBe(true);
    if (!saving.ok) return;
    expect(saving.value.kind).toBe('saving');

    const saved = transitionSaveState(saving.value, { type: 'SAVE_SUCCEEDED', nowMs: 300 });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(saved.value.kind).toBe('saved');
  });

  it('rejects invalid transitions explicitly', () => {
    const idle: SaveState = { kind: 'idle' };
    const badStart = transitionSaveState(idle, { type: 'START_SAVE', nowMs: 100 });
    expect(badStart.ok).toBe(false);
    if (!badStart.ok) {
      expect(badStart.error.code).toBe('INVALID_TRANSITION');
    }

    const badFinish = transitionSaveState(idle, { type: 'SAVE_SUCCEEDED', nowMs: 100 });
    expect(badFinish.ok).toBe(false);
  });

  it('supports retrying after a save error', () => {
    const saving: SaveState = { kind: 'saving', startedAtMs: 100 };
    const failed = transitionSaveState(saving, {
      type: 'SAVE_FAILED',
      error: makeError('STORAGE_WRITE_ERROR', 'Quota exceeded'),
    });
    expect(failed.ok).toBe(true);
    if (!failed.ok) return;
    expect(failed.value.kind).toBe('error');

    const retry = transitionSaveState(failed.value, { type: 'START_SAVE', nowMs: 500 });
    expect(retry.ok).toBe(true);
    if (retry.ok) {
      expect(retry.value.kind).toBe('saving');
    }
  });
});

describe('SimulationState machine', () => {
  it('transitions cleanly from idle to completed with a real report', () => {
    const preset = CHALLENGE_PRESETS[0];
    expect(preset).toBeDefined();
    if (!preset) return;

    const simResult = runSimulation({
      ...createEmptyDiagram(),
      nodes: preset.starterNodes,
      edges: preset.starterEdges,
      requirements: preset.requirements,
    });
    expect(simResult.ok).toBe(true);
    if (!simResult.ok) return;

    const idle: SimulationState = { kind: 'idle' };
    const validating = transitionSimulationState(idle, { type: 'BEGIN_VALIDATION' });
    expect(validating.ok).toBe(true);
    if (!validating.ok) return;

    const running = transitionSimulationState(validating.value, {
      type: 'VALIDATION_PASSED',
      nowMs: 10,
    });
    expect(running.ok).toBe(true);
    if (!running.ok) return;

    const completed = transitionSimulationState(running.value, {
      type: 'SIMULATION_COMPLETED',
      report: simResult.value,
    });
    expect(completed.ok).toBe(true);
    if (completed.ok) {
      expect(completed.value.kind).toBe('completed');
    }
  });

  it('rejects completing directly from idle', () => {
    const idle: SimulationState = { kind: 'idle' };
    const invalid = transitionSimulationState(idle, {
      type: 'VALIDATION_PASSED',
      nowMs: 1,
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error.code).toBe('INVALID_TRANSITION');
    }
  });
});

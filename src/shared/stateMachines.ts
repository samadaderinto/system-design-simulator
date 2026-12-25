import { makeError, ok, err, type AppError, type Result } from './result';
import type { SimulationReport } from './types';

export type SaveState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'dirty'; readonly pendingSinceMs: number }
  | { readonly kind: 'saving'; readonly startedAtMs: number }
  | { readonly kind: 'saved'; readonly savedAtMs: number }
  | { readonly kind: 'error'; readonly error: AppError };

export type SaveEvent =
  | { readonly type: 'MARK_DIRTY'; readonly nowMs: number }
  | { readonly type: 'START_SAVE'; readonly nowMs: number }
  | { readonly type: 'SAVE_SUCCEEDED'; readonly nowMs: number }
  | { readonly type: 'SAVE_FAILED'; readonly error: AppError }
  | { readonly type: 'RESET' };

export function transitionSaveState(
  state: SaveState,
  event: SaveEvent,
): Result<SaveState, AppError> {
  switch (event.type) {
    case 'MARK_DIRTY':
      return ok({ kind: 'dirty', pendingSinceMs: event.nowMs });
    case 'START_SAVE':
      if (state.kind !== 'dirty' && state.kind !== 'error') {
        return err(
          makeError(
            'INVALID_TRANSITION',
            `Cannot start save from state "${state.kind}".`,
          ),
        );
      }
      return ok({ kind: 'saving', startedAtMs: event.nowMs });
    case 'SAVE_SUCCEEDED':
      if (state.kind !== 'saving') {
        return err(
          makeError(
            'INVALID_TRANSITION',
            `Cannot mark save succeeded from state "${state.kind}".`,
          ),
        );
      }
      return ok({ kind: 'saved', savedAtMs: event.nowMs });
    case 'SAVE_FAILED':
      if (state.kind !== 'saving') {
        return err(
          makeError(
            'INVALID_TRANSITION',
            `Cannot mark save failed from state "${state.kind}".`,
          ),
        );
      }
      return ok({ kind: 'error', error: event.error });
    case 'RESET':
      return ok({ kind: 'idle' });
  }
}

export type SimulationState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'validating' }
  | { readonly kind: 'running'; readonly startedAtMs: number }
  | { readonly kind: 'completed'; readonly report: SimulationReport }
  | { readonly kind: 'failed'; readonly error: AppError };

export type SimulationEvent =
  | { readonly type: 'BEGIN_VALIDATION' }
  | { readonly type: 'VALIDATION_PASSED'; readonly nowMs: number }
  | { readonly type: 'SIMULATION_COMPLETED'; readonly report: SimulationReport }
  | { readonly type: 'SIMULATION_FAILED'; readonly error: AppError }
  | { readonly type: 'RESET' };

export function transitionSimulationState(
  state: SimulationState,
  event: SimulationEvent,
): Result<SimulationState, AppError> {
  switch (event.type) {
    case 'BEGIN_VALIDATION':
      return ok({ kind: 'validating' });
    case 'VALIDATION_PASSED':
      if (state.kind !== 'validating') {
        return err(
          makeError(
            'INVALID_TRANSITION',
            `Cannot start simulation run from state "${state.kind}".`,
          ),
        );
      }
      return ok({ kind: 'running', startedAtMs: event.nowMs });
    case 'SIMULATION_COMPLETED':
      if (state.kind !== 'running' && state.kind !== 'validating') {
        return err(
          makeError(
            'INVALID_TRANSITION',
            `Cannot complete simulation from state "${state.kind}".`,
          ),
        );
      }
      return ok({ kind: 'completed', report: event.report });
    case 'SIMULATION_FAILED':
      if (state.kind !== 'validating' && state.kind !== 'running') {
        return err(
          makeError(
            'INVALID_TRANSITION',
            `Cannot fail simulation from state "${state.kind}".`,
          ),
        );
      }
      return ok({ kind: 'failed', error: event.error });
    case 'RESET':
      return ok({ kind: 'idle' });
  }
}

export type CanvasToolMode = 'select' | 'connect' | 'pan' | 'text';

export type WorkspaceTab = 'whiteboard' | 'requirements' | 'report';

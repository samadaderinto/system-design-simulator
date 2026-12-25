export type AppErrorCode =
  | 'INVALID_TRANSITION'
  | 'VALIDATION_ERROR'
  | 'STORAGE_READ_ERROR'
  | 'STORAGE_WRITE_ERROR'
  | 'IMPORT_PARSE_ERROR'
  | 'SIMULATION_ERROR'
  | 'NOT_FOUND';

export interface AppError {
  readonly code: AppErrorCode;
  readonly message: string;
  readonly cause?: unknown;
}

export type Result<T, E = AppError> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E = AppError>(error: E): Result<never, E> {
  return { ok: false, error };
}

export function makeError(
  code: AppErrorCode,
  message: string,
  cause?: unknown,
): AppError {
  if (cause === undefined) {
    return { code, message };
  }
  return { code, message, cause };
}

import { createEmptyDiagram } from '../shared/presets';
import { err, makeError, ok, type AppError, type Result } from '../shared/result';
import type { DiagramState, ThemeMode } from '../shared/types';

export const DIAGRAM_STORAGE_KEY = 'system-design-simulator:diagram:v1';
export const THEME_STORAGE_KEY = 'system-design-simulator:theme:v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseDiagramJson(raw: string): Result<DiagramState, AppError> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (cause: unknown) {
    return err(makeError('IMPORT_PARSE_ERROR', 'Invalid JSON format.', cause));
  }

  if (!isRecord(parsed)) {
    return err(makeError('IMPORT_PARSE_ERROR', 'Diagram file must be a JSON object.'));
  }

  if (parsed['version'] !== 1) {
    return err(makeError('IMPORT_PARSE_ERROR', 'Unsupported diagram version.'));
  }

  if (
    !Array.isArray(parsed['nodes']) ||
    !Array.isArray(parsed['edges']) ||
    !Array.isArray(parsed['notes']) ||
    !isRecord(parsed['requirements'])
  ) {
    return err(
      makeError('IMPORT_PARSE_ERROR', 'Diagram JSON is missing nodes, edges, notes, or requirements.'),
    );
  }

  return ok(parsed as unknown as DiagramState);
}

export function loadDiagramFromStorage(): Result<DiagramState, AppError> {
  try {
    const raw = window.localStorage.getItem(DIAGRAM_STORAGE_KEY);
    if (!raw) {
      return ok(createEmptyDiagram());
    }
    return parseDiagramJson(raw);
  } catch (cause: unknown) {
    return err(makeError('STORAGE_READ_ERROR', 'Unable to read saved diagram from localStorage.', cause));
  }
}

export function saveDiagramToStorage(diagram: DiagramState): Result<void, AppError> {
  try {
    const serialized = JSON.stringify(diagram);
    window.localStorage.setItem(DIAGRAM_STORAGE_KEY, serialized);
    return ok(undefined);
  } catch (cause: unknown) {
    return err(makeError('STORAGE_WRITE_ERROR', 'Unable to auto-save diagram to localStorage.', cause));
  }
}

export function loadThemeFromStorage(): ThemeMode {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'dark' || raw === 'light') {
      return raw;
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch (cause: unknown) {
    console.warn('Failed to read theme preference from localStorage:', cause);
    return 'light';
  }
}

export function saveThemeToStorage(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (cause: unknown) {
    console.warn('Failed to save theme preference to localStorage:', cause);
  }
}

export function exportDiagramJson(diagram: DiagramState): string {
  return JSON.stringify(diagram, null, 2);
}

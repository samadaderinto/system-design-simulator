import type { Version } from '../shared/lab';
import { parseDiagramJson } from './storage';
import { ok, err, makeError, type Result } from '../shared/result';
const key: string = 'strata:versions:1';
export function versions(): Result<Version[]> {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    if (Array.isArray(data)) {
      const list: Version[] = [];
      for (const entry of data as unknown[]) {
        if (
          !entry ||
          typeof entry !== 'object' ||
          !('name' in entry) ||
          typeof entry.name !== 'string' ||
          !('saved' in entry) ||
          typeof entry.saved !== 'number' ||
          !('diagram' in entry)
        )
          return err(makeError('IMPORT_PARSE_ERROR', 'Invalid version.'));
        const parsed = parseDiagramJson(JSON.stringify(entry.diagram));
        if (!parsed.ok) return parsed;
        list.push({
          name: entry.name,
          saved: entry.saved,
          diagram: parsed.value,
          ...('level' in entry && typeof entry.level === 'number' ? { level: entry.level } : {}),
        });
      }
      return ok(list);
    }
    return err(makeError('STORAGE_READ_ERROR', 'Invalid history.'));
  } catch (cause: unknown) {
    return err(makeError('STORAGE_READ_ERROR', 'Could not load history.', cause));
  }
}
export function persist(list: Version[]): Result<Version[]> {
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
    return ok(list);
  } catch (cause: unknown) {
    return err(makeError('STORAGE_WRITE_ERROR', 'Storage full. Delete an older snapshot.', cause));
  }
}

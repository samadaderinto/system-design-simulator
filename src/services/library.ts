import { DIAGRAM_STORAGE_KEY, parseDiagramJson } from './storage';
import { err, ok, makeError, type Result } from '../shared/result';
import type { DiagramState } from '../shared/types';
export interface Design {
  readonly id: string;
  readonly diagram: DiagramState;
  readonly updated: number;
  readonly pinned: boolean;
  readonly trashed: boolean;
}
const prefix: string = 'strata:design:1:';
export function writeDesign(file: Design): Result<Design> {
  try {
    const raw: string = JSON.stringify(file);
    const valid = parseDiagramJson(JSON.stringify(file.diagram));
    if (!valid.ok) return valid;
    window.localStorage.setItem(prefix + file.id, raw);
    return ok(file);
  } catch (cause: unknown) {
    return err(
      makeError(
        'STORAGE_WRITE_ERROR',
        'Could not save this design. Check local storage space or export a JSON copy.',
        cause,
      ),
    );
  }
}
export function createDesign(diagram: DiagramState): Result<Design> {
  return writeDesign({
    id: crypto.randomUUID(),
    diagram,
    pinned: false,
    trashed: false,
    updated: Date.now(),
  });
}
export function readLibrary(): Result<{ files: Design[]; invalid: number }> {
  try {
    const store: Storage = window.localStorage;
    const files: Design[] = [];
    let invalid = 0;
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const f: unknown = JSON.parse(store.getItem(key) ?? 'null');
        if (
          !f ||
          typeof f !== 'object' ||
          !('id' in f) ||
          typeof f.id !== 'string' ||
          prefix + f.id !== key ||
          !('diagram' in f) ||
          !('updated' in f) ||
          typeof f.updated !== 'number' ||
          !('pinned' in f) ||
          typeof f.pinned !== 'boolean' ||
          !('trashed' in f) ||
          typeof f.trashed !== 'boolean'
        ) {
          invalid++;
          continue;
        }
        const parsed = parseDiagramJson(JSON.stringify(f.diagram));
        if (!parsed.ok) {
          invalid++;
          continue;
        }
        files.push({
          id: f.id,
          diagram: parsed.value,
          updated: f.updated,
          pinned: f.pinned,
          trashed: f.trashed,
        });
      } catch (cause: unknown) {
        if (!(cause instanceof SyntaxError)) throw cause;
        invalid++;
      }
    }
    const old = store.getItem(DIAGRAM_STORAGE_KEY);
    if (old && !store.getItem(prefix + 'legacy')) {
      const parsed = parseDiagramJson(old);
      if (parsed.ok)
        files.push({
          id: 'legacy',
          updated: 0,
          diagram: parsed.value,
          pinned: false,
          trashed: false,
        });
      else invalid++;
    }
    return ok({ files, invalid });
  } catch (cause: unknown) {
    return err(makeError('STORAGE_READ_ERROR', 'Cannot read the design library.', cause));
  }
}

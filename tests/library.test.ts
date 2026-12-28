import { it, expect } from 'vitest';
import { createDesign, writeDesign, readLibrary } from '../src/services/library';
import { createEmptyDiagram } from '../src/shared/presets';
import { saveDiagramToStorage } from '../src/services/storage';
it('preserves legacy boards and keeps duplicate titles independent', () => {
  window.localStorage.clear();
  const d = { ...createEmptyDiagram(), title: 'Original' };
  expect(saveDiagramToStorage(d).ok).toBe(true);
  const next = createDesign(d);
  if (!next.ok) throw Error(next.error.message);
  expect(writeDesign({ ...next.value, trashed: true }).ok).toBe(true);
  const r = readLibrary();
  if (!r.ok) throw Error(r.error.message);
  expect(r.value.files).toHaveLength(2);
  expect(r.value.files.find((f) => f.id === 'legacy')?.trashed).toBe(false);
  expect(r.value.files.find((f) => f.id === next.value.id)?.trashed).toBe(true);
});

import { expect, it } from 'vitest';
import { templateIcons } from '../src/modules/home/Home';
import { CHALLENGE_PRESETS } from '../src/shared/presets';

it('assigns a distinct icon to every library template', () => {
  const icons = CHALLENGE_PRESETS.map(preset => templateIcons[preset.id]);
  expect(icons).not.toContain(undefined);
  expect(new Set(icons).size).toBe(icons.length);
});

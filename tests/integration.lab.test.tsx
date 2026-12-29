import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { App } from '../src/App';
function click(name: string): void {
  const dialog = document.querySelector('dialog');
  const scope = dialog ? within(dialog) : screen;
  const button = scope.queryByText(name, { selector: 'button' }) ??
    scope.getByRole('button', { name });
  fireEvent.click(button);
}

beforeEach(() => {
  window.localStorage.clear();
  render(<App />);
  click('New design');
  click('Try URL Shortener');
});

async function openLab(): Promise<HTMLElement> {
  click('Learning lab');
  // Let React commit the real lazy module before checking the accessible dialog.
  await act(async () => { await vi.dynamicImportSettled(); });
  return screen.getByRole('dialog', { name: 'Learning lab' });
}

it('traces repeated requests and steps through the timeline', async () => {
  const area = within(await openLab());
  click('Send request');
  expect(area.getByText('MISS')).toBeVisible();
  click('Send request');
  expect(area.getByText('HIT')).toBeVisible();
  click('Timeline');
  click('Next step');
  expect(area.getByText(/1s · Baseline/)).toBeVisible();
});

it('explores the database, component explanations and challenges', async () => {
  const area = within(await openLab());
  click('Playgrounds');
  click('Insert / update');
  click('Replicate');
  click('Read key');
  expect(area.getByRole('status')).toHaveTextContent('Ada');
  click('Explain');
  expect(area.getByText('Without this component')).toBeVisible();
  click('Challenges');
  expect(area.getByText(/Level 1 ·/)).toBeVisible();
});

it('reopens a saved snapshot and undoes its restoration', async () => {
  const area = within(await openLab());
  click('Versions');
  fireEvent.change(area.getByLabelText('Version name'), { target: { value: 'Initial' } });
  click('Save snapshot');
  click('Close learning lab');
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.change(screen.getByLabelText('Diagram title'), { target: { value: 'Changed' } });
  await openLab();
  click('Versions');
  expect(screen.getByLabelText('Saved version')).toHaveDisplayValue(/Initial ·/);
  click('Restore to board');
  expect(screen.getByLabelText('Diagram title')).toHaveValue('URL Shortener');
  fireEvent.keyDown(window, { key: 'z', metaKey: true });
  expect(screen.getByLabelText('Diagram title')).toHaveValue('Changed');
  expect(screen.getAllByTestId(/^canvas-node-/)).toHaveLength(5);
});

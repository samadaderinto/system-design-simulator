import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { App } from '../src/App';
it('explores a live board and reopens its stored version', async () => {
  window.localStorage.clear();
  render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'New design' }));
  const click = (name: string): void => {
    const dialog = document.querySelector('dialog');
    fireEvent.click(
      dialog ? within(dialog).getByRole('button', { name }) : screen.getByRole('button', { name }),
    );
  };
  click('Try URL Shortener');
  click('Learning lab');
  const area = within(await screen.findByRole('dialog'));
  click('Send request');
  expect(area.getByText('MISS')).toBeVisible();
  click('Send request');
  expect(area.getByText('HIT')).toBeVisible();
  click('Timeline');
  click('Next step');
  expect(area.getByText(/1s · Baseline/)).toBeVisible();
  click('Playgrounds');
  click('Insert / update');
  click('Replicate');
  click('Read key');
  expect(area.getByRole('status')).toHaveTextContent('Ada');
  click('Explain');
  expect(area.getByText('Without this component')).toBeVisible();
  click('Challenges');
  expect(area.getByText(/Level 1 ·/)).toBeVisible();
  click('Versions');
  fireEvent.change(area.getByLabelText('Version name'), { target: { value: 'Initial' } });
  click('Save snapshot');
  click('Close learning lab');
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.change(screen.getByLabelText('Diagram title'), { target: { value: 'Changed' } });
  click('Learning lab');
  await screen.findByRole('dialog');
  click('Versions');
  expect(screen.getByLabelText('Saved version')).toHaveDisplayValue(/Initial ·/);
  click('Restore to board');
  expect(screen.getByLabelText('Diagram title')).toHaveValue('URL Shortener');
  fireEvent.keyDown(window, { key: 'z', metaKey: true });
  expect(screen.getByLabelText('Diagram title')).toHaveValue('Changed');
  expect(screen.getAllByTestId(/^canvas-node-/)).toHaveLength(5);
});

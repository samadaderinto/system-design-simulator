import { it, expect } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { App } from '../src/App';
it('flushes immediate navigation, searches and restores an independent board', () => {
  window.localStorage.clear();
  render(<App />);
  for (const name of ['My designs', 'Pinned', 'Trash']) {
    expect(screen.getByRole('button', {name}).querySelector('svg')).toBeInTheDocument();
  }
  const click = (name: string): void => {
    fireEvent.click(screen.getByRole('button', { name }));
  };
  click('New design');
  fireEvent.change(screen.getByLabelText('Diagram title'), { target: { value: 'First' } });
  fireEvent.change(screen.getByLabelText('Search components'), { target: { value: 'rEdIs' } });
  expect(screen.queryByText('Load Balancer')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Redis Cache/ }));
  click('New design');
  expect(screen.queryByTestId(/^canvas-node-/)).toBeNull();
  click('Home');
  click('Pin First');
  click('Pinned');
  expect(screen.queryByText('Untitled design')).toBeNull();
  click('Trash First');
  click('Trash');
  click('Restore');
  click('My designs');
  click('Open First');
  expect(screen.getAllByTestId(/^canvas-node-/)).toHaveLength(1);
});

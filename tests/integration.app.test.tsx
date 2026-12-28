import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from '../src/App';

describe('System Design Simulator integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 1280,
    });
  });

  it('starts with a clean empty whiteboard and no pre-filled nodes', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'New design' }));
    expect(screen.getByText('Start with a clean whiteboard')).toBeInTheDocument();
    expect(screen.queryByTestId(/^canvas-node-/)).not.toBeInTheDocument();
  });

  it('loads a starter preset, runs simulation, and displays pass/fail checks', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'New design' }));
    fireEvent.click(screen.getByRole('button', { name: 'Try URL Shortener' }));
    expect(screen.getAllByTestId(/^canvas-node-/).length).toBeGreaterThanOrEqual(4);

    fireEvent.click(screen.getByRole('button', { name: 'Simulate' }));
    expect(screen.getByTestId('simulation-summary')).toBeInTheDocument();
    expect(screen.getByTestId('check-scale')).toBeInTheDocument();
    expect(screen.getByTestId('check-storage')).toBeInTheDocument();
    expect(screen.getByTestId('check-latency')).toBeInTheDocument();
    expect(screen.getByTestId('check-availability')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^edge-particles-/).length).toBeGreaterThan(0);
    expect(screen.getAllByTestId(/^edge-return-particle-/).length).toBeGreaterThan(0);
  });

  it('closes and reopens both sidebars while preserving the diagram', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'New design' }));
    fireEvent.click(screen.getByRole('button', { name: 'Try URL Shortener' }));
    const initialNodeCount = screen.getAllByTestId(/^canvas-node-/).length;

    fireEvent.click(screen.getByRole('button', { name: 'Close components sidebar' }));
    expect(screen.queryByLabelText('Component Palette')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close inspector sidebar' }));
    expect(screen.queryByLabelText('Inspector and Simulation Panel')).not.toBeInTheDocument();

    expect(screen.getAllByTestId(/^canvas-node-/)).toHaveLength(initialNodeCount);

    fireEvent.click(screen.getByRole('button', { name: 'Open components sidebar' }));
    expect(screen.getByLabelText('Component Palette')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open inspector sidebar' }));
    expect(screen.getByLabelText('Inspector and Simulation Panel')).toBeInTheDocument();
  });

  it('supports in-place renaming of a node on double-click and undo/redo', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'New design' }));
    fireEvent.click(screen.getByRole('button', { name: /App Service/i }));
    const labelButton = screen.getByRole('button', { name: 'App Service' });
    fireEvent.doubleClick(labelButton);

    const input = screen.getByLabelText('Node label editor');
    fireEvent.change(input, { target: { value: 'Billing API' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(screen.getByRole('button', { name: 'Billing API' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'App Service' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(screen.getByRole('button', { name: 'Billing API' })).toBeInTheDocument();
  });

  it('toggles dark and light mode classes on the root element', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'New design' }));
    const toggle = screen.getByRole('button', { name: /Switch to dark mode/i });
    fireEvent.click(toggle);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    const lightToggle = screen.getByRole('button', { name: /Switch to light mode/i });
    fireEvent.click(lightToggle);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('selects and disconnects an edge via the disconnect button', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'New design' }));
    fireEvent.click(screen.getByRole('button', { name: 'Try URL Shortener' }));
    const edgeEl = screen.getByTestId('canvas-edge-e-1');
    expect(edgeEl).toBeInTheDocument();

    const edgeButton = screen.getByRole('button', { name: 'HTTPS' });
    fireEvent.pointerDown(edgeButton);
    fireEvent.click(edgeButton);

    const disconnectBtn = screen.getByRole('button', { name: 'Disconnect HTTPS' });
    fireEvent.pointerDown(disconnectBtn);
    fireEvent.click(disconnectBtn);

    expect(screen.queryByTestId('canvas-edge-e-1')).not.toBeInTheDocument();
  });

  it('adds clusters, switches tool/runtime/LB algorithms, and toggles distributed patterns', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'New design' }));
    // Add a cluster zone
    fireEvent.click(screen.getByRole('button', { name: 'Region' }));
    expect(screen.getByTestId(/^canvas-cluster-/)).toBeInTheDocument();

    // Add a Load Balancer and change its algorithm
    fireEvent.click(screen.getByRole('button', { name: /Load Balancer/i }));
    const lbSelect = screen.getByLabelText('Load Balancing Algorithm');
    fireEvent.change(lbSelect, { target: { value: 'least_connections' } });
    expect(screen.getByText('Least Conn')).toBeInTheDocument();

    // Add a Message Queue and swap tool from Kafka to RabbitMQ
    fireEvent.click(screen.getByRole('button', { name: /Message Queue/i }));
    const toolSelect = screen.getByLabelText('Technology / Tool');
    fireEvent.change(toolSelect, { target: { value: 'rabbitmq' } });
    expect(screen.getByText('RabbitMQ', { selector: 'span' })).toBeInTheDocument();

    // Add an App Service, swap runtime to Rust, C++, PHP, Ruby, and toggle a pattern
    fireEvent.click(screen.getByRole('button', { name: /App Service/i }));
    const runtimeSelect = screen.getByLabelText('Language / Runtime');
    fireEvent.change(runtimeSelect, { target: { value: 'cpp' } });
    expect(screen.getByText('C++', { selector: 'span' })).toBeInTheDocument();
    fireEvent.change(runtimeSelect, { target: { value: 'php' } });
    expect(screen.getByText('PHP', { selector: 'span' })).toBeInTheDocument();
    fireEvent.change(runtimeSelect, { target: { value: 'ruby' } });
    expect(screen.getByText('Ruby', { selector: 'span' })).toBeInTheDocument();
    fireEvent.change(runtimeSelect, { target: { value: 'rust' } });
    expect(screen.getByText('Rust', { selector: 'span' })).toBeInTheDocument();

    const patternBtn = screen.getByRole('button', { name: 'CB+Retry' });
    fireEvent.click(patternBtn);
    expect(patternBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens Studio drawer for DB Schema, Calculators, and Command Palette', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'New design' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Studio' }));
    expect(screen.getByRole('dialog', { name: 'Architecture Studio' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '+ short_urls' }));
    expect(screen.getByDisplayValue('short_urls')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Calculators & Polling' }));
    expect(screen.getByText('Short Polling')).toBeInTheDocument();
    expect(screen.getByText('SSE')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close Studio' }));
    expect(screen.queryByRole('dialog', { name: 'Architecture Studio' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open command palette' }));
    expect(screen.getByRole('dialog', { name: 'Command Palette' })).toBeInTheDocument();
  });

  it('adds ZooKeeper, Service Discovery, and Service Mesh and swaps their tools', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'New design' }));
    fireEvent.click(screen.getByRole('button', { name: /ZooKeeper \/ etcd/i }));
    const zkSelect = screen.getByLabelText('Technology / Tool');
    fireEvent.change(zkSelect, { target: { value: 'etcd' } });
    expect(screen.getByText('etcd', { selector: 'span' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Service Discovery/i }));
    expect(screen.getByText('HashiCorp Consul', { selector: 'span' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Service Mesh/i }));
    const meshSelect = screen.getByLabelText('Technology / Tool');
    fireEvent.change(meshSelect, { target: { value: 'linkerd' } });
    expect(screen.getByText('Linkerd', { selector: 'span' })).toBeInTheDocument();
  });

  it('adds Block Storage and creates an API endpoint with sample JSON payload', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'New design' }));
    fireEvent.click(screen.getByRole('button', { name: /Block Storage/i }));
    expect(screen.getByText('AWS EBS (gp3/io2)', { selector: 'span' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open Studio' }));
    fireEvent.click(screen.getByRole('button', { name: 'API Design' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Sample POST /events' }));

    expect(screen.getByDisplayValue('/api/v1/events')).toBeInTheDocument();
    expect(screen.getAllByDisplayValue(/wefrf432/)).toHaveLength(2);
  });

  it('marquee-selects multiple nodes in a box and deletes them with Delete key', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'New design' }));
    fireEvent.click(screen.getByRole('button', { name: 'Try URL Shortener' }));
    const initialNodes = screen.getAllByTestId(/^canvas-node-/);
    expect(initialNodes.length).toBeGreaterThanOrEqual(4);

    const canvas = document.querySelector('[data-canvas-bg="true"]');
    expect(canvas).toBeTruthy();
    if (!canvas) return;

    fireEvent(
      canvas,
      new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 0, clientY: 0 }),
    );
    fireEvent(
      window,
      new MouseEvent('pointermove', { bubbles: true, cancelable: true, button: 0, clientX: 1200, clientY: 600 }),
    );
    expect(screen.getByTestId('marquee-selection-box')).toBeInTheDocument();
    fireEvent(
      window,
      new MouseEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: 1200, clientY: 600 }),
    );

    expect(screen.getByTestId('bulk-selection-bar')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Delete' });

    expect(screen.queryByTestId(/^canvas-node-/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('bulk-selection-bar')).not.toBeInTheDocument();
  });

  it('switches Redis caching strategy and eviction policy and surfaces strategy risks after simulation', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'New design' }));
    fireEvent.click(screen.getByRole('button', { name: 'Try URL Shortener' }));
    fireEvent.pointerDown(screen.getByTestId('canvas-node-n-cache'));

    const strategySelect = screen.getByLabelText('Caching Strategy');
    fireEvent.change(strategySelect, { target: { value: 'write_behind' } });
    expect(screen.getByText('Write-Back', { selector: 'span' })).toBeInTheDocument();

    const evictionSelect = screen.getByLabelText('Eviction Policy');
    fireEvent.change(evictionSelect, { target: { value: 'tinylfu' } });
    expect(evictionSelect).toHaveValue('tinylfu');

    fireEvent.click(screen.getByRole('button', { name: 'Simulate' }));
    const risksPanel = screen.getByTestId('cache-risks-panel');
    expect(risksPanel).toHaveTextContent('Write-Behind');
  });
});

import { useState, useMemo, useEffect, type ReactElement } from 'react';
import { advance, trace, replay } from '../../engines/lab';
import type { DiagramState } from '../../shared/types';
import type { Clock, Incident, Frame, Journey } from '../../shared/lab';
function useClock(
  last: number,
  visible: boolean,
): { index: number; seek: (tick: 'toggle' | 'next' | number) => void; controls: ReactElement } {
  const [clock, set] = useState<Clock>({ kind: 'paused', index: 0 });
  const [speed, rate] = useState<number>(1);
  const seek = (event: 'toggle' | 'next' | number): void =>
    set((prev) => {
      const next = advance(prev, event, last);
      return next.ok ? next.value : prev;
    });
  useEffect(() => {
    if (!visible || clock.kind !== 'playing') return;
    const timer = window.setInterval(() => seek('next'), 800 / speed);
    return () => window.clearInterval(timer);
  }, [visible, clock.kind, last, speed]);
  const index = Math.min(clock.index, last);
  return {
    index,
    seek,
    controls: (
      <div className="tools">
        <button onClick={() => seek(0)}>Rewind</button>
        <button aria-label="Previous step" disabled={!index} onClick={() => seek(index - 1)}>
          ←
        </button>
        <button className="primary" onClick={() => seek('toggle')}>
          {clock.kind === 'playing' ? 'Pause' : 'Play'}
        </button>
        <button aria-label="Next step" disabled={index >= last} onClick={() => seek(index + 1)}>
          →
        </button>
        <input
          type="range"
          aria-label="Simulation position"
          min="0"
          max={last}
          value={index}
          onChange={(e) => seek(+e.target.value)}
        />
        <output>
          {index + 1} / {last + 1}
        </output>
        <label>
          Speed{' '}
          <input
            type="range"
            aria-label="Playback speed"
            min=".25"
            max="4"
            step=".25"
            value={speed}
            onChange={(e) => rate(+e.target.value)}
          />
          {speed}×
        </label>
      </div>
    ),
  };
}
export function Requests({ d, visible }: { d: DiagramState; visible: boolean }): ReactElement {
  const [verb, method] = useState<'GET' | 'POST'>('GET');
  const [key, path] = useState<string>('/abc123');
  const [root, start] = useState<string>(
    d.nodes.find((n) => n.kind === 'client')?.id ?? d.nodes[0]?.id ?? '',
  );
  const [run, save] = useState<Journey | null>(null);
  const [previous, setPrevious] = useState<number | null>(null);
  const { index, seek, controls } = useClock((run?.hops.length ?? 1) - 1, visible);
  const current = run?.hops[index];
  function send(): void {
    const r = trace(d, verb, key, run?.cache ?? [], root);
    if (r.ok) {
      setPrevious(run?.elapsed ?? null);
      save(r.value);
      seek(0);
    }
  }
  return (
    <>
      <p>
        Follow one request along the first responding route. Cache lookups run first. Times use
        configured node latency, without queueing.
      </p>
      <div className="tools">
        <select aria-label="Start at" value={root} onChange={(e) => start(e.target.value)}>
          {d.nodes.map((n) => (
            <option key={n.id} value={n.id}>
              {n.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Method"
          value={verb}
          onChange={(e) => method(e.target.value === 'GET' ? 'GET' : 'POST')}
        >
          <option>GET</option>
          <option>POST</option>
        </select>
        <input aria-label="Request path" value={key} onChange={(e) => path(e.target.value)} />
        <button className="primary" disabled={!root || !key.trim()} onClick={send}>
          Send request
        </button>
        <button
          onClick={() => {
            save(null);
            setPrevious(null);
            seek(0);
          }}
        >
          Clear cache
        </button>
      </div>
      {!root && <p>Add a client and connect a service on your whiteboard first.</p>}
      {run && current && (
        <>
          <h3>
            HTTP {run.status} · {run.elapsed} ms{' '}
            {previous !== null && <small>Previous · {previous} ms</small>}
          </h3>
          {controls}
          <article aria-live="polite">
            <b>
              {current.node} · {current.action}
            </b>
            <p>{current.detail}</p>
            <small>{run.hops.slice(0, index + 1).reduce((a, b) => a + b.ms, 0)} ms elapsed</small>
          </article>
          {run.hops.map((h, i) => (
            <button className="hop" aria-pressed={index === i} key={i} onClick={() => seek(i)}>
              <span>
                {i + 1}　{h.node}
              </span>
              <b>{h.action}</b>
              <span>+{h.ms} ms</span>
            </button>
          ))}
        </>
      )}
    </>
  );
}
const charts = [
  ['cpu', 'CPU proxy', '%'],
  ['memory', 'Memory proxy', '%'],
  ['throughput', 'Served', ' rps'],
  ['errors', 'Errors', '%'],
  ['queue', 'Queue', ' jobs'],
  ['latency', 'p95', ' ms'],
  ['replicas', 'Replicas', ''],
] as const;
function Plot({
  frames,
  index,
  field,
}: {
  frames: Frame[];
  index: number;
  field: (typeof charts)[number];
}): ReactElement {
  const [k, label, unit] = field;
  const max = Math.max(1, ...frames.map((f) => f[k]));
  const y = (v: number): number => 54 - (48 * v) / max;
  const value = frames[index]?.[k] ?? 0;
  return (
    <article>
      <small>{label}</small>
      <strong>
        {value.toLocaleString(undefined, { maximumFractionDigits: 2 })}
        {unit}
      </strong>
      <svg viewBox="0 0 200 60" width="100%" aria-label={label + ' over time'}>
        <rect x="30" y="0" width="80" height="60" fill="currentColor" opacity=".07" />
        <polyline
          points={frames.map((f, i) => i * 5 + ',' + y(f[k])).join(' ')}
          stroke="currentColor"
          fill="none"
          strokeWidth="2"
        />
        <circle cx={index * 5} cy={y(value)} r="4" fill="currentColor" />
      </svg>
    </article>
  );
}
export function Timeline({ d, visible }: { d: DiagramState; visible: boolean }): ReactElement {
  const [incident, pick] = useState<Incident>('Flash crowd');
  const [auto, toggle] = useState<boolean>(true);
  const frames = useMemo(() => replay(d, incident, auto), [d, incident, auto]);
  const { index, seek, controls } = useClock(40, visible && frames.ok);
  const f = frames.ok ? frames.value[index] : undefined;
  return (
    <>
      <div className="tools">
        <select
          aria-label="Incident"
          value={incident}
          onChange={(e) => {
            pick(e.target.value as Incident);
            seek(0);
          }}
        >
          {['Flash crowd', 'Retry storm', 'Cache stampede', 'Cascading outage'].map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={auto}
            onChange={() => {
              toggle(!auto);
              seek(0);
            }}
          />{' '}
          Autoscale compute
        </label>
      </div>
      <p>
        Incident from 6s through 21s ·{' '}
        {
          {
            'Flash crowd': '5× demand',
            'Cascading outage': 'Service fails, then upstream callers fail at 12s',
            'Cache stampede': 'Cold caches forward reads to storage',
            'Retry storm': '80% of failed requests retry after one second',
          }[incident]
        }
      </p>
      {!frames.ok ? (
        <p role="alert">{frames.error.message}</p>
      ) : (
        f && (
          <>
            <h3>
              {index}s · {f.phase} <small>{f.changes.join(' · ')}</small>
            </h3>
            {controls}
            <div className="tiles">
              {charts.map((c) => (
                <Plot key={c[0]} frames={frames.value} index={index} field={c} />
              ))}
            </div>
            <details>
              <summary>Model assumptions</summary>CPU approximates peak saturation. Memory assumes
              20% idle, 55% proportional to CPU and a 1 GB queue buffer. Queue depth pools queue
              arrivals and worker capacity. Failure of a loaded node assumes a required dependency.
              Compute scales every three seconds above 75% or below 45%, between the original size
              and 10×. These are estimates, not machine readings.
            </details>
            {f.report.nodeMetrics.map((m) => (
              <article key={m.nodeId}>
                <b>{m.label}</b> · {Math.round(m.incomingRps)} rps · {Math.round(m.utilizationPct)}%
                utilization · {m.capacityRps.toLocaleString()} rps capacity
                <p>
                  {f.counts[m.nodeId]} replicas　
                  <b>{'● '.repeat(Math.min(f.counts[m.nodeId] ?? 0, 20))}</b>
                </p>
                <p>{m.bottleneckReason}</p>
              </article>
            ))}
          </>
        )
      )}
    </>
  );
}

import { useState, type ReactElement } from 'react';
import type { DiagramState } from '../../shared/types';
const topics = [
  'Database & sharding',
  'Consistent hashing',
  'CAP & partitions',
  'Raft elections',
  'Load balancing',
  'Rate limiting',
  'Saga transactions',
  'Bloom filter',
  'Cache eviction',
  'Event streams',
] as const;
type Topic = (typeof topics)[number];
type Row = { key: string; value: string; copies: number };
function hash(text: string, seed = 7): number {
  return Array.from(text).reduce((n, c) => ((n * 31) ^ c.charCodeAt(0)) >>> 0, seed);
}
function Store({ d }: { d: DiagramState }): ReactElement {
  const db = d.nodes.find((n) => n.kind.startsWith('database'));
  const [count, setCount] = useState<number>(Math.min(8, Math.max(1, db?.config.shardCount ?? 3)));
  const [rows, setRows] = useState<Row[]>([]);
  const [key, setKey] = useState<string>('user-42');
  const [value, setValue] = useState<string>('Ada');
  const [result, setResult] = useState<string>('Insert a record, then replicate or read it.');
  const [indexed, setIndexed] = useState<boolean>(true);
  const [copies, setCopies] = useState<number>(Math.max(1, Math.min(5, db?.config.replicas ?? 2)));
  const shard = (k: string): number => hash(k) % count;
  const part = rows.filter((r) => shard(r.key) === shard(key));
  function read(): void {
    const found = indexed
      ? new Map(part.map((r) => [r.key, r])).get(key)
      : part.find((r) => r.key === key);
    setResult(
      'Shard ' +
        (1 + shard(key)) +
        ' · ' +
        (indexed
          ? '1 index probe'
          : (found ? part.indexOf(found) + 1 : part.length) + ' rows scanned') +
        ' · ' +
        (found?.value ?? 'Not found'),
    );
  }
  return (
    <>
      <p>
        {db?.label ?? 'Practice database'} · {d.schemas?.[0]?.name ?? 'Key / value table'}
      </p>
      <div className="tools">
        <label>
          Shards{' '}
          <input
            type="range"
            min="1"
            max="8"
            value={count}
            onChange={(e) => {
              const next = +e.target.value;
              setResult(
                rows.filter((r) => shard(r.key) !== hash(r.key) % next).length + ' records moved',
              );
              setCount(next);
            }}
          />
          {count}
        </label>
        <label>
          Copies{' '}
          <input
            type="range"
            min="1"
            max="5"
            value={copies}
            onChange={(e) => {
              const n = +e.target.value;
              setCopies(n);
              setRows(rows.map((r) => ({ ...r, copies: Math.min(r.copies, n) })));
            }}
          />
          {copies}
        </label>
        <label>
          <input type="checkbox" checked={indexed} onChange={() => setIndexed(!indexed)} /> Key
          index
        </label>
      </div>
      <div className="tools">
        <input aria-label="Record key" value={key} onChange={(e) => setKey(e.target.value)} />
        <input aria-label="Record value" value={value} onChange={(e) => setValue(e.target.value)} />
        <button
          disabled={!key.trim()}
          onClick={() => {
            setRows([...rows.filter((r) => r.key !== key), { key, value, copies: 1 }]);
            setResult('Primary write on shard ' + (shard(key) + 1));
          }}
        >
          Insert / update
        </button>
        <button
          onClick={() => {
            setRows(rows.map((r) => ({ ...r, copies })));
            setResult('All replicas caught up');
          }}
        >
          Replicate
        </button>
        <button onClick={read}>Read key</button>
      </div>
      <p role="status">{result}</p>
      <div className="tiles">
        {Array.from({ length: count }, (_, i) => (
          <article key={i}>
            <b>Shard {i + 1}</b>
            {rows
              .filter((r) => shard(r.key) === i)
              .map((r) => (
                <button
                  key={r.key}
                  onClick={() => {
                    setKey(r.key);
                    setValue(r.value);
                  }}
                >
                  {r.key} → {r.value} · {'●'.repeat(r.copies)}
                  {'○'.repeat(copies - r.copies)}
                </button>
              ))}
            {indexed && (
              <small>
                Index ·{' '}
                {rows
                  .filter((r) => shard(r.key) === i)
                  .map((r) => r.key)
                  .sort()
                  .join(', ') || 'empty'}
              </small>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
function Ring(): ReactElement {
  const [pos, setPos] = useState<number>(60);
  const [enabled, setEnabled] = useState<boolean>(true);
  const points: number[] = [12, 40, 86, ...(enabled ? [pos] : [])].sort((a, b) => a - b);
  const keys: number[] = Array.from({ length: 24 }, (_, i) => (i * 37) % 100);
  const colors: string[] = ['#818cf8', '#0d9488', '#e09325', '#db6195'];
  const owner = (k: number): number => points.find((p) => p >= k) ?? 12;
  const coord = (k: number, r: number): [number, number] => [
    120 + Math.sin((k * Math.PI) / 50) * r,
    120 - Math.cos((k * Math.PI) / 50) * r,
  ];
  return (
    <>
      <p>Each dot belongs to the next server clockwise. Move D to see which keys change owners.</p>
      <div className="tools">
        <label>
          Server D{' '}
          <input
            type="range"
            min="41"
            max="85"
            value={pos}
            onChange={(e) => setPos(+e.target.value)}
          />
          {pos}
        </label>
        <button onClick={() => setEnabled(!enabled)}>{enabled ? 'Remove' : 'Add'} D</button>
      </div>
      <svg viewBox="0 0 240 240" width="310" style={{ maxWidth: '100%' }}>
        <circle cx="120" cy="120" r="88" stroke="currentColor" fill="none" opacity=".2" />
        {[...keys, ...points].map((k, i) => {
          const [x, y] = coord(k, i < keys.length ? 88 : 108);
          const color = colors[[12, 40, 86, pos].indexOf(owner(k))];
          return i < keys.length ? (
            <circle key={i} cx={x} cy={y} r="4" fill={color} />
          ) : (
            <text key={i} x={x} y={y} fill={color}>
              {'ABCD'[[12, 40, 86, pos].indexOf(k)]}
            </text>
          );
        })}
      </svg>
      <p>{keys.filter((k) => owner(k) === pos).length} of 24 keys reassigned from C to D</p>
    </>
  );
}
function Experiment({ topic }: { topic: Topic }): ReactElement {
  const [step, setStep] = useState<number>(0);
  const [mode, setMode] = useState<number>(0);
  const [key, setKey] = useState<string>('A');
  const [keys, setKeys] = useState<string[]>([]);
  const [fault, setFault] = useState<boolean>(false);
  const [log, setLog] = useState<string[]>([]);
  const [loads, setLoads] = useState<number[]>([0, 0, 0]);
  const [tokens, setTokens] = useState<number>(4);
  const [time, setTime] = useState<number>(0);
  const [consumed, setConsumed] = useState<number>(0);
  const [term, setTerm] = useState<number>(1);
  const record = (s: string): void => setLog([s, ...log].slice(0, 8));
  const options = (names: string[]): ReactElement => (
    <div className="tools">
      {names.map((n, i) => (
        <button
          key={n}
          aria-pressed={i === mode}
          onClick={() => {
            setMode(i);
            setKeys([]);
            setLoads([0, 0, 0]);
            setStep(0);
            setTokens(4);
            setTime(0);
            setLog([]);
          }}
        >
          {n}
        </button>
      ))}
    </div>
  );
  const field: ReactElement = (
    <input aria-label="Key or event" value={key} onChange={(e) => setKey(e.target.value)} />
  );
  const cards = (names: string[]): ReactElement => (
    <div className="tiles">
      {names.map((v, i) => (
        <article key={i}>{v}</article>
      ))}
    </div>
  );
  const toggle = (a: string, b: string): ReactElement => (
    <button
      onClick={() => {
        if (topic === 'CAP & partitions' && fault) setKeys([]);
        setFault(!fault);
      }}
    >
      {fault ? b : a}
    </button>
  );
  function content(): ReactElement {
    switch (topic) {
      case 'CAP & partitions':
        return (
          <>
            {options(['Consistency first', 'Availability first'])}
            <p>Write through the isolated minority. After healing, the newest version wins.</p>
            {toggle('Partition network', 'Heal network')}
            <button
              onClick={() => {
                if (fault && !mode) {
                  record('No quorum · write rejected');
                  return;
                }
                setStep(step + 1);
                if (!fault) setKeys([]);
                else setKeys([...keys, 'pending']);
                record('Committed version ' + (step + 1));
              }}
            >
              Write version
            </button>
            {cards([
              'Minority · v' + step,
              'Majority · v' + (fault ? step - keys.length : step),
              fault ? 'Link down' : 'Connected',
            ])}
          </>
        );
      case 'Raft elections':
        return (
          <>
            <p>
              Five voters require three votes. Logs are equally up to date. Toggle voters, then
              start a new term.
            </p>
            {cards([
              'Term ' + term,
              keys.includes(String(step)) || step === 0 ? 'No online leader' : 'Leader S' + step,
            ])}
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                onClick={() => {
                  const id = String(n);
                  setKeys(keys.includes(id) ? keys.filter((k) => k !== id) : [...keys, id]);
                  if (n === step) setStep(0);
                }}
              >
                S{n} · {keys.includes(String(n)) ? 'offline' : 'online'}
              </button>
            ))}
            <button
              onClick={() => {
                const voters = [1, 2, 3, 4, 5].filter((v) => !keys.includes(String(v)));
                setTerm(term + 1);
                setStep(voters.length >= 3 ? (voters[0] ?? 0) : 0);
                record(
                  voters.length +
                    ' votes · ' +
                    (voters.length >= 3 ? 'majority elected' : 'election timed out'),
                );
              }}
            >
              Start election
            </button>
          </>
        );
      case 'Load balancing':
        return (
          <>
            {options(['Round robin', 'Least connections', 'Sticky key'])}
            {field}
            <button
              onClick={() => {
                const target =
                  mode === 0
                    ? step % 3
                    : mode === 1
                      ? loads.indexOf(Math.min(...loads))
                      : hash(key) % 3;
                setLoads(loads.map((v, i) => v + Number(i === target)));
                setStep(step + 1);
                record(key + ' → server ' + (target + 1));
              }}
            >
              Connect
            </button>
            <p>Click a server to finish a connection.</p>
            {loads.map((v, i) => (
              <button
                key={i}
                onClick={() => setLoads(loads.map((n, j) => Math.max(0, n - Number(i === j))))}
              >
                S{i + 1} · {v} {'●'.repeat(Math.min(12, v))}
              </button>
            ))}
          </>
        );
      case 'Rate limiting':
        return (
          <>
            {options(['Token bucket', 'Fixed window'])}
            <p>Four requests per four seconds. The bucket recovers one token each second.</p>
            {cards(['Time ' + time + 's', tokens + ' remaining'])}
            <button
              onClick={() => {
                record(tokens ? '200 · accepted' : '429 · limited');
                setTokens(Math.max(0, tokens - 1));
              }}
            >
              Request
            </button>
            <button
              onClick={() => {
                setTime(time + 1);
                setTokens(mode ? (time % 4 === 3 ? 4 : tokens) : Math.min(4, tokens + 1));
              }}
            >
              +1 second
            </button>
          </>
        );
      case 'Saga transactions':
        return (
          <>
            <p>Reserve → charge → ship. Fail shipping to run compensating actions in reverse.</p>
            {toggle('Fail shipping', 'Allow shipping')}
            {cards([
              step > 0 && step < 5 ? 'Reserved' : 'Stock free',
              step >= 2 && step <= 3 ? 'Charged' : 'Uncharged',
              step === 3 ? 'Shipped' : step >= 4 ? 'Shipping failed' : 'Pending',
            ])}
            <button
              disabled={step === 3 || step === 5}
              onClick={() => {
                const next = step === 2 && fault ? 4 : step + 1;
                setStep(next);
                record(
                  [
                    '',
                    'Reserved stock',
                    'Charged card',
                    'Shipped',
                    'Shipping failed · refunded card',
                    'Released stock',
                  ][next] ?? '',
                );
              }}
            >
              Next action
            </button>
          </>
        );
      case 'Bloom filter': {
        const bits = (s: string): number[] => [
          hash(s) % 16,
          hash(s, 19) % 16,
          (hash(s, 23) >>> 2) % 16,
        ];
        const used = new Set(keys.flatMap(bits));
        return (
          <>
            <p>Three hash probes per key. Collisions can produce false positives.</p>
            {field}
            <button disabled={!key} onClick={() => setKeys([...keys, key])}>
              Add key
            </button>
            <button
              onClick={() =>
                record(
                  key +
                    ' · ' +
                    (bits(key).every((b) => used.has(b))
                      ? keys.includes(key)
                        ? 'Possibly present · confirmed'
                        : 'False positive'
                      : 'Definitely absent'),
                )
              }
            >
              Probe
            </button>
            <div className="tools">
              {Array.from({ length: 16 }, (_, i) => (
                <code key={i} className={bits(key).includes(i) ? 'lit' : ''}>
                  {i} · {Number(used.has(i))}
                </code>
              ))}
            </div>
          </>
        );
      }
      case 'Cache eviction':
        return (
          <>
            {options(['LRU', 'FIFO'])}
            <p>Three slots, oldest on the left. Try A, B, C, A, D.</p>
            {field}
            <button
              disabled={!key}
              onClick={() => {
                const hit = keys.includes(key);
                record(
                  hit
                    ? 'HIT ' + key
                    : 'MISS ' + key + (keys.length === 3 ? ' · evicted ' + keys[0] : ''),
                );
                if (!hit || !mode) setKeys([...keys.filter((k) => k !== key), key].slice(-3));
              }}
            >
              Access
            </button>
            {cards(keys)}
          </>
        );
      default:
        return (
          <>
            <p>An append-only log retains events after delivery. Rewind the consumer to replay.</p>
            {field}
            <button disabled={!key} onClick={() => setKeys([...keys, key])}>
              Publish event
            </button>
            <button
              disabled={consumed >= keys.length}
              onClick={() => {
                record('Delivered #' + consumed + ' · ' + keys[consumed]);
                setConsumed(consumed + 1);
              }}
            >
              Consume
            </button>
            <button onClick={() => setConsumed(0)}>Rewind</button>
            <p>Lag · {keys.length - consumed}</p>
            {cards(keys.map((k, i) => i + ' · ' + k + (i < consumed ? ' ✓' : ' pending')))}
          </>
        );
    }
  }
  return (
    <>
      {content()}
      <ol aria-live="polite">
        {log.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
    </>
  );
}
export function Playgrounds({ d }: { d: DiagramState }): ReactElement {
  const [topic, setTopic] = useState<Topic>(topics[0]);
  const [reset, setReset] = useState<number>(0);
  return (
    <>
      <div className="tools">
        <select
          aria-label="Playground"
          value={topic}
          onChange={(e) => setTopic(e.target.value as Topic)}
        >
          {topics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button onClick={() => setReset(reset + 1)}>Reset experiment</button>
      </div>
      <small>Independent model · Switching experiments clears this practice data.</small>
      <section key={topic + reset}>
        {topic === topics[0] ? (
          <Store d={d} />
        ) : topic === topics[1] ? (
          <Ring />
        ) : (
          <Experiment topic={topic} />
        )}
      </section>
    </>
  );
}

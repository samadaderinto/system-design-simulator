import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { DiagramState } from '../../shared/types';
import { Playgrounds } from './Playgrounds';
import { Requests, Timeline } from './Run';
import { History, Challenges, Explain } from './Design';
import './lab.css';
const pages = ['Requests', 'Timeline', 'Playgrounds', 'Explain', 'Versions', 'Challenges'] as const;
export function Lab({
  d,
  selected,
  close,
  restore,
}: {
  d: DiagramState;
  selected: string | null;
  close: () => void;
  restore: (d: DiagramState) => void;
}): ReactElement {
  const [tab, set] = useState<(typeof pages)[number]>(selected ? 'Explain' : 'Requests');
  const [visited, visit] = useState<Set<string>>(new Set([tab]));
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog?.showModal) dialog.showModal();
    else dialog?.setAttribute('open', '');
    return () => dialog?.close?.();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Learning lab"
      className="lab"
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <div>
          <small>STRATA　/　{d.title || 'Whiteboard'}</small>
          <h2>Learning lab</h2>
        </div>
        <button onClick={close} aria-label="Close learning lab">
          Close ×
        </button>
      </header>
      <nav>
        {pages.map((v) => (
          <button
            key={v}
            onClick={() => {
              visit(new Set([...visited, v]));
              set(v);
              if (ref.current) ref.current.querySelector('.labBody')!.scrollTop = 0;
            }}
            aria-pressed={tab === v}
          >
            {v}
          </button>
        ))}
      </nav>
      <div className="labBody" key="body">
        <div hidden={tab !== 'Requests'}>
          {visited.has('Requests') && <Requests d={d} visible={tab === 'Requests'} />}
        </div>
        <div hidden={tab !== 'Timeline'}>
          {visited.has('Timeline') && <Timeline d={d} visible={tab === 'Timeline'} />}
        </div>
        <div hidden={tab !== 'Playgrounds'}>
          {visited.has('Playgrounds') && <Playgrounds d={d} />}
        </div>
        {tab === 'Explain' && <Explain d={d} selected={selected} />}
        {tab === 'Versions' && <History d={d} restore={restore} />}
        {tab === 'Challenges' && <Challenges d={d} />}
      </div>
    </dialog>
  );
}

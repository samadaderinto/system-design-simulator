import { useMemo, useState } from 'react';
import { Command, Search, X } from 'lucide-react';
import { COMPONENT_LIST } from '../shared/catalog';
import type { StudioTab } from '../modules/studio/StudioDrawer';
import type { ComponentKind } from '../shared/types';

interface CommandItem {
  readonly id: string;
  readonly label: string;
  readonly group: string;
  readonly action: () => void;
}

interface CommandPaletteProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onAddComponent: (kind: ComponentKind) => void;
  readonly onOpenStudio: (tab: StudioTab) => void;
  readonly onAutoLayout: () => void;
  readonly onRunSimulation: () => void;
  readonly onToggleTheme: () => void;
}

export function CommandPalette({
  isOpen,
  onClose,
  onAddComponent,
  onOpenStudio,
  onAutoLayout,
  onRunSimulation,
  onToggleTheme,
}: CommandPaletteProps) {
  const [query, setQuery] = useState<string>('');

  const items = useMemo<readonly CommandItem[]>(() => {
    const base: CommandItem[] = [
      { id: 'act-sim', label: 'Run Simulation', group: 'Actions', action: onRunSimulation },
      { id: 'act-layout', label: 'Auto-Layout Diagram (Left → Right)', group: 'Actions', action: onAutoLayout },
      { id: 'act-theme', label: 'Toggle Light / Dark Theme', group: 'Actions', action: onToggleTheme },
      { id: 'st-schema', label: 'Open DB Schema Studio', group: 'Studio', action: () => onOpenStudio('schema') },
      { id: 'st-calc', label: 'Open Back-of-the-Envelope & Polling Calculator', group: 'Studio', action: () => onOpenStudio('calculators') },
      { id: 'st-int', label: 'Open Interview Practice (25 Scenarios)', group: 'Studio', action: () => onOpenStudio('interview') },
      { id: 'st-chaos', label: 'Open Chaos & Traffic Scrubber', group: 'Studio', action: () => onOpenStudio('chaos') },
      { id: 'st-exp', label: 'Open Docs & Export (RFC / Mermaid / AI Prompt)', group: 'Studio', action: () => onOpenStudio('export') },
      ...COMPONENT_LIST.map((c) => ({
        id: `add-${c.kind}`,
        label: `Add ${c.displayName}`,
        group: 'Components',
        action: () => onAddComponent(c.kind),
      })),
    ];
    return base;
  }, [onAddComponent, onAutoLayout, onOpenStudio, onRunSimulation, onToggleTheme]);

  if (!isOpen) {
    return null;
  }

  const trimmed = query.trim().toLowerCase();
  const filtered = trimmed
    ? items.filter(
        (item) =>
          item.label.toLowerCase().includes(trimmed) ||
          item.group.toLowerCase().includes(trimmed),
      )
    : items;

  return (
    <div
      role="dialog"
      aria-label="Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 p-4 pt-20 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search components, studio tools, or actions..."
            className="flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching commands.
            </p>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.action();
                  onClose();
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-slate-800 hover:bg-indigo-50 hover:text-indigo-700 dark:text-slate-200 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <Command className="h-3 w-3 text-slate-400" />
                  {item.label}
                </span>
                <span className="text-[10px] text-slate-400">{item.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

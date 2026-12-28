import { useState } from 'react';
import { getToolsForKind } from '../../shared/architectureProfiles';
import { Boxes, Plus, Sparkles, X } from 'lucide-react';
import { ComponentIcon, COMPONENT_STYLES } from '../../components/ComponentIcon';
import { CLUSTER_KIND_LABELS } from '../../shared/architectureProfiles';
import { COMPONENT_CATEGORY_LABELS, COMPONENT_LIST } from '../../shared/catalog';
import { CHALLENGE_PRESETS } from '../../shared/presets';
import type {
  ChallengePreset,
  ClusterKind,
  ComponentCategory,
  ComponentKind,
} from '../../shared/types';

interface PaletteSidebarProps {
  readonly isOpen: boolean;
  readonly activeChallengeId: string | null;
  readonly onClose: () => void;
  readonly onAddComponent: (kind: ComponentKind) => void;
  readonly onAddCluster: (kind: ClusterKind) => void;
  readonly onLoadPreset: (preset: ChallengePreset, includeStarterNodes: boolean) => void;
}

const CLUSTER_KINDS: readonly ClusterKind[] = ['region', 'vpc', 'az', 'k8s_cluster'];

const CATEGORY_ORDER: readonly ComponentCategory[] = [
  'entry',
  'compute',
  'coordination',
  'security',
  'observability',
  'pipelines',
  'data',
  'async',
  'storage',
];

export function PaletteSidebar({
  isOpen,
  activeChallengeId,
  onClose,
  onAddComponent,
  onAddCluster,
  onLoadPreset,
}: PaletteSidebarProps) {
  const [query, search] = useState<string>('');
  const term = query.trim().toLowerCase();
  const matches = COMPONENT_LIST.filter((spec) =>
    [
      spec.displayName,
      spec.shortName,
      spec.kind.replaceAll('_', ' '),
      COMPONENT_CATEGORY_LABELS[spec.category],
      ...getToolsForKind(spec.kind).map((tool) => tool.name),
    ]
      .join(' ')
      .toLowerCase()
      .includes(term),
  );
  const zones = CLUSTER_KINDS.filter((kind) =>
    [kind, CLUSTER_KIND_LABELS[kind]].join(' ').toLowerCase().includes(term),
  );
  if (!isOpen) {
    return null;
  }

  return (
    <aside
      aria-label="Component Palette"
      className="absolute inset-y-0 left-0 z-30 flex w-72 shrink-0 flex-col border-r border-slate-200 bg-white shadow-xl md:static md:z-auto md:shadow-none dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Components</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Tap to place on whiteboard</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close components sidebar"
          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-3 pt-3">
        <input
          type="search"
          aria-label="Search components"
          placeholder="Search components…"
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') search('');
          }}
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        />
      </div>
      <div key={term} className="flex-1 overflow-y-auto px-3 py-3">
        {!matches.length && !zones.length && (
          <p className="text-sm">
            No matching components.{' '}
            <button className="underline" onClick={() => search('')}>
              Clear search
            </button>
          </p>
        )}
        <div className="space-y-4">
          {CATEGORY_ORDER.map((category) => {
            const items = matches.filter((item) => item.category === category);
            if (!items.length) return null;
            return (
              <section key={category}>
                <h3 className="mb-1.5 px-1 text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  {COMPONENT_CATEGORY_LABELS[category]}
                </h3>
                <div className="space-y-1">
                  {items.map((spec) => {
                    const style = COMPONENT_STYLES[spec.kind];
                    return (
                      <button
                        key={spec.kind}
                        type="button"
                        onClick={() => onAddComponent(spec.kind)}
                        className="group flex w-full items-center gap-2.5 rounded-lg border border-transparent px-2 py-2 text-left transition hover:border-slate-200 hover:bg-slate-50 dark:hover:border-slate-700 dark:hover:bg-slate-800/80"
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.badgeBg}`}
                        >
                          <ComponentIcon kind={spec.kind} className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {spec.displayName}
                          </span>
                          <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {spec.defaultReplicas}x · {spec.defaultLatencyMs}ms
                          </span>
                        </span>
                        <Plus className="h-3.5 w-3.5 shrink-0 text-slate-400 transition group-hover:text-slate-700 dark:text-slate-500 dark:group-hover:text-slate-200" />
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        <div
          hidden={!zones.length}
          className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800"
        >
          <div className="mb-2 flex items-center gap-1.5 px-1">
            <Boxes className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            <h3 className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              Clusters &amp; Zones
            </h3>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {zones.map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => onAddCluster(kind)}
                className="flex items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-2 py-1.5 text-[11px] font-medium text-slate-700 transition hover:border-sky-400 hover:bg-sky-50 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
              >
                <Plus className="h-3 w-3 shrink-0" />
                <span className="truncate">{CLUSTER_KIND_LABELS[kind]}</span>
              </button>
            ))}
          </div>
        </div>

        <div hidden={!!term} className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="mb-2 flex items-center gap-1.5 px-1">
            <Sparkles className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
            <h3 className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              Challenge Presets
            </h3>
          </div>
          <div className="space-y-2">
            {CHALLENGE_PRESETS.map((preset) => {
              const isActive = preset.id === activeChallengeId;
              return (
                <div
                  key={preset.id}
                  className={`rounded-lg border p-2.5 transition ${
                    isActive
                      ? 'border-indigo-300 bg-indigo-50/70 dark:border-indigo-700 dark:bg-indigo-950/40'
                      : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {preset.title}
                    </span>
                    <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                      {preset.difficulty}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                    {preset.subtitle}
                  </p>
                  <div className="mt-2 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onLoadPreset(preset, true)}
                      className="flex-1 rounded-md bg-slate-900 px-2 py-1 text-[11px] font-medium text-white transition hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300"
                    >
                      Load starter
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadPreset(preset, false)}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Blank
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}

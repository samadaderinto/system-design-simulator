import { AlertCircle, Check, Cloud, Loader2 } from 'lucide-react';
import type { SaveState } from '../shared/stateMachines';

interface SaveStatusBadgeProps {
  readonly state: SaveState;
}

export function SaveStatusBadge({ state }: SaveStatusBadgeProps) {
  switch (state.kind) {
    case 'idle':
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          data-testid="save-status"
        >
          <Cloud className="h-3.5 w-3.5" />
          Ready
        </span>
      );
    case 'dirty':
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
          data-testid="save-status"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          Saving soon
        </span>
      );
    case 'saving':
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
          data-testid="save-status"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Saving
        </span>
      );
    case 'saved':
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
          data-testid="save-status"
        >
          <Check className="h-3.5 w-3.5" />
          Saved
        </span>
      );
    case 'error':
      return (
        <span
          title={state.error.message}
          className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
          data-testid="save-status"
        >
          <AlertCircle className="h-3.5 w-3.5" />
          Save error
        </span>
      );
  }
}

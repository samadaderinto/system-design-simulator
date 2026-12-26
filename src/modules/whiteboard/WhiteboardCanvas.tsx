import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type WheelEvent,
} from 'react';
import { Link2, Sparkles, StickyNote, Trash2 } from 'lucide-react';
import { ComponentIcon, COMPONENT_STYLES } from '../../components/ComponentIcon';
import { formatLatencyMs, formatPct, formatRps } from '../../engines/format';
import {
  CACHE_STRATEGIES,
  CLUSTER_KIND_LABELS,
  getToolProfileById,
  LOAD_BALANCING_ALGORITHMS,
  SERVICE_RUNTIMES,
  SHARDING_STRATEGIES,
} from '../../shared/architectureProfiles';
import { CHALLENGE_PRESETS } from '../../shared/presets';
import type { CanvasToolMode } from '../../shared/stateMachines';
import type {
  ArchitectureNode,
  CanvasNote,
  ChallengePreset,
  CheckStatus,
  ClusterZone,
  ConnectionEdge,
  NodeSimulationMetric,
  SimulationReport,
} from '../../shared/types';

export const NODE_WIDTH = 176;
export const NODE_HEIGHT = 88;

interface WhiteboardCanvasProps {
  readonly nodes: readonly ArchitectureNode[];
  readonly edges: readonly ConnectionEdge[];
  readonly notes: readonly CanvasNote[];
  readonly clusters: readonly ClusterZone[];
  readonly toolMode: CanvasToolMode;
  readonly selectedNodeId: string | null;
  readonly selectedEdgeId: string | null;
  readonly selectedNodeIds: readonly string[];
  readonly selectedNoteIds: readonly string[];
  readonly selectedClusterIds: readonly string[];
  readonly connectSourceId: string | null;
  readonly zoom: number;
  readonly pan: { readonly x: number; readonly y: number };
  readonly report: SimulationReport | null;
  readonly onPanChange: (next: { readonly x: number; readonly y: number }) => void;
  readonly onZoomChange: (nextZoom: number) => void;
  readonly onSelectNode: (nodeId: string | null) => void;
  readonly onSelectEdge: (edgeId: string | null) => void;
  readonly onBulkSelect: (selection: {
    readonly nodeIds: readonly string[];
    readonly noteIds: readonly string[];
    readonly clusterIds: readonly string[];
  }) => void;
  readonly onBulkDelete: () => void;
  readonly onClearBulkSelection: () => void;
  readonly onMoveNode: (nodeId: string, x: number, y: number, commitHistory: boolean) => void;
  readonly onRenameNode: (nodeId: string, label: string) => void;
  readonly onDeleteNode: (nodeId: string) => void;
  readonly onDeleteEdge: (edgeId: string) => void;
  readonly onStartConnect: (sourceId: string) => void;
  readonly onCompleteConnect: (targetId: string) => void;
  readonly onCancelConnect: () => void;
  readonly onAddNoteAt: (x: number, y: number) => string;
  readonly onUpdateNote: (noteId: string, text: string) => void;
  readonly onDeleteNote: (noteId: string) => void;
  readonly onMoveNote: (noteId: string, x: number, y: number, commitHistory: boolean) => void;
  readonly onMoveCluster: (clusterId: string, x: number, y: number, commitHistory: boolean) => void;
  readonly onRenameCluster: (clusterId: string, name: string) => void;
  readonly onDeleteCluster: (clusterId: string) => void;
  readonly onLoadPreset: (preset: ChallengePreset, includeStarterNodes: boolean) => void;
}

interface DragState {
  readonly kind: 'node' | 'note' | 'cluster' | 'pan' | 'marquee';
  readonly targetId: string | null;
  readonly startClientX: number;
  readonly startClientY: number;
  readonly originX: number;
  readonly originY: number;
  readonly moved: boolean;
}

interface MarqueeRect {
  readonly startX: number;
  readonly startY: number;
  readonly curX: number;
  readonly curY: number;
}

function statusRingClass(status: CheckStatus | undefined): string {
  switch (status) {
    case 'pass':
      return 'ring-2 ring-emerald-500/70 dark:ring-emerald-400/70';
    case 'warn':
      return 'ring-2 ring-amber-500/80 dark:ring-amber-400/80';
    case 'fail':
      return 'ring-2 ring-rose-500/90 dark:ring-rose-400/90';
    default:
      return '';
  }
}

function statusDotClass(status: CheckStatus): string {
  switch (status) {
    case 'pass':
      return 'bg-emerald-500';
    case 'warn':
      return 'bg-amber-500';
    case 'fail':
      return 'bg-rose-500';
  }
}

function getEdgePath(
  source: ArchitectureNode,
  target: ArchitectureNode,
): { readonly d: string; readonly midX: number; readonly midY: number } {
  const sx = source.x + NODE_WIDTH;
  const sy = source.y + NODE_HEIGHT / 2;
  const tx = target.x;
  const ty = target.y + NODE_HEIGHT / 2;

  const isBackward = tx < sx - 40;
  if (isBackward) {
    const startX = source.x + NODE_WIDTH / 2;
    const startY = source.y + NODE_HEIGHT;
    const endX = target.x + NODE_WIDTH / 2;
    const endY = target.y + NODE_HEIGHT;
    const curveDrop = Math.max(60, Math.abs(startX - endX) * 0.2);
    const d = `M ${startX} ${startY} C ${startX} ${startY + curveDrop}, ${endX} ${endY + curveDrop}, ${endX} ${endY}`;
    return { d, midX: (startX + endX) / 2, midY: Math.max(startY, endY) + curveDrop * 0.72 };
  }

  const dx = Math.max(50, Math.abs(tx - sx) * 0.45);
  const d = `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`;
  return { d, midX: (sx + tx) / 2, midY: (sy + ty) / 2 };
}

export function WhiteboardCanvas({
  nodes,
  edges,
  notes,
  clusters,
  toolMode,
  selectedNodeId,
  selectedEdgeId,
  selectedNodeIds,
  selectedNoteIds,
  selectedClusterIds,
  connectSourceId,
  zoom,
  pan,
  report,
  onPanChange,
  onZoomChange,
  onSelectNode,
  onSelectEdge,
  onBulkSelect,
  onBulkDelete,
  onClearBulkSelection,
  onMoveNode,
  onRenameNode,
  onDeleteNode,
  onDeleteEdge,
  onStartConnect,
  onCompleteConnect,
  onCancelConnect,
  onAddNoteAt,
  onUpdateNote,
  onDeleteNote,
  onMoveNote,
  onMoveCluster,
  onRenameCluster,
  onDeleteCluster,
  onLoadPreset,
}: WhiteboardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingNodeLabel, setEditingNodeLabel] = useState<string>('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingClusterId, setEditingClusterId] = useState<string | null>(null);
  const [editingClusterName, setEditingClusterName] = useState<string>('');
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);
  const [cursorWorld, setCursorWorld] = useState<{ readonly x: number; readonly y: number } | null>(
    null,
  );

  const metricByNodeId = new Map<string, NodeSimulationMetric>();
  if (report) {
    for (const metric of report.nodeMetrics) {
      metricByNodeId.set(metric.nodeId, metric);
    }
  }

  const criticalNodeSet = new Set<string>(report?.criticalPathNodeIds ?? []);

  useEffect(() => {
    if (!dragState) {
      return;
    }

    const handleMove = (event: globalThis.PointerEvent): void => {
      const dx = (event.clientX - dragState.startClientX) / zoom;
      const dy = (event.clientY - dragState.startClientY) / zoom;
      const moved = dragState.moved || Math.abs(event.clientX - dragState.startClientX) > 2 || Math.abs(event.clientY - dragState.startClientY) > 2;
      if (!moved) {
        return;
      }
      if (!dragState.moved) {
        setDragState({ ...dragState, moved: true });
      }
      if (dragState.kind === 'pan') {
        onPanChange({
          x: dragState.originX + (event.clientX - dragState.startClientX),
          y: dragState.originY + (event.clientY - dragState.startClientY),
        });
      } else if (dragState.kind === 'node' && dragState.targetId) {
        onMoveNode(dragState.targetId, Math.round(dragState.originX + dx), Math.round(dragState.originY + dy), false);
      } else if (dragState.kind === 'note' && dragState.targetId) {
        onMoveNote(dragState.targetId, Math.round(dragState.originX + dx), Math.round(dragState.originY + dy), false);
      } else if (dragState.kind === 'cluster' && dragState.targetId) {
        onMoveCluster(dragState.targetId, Math.round(dragState.originX + dx), Math.round(dragState.originY + dy), false);
      } else if (dragState.kind === 'marquee') {
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          const curX = (event.clientX - rect.left - pan.x) / zoom;
          const curY = (event.clientY - rect.top - pan.y) / zoom;
          setMarquee({ startX: dragState.originX, startY: dragState.originY, curX, curY });
        }
      }
    };

    const handleUp = (event: globalThis.PointerEvent): void => {
      if (dragState.moved) {
        const dx = (event.clientX - dragState.startClientX) / zoom;
        const dy = (event.clientY - dragState.startClientY) / zoom;
        if (dragState.kind === 'node' && dragState.targetId) {
          onMoveNode(dragState.targetId, Math.round(dragState.originX + dx), Math.round(dragState.originY + dy), true);
        } else if (dragState.kind === 'note' && dragState.targetId) {
          onMoveNote(dragState.targetId, Math.round(dragState.originX + dx), Math.round(dragState.originY + dy), true);
        } else if (dragState.kind === 'cluster' && dragState.targetId) {
          onMoveCluster(dragState.targetId, Math.round(dragState.originX + dx), Math.round(dragState.originY + dy), true);
        } else if (dragState.kind === 'marquee') {
          const rect = containerRef.current?.getBoundingClientRect();
          if (rect) {
            const endX = (event.clientX - rect.left - pan.x) / zoom;
            const endY = (event.clientY - rect.top - pan.y) / zoom;
            const minX = Math.min(dragState.originX, endX);
            const maxX = Math.max(dragState.originX, endX);
            const minY = Math.min(dragState.originY, endY);
            const maxY = Math.max(dragState.originY, endY);
            const intersects = (x: number, y: number, w: number, h: number): boolean =>
              x + w >= minX && x <= maxX && y + h >= minY && y <= maxY;
            const hitNodes = nodes
              .filter((n) => intersects(n.x, n.y, NODE_WIDTH, NODE_HEIGHT))
              .map((n) => n.id);
            const hitNotes = notes
              .filter((n) => intersects(n.x, n.y, 192, 90))
              .map((n) => n.id);
            const hitClusters = clusters
              .filter((c) => intersects(c.x, c.y, c.width, c.height))
              .map((c) => c.id);
            onBulkSelect({ nodeIds: hitNodes, noteIds: hitNotes, clusterIds: hitClusters });
          }
        }
      }
      setMarquee(null);
      setDragState(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [clusters, dragState, nodes, notes, onBulkSelect, onMoveCluster, onMoveNode, onMoveNote, onPanChange, pan.x, pan.y, zoom]);

  const toWorldPoint = (clientX: number, clientY: number): { readonly x: number; readonly y: number } => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) {
      return { x: 0, y: 0 };
    }
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  const handleCanvasPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.target !== event.currentTarget && !(event.target as HTMLElement).dataset['canvasBg']) {
      return;
    }

    if (toolMode === 'text') {
      const point = toWorldPoint(event.clientX, event.clientY);
      const newNoteId = onAddNoteAt(Math.round(point.x - 80), Math.round(point.y - 24));
      setEditingNoteId(newNoteId);
      return;
    }

    if (connectSourceId) {
      onCancelConnect();
    }

    onSelectNode(null);
    onSelectEdge(null);
    onClearBulkSelection();
    setEditingNodeId(null);
    setEditingNoteId(null);

    if (toolMode === 'select' && event.button === 0) {
      const point = toWorldPoint(event.clientX, event.clientY);
      setMarquee({ startX: point.x, startY: point.y, curX: point.x, curY: point.y });
      setDragState({
        kind: 'marquee',
        targetId: null,
        startClientX: event.clientX,
        startClientY: event.clientY,
        originX: point.x,
        originY: point.y,
        moved: false,
      });
    } else if (toolMode === 'pan' || event.button === 1) {
      setDragState({
        kind: 'pan',
        targetId: null,
        startClientX: event.clientX,
        startClientY: event.clientY,
        originX: pan.x,
        originY: pan.y,
        moved: false,
      });
    }
  };

  const handleCanvasDoubleClick = (event: MouseEvent<HTMLDivElement>): void => {
    if (event.target !== event.currentTarget && !(event.target as HTMLElement).dataset['canvasBg']) {
      return;
    }
    const point = toWorldPoint(event.clientX, event.clientY);
    const newNoteId = onAddNoteAt(Math.round(point.x - 80), Math.round(point.y - 20));
    setEditingNoteId(newNoteId);
  };

  const handleCanvasPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    if (!connectSourceId) {
      return;
    }
    setCursorWorld(toWorldPoint(event.clientX, event.clientY));
  };

  const handleWheel = (event: WheelEvent<HTMLDivElement>): void => {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      const delta = -event.deltaY * 0.0015;
      const nextZoom = Math.min(2, Math.max(0.4, Number((zoom + delta).toFixed(2))));
      onZoomChange(nextZoom);
    } else {
      onPanChange({
        x: pan.x - event.deltaX,
        y: pan.y - event.deltaY,
      });
    }
  };

  const commitNodeLabel = (nodeId: string): void => {
    const trimmed = editingNodeLabel.trim();
    if (trimmed.length > 0) {
      onRenameNode(nodeId, trimmed);
    }
    setEditingNodeId(null);
  };

  const nodeMap = new Map<string, ArchitectureNode>();
  for (const node of nodes) {
    nodeMap.set(node.id, node);
  }

  const connectSourceNode = connectSourceId ? nodeMap.get(connectSourceId) : undefined;
  const cursorClass =
    toolMode === 'pan' || dragState?.kind === 'pan'
      ? 'cursor-grab active:cursor-grabbing'
      : toolMode === 'connect'
        ? 'cursor-crosshair'
        : toolMode === 'text'
          ? 'cursor-text'
          : 'cursor-default';

  return (
    <div
      ref={containerRef}
      data-canvas-bg="true"
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleCanvasPointerMove}
      onDoubleClick={handleCanvasDoubleClick}
      onWheel={handleWheel}
      className={`whiteboard-grid-light relative h-full w-full overflow-hidden bg-slate-50 select-none dark:bg-slate-950 ${cursorClass}`}
    >
      {/* Empty state — clean canvas with 1-click starters */}
      {nodes.length === 0 && notes.length === 0 && clusters.length === 0 && (
        <div
          data-canvas-bg="true"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6"
        >
          <div className="pointer-events-auto max-w-lg rounded-2xl border border-dashed border-slate-300 bg-white/90 p-6 text-center shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/90">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Start with a clean whiteboard
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Add components from the left palette, double-click anywhere to drop a note, wire connections, and run a simulation to validate scale, data size, latency, and availability.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {CHALLENGE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onLoadPreset(preset, true)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-xs transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
                >
                  Try {preset.title}
                </button>
              ))}
            </div>
            <p className="mt-4 text-[11px] text-slate-500 dark:text-slate-400">
              Shortcuts: <kbd className="rounded border border-slate-300 px-1 dark:border-slate-600">V</kbd> Select ·{' '}
              <kbd className="rounded border border-slate-300 px-1 dark:border-slate-600">C</kbd> Connect ·{' '}
              <kbd className="rounded border border-slate-300 px-1 dark:border-slate-600">T</kbd> Note ·{' '}
              <kbd className="rounded border border-slate-300 px-1 dark:border-slate-600">⌘Z</kbd> Undo ·{' '}
              <kbd className="rounded border border-slate-300 px-1 dark:border-slate-600">Del</kbd> Delete
            </p>
          </div>
        </div>
      )}

      {/* Transformable world layer */}
      <div
        data-canvas-bg="true"
        className="absolute inset-0 origin-top-left"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
        }}
      >
        {/* Cluster / Region / VPC / AZ Grouping Zones */}
        {clusters.map((cluster) => (
          <div
            key={cluster.id}
            data-testid={`canvas-cluster-${cluster.id}`}
            style={{
              left: cluster.x,
              top: cluster.y,
              width: cluster.width,
              height: cluster.height,
            }}
            className="pointer-events-none absolute rounded-2xl border-2 border-dashed border-sky-400/70 bg-sky-50/35 dark:border-sky-600/60 dark:bg-sky-950/20"
          >
            <div
              onPointerDown={(event) => {
                event.stopPropagation();
                setDragState({
                  kind: 'cluster',
                  targetId: cluster.id,
                  startClientX: event.clientX,
                  startClientY: event.clientY,
                  originX: cluster.x,
                  originY: cluster.y,
                  moved: false,
                });
              }}
              className="pointer-events-auto inline-flex cursor-grab items-center gap-1.5 rounded-tl-xl rounded-br-xl border-r border-b border-sky-300 bg-sky-100/90 px-2.5 py-1 text-[11px] font-semibold text-sky-900 active:cursor-grabbing dark:border-sky-700 dark:bg-sky-950/90 dark:text-sky-200"
            >
              <span className="rounded bg-white/80 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-700 dark:bg-slate-900/70 dark:text-sky-300">
                {CLUSTER_KIND_LABELS[cluster.kind]}
              </span>
              {editingClusterId === cluster.id ? (
                <input
                  autoFocus
                  type="text"
                  aria-label="Cluster name editor"
                  value={editingClusterName}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) => setEditingClusterName(e.target.value)}
                  onBlur={() => {
                    const trimmed = editingClusterName.trim();
                    if (trimmed.length > 0) {
                      onRenameCluster(cluster.id, trimmed);
                    }
                    setEditingClusterId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const trimmed = editingClusterName.trim();
                      if (trimmed.length > 0) {
                        onRenameCluster(cluster.id, trimmed);
                      }
                      setEditingClusterId(null);
                    } else if (e.key === 'Escape') {
                      setEditingClusterId(null);
                    }
                  }}
                  className="w-28 rounded border border-sky-400 bg-white px-1 py-0.5 text-[11px] text-slate-900 outline-none dark:border-sky-500 dark:bg-slate-900 dark:text-slate-100"
                />
              ) : (
                <button
                  type="button"
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditingClusterId(cluster.id);
                    setEditingClusterName(cluster.name);
                  }}
                  title="Double-click to rename cluster"
                  className="max-w-[140px] truncate"
                >
                  {cluster.name}
                </button>
              )}
              <button
                type="button"
                aria-label={`Delete cluster ${cluster.name}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteCluster(cluster.id);
                }}
                className="rounded p-0.5 text-sky-700 hover:bg-sky-200/80 dark:text-sky-300 dark:hover:bg-sky-900"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>
        ))}

        {/* SVG Edges Layer */}
        <svg className="pointer-events-none absolute top-0 left-0 h-[4000px] w-[4000px] overflow-visible">
          <defs>
            <marker
              id="arrow-default"
              markerWidth="10"
              markerHeight="8"
              refX="9"
              refY="4"
              orient="auto"
            >
              <polygon points="0 0, 10 4, 0 8" className="fill-slate-400 dark:fill-slate-500" />
            </marker>
            <marker
              id="arrow-selected"
              markerWidth="10"
              markerHeight="8"
              refX="9"
              refY="4"
              orient="auto"
            >
              <polygon points="0 0, 10 4, 0 8" className="fill-indigo-500 dark:fill-indigo-400" />
            </marker>
            <marker
              id="arrow-critical"
              markerWidth="10"
              markerHeight="8"
              refX="9"
              refY="4"
              orient="auto"
            >
              <polygon points="0 0, 10 4, 0 8" className="fill-emerald-500 dark:fill-emerald-400" />
            </marker>
            <marker
              id="arrow-return"
              markerWidth="9"
              markerHeight="7"
              refX="1"
              refY="3.5"
              orient="auto"
            >
              <polygon points="9 0, 0 3.5, 9 7" className="fill-sky-500/80 dark:fill-sky-400/80" />
            </marker>
          </defs>

          {edges.map((edge) => {
            const source = nodeMap.get(edge.sourceId);
            const target = nodeMap.get(edge.targetId);
            if (!source || !target) {
              return null;
            }
            const { d, midX, midY } = getEdgePath(source, target);
            const isSelected = edge.id === selectedEdgeId;
            const isCritical =
              criticalNodeSet.has(edge.sourceId) &&
              criticalNodeSet.has(edge.targetId) &&
              edge.protocol !== 'Async Queue';
            const strokeClass = isSelected
              ? 'stroke-indigo-500 dark:stroke-indigo-400'
              : isCritical
                ? 'stroke-emerald-500/80 dark:stroke-emerald-400/80'
                : 'stroke-slate-400 dark:stroke-slate-500';
            const markerEnd = isSelected
              ? 'url(#arrow-selected)'
              : isCritical
                ? 'url(#arrow-critical)'
                : 'url(#arrow-default)';

            const isSyncRoundTrip =
              edge.protocol !== 'Async Queue' &&
              edge.protocol !== 'CDC (Debezium)' &&
              edge.protocol !== 'Webhook';
            const targetMetric = metricByNodeId.get(edge.targetId);
            const flowRps = targetMetric?.incomingRps ?? 0;
            const showParticles = report !== null && flowRps > 0;
            const durationSec = Math.max(0.7, Math.min(3.2, 3.2 - Math.log10(Math.max(10, flowRps)) * 0.45));
            const particleColorClass =
              targetMetric?.status === 'fail'
                ? 'fill-rose-500 dark:fill-rose-400'
                : targetMetric?.status === 'warn'
                  ? 'fill-amber-500 dark:fill-amber-400'
                  : 'fill-emerald-500 dark:fill-emerald-400';

            return (
              <g
                key={edge.id}
                data-testid={`canvas-edge-${edge.id}`}
                className="pointer-events-auto cursor-pointer"
              >
                <path
                  d={d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={22}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectEdge(edge.id);
                    onSelectNode(null);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectEdge(edge.id);
                    onSelectNode(null);
                  }}
                />
                <path
                  d={d}
                  fill="none"
                  strokeWidth={isSelected ? 3 : 2}
                  strokeDasharray={edge.protocol === 'Async Queue' ? '6 4' : undefined}
                  markerStart={isSyncRoundTrip ? 'url(#arrow-return)' : undefined}
                  markerEnd={markerEnd}
                  className={`pointer-events-none ${strokeClass}`}
                />
                {showParticles && (
                  <g className="traffic-particles pointer-events-none" data-testid={`edge-particles-${edge.id}`}>
                    {[0, 0.5].map((offset) => (
                      <circle key={`req-${offset}`} r={3.5} className={particleColorClass}>
                        <animateMotion
                          dur={`${durationSec.toFixed(2)}s`}
                          begin={`-${(durationSec * offset).toFixed(2)}s`}
                          repeatCount="indefinite"
                          path={d}
                        />
                      </circle>
                    ))}
                    {isSyncRoundTrip && (
                      <circle r={3} className="fill-sky-400 dark:fill-sky-300" data-testid={`edge-return-particle-${edge.id}`}>
                        <animateMotion
                          dur={`${(durationSec * 1.1).toFixed(2)}s`}
                          repeatCount="indefinite"
                          keyPoints="1;0"
                          keyTimes="0;1"
                          calcMode="linear"
                          path={d}
                        />
                      </circle>
                    )}
                  </g>
                )}
                <foreignObject x={midX - 64} y={midY - 14} width={128} height={28}>
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="flex h-full w-full items-center justify-center gap-1"
                  >
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectEdge(edge.id);
                        onSelectNode(null);
                      }}
                      className={`flex max-w-[92px] items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium shadow-xs transition ${
                        isSelected
                          ? 'border-indigo-400 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950 dark:text-indigo-200'
                          : 'border-slate-200 bg-white/95 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-300'
                      }`}
                    >
                      <span className="truncate">{edge.label || edge.protocol}</span>
                    </button>
                    {isSelected && (
                      <button
                        type="button"
                        aria-label={`Disconnect ${edge.label || edge.protocol}`}
                        title="Disconnect"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onDeleteEdge(edge.id);
                        }}
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-rose-300 bg-rose-50 text-rose-600 shadow-xs transition hover:bg-rose-100 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-300 dark:hover:bg-rose-900"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </foreignObject>
                {edge.payloadSchema && (
                  <foreignObject x={midX - 96} y={midY + 18} width={192} height={96}>
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      className="rounded-lg border border-sky-300/90 bg-white/95 p-2 font-mono text-[9px] leading-tight text-slate-800 shadow-sm dark:border-sky-700/80 dark:bg-slate-900/95 dark:text-sky-100"
                    >
                      <pre className="m-0 overflow-hidden whitespace-pre-wrap">{edge.payloadSchema}</pre>
                    </div>
                  </foreignObject>
                )}
              </g>
            );
          })}

          {connectSourceNode && cursorWorld && (
            <path
              d={`M ${connectSourceNode.x + NODE_WIDTH} ${connectSourceNode.y + NODE_HEIGHT / 2} L ${cursorWorld.x} ${cursorWorld.y}`}
              fill="none"
              strokeWidth={2}
              strokeDasharray="5 5"
              className="stroke-indigo-500 dark:stroke-indigo-400"
            />
          )}
        </svg>

        {/* Architecture Nodes */}
        {nodes.map((node) => {
          const style = COMPONENT_STYLES[node.kind];
          const isSelected = node.id === selectedNodeId || selectedNodeIds.includes(node.id);
          const isConnectSource = node.id === connectSourceId;
          const metric = metricByNodeId.get(node.id);

          return (
            <div
              key={node.id}
              data-testid={`canvas-node-${node.id}`}
              style={{
                left: node.x,
                top: node.y,
                width: NODE_WIDTH,
                minHeight: NODE_HEIGHT,
              }}
              onPointerDown={(event) => {
                event.stopPropagation();
                if (toolMode === 'connect') {
                  if (!connectSourceId) {
                    onStartConnect(node.id);
                  } else if (connectSourceId !== node.id) {
                    onCompleteConnect(node.id);
                  } else {
                    onCancelConnect();
                  }
                  return;
                }
                if (connectSourceId && connectSourceId !== node.id) {
                  onCompleteConnect(node.id);
                  return;
                }
                onSelectNode(node.id);
                onSelectEdge(null);
                setDragState({
                  kind: 'node',
                  targetId: node.id,
                  startClientX: event.clientX,
                  startClientY: event.clientY,
                  originX: node.x,
                  originY: node.y,
                  moved: false,
                });
              }}
              className={`group absolute flex flex-col rounded-xl border bg-white p-2.5 shadow-sm transition-shadow dark:bg-slate-900 ${
                isSelected || isConnectSource
                  ? 'border-indigo-500 shadow-md ring-2 ring-indigo-500/30 dark:border-indigo-400'
                  : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
              } ${!isSelected && metric ? statusRingClass(metric.status) : ''}`}
            >
              {/* Stacked instance layers behind multi-replica nodes */}
              {node.config.replicas > 1 && node.kind !== 'client' && (
                <>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-1.5 -right-1.5 -z-10 h-full w-full rounded-xl border border-slate-200 bg-slate-100/90 dark:border-slate-700 dark:bg-slate-800/80"
                  />
                  {node.config.replicas >= 3 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-3 -right-3 -z-20 h-full w-full rounded-xl border border-slate-200/80 bg-slate-100/60 dark:border-slate-800 dark:bg-slate-800/50"
                    />
                  )}
                </>
              )}
              <div className="flex items-start gap-2">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.badgeBg}`}
                >
                  <ComponentIcon kind={node.kind} className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  {editingNodeId === node.id ? (
                    <input
                      autoFocus
                      type="text"
                      aria-label="Node label editor"
                      value={editingNodeLabel}
                      onChange={(e) => setEditingNodeLabel(e.target.value)}
                      onPointerDown={(e) => e.stopPropagation()}
                      onBlur={() => commitNodeLabel(node.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          commitNodeLabel(node.id);
                        } else if (e.key === 'Escape') {
                          setEditingNodeId(null);
                        }
                      }}
                      className="w-full rounded border border-indigo-400 bg-white px-1 py-0.5 text-xs font-semibold text-slate-900 outline-none dark:border-indigo-500 dark:bg-slate-800 dark:text-slate-100"
                    />
                  ) : (
                    <button
                      type="button"
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setEditingNodeId(node.id);
                        setEditingNodeLabel(node.label);
                      }}
                      title="Double-click to rename in place"
                      className="block w-full truncate text-left text-xs font-semibold text-slate-900 dark:text-slate-100"
                    >
                      {node.label}
                    </button>
                  )}
                  <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                    <span>{node.config.replicas}x</span>
                    <span>·</span>
                    <span>{node.config.latencyMs}ms</span>
                    {node.config.sharded && (
                      <>
                        <span>·</span>
                        <span className="font-medium text-teal-600 dark:text-teal-400">
                          {node.config.shardingStrategy && node.config.shardingStrategy !== 'none'
                            ? SHARDING_STRATEGIES[node.config.shardingStrategy].shortLabel
                            : 'Sharded'}
                        </span>
                      </>
                    )}
                  </div>
                  {(node.config.toolId ||
                    node.config.runtime ||
                    (node.kind === 'cache' && node.config.cacheStrategy) ||
                    (node.config.storageTier && node.config.storageTier !== 'hot') ||
                    (node.kind === 'load_balancer' && node.config.loadBalancingAlgorithm) ||
                    (node.config.patterns && node.config.patterns.length > 0)) && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {node.config.storageTier && node.config.storageTier !== 'hot' && (
                        <span
                          className={`rounded px-1 py-0.5 text-[9px] font-bold uppercase ${
                            node.config.storageTier === 'cold'
                              ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                          }`}
                        >
                          {node.config.storageTier}
                        </span>
                      )}
                      {node.kind === 'cache' && node.config.cacheStrategy && (
                        <span className="rounded bg-rose-50 px-1 py-0.5 text-[9px] font-medium text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                          {CACHE_STRATEGIES[node.config.cacheStrategy].shortLabel}
                        </span>
                      )}
                      {node.config.toolId && getToolProfileById(node.config.toolId) && (
                        <span className="rounded bg-slate-100 px-1 py-0.5 text-[9px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {getToolProfileById(node.config.toolId)?.name}
                        </span>
                      )}
                      {node.config.runtime && (
                        <span className="rounded bg-emerald-50 px-1 py-0.5 text-[9px] font-medium text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                          {SERVICE_RUNTIMES[node.config.runtime].label}
                        </span>
                      )}
                      {node.kind === 'load_balancer' && node.config.loadBalancingAlgorithm && (
                        <span className="rounded bg-violet-50 px-1 py-0.5 text-[9px] font-medium text-violet-700 dark:bg-violet-950/70 dark:text-violet-300">
                          {LOAD_BALANCING_ALGORITHMS[node.config.loadBalancingAlgorithm].shortLabel}
                        </span>
                      )}
                      {node.config.patterns && node.config.patterns.length > 0 && (
                        <span className="rounded bg-indigo-50 px-1 py-0.5 text-[9px] font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                          {node.config.patterns.length} pat.
                        </span>
                      )}
                    </div>
                  )}
                </div>
                {metric && (
                  <span
                    title={metric.bottleneckReason ?? 'Healthy'}
                    className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${statusDotClass(metric.status)}`}
                  />
                )}
              </div>

              {/* Simulation metrics strip */}
              {metric && node.kind !== 'client' && (
                <div className="mt-2 border-t border-slate-100 pt-1.5 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-300">
                    <span>{formatRps(metric.incomingRps)}</span>
                    <span className="font-medium">
                      {formatPct(metric.utilizationPct, 0)} · {formatLatencyMs(metric.estimatedLatencyMs)}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${statusDotClass(metric.status)}`}
                      style={{ width: `${Math.min(100, Math.max(4, metric.utilizationPct))}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Touch-accessible quick actions when selected */}
              {isSelected && (
                <div className="mt-2 flex items-center justify-end gap-1 border-t border-slate-100 pt-1.5 dark:border-slate-800">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (connectSourceId === node.id) {
                        onCancelConnect();
                      } else {
                        onStartConnect(node.id);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 transition hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950/60"
                    title="Connect to another component"
                  >
                    <Link2 className="h-3 w-3" />
                    Connect
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteNode(node.id);
                    }}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                    title="Delete component"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {/* Canvas Sticky Notes (In-place editing) */}
        {notes.map((note) => (
          <div
            key={note.id}
            style={{ left: note.x, top: note.y }}
            onPointerDown={(event) => {
              event.stopPropagation();
              if (editingNoteId === note.id) {
                return;
              }
              setDragState({
                kind: 'note',
                targetId: note.id,
                startClientX: event.clientX,
                startClientY: event.clientY,
                originX: note.x,
                originY: note.y,
                moved: false,
              });
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              setEditingNoteId(note.id);
            }}
            className="absolute w-48 rounded-lg border border-amber-300 bg-amber-50 p-2 shadow-sm dark:border-amber-700/80 dark:bg-amber-950/80"
          >
            <div className="mb-1 flex items-center justify-between text-amber-700 dark:text-amber-300">
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold">
                <StickyNote className="h-3 w-3" />
                Note
              </span>
              <button
                type="button"
                aria-label="Delete note"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteNote(note.id);
                }}
                className="rounded p-0.5 hover:bg-amber-200/70 dark:hover:bg-amber-900"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
            {editingNoteId === note.id ? (
              <textarea
                autoFocus
                rows={3}
                value={note.text}
                placeholder="Type note..."
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => onUpdateNote(note.id, e.target.value)}
                onBlur={() => setEditingNoteId(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setEditingNoteId(null);
                  }
                }}
                className="w-full resize-none rounded border border-amber-400 bg-white/80 p-1 text-xs text-slate-900 outline-none dark:border-amber-600 dark:bg-slate-900/70 dark:text-slate-100"
              />
            ) : (
              <p className="min-h-[2rem] whitespace-pre-wrap text-xs text-slate-800 dark:text-amber-100">
                {note.text || 'Double-click to edit...'}
              </p>
            )}
          </div>
        ))}
        {/* Excalidraw-style Marquee Selection Box */}
        {marquee && (
          <div
            data-testid="marquee-selection-box"
            style={{
              left: Math.min(marquee.startX, marquee.curX),
              top: Math.min(marquee.startY, marquee.curY),
              width: Math.abs(marquee.curX - marquee.startX),
              height: Math.abs(marquee.curY - marquee.startY),
            }}
            className="pointer-events-none absolute z-30 rounded border border-indigo-500 bg-indigo-500/15 dark:border-indigo-400 dark:bg-indigo-400/20"
          />
        )}
      </div>

      {/* Bulk selection action bar */}
      {selectedNodeIds.length + selectedNoteIds.length + selectedClusterIds.length > 0 && (
        <div
          data-testid="bulk-selection-bar"
          className="pointer-events-auto absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-indigo-300 bg-white/95 px-3.5 py-1.5 text-xs font-medium text-slate-900 shadow-lg backdrop-blur dark:border-indigo-600 dark:bg-slate-900/95 dark:text-slate-100"
        >
          <span>
            {selectedNodeIds.length + selectedNoteIds.length + selectedClusterIds.length} selected
          </span>
          <button
            type="button"
            onClick={onBulkDelete}
            className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-semibold text-white transition hover:bg-rose-500"
          >
            <Trash2 className="h-3 w-3" />
            Delete (Del)
          </button>
          <button
            type="button"
            onClick={onClearBulkSelection}
            className="rounded-full border border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Clear
          </button>
        </div>
      )}

      {/* Connecting mode banner in dedicated top-center safe slot */}
      {connectSourceNode && (
        <div className="pointer-events-auto absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-800 shadow-sm dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-200">
          <span>Click a target component to connect from {connectSourceNode.label}</span>
          <button
            type="button"
            onClick={onCancelConnect}
            className="rounded bg-indigo-200/70 px-1.5 py-0.5 text-[10px] font-semibold hover:bg-indigo-300 dark:bg-indigo-800 dark:hover:bg-indigo-700"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

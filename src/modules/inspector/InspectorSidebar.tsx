import {
  AlertTriangle,
  CheckCircle2,
  Play,
  SlidersHorizontal,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  BACKPRESSURE_LABELS,
  REPLICATION_BY_MODE,
  REPLICATION_TRADEOFFS,
} from '../../engines/failureTradeoffEngine';
import {
  formatAvailabilityPct,
  formatBandwidthMbps,
  formatLatencyMs,
  formatRps,
  formatStorageGb,
  formatUsd,
} from '../../engines/format';
import {
  CACHE_STRATEGIES,
  DISTRIBUTED_PATTERNS,
  EVICTION_POLICIES,
  getToolProfileById,
  getToolsForKind,
  LOAD_BALANCING_ALGORITHMS,
  SERVICE_RUNTIMES,
  SHARDING_STRATEGIES,
} from '../../shared/architectureProfiles';
import { COMPONENT_SPECS } from '../../shared/catalog';
import type { WorkspaceTab } from '../../shared/stateMachines';
import type {
  BackpressureStrategy,
  CacheStrategy,
  EvictionPolicy,
  ReplicationMode,
} from '../../shared/extendedTypes';
import type {
  ArchitectureNode,
  CheckStatus,
  ConnectionEdge,
  DistributedPattern,
  EdgeProtocol,
  LoadBalancingAlgorithm,
  NodeConfig,
  ServiceRuntime,
  ShardingStrategy,
  SimulationReport,
  StorageTier,
  SystemRequirements,
} from '../../shared/types';

interface InspectorSidebarProps {
  readonly isOpen: boolean;
  readonly activeTab: WorkspaceTab;
  readonly selectedNode: ArchitectureNode | null;
  readonly selectedEdge: ConnectionEdge | null;
  readonly requirements: SystemRequirements;
  readonly report: SimulationReport | null;
  readonly onTabChange: (tab: WorkspaceTab) => void;
  readonly onClose: () => void;
  readonly onUpdateNodeLabel: (nodeId: string, label: string) => void;
  readonly onUpdateNodeConfig: (nodeId: string, patch: Partial<NodeConfig>) => void;
  readonly onDeleteNode: (nodeId: string) => void;
  readonly onUpdateEdge: (
    edgeId: string,
    patch: Partial<Pick<ConnectionEdge, 'label' | 'protocol' | 'payloadSchema'>>,
  ) => void;
  readonly onDeleteEdge: (edgeId: string) => void;
  readonly onUpdateRequirements: (patch: Partial<SystemRequirements>) => void;
  readonly onRunSimulation: () => void;
}

const PROTOCOLS: readonly EdgeProtocol[] = [
  'HTTPS',
  'gRPC',
  'gRPC Stream',
  'TCP',
  'Short Polling',
  'Long Polling',
  'SSE',
  'WebSocket',
  'WebRTC',
  'GraphQL Sub',
  'Webhook',
  'CDC (Debezium)',
  'Async Queue',
  'Read Replica',
];

function StatusIcon({ status }: { readonly status: CheckStatus }) {
  switch (status) {
    case 'pass':
      return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />;
    case 'warn':
      return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />;
    case 'fail':
      return <XCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />;
  }
}

function statusBadgeClass(status: CheckStatus): string {
  switch (status) {
    case 'pass':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200';
    case 'warn':
      return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200';
    case 'fail':
      return 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200';
  }
}

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

export function InspectorSidebar({
  isOpen,
  activeTab,
  selectedNode,
  selectedEdge,
  requirements,
  report,
  onTabChange,
  onClose,
  onUpdateNodeLabel,
  onUpdateNodeConfig,
  onDeleteNode,
  onUpdateEdge,
  onDeleteEdge,
  onUpdateRequirements,
  onRunSimulation,
}: InspectorSidebarProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <aside
      aria-label="Inspector and Simulation Panel"
      className="absolute inset-y-0 right-0 z-30 flex w-80 max-w-[92vw] shrink-0 flex-col border-l border-slate-200 bg-white shadow-xl md:static md:z-auto md:shadow-none dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
          {(
            [
              { id: 'whiteboard', label: 'Node' },
              { id: 'requirements', label: 'Reqs' },
              { id: 'report', label: 'Report' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
              {tab.id === 'report' && report && (
                <span
                  className={`ml-1.5 inline-block h-1.5 w-1.5 rounded-full ${
                    report.overallStatus === 'pass'
                      ? 'bg-emerald-500'
                      : report.overallStatus === 'warn'
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                  }`}
                />
              )}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector sidebar"
          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === 'whiteboard' && (
          <div>
            {selectedNode ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold tracking-wider text-indigo-600 uppercase dark:text-indigo-400">
                      {COMPONENT_SPECS[selectedNode.kind].displayName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {COMPONENT_SPECS[selectedNode.kind].description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteNode(selectedNode.id)}
                    aria-label="Delete selected node"
                    className="rounded-lg p-1.5 text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Label
                  </label>
                  <input
                    type="text"
                    value={selectedNode.label}
                    onChange={(e) => onUpdateNodeLabel(selectedNode.id, e.target.value)}
                    className={inputClass}
                  />
                </div>

                {/* Technology / Tool Selection */}
                {getToolsForKind(selectedNode.kind).length > 0 && (
                  <div>
                    <label
                      htmlFor="inspector-tool-select"
                      className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Technology / Tool
                    </label>
                    <select
                      id="inspector-tool-select"
                      value={selectedNode.config.toolId ?? ''}
                      onChange={(e) => {
                        const tool = getToolProfileById(e.target.value);
                        if (!tool) {
                          return;
                        }
                        const patch: Partial<NodeConfig> = {
                          toolId: tool.id,
                          rpsPerReplica: tool.rpsPerReplica,
                          latencyMs: tool.latencyMs,
                          costPerReplicaUsd: tool.costPerReplicaUsd,
                          ...(tool.storageGbPerReplica !== undefined
                            ? { storageGbPerReplica: tool.storageGbPerReplica }
                            : {}),
                          ...(tool.cacheHitRate !== undefined
                            ? { cacheHitRate: tool.cacheHitRate }
                            : {}),
                          ...(tool.availabilityPct !== undefined
                            ? { availabilityPct: tool.availabilityPct }
                            : {}),
                        };
                        onUpdateNodeConfig(selectedNode.id, patch);
                      }}
                      className={inputClass}
                    >
                      <option value="">Generic / Custom</option>
                      {getToolsForKind(selectedNode.kind).map((tool) => (
                        <option key={tool.id} value={tool.id}>
                          {tool.name}
                        </option>
                      ))}
                    </select>
                    {(() => {
                      const activeTool = getToolProfileById(selectedNode.config.toolId);
                      return activeTool ? (
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {activeTool.note}
                        </p>
                      ) : null;
                    })()}
                  </div>
                )}

                {/* Language / Runtime Profile for Services & Workers */}
                {(selectedNode.kind === 'service' || selectedNode.kind === 'worker') && (
                  <div>
                    <label
                      htmlFor="inspector-runtime-select"
                      className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Language / Runtime
                    </label>
                    <select
                      id="inspector-runtime-select"
                      value={selectedNode.config.runtime ?? 'go'}
                      onChange={(e) => {
                        const runtime = e.target.value as ServiceRuntime;
                        const spec = SERVICE_RUNTIMES[runtime];
                        onUpdateNodeConfig(selectedNode.id, {
                          runtime,
                          rpsPerReplica: spec.rpsPerReplica,
                          latencyMs: spec.latencyMs,
                          costPerReplicaUsd: spec.costPerReplicaUsd,
                        });
                      }}
                      className={inputClass}
                    >
                      {(Object.keys(SERVICE_RUNTIMES) as ServiceRuntime[]).map((rt) => (
                        <option key={rt} value={rt}>
                          {SERVICE_RUNTIMES[rt].label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {SERVICE_RUNTIMES[selectedNode.config.runtime ?? 'go'].note}
                    </p>
                  </div>
                )}

                {/* Load Balancing Algorithm */}
                {selectedNode.kind === 'load_balancer' && (
                  <div>
                    <label
                      htmlFor="inspector-lb-select"
                      className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Load Balancing Algorithm
                    </label>
                    <select
                      id="inspector-lb-select"
                      value={selectedNode.config.loadBalancingAlgorithm ?? 'round_robin'}
                      onChange={(e) =>
                        onUpdateNodeConfig(selectedNode.id, {
                          loadBalancingAlgorithm: e.target.value as LoadBalancingAlgorithm,
                        })
                      }
                      className={inputClass}
                    >
                      {(Object.keys(LOAD_BALANCING_ALGORITHMS) as LoadBalancingAlgorithm[]).map(
                        (algo) => (
                          <option key={algo} value={algo}>
                            {LOAD_BALANCING_ALGORITHMS[algo].label}
                          </option>
                        ),
                      )}
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {
                        LOAD_BALANCING_ALGORITHMS[
                          selectedNode.config.loadBalancingAlgorithm ?? 'round_robin'
                        ].description
                      }
                    </p>
                    <p className="mt-1.5 rounded bg-indigo-50 px-2 py-1 text-[11px] text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200">
                      Connect this Load Balancer to one or more service nodes. It distributes incoming RPS evenly across connected targets, and each target&apos;s <strong>Replicas</strong> count models the pool of instances behind it (shown as stacked cards).
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Replicas
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={selectedNode.config.replicas}
                      onChange={(e) =>
                        onUpdateNodeConfig(selectedNode.id, {
                          replicas: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Latency (ms)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={selectedNode.config.latencyMs}
                      onChange={(e) =>
                        onUpdateNodeConfig(selectedNode.id, {
                          latencyMs: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      RPS / Replica
                    </label>
                    <input
                      type="number"
                      min={100}
                      step={500}
                      value={selectedNode.config.rpsPerReplica}
                      onChange={(e) =>
                        onUpdateNodeConfig(selectedNode.id, {
                          rpsPerReplica: Math.max(100, Number(e.target.value) || 100),
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Avail. (%)
                    </label>
                    <input
                      type="number"
                      min={50}
                      max={99.999}
                      step={0.05}
                      value={selectedNode.config.availabilityPct}
                      onChange={(e) =>
                        onUpdateNodeConfig(selectedNode.id, {
                          availabilityPct: Math.min(
                            99.999,
                            Math.max(50, Number(e.target.value) || 99.9),
                          ),
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                </div>

                {COMPONENT_SPECS[selectedNode.kind].canCache && (
                  <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
                    <div>
                      <label className="mb-1 flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                        <span>Cache Hit Rate</span>
                        <span>{Math.round(selectedNode.config.cacheHitRate * 100)}%</span>
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={98}
                        value={Math.round(selectedNode.config.cacheHitRate * 100)}
                        onChange={(e) =>
                          onUpdateNodeConfig(selectedNode.id, {
                            cacheHitRate: Number(e.target.value) / 100,
                          })
                        }
                        className="w-full accent-indigo-600"
                      />
                    </div>
                    {selectedNode.kind === 'cache' && (
                      <>
                        <div>
                          <label
                            htmlFor="inspector-cache-strategy"
                            className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Caching Strategy
                          </label>
                          <select
                            id="inspector-cache-strategy"
                            value={selectedNode.config.cacheStrategy ?? 'cache_aside'}
                            onChange={(e) =>
                              onUpdateNodeConfig(selectedNode.id, {
                                cacheStrategy: e.target.value as CacheStrategy,
                              })
                            }
                            className={inputClass}
                          >
                            {(Object.keys(CACHE_STRATEGIES) as CacheStrategy[]).map((strategy) => (
                              <option key={strategy} value={strategy}>
                                {CACHE_STRATEGIES[strategy].label}
                              </option>
                            ))}
                          </select>
                          {(() => {
                            const spec =
                              CACHE_STRATEGIES[selectedNode.config.cacheStrategy ?? 'cache_aside'];
                            return (
                              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {spec.description} (Staleness: <strong>{spec.stalenessRisk}</strong>
                                {spec.dataLossRisk === 'High' ? ' · Data-loss risk: High' : ''})
                              </p>
                            );
                          })()}
                        </div>
                        <div>
                          <label
                            htmlFor="inspector-eviction-policy"
                            className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Eviction Policy
                          </label>
                          <select
                            id="inspector-eviction-policy"
                            value={selectedNode.config.evictionPolicy ?? 'lru'}
                            onChange={(e) =>
                              onUpdateNodeConfig(selectedNode.id, {
                                evictionPolicy: e.target.value as EvictionPolicy,
                              })
                            }
                            className={inputClass}
                          >
                            {(Object.keys(EVICTION_POLICIES) as EvictionPolicy[]).map((policy) => (
                              <option key={policy} value={policy}>
                                {EVICTION_POLICIES[policy].label}
                              </option>
                            ))}
                          </select>
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            {
                              EVICTION_POLICIES[selectedNode.config.evictionPolicy ?? 'lru']
                                .description
                            }
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {COMPONENT_SPECS[selectedNode.kind].canStoreData && (
                  <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Storage / Replica (GB)
                      </label>
                      <input
                        type="number"
                        min={10}
                        step={500}
                        value={selectedNode.config.storageGbPerReplica}
                        onChange={(e) =>
                          onUpdateNodeConfig(selectedNode.id, {
                            storageGbPerReplica: Math.max(10, Number(e.target.value) || 10),
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="inspector-storage-tier"
                        className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Storage Tier (Hot / Warm / Cold)
                      </label>
                      <select
                        id="inspector-storage-tier"
                        value={selectedNode.config.storageTier ?? 'hot'}
                        onChange={(e) =>
                          onUpdateNodeConfig(selectedNode.id, {
                            storageTier: e.target.value as StorageTier,
                          })
                        }
                        className={inputClass}
                      >
                        <option value="hot">Hot — Low latency, highest cost (1.0x $)</option>
                        <option value="warm">Warm — +25ms, infrequent access (0.55x $)</option>
                        <option value="cold">Cold — +250ms, archive/Glacier (0.15x $)</option>
                      </select>
                    </div>
                    {selectedNode.kind !== 'object_storage' && (
                      <>
                        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={selectedNode.config.sharded}
                            onChange={(e) =>
                              onUpdateNodeConfig(selectedNode.id, {
                                sharded: e.target.checked,
                                shardingStrategy: e.target.checked
                                  ? selectedNode.config.shardingStrategy &&
                                    selectedNode.config.shardingStrategy !== 'none'
                                    ? selectedNode.config.shardingStrategy
                                    : 'hash'
                                  : 'none',
                              })
                            }
                            className="rounded border-slate-300 accent-indigo-600"
                          />
                          Sharded across partitions (multiplies storage)
                        </label>
                        <div>
                          <label
                            htmlFor="inspector-shard-strategy"
                            className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Sharding Strategy
                          </label>
                          <select
                            id="inspector-shard-strategy"
                            value={selectedNode.config.shardingStrategy ?? 'none'}
                            onChange={(e) => {
                              const strategy = e.target.value as ShardingStrategy;
                              onUpdateNodeConfig(selectedNode.id, {
                                shardingStrategy: strategy,
                                sharded: strategy !== 'none',
                              });
                            }}
                            className={inputClass}
                          >
                            {(Object.keys(SHARDING_STRATEGIES) as ShardingStrategy[]).map(
                              (strategy) => (
                                <option key={strategy} value={strategy}>
                                  {SHARDING_STRATEGIES[strategy].label}
                                </option>
                              ),
                            )}
                          </select>
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            {
                              SHARDING_STRATEGIES[
                                selectedNode.config.shardingStrategy ?? 'none'
                              ].description
                            }
                          </p>
                        </div>
                        {(selectedNode.config.sharded ||
                          (selectedNode.config.shardingStrategy !== undefined &&
                            selectedNode.config.shardingStrategy !== 'none')) && (
                          <div>
                            <label
                              htmlFor="inspector-shard-count"
                              className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                            >
                              Shard Count
                            </label>
                            <input
                              id="inspector-shard-count"
                              type="number"
                              min={1}
                              max={256}
                              value={selectedNode.config.shardCount ?? selectedNode.config.replicas}
                              onChange={(e) =>
                                onUpdateNodeConfig(selectedNode.id, {
                                  shardCount: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className={inputClass}
                            />
                          </div>
                        )}
                      </>
                    )}

                    {(selectedNode.kind === 'database_sql' ||
                      selectedNode.kind === 'database_nosql') && (
                      <div>
                        <label
                          htmlFor="inspector-replication-mode"
                          className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          Replication Topology
                        </label>
                        <select
                          id="inspector-replication-mode"
                          value={
                            selectedNode.config.replicationMode ??
                            (selectedNode.kind === 'database_nosql'
                              ? 'leaderless'
                              : 'single_leader_async')
                          }
                          onChange={(e) =>
                            onUpdateNodeConfig(selectedNode.id, {
                              replicationMode: e.target.value as ReplicationMode,
                            })
                          }
                          className={inputClass}
                        >
                          {REPLICATION_TRADEOFFS.map((rep) => (
                            <option key={rep.mode} value={rep.mode}>
                              {rep.label}
                            </option>
                          ))}
                        </select>
                        {(() => {
                          const mode: ReplicationMode =
                            selectedNode.config.replicationMode ??
                            (selectedNode.kind === 'database_nosql'
                              ? 'leaderless'
                              : 'single_leader_async');
                          const info = REPLICATION_BY_MODE[mode];
                          return (
                            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                              <strong>RPO:</strong> {info.rpoLabel} · <strong>Split-brain:</strong>{' '}
                              {info.splitBrainRisk}
                            </p>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                )}

                {selectedNode.kind === 'message_queue' && (
                  <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/40">
                    <label
                      htmlFor="inspector-backpressure"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Slow-Consumer Backpressure
                    </label>
                    <select
                      id="inspector-backpressure"
                      value={selectedNode.config.backpressure ?? 'buffer_disk'}
                      onChange={(e) =>
                        onUpdateNodeConfig(selectedNode.id, {
                          backpressure: e.target.value as BackpressureStrategy,
                        })
                      }
                      className={inputClass}
                    >
                      {(Object.keys(BACKPRESSURE_LABELS) as BackpressureStrategy[]).map((bp) => (
                        <option key={bp} value={bp}>
                          {BACKPRESSURE_LABELS[bp].label}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {BACKPRESSURE_LABELS[selectedNode.config.backpressure ?? 'buffer_disk'].note}
                    </p>
                  </div>
                )}

                {/* Distributed Systems Algorithms & Patterns */}
                {selectedNode.kind !== 'client' && (
                  <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/40">
                    <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                      Distributed Patterns
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {DISTRIBUTED_PATTERNS.map((pattern) => {
                        const activePatterns = selectedNode.config.patterns ?? [];
                        const isEnabled = activePatterns.includes(pattern.id);
                        return (
                          <button
                            key={pattern.id}
                            type="button"
                            title={pattern.description}
                            aria-pressed={isEnabled}
                            onClick={() => {
                              const nextPatterns: DistributedPattern[] = isEnabled
                                ? activePatterns.filter((p) => p !== pattern.id)
                                : [...activePatterns, pattern.id];
                              onUpdateNodeConfig(selectedNode.id, { patterns: nextPatterns });
                            }}
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                              isEnabled
                                ? 'border-indigo-500 bg-indigo-100 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/80 dark:text-indigo-200'
                                : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-500'
                            }`}
                          >
                            {pattern.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                  Estimated cost:{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {formatUsd(
                      selectedNode.config.replicas * selectedNode.config.costPerReplicaUsd,
                    )}
                  </strong>
                </div>
              </div>
            ) : selectedEdge ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Connection
                  </h3>
                  <button
                    type="button"
                    onClick={() => onDeleteEdge(selectedEdge.id)}
                    aria-label="Delete selected edge"
                    className="rounded-lg p-1.5 text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Label
                  </label>
                  <input
                    type="text"
                    value={selectedEdge.label}
                    onChange={(e) => onUpdateEdge(selectedEdge.id, { label: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Protocol
                  </label>
                  <select
                    value={selectedEdge.protocol}
                    onChange={(e) =>
                      onUpdateEdge(selectedEdge.id, {
                        protocol: e.target.value as EdgeProtocol,
                      })
                    }
                    className={inputClass}
                  >
                    {PROTOCOLS.map((protocol) => (
                      <option key={protocol} value={protocol}>
                        {protocol}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="inspector-edge-payload"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Event / API Payload Callout
                  </label>
                  <textarea
                    id="inspector-edge-payload"
                    rows={4}
                    placeholder={'NotificationEvent {\n  document_id\n  source_timestamp\n}'}
                    value={selectedEdge.payloadSchema ?? ''}
                    onChange={(e) =>
                      onUpdateEdge(selectedEdge.id, {
                        payloadSchema: e.target.value,
                      })
                    }
                    className={`${inputClass} font-mono text-[11px]`}
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <SlidersHorizontal className="mb-2.5 h-6 w-6 text-slate-400 dark:text-slate-500" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No component selected
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Click a node or connection on the whiteboard to inspect and tune its replicas, latency, sharding, or cache hit rate.
                </p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'requirements' && (
          <div className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Scenario Name
              </label>
              <input
                type="text"
                value={requirements.name}
                onChange={(e) => onUpdateRequirements({ name: e.target.value })}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Read RPS
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={requirements.targetReadRps}
                  onChange={(e) =>
                    onUpdateRequirements({ targetReadRps: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Write RPS
                </label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={requirements.targetWriteRps}
                  onChange={(e) =>
                    onUpdateRequirements({
                      targetWriteRps: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Data Size (GB)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={requirements.totalDataSizeGb}
                  onChange={(e) =>
                    onUpdateRequirements({
                      totalDataSizeGb: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Payload (KB)
                </label>
                <input
                  type="number"
                  min={1}
                  value={requirements.avgPayloadKb}
                  onChange={(e) =>
                    onUpdateRequirements({
                      avgPayloadKb: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Max p95 (ms)
                </label>
                <input
                  type="number"
                  min={5}
                  value={requirements.maxP95LatencyMs}
                  onChange={(e) =>
                    onUpdateRequirements({
                      maxP95LatencyMs: Math.max(5, Number(e.target.value) || 5),
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Avail. SLA (%)
                </label>
                <input
                  type="number"
                  min={90}
                  max={99.99}
                  step={0.05}
                  value={requirements.minAvailabilityPct}
                  onChange={(e) =>
                    onUpdateRequirements({
                      minAvailabilityPct: Math.min(
                        99.99,
                        Math.max(90, Number(e.target.value) || 99.9),
                      ),
                    })
                  }
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                <span>Peak Traffic Multiplier</span>
                <span>{requirements.peakMultiplier}x</span>
              </label>
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={requirements.peakMultiplier}
                onChange={(e) =>
                  onUpdateRequirements({ peakMultiplier: Number(e.target.value) || 1 })
                }
                className="w-full accent-indigo-600"
              />
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/40">
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={requirements.requireAsyncWrite}
                  onChange={(e) =>
                    onUpdateRequirements({ requireAsyncWrite: e.target.checked })
                  }
                  className="rounded border-slate-300 accent-indigo-600"
                />
                Require async message queue for writes
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={requirements.requireCdnForRead}
                  onChange={(e) =>
                    onUpdateRequirements({ requireCdnForRead: e.target.checked })
                  }
                  className="rounded border-slate-300 accent-indigo-600"
                />
                Require CDN edge caching for reads
              </label>
            </div>

            <button
              type="button"
              onClick={onRunSimulation}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
            >
              <Play className="h-3.5 w-3.5" />
              Run Simulation
            </button>
          </div>
        )}

        {activeTab === 'report' && (
          <div className="space-y-4">
            {!report ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No simulation run yet
                </p>
                <p className="mt-1 mb-4 text-xs text-slate-500 dark:text-slate-400">
                  Run a simulation to check scale, data size, latency, availability, and bottlenecks.
                </p>
                <button
                  type="button"
                  onClick={onRunSimulation}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
                >
                  <Play className="h-3.5 w-3.5" />
                  Run Simulation
                </button>
              </div>
            ) : (
              <>
                <div
                  data-testid="simulation-summary"
                  className={`rounded-xl border p-3 ${statusBadgeClass(report.overallStatus)}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide">
                      <StatusIcon status={report.overallStatus} />
                      {report.overallStatus === 'pass'
                        ? 'Passed'
                        : report.overallStatus === 'warn'
                          ? 'Passed with warnings'
                          : 'Needs fixes'}
                    </span>
                    <span className="text-lg font-bold">{report.scorePct}%</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-snug opacity-90">{report.summary}</p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Peak Load</div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {formatRps(report.peakTotalRps)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      Est. RTT p50 / p95 / p99
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {formatLatencyMs(report.estimatedP50LatencyMs ?? report.estimatedP95LatencyMs)} /{' '}
                      {formatLatencyMs(report.estimatedP95LatencyMs)} /{' '}
                      {formatLatencyMs(report.estimatedP99LatencyMs ?? report.estimatedP95LatencyMs)}
                    </div>
                    <div className="mt-0.5 text-[9px] text-slate-500 dark:text-slate-400">
                      Full request → response round-trip
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Storage</div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {formatStorageGb(report.totalStorageCapacityGb)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      Availability
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {formatAvailabilityPct(report.estimatedAvailabilityPct)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Bandwidth</div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {formatBandwidthMbps(report.estimatedBandwidthMbps)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      Est. Cost
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {formatUsd(report.estimatedMonthlyCostUsd)}
                    </div>
                  </div>
                </div>

                {report.capClassification && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                    <strong>CAP:</strong> {report.capClassification} · <strong>Err:</strong>{' '}
                    {report.errorRatePct ?? 0}% · <strong>Sat:</strong> {report.saturationPct ?? 0}%
                  </div>
                )}

                {report.cacheRisks && report.cacheRisks.length > 0 && (
                  <div
                    data-testid="cache-risks-panel"
                    className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                  >
                    <strong className="block">Cache Strategy Risks</strong>
                    {report.cacheRisks.map((risk) => (
                      <p key={risk}>{risk}</p>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                    Requirement Checks
                  </h4>
                  {report.checks.map((check) => (
                    <div
                      key={check.id}
                      data-testid={`check-${check.category}`}
                      className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900/80"
                    >
                      <div className="flex items-start gap-2">
                        <StatusIcon status={check.status} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {check.title}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>Target: {check.targetLabel}</span>
                            <span>Actual: {check.actualLabel}</span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-700 dark:text-slate-300">
                            {check.detail}
                          </p>
                          {check.status !== 'pass' && (
                            <p className="mt-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                              Tip: {check.recommendation}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

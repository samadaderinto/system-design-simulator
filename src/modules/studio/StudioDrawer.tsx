import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  Check,
  Clock,
  Copy,
  Database,
  Download,
  FileCode2,
  Flame,
  Plus,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import {
  calculateBackOfEnvelope,
  DEFAULT_ENVELOPE_INPUT,
} from '../../engines/calculatorEngine';
import {
  exportAiReviewPrompt,
  exportDiagramSvg,
  exportMarkdownRfc,
  exportMermaid,
  exportPlantUml,
} from '../../engines/exporters';
import {
  analyzeProducerConsumerLag,
  generateFailurePlaybooks,
  REPLICATION_TRADEOFFS,
} from '../../engines/failureTradeoffEngine';
import { generateRubricScorecard } from '../../engines/layoutEngine';
import {
  analyzeTableSchema,
  generateNoSqlSchemaJson,
  generateSqlDdl,
} from '../../engines/schemaEngine';
import type {
  BackOfEnvelopeInput,
  ColumnType,
  InterviewScenario,
  TableSchema,
} from '../../shared/extendedTypes';
import {
  DEFAULT_SCHEMA_TEMPLATES,
  INTERVIEW_FLASHCARDS,
  INTERVIEW_SCENARIOS,
} from '../../shared/interviewScenarios';
import type {
  ApiEndpoint,
  DiagramState,
  HttpMethod,
  SimulationReport,
  SystemRequirements,
} from '../../shared/types';

export type StudioTab = 'schema' | 'api' | 'calculators' | 'interview' | 'chaos' | 'export';

interface StudioDrawerProps {
  readonly isOpen: boolean;
  readonly activeTab: StudioTab;
  readonly diagram: DiagramState;
  readonly report: SimulationReport | null;
  readonly onTabChange: (tab: StudioTab) => void;
  readonly onClose: () => void;
  readonly onUpdateSchemas: (schemas: readonly TableSchema[]) => void;
  readonly onUpdateApiEndpoints: (endpoints: readonly ApiEndpoint[]) => void;
  readonly onApplyRequirements: (patch: Partial<SystemRequirements>) => void;
  readonly onToggleKillNode: (nodeId: string) => void;
  readonly onToggleKillCluster: (clusterId: string) => void;
  readonly onLoadScenario: (scenario: InterviewScenario) => void;
  readonly onRunSimulation: () => void;
}

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

const COLUMN_TYPES: readonly ColumnType[] = [
  'uuid',
  'bigint',
  'int',
  'varchar',
  'text',
  'boolean',
  'timestamp',
  'decimal',
  'jsonb',
  'blob',
];

export function StudioDrawer({
  isOpen,
  activeTab,
  diagram,
  report,
  onTabChange,
  onClose,
  onUpdateSchemas,
  onUpdateApiEndpoints,
  onApplyRequirements,
  onToggleKillNode,
  onToggleKillCluster,
  onLoadScenario,
  onRunSimulation,
}: StudioDrawerProps) {
  const [calcInput, setCalcInput] = useState<BackOfEnvelopeInput>(DEFAULT_ENVELOPE_INPUT);
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | 'Junior' | 'Mid' | 'Senior' | 'Staff'>('All');
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(INTERVIEW_SCENARIOS[0]?.id ?? 'rate-limiter');
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(45 * 60);
  const [flashcardIdx, setFlashcardIdx] = useState<number>(0);
  const [showAnswer, setShowAnswer] = useState<boolean>(false);
  const [exportFormat, setExportFormat] = useState<'rfc' | 'mermaid' | 'plantuml' | 'ai' | 'svg'>('rfc');
  const [copied, setCopied] = useState<boolean>(false);
  const [schemaMode, setSchemaMode] = useState<'editor' | 'sql' | 'nosql'>('editor');

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  if (!isOpen) {
    return null;
  }

  const schemas = diagram.schemas ?? [];
  const calcOut = calculateBackOfEnvelope(calcInput);
  const selectedScenario =
    INTERVIEW_SCENARIOS.find((s) => s.id === selectedScenarioId) ?? INTERVIEW_SCENARIOS[0];
  const filteredScenarios =
    difficultyFilter === 'All'
      ? INTERVIEW_SCENARIOS
      : INTERVIEW_SCENARIOS.filter((s) => s.difficulty === difficultyFilter);

  const exportContent =
    exportFormat === 'rfc'
      ? exportMarkdownRfc(diagram, report, schemas)
      : exportFormat === 'mermaid'
        ? exportMermaid(diagram)
        : exportFormat === 'plantuml'
          ? exportPlantUml(diagram)
          : exportFormat === 'ai'
            ? exportAiReviewPrompt(diagram, report, schemas)
            : exportDiagramSvg(diagram);

  const formatTimer = (sec: number): string => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(exportContent);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadExport = (): void => {
    const ext =
      exportFormat === 'svg' ? 'svg' : exportFormat === 'plantuml' ? 'puml' : 'md';
    const blob = new Blob([exportContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `system-design-${exportFormat}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const addBlankTable = (): void => {
    const next: TableSchema = {
      id: `tbl-${Date.now().toString(36)}`,
      name: `table_${schemas.length + 1}`,
      engine: 'sql',
      estimatedRows: 10_000_000,
      annualGrowthPct: 30,
      multiTenant: 'shared_schema',
      softDelete: false,
      columns: [
        {
          id: `col-${Date.now().toString(36)}`,
          name: 'id',
          type: 'uuid',
          nullable: false,
          isPrimaryKey: true,
          isPartitionKey: true,
          isSortKey: false,
        },
      ],
      indexes: [],
      sampleQueries: [],
    };
    onUpdateSchemas([...schemas, next]);
  };

  const tabs: readonly { readonly id: StudioTab; readonly label: string; readonly icon: typeof Database }[] = [
    { id: 'schema', label: 'DB Schema', icon: Database },
    { id: 'api', label: 'API Design', icon: FileCode2 },
    { id: 'calculators', label: 'Calculators & Polling', icon: Calculator },
    { id: 'interview', label: 'Interview (25)', icon: BookOpen },
    { id: 'chaos', label: 'Chaos & Scale', icon: Flame },
    { id: 'export', label: 'Docs & Export', icon: FileCode2 },
  ];

  const card = INTERVIEW_FLASHCARDS[flashcardIdx % INTERVIEW_FLASHCARDS.length];

  return (
    <div
      role="dialog"
      aria-label="Architecture Studio"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 backdrop-blur-xs sm:p-6"
    >
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-1.5 overflow-x-auto flex-nowrap">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === tab.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Studio"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* DB SCHEMA STUDIO */}
          {activeTab === 'schema' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Database Schema &amp; Storage Studio
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Model tables, partition/sort keys, indexes, and detect missing indexes or BLOB antipatterns.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={addBlankTable}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Table
                  </button>
                  {DEFAULT_SCHEMA_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onUpdateSchemas([...schemas, { ...tpl, id: `${tpl.id}-${Date.now().toString(36)}` }])}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      + {tpl.name}
                    </button>
                  ))}
                  <div className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                    {(['editor', 'sql', 'nosql'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSchemaMode(m)}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium uppercase ${
                          schemaMode === m
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {schemaMode === 'sql' && (
                <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-4 text-xs text-emerald-300 dark:border-slate-700">
                  {schemas.length === 0 ? '-- Add a table or load a template first.' : generateSqlDdl(schemas)}
                </pre>
              )}
              {schemaMode === 'nosql' && (
                <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-4 text-xs text-sky-300 dark:border-slate-700">
                  {schemas.length === 0 ? '// Add a table or load a template first.' : generateNoSqlSchemaJson(schemas)}
                </pre>
              )}
              {schemaMode === 'editor' && (
                <div className="space-y-4">
                  {schemas.length === 0 && (
                    <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      No tables yet. Click <strong>Add Table</strong> or load a template above (`short_urls`, `ledger_entries`).
                    </div>
                  )}
                  {schemas.map((table) => {
                    const analysis = analyzeTableSchema(table);
                    return (
                      <div
                        key={table.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/40"
                      >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={table.name}
                              onChange={(e) =>
                                onUpdateSchemas(
                                  schemas.map((t) => (t.id === table.id ? { ...t, name: e.target.value } : t)),
                                )
                              }
                              className="w-40 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                            />
                            <select
                              value={table.engine}
                              onChange={(e) =>
                                onUpdateSchemas(
                                  schemas.map((t) =>
                                    t.id === table.id
                                      ? { ...t, engine: e.target.value as 'sql' | 'nosql' }
                                      : t,
                                  ),
                                )
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                            >
                              <option value="sql">SQL</option>
                              <option value="nosql">NoSQL</option>
                            </select>
                            <span className="rounded bg-white px-2 py-1 text-[11px] font-medium text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                              {analysis.totalBytesPerRow} B/row · Now: {analysis.currentStorageGb} GB · 5yr: {analysis.fiveYearStorageGb} GB · WA: {analysis.writeAmplificationFactor}x
                            </span>
                          </div>
                          <button
                            type="button"
                            aria-label={`Delete table ${table.name}`}
                            onClick={() => onUpdateSchemas(schemas.filter((t) => t.id !== table.id))}
                            className="rounded p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          {table.columns.map((col) => (
                            <div key={col.id} className="flex flex-wrap items-center gap-2 text-xs">
                              <input
                                type="text"
                                value={col.name}
                                onChange={(e) =>
                                  onUpdateSchemas(
                                    schemas.map((t) =>
                                      t.id === table.id
                                        ? {
                                            ...t,
                                            columns: t.columns.map((c) =>
                                              c.id === col.id ? { ...c, name: e.target.value } : c,
                                            ),
                                          }
                                        : t,
                                    ),
                                  )
                                }
                                className="w-36 rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                              />
                              <select
                                value={col.type}
                                onChange={(e) =>
                                  onUpdateSchemas(
                                    schemas.map((t) =>
                                      t.id === table.id
                                        ? {
                                            ...t,
                                            columns: t.columns.map((c) =>
                                              c.id === col.id
                                                ? { ...c, type: e.target.value as ColumnType }
                                                : c,
                                            ),
                                          }
                                        : t,
                                    ),
                                  )
                                }
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {COLUMN_TYPES.map((ct) => (
                                  <option key={ct} value={ct}>
                                    {ct}
                                  </option>
                                ))}
                              </select>
                              <label className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                                <input
                                  type="checkbox"
                                  checked={col.isPrimaryKey}
                                  onChange={(e) =>
                                    onUpdateSchemas(
                                      schemas.map((t) =>
                                        t.id === table.id
                                          ? {
                                              ...t,
                                              columns: t.columns.map((c) =>
                                                c.id === col.id
                                                  ? { ...c, isPrimaryKey: e.target.checked }
                                                  : c,
                                              ),
                                            }
                                          : t,
                                      ),
                                    )
                                  }
                                />
                                PK
                              </label>
                              <label className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                                <input
                                  type="checkbox"
                                  checked={col.isPartitionKey}
                                  onChange={(e) =>
                                    onUpdateSchemas(
                                      schemas.map((t) =>
                                        t.id === table.id
                                          ? {
                                              ...t,
                                              columns: t.columns.map((c) =>
                                                c.id === col.id
                                                  ? { ...c, isPartitionKey: e.target.checked }
                                                  : c,
                                              ),
                                            }
                                          : t,
                                      ),
                                    )
                                  }
                                />
                                Partition
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateSchemas(
                                    schemas.map((t) =>
                                      t.id === table.id
                                        ? { ...t, columns: t.columns.filter((c) => c.id !== col.id) }
                                        : t,
                                    ),
                                  )
                                }
                                className="text-slate-400 hover:text-rose-500"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateSchemas(
                                schemas.map((t) =>
                                  t.id === table.id
                                    ? {
                                        ...t,
                                        columns: [
                                          ...t.columns,
                                          {
                                            id: `col-${Date.now().toString(36)}`,
                                            name: `col_${t.columns.length + 1}`,
                                            type: 'varchar',
                                            nullable: true,
                                            isPrimaryKey: false,
                                            isPartitionKey: false,
                                            isSortKey: false,
                                          },
                                        ],
                                      }
                                    : t,
                                ),
                              )
                            }
                            className="mt-1 text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            + Add column
                          </button>
                        </div>

                        {analysis.warnings.length > 0 && (
                          <div className="mt-3 space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                            {analysis.warnings.map((w) => (
                              <div key={w} className="flex items-start gap-1.5">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>{w}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* API DESIGN STUDIO */}
          {activeTab === 'api' && (() => {
            const endpoints = diagram.apiEndpoints ?? [];
            const addEndpoint = (sample?: boolean): void => {
              const next: ApiEndpoint = sample
                ? {
                    id: `ep-${Date.now().toString(36)}`,
                    method: 'POST',
                    path: '/api/v1/events',
                    description: 'Ingest user event payload into pipeline',
                    requestPayload: JSON.stringify(
                      { name: 'samad', eventId: 'wefrf432', userid: '3423323' },
                      null,
                      2,
                    ),
                    responsePayload: JSON.stringify({ status: 'accepted', eventId: 'wefrf432' }, null, 2),
                  }
                : {
                    id: `ep-${Date.now().toString(36)}`,
                    method: 'GET',
                    path: '/api/v1/resource/:id',
                    description: '',
                    requestPayload: '{}',
                    responsePayload: '{}',
                  };
              onUpdateApiEndpoints([...endpoints, next]);
            };
            const methods: readonly HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      API Design &amp; Payload Contracts
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Define REST endpoints with sample JSON request and response payloads for system design interviews.
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => addEndpoint(false)}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Endpoint
                    </button>
                    <button
                      type="button"
                      onClick={() => addEndpoint(true)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      + Sample POST /events
                    </button>
                  </div>
                </div>

                {endpoints.length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    No endpoints defined yet. Click <strong>Add Endpoint</strong> or load <strong>+ Sample POST /events</strong>.
                  </div>
                )}

                <div className="space-y-3">
                  {endpoints.map((ep) => (
                    <div
                      key={ep.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/40"
                    >
                      <div className="mb-3 flex flex-wrap items-center gap-2">
                        <select
                          aria-label="HTTP Method"
                          value={ep.method}
                          onChange={(e) =>
                            onUpdateApiEndpoints(
                              endpoints.map((item) =>
                                item.id === ep.id
                                  ? { ...item, method: e.target.value as HttpMethod }
                                  : item,
                              ),
                            )
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-indigo-700 dark:border-slate-600 dark:bg-slate-900 dark:text-indigo-300"
                        >
                          {methods.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          aria-label="Endpoint path"
                          value={ep.path}
                          onChange={(e) =>
                            onUpdateApiEndpoints(
                              endpoints.map((item) =>
                                item.id === ep.id ? { ...item, path: e.target.value } : item,
                              ),
                            )
                          }
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          aria-label={`Delete endpoint ${ep.path}`}
                          onClick={() =>
                            onUpdateApiEndpoints(endpoints.filter((item) => item.id !== ep.id))
                          }
                          className="rounded p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <input
                        type="text"
                        placeholder="Short description..."
                        value={ep.description}
                        onChange={(e) =>
                          onUpdateApiEndpoints(
                            endpoints.map((item) =>
                              item.id === ep.id ? { ...item, description: e.target.value } : item,
                            ),
                          )
                        }
                        className={`${inputCls} mb-3`}
                      />
                      <div className="grid gap-3 md:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            Request Payload (JSON)
                          </label>
                          <textarea
                            rows={4}
                            value={ep.requestPayload}
                            onChange={(e) =>
                              onUpdateApiEndpoints(
                                endpoints.map((item) =>
                                  item.id === ep.id
                                    ? { ...item, requestPayload: e.target.value }
                                    : item,
                                ),
                              )
                            }
                            className={`${inputCls} font-mono text-[11px]`}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            Response Payload (JSON)
                          </label>
                          <textarea
                            rows={4}
                            value={ep.responsePayload}
                            onChange={(e) =>
                              onUpdateApiEndpoints(
                                endpoints.map((item) =>
                                  item.id === ep.id
                                    ? { ...item, responsePayload: e.target.value }
                                    : item,
                                ),
                              )
                            }
                            className={`${inputCls} font-mono text-[11px]`}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* CALCULATORS & POLLING TAX */}
          {activeTab === 'calculators' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Back-of-the-Envelope &amp; Polling Tax Calculator
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Estimate QPS, 5-year storage, RAM, Little&apos;s Law concurrency, SLA downtime, and polling vs. streaming cost.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onApplyRequirements({
                      targetReadRps: Math.max(100, calcOut.avgReadQps),
                      targetWriteRps: Math.max(50, calcOut.avgWriteQps),
                      totalDataSizeGb: Math.round(calcOut.totalStorageTb * 1000),
                      peakMultiplier: calcInput.peakFactor,
                    });
                    onClose();
                  }}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  Apply to Requirements
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">DAU</label>
                  <input type="number" className={inputCls} value={calcInput.dau} onChange={(e) => setCalcInput({ ...calcInput, dau: Number(e.target.value) || 0 })} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">Reads / user / day</label>
                  <input type="number" className={inputCls} value={calcInput.readsPerUserPerDay} onChange={(e) => setCalcInput({ ...calcInput, readsPerUserPerDay: Number(e.target.value) || 0 })} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">Writes / user / day</label>
                  <input type="number" className={inputCls} value={calcInput.writesPerUserPerDay} onChange={(e) => setCalcInput({ ...calcInput, writesPerUserPerDay: Number(e.target.value) || 0 })} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">Avg Record (Bytes)</label>
                  <input type="number" className={inputCls} value={calcInput.avgRecordBytes} onChange={(e) => setCalcInput({ ...calcInput, avgRecordBytes: Number(e.target.value) || 1 })} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">Peak Multiplier</label>
                  <input type="number" className={inputCls} value={calcInput.peakFactor} onChange={(e) => setCalcInput({ ...calcInput, peakFactor: Number(e.target.value) || 1 })} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">Active Clients</label>
                  <input type="number" className={inputCls} value={calcInput.activeClients} onChange={(e) => setCalcInput({ ...calcInput, activeClients: Number(e.target.value) || 0 })} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">Poll Interval (s)</label>
                  <input type="number" min={1} className={inputCls} value={calcInput.pollingIntervalSec} onChange={(e) => setCalcInput({ ...calcInput, pollingIntervalSec: Math.max(1, Number(e.target.value) || 1) })} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">Availability (%)</label>
                  <input type="number" step={0.01} className={inputCls} value={calcInput.targetAvailabilityPct} onChange={(e) => setCalcInput({ ...calcInput, targetAvailabilityPct: Number(e.target.value) || 99.9 })} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Read QPS (avg / peak)</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{calcOut.avgReadQps.toLocaleString()} / {calcOut.peakReadQps.toLocaleString()}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Storage ({calcInput.retentionYears} yr)</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{calcOut.totalStorageTb} TB</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Cache RAM ({calcInput.cacheWorkingSetPct}%)</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{calcOut.cacheRamGb} GB</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Little&apos;s Law / Downtime</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{calcOut.littlesLawConcurrency.toLocaleString()} conc · {calcOut.annualDowntimeMinutes}m/yr</div>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  Real-Time Transport Comparison (Polling Tax)
                </h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <tr>
                        <th className="px-3 py-2">Mode</th>
                        <th className="px-3 py-2">RPS</th>
                        <th className="px-3 py-2">Wasted</th>
                        <th className="px-3 py-2">Open Conns</th>
                        <th className="px-3 py-2">Est. RAM</th>
                        <th className="px-3 py-2">Best For</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {calcOut.pollingMatrix.map((row) => (
                        <tr key={row.mode} className="bg-white dark:bg-slate-900">
                          <td className="px-3 py-2 font-semibold text-slate-900 dark:text-slate-100">{row.mode}</td>
                          <td className="px-3 py-2">{row.requestsPerSec.toLocaleString()}</td>
                          <td className="px-3 py-2">{row.wastedRatioPct}%</td>
                          <td className="px-3 py-2">{row.openConnections.toLocaleString()}</td>
                          <td className="px-3 py-2">{row.estMemoryMb.toLocaleString()} MB</td>
                          <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{row.recommendedFor}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Streaming CDC vs Batch Spark Trade-Off Comparison */}
              <div>
                <h3 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  Pre-Computed Documents: Streaming (CDC + Flink) vs. Batch (Warehouse + Spark)
                </h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <tr>
                        <th className="px-3 py-2">Lane</th>
                        <th className="px-3 py-2">Data Freshness</th>
                        <th className="px-3 py-2">Compute Pattern</th>
                        <th className="px-3 py-2">Backfill Ease</th>
                        <th className="px-3 py-2">Main Risk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      <tr className="bg-white dark:bg-slate-900">
                        <td className="px-3 py-2 font-semibold text-emerald-700 dark:text-emerald-300">
                          Streaming (CDC → Kafka → Flink)
                        </td>
                        <td className="px-3 py-2">Seconds (~1–10 s)</td>
                        <td className="px-3 py-2">Continuous event-driven</td>
                        <td className="px-3 py-2">Harder (replay retention)</td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                          Out-of-order events, idempotency, consumer lag
                        </td>
                      </tr>
                      <tr className="bg-white dark:bg-slate-900">
                        <td className="px-3 py-2 font-semibold text-amber-700 dark:text-amber-300">
                          Batch (Warehouse → Spark)
                        </td>
                        <td className="px-3 py-2">Hours (hourly / nightly)</td>
                        <td className="px-3 py-2">Scheduled burst cluster</td>
                        <td className="px-3 py-2">Very easy (re-run DAG)</td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                          Stale reads until next batch finishes
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* INTERVIEW PRACTICE STUDIO (25 SCENARIOS) */}
          {activeTab === 'interview' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-800 dark:bg-indigo-950/40">
                <div className="flex items-center gap-3">
                  <Clock className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                  <div>
                    <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatTimer(secondsLeft)}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400">
                      45m pacing: 5m Scope · 10m High-Level · 20m Deep Dive · 10m Wrap-up
                    </div>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTimerRunning((r) => !r)}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    {timerRunning ? 'Pause' : 'Start Timer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setSecondsLeft(45 * 60);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const pick = INTERVIEW_SCENARIOS[Math.floor(Math.random() * INTERVIEW_SCENARIOS.length)];
                      if (pick) setSelectedScenarioId(pick.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-700 dark:border-indigo-700 dark:bg-slate-900 dark:text-indigo-300"
                  >
                    <Shuffle className="h-3.5 w-3.5" /> Random
                  </button>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2 md:col-span-1">
                  <div className="flex flex-wrap gap-1">
                    {(['All', 'Junior', 'Mid', 'Senior', 'Staff'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setDifficultyFilter(lvl)}
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          difficultyFilter === lvl
                            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                  <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
                    {filteredScenarios.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedScenarioId(s.id)}
                        className={`w-full rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                          selectedScenario?.id === s.id
                            ? 'border-indigo-500 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-950/60'
                            : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{s.title}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {s.difficulty} · {s.category}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {selectedScenario && (
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 md:col-span-2 dark:border-slate-700 dark:bg-slate-800/40">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {selectedScenario.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                          {selectedScenario.prompt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onLoadScenario(selectedScenario);
                          onClose();
                        }}
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                      >
                        Load Reqs
                      </button>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] dark:border-slate-700 dark:bg-slate-900">
                      <strong className="text-slate-800 dark:text-slate-100">Clarifying Q&amp;A:</strong>
                      <ul className="mt-1 space-y-1 text-slate-600 dark:text-slate-300">
                        {selectedScenario.clarifyingQuestions.map((qa) => (
                          <li key={qa.q}>
                            <strong>{qa.q}</strong> {qa.a}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                      <strong>Mid-Interview Twist:</strong> {selectedScenario.twist}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      <strong>Hints:</strong> {selectedScenario.hints.join(' · ')}
                    </div>
                  </div>
                )}
              </div>

              {report && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                  <h4 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                    Interview Rubric Scorecard
                  </h4>
                  <div className="grid gap-2 sm:grid-cols-5">
                    {generateRubricScorecard(diagram, report).map((dim) => (
                      <div key={dim.name} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">{dim.name}</div>
                        <div className="text-base font-bold text-slate-900 dark:text-slate-100">{dim.score}/{dim.maxScore}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {card && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/40">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-indigo-600 uppercase dark:text-indigo-400">
                      Flashcard {flashcardIdx + 1}/{INTERVIEW_FLASHCARDS.length}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAnswer((s) => !s)}
                        className="text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        {showAnswer ? 'Hide answer' : 'Reveal answer'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAnswer(false);
                          setFlashcardIdx((i) => (i + 1) % INTERVIEW_FLASHCARDS.length);
                        }}
                        className="text-[11px] font-medium text-slate-600 hover:underline dark:text-slate-300"
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100">{card.q}</p>
                  {showAnswer && (
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{card.a}</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* CHAOS & TRAFFIC SCRUBBER */}
          {activeTab === 'chaos' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Chaos Engineering &amp; Live Traffic Scrubber
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Simulate traffic spikes (1×–20×) and inject node or region failures to test fault tolerance.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                <label className="mb-2 flex justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <span>Live Traffic Spike Multiplier</span>
                  <span>{diagram.requirements.peakMultiplier}x</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={20}
                  step={0.5}
                  value={diagram.requirements.peakMultiplier}
                  onChange={(e) => {
                    onApplyRequirements({ peakMultiplier: Number(e.target.value) || 1 });
                    onRunSimulation();
                  }}
                  className="w-full accent-indigo-600"
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                  <h3 className="text-xs font-semibold text-slate-700 uppercase dark:text-slate-300">
                    Kill / Restore Nodes
                  </h3>
                  {diagram.nodes.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">Place nodes on the canvas first.</p>
                  ) : (
                    diagram.nodes.map((node) => {
                      const killed = (diagram.killedNodeIds ?? []).includes(node.id);
                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => onToggleKillNode(node.id)}
                          className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition ${
                            killed
                              ? 'border-rose-400 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                          }`}
                        >
                          <span>{node.label}</span>
                          <span className="text-[10px] font-semibold uppercase">
                            {killed ? 'Faulted (Restore)' : 'Healthy (Kill)'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                  <h3 className="text-xs font-semibold text-slate-700 uppercase dark:text-slate-300">
                    Kill / Restore Clusters &amp; AZs
                  </h3>
                  {(diagram.clusters ?? []).length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">Add a Region, VPC, or AZ zone from the palette.</p>
                  ) : (
                    (diagram.clusters ?? []).map((cluster) => {
                      const killed = (diagram.killedClusterIds ?? []).includes(cluster.id);
                      return (
                        <button
                          key={cluster.id}
                          type="button"
                          onClick={() => onToggleKillCluster(cluster.id)}
                          className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition ${
                            killed
                              ? 'border-rose-400 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                          }`}
                        >
                          <span>{cluster.name}</span>
                          <span className="text-[10px] font-semibold uppercase">
                            {killed ? 'Zone Down (Restore)' : 'Healthy (Kill Zone)'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Slow Consumer vs Fast Producer Lag */}
              {(() => {
                const lagItems = analyzeProducerConsumerLag(diagram, report);
                if (lagItems.length === 0) return null;
                return (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                      Slow Consumer vs Fast Producer Analysis
                    </h3>
                    {lagItems.map((item) => (
                      <div
                        key={item.queueId}
                        className={`rounded-xl border p-3 text-xs ${
                          item.status === 'critical'
                            ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                            : item.status === 'warn'
                              ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                              : 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                          <span>{item.queueLabel}</span>
                          <span>
                            Producer: {item.producerRps.toLocaleString()} /s · Consumer:{' '}
                            {item.consumerRps.toLocaleString()} /s
                            {item.lagPerSec > 0 ? ` · Lag +${item.lagPerSec.toLocaleString()}/s` : ''}
                          </span>
                        </div>
                        <p className="mt-1 opacity-90">{item.note}</p>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {/* Interview What-If Failure Playbooks */}
              {(() => {
                const playbooks = generateFailurePlaybooks(diagram, report);
                if (playbooks.length === 0) return null;
                return (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                      Interview &ldquo;What-If&rdquo; Failure Impact (Live)
                    </h3>
                    <div className="grid gap-2 md:grid-cols-2">
                      {playbooks.map((cardItem) => (
                        <div
                          key={cardItem.id}
                          className="rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {cardItem.scenario}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                cardItem.severity === 'critical'
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                                  : cardItem.severity === 'warn'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
                                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                              }`}
                            >
                              {cardItem.severity}
                            </span>
                          </div>
                          <p className="mt-1 text-slate-700 dark:text-slate-300">{cardItem.impact}</p>
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{cardItem.tradeOff}</p>
                          <p className="mt-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                            Fix: {cardItem.mitigation}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Replication Topology Trade-Offs Matrix */}
              <div>
                <h3 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  Replication &amp; Sharding Trade-Offs (Master–Slave vs Master–Master vs Leaderless)
                </h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <tr>
                        <th className="px-3 py-2">Mode</th>
                        <th className="px-3 py-2">RPO (Data Loss)</th>
                        <th className="px-3 py-2">RTO (Failover)</th>
                        <th className="px-3 py-2">Split-Brain</th>
                        <th className="px-3 py-2">Best For</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {REPLICATION_TRADEOFFS.map((rep) => (
                        <tr key={rep.mode} className="bg-white dark:bg-slate-900">
                          <td className="px-3 py-2 font-semibold text-slate-900 dark:text-slate-100">
                            {rep.label}
                          </td>
                          <td className="px-3 py-2">{rep.rpoLabel}</td>
                          <td className="px-3 py-2">{rep.rtoLabel}</td>
                          <td className="px-3 py-2">{rep.splitBrainRisk}</td>
                          <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{rep.bestFor}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* DOCS & EXPORT */}
          {activeTab === 'export' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                  {(
                    [
                      { id: 'rfc', label: 'Markdown RFC' },
                      { id: 'mermaid', label: 'Mermaid' },
                      { id: 'plantuml', label: 'PlantUML' },
                      { id: 'ai', label: 'AI Review Prompt' },
                      { id: 'svg', label: 'SVG' },
                    ] as const
                  ).map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => setExportFormat(fmt.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                        exportFormat === fmt.id
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopy();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadExport}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </button>
                </div>
              </div>
              <pre className="max-h-[60vh] overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-4 text-xs text-slate-200 dark:border-slate-700">
                {exportContent}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

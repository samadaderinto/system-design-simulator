import {Home} from './modules/home/Home';
import {createDesign,writeDesign,type Design} from './services/library';
import type {ReactElement} from 'react';
import { lazy, Suspense } from 'react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  House,
  FilePlus2,
  Command,
  Download,
  Hand,
  LayoutGrid,
  Link2,
  Minus,
  Moon,
  MousePointer2,
  PanelLeft,
  PanelRight,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Sparkles,
  StickyNote,
  Sun,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { CommandPalette } from './components/CommandPalette';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SaveStatusBadge } from './components/SaveStatusBadge';
import { autoLayoutDiagram } from './engines/layoutEngine';
import { runSimulation } from './engines/simulationEngine';
import { InspectorSidebar } from './modules/inspector/InspectorSidebar';
import { PaletteSidebar } from './modules/palette/PaletteSidebar';
import { StudioDrawer, type StudioTab } from './modules/studio/StudioDrawer';
import { WhiteboardCanvas } from './modules/whiteboard/WhiteboardCanvas';
import type { InterviewScenario, TableSchema } from './shared/extendedTypes';
import {
  exportDiagramJson,

  loadThemeFromStorage,
  parseDiagramJson,

  saveThemeToStorage,
} from './services/storage';
import { CLUSTER_KIND_LABELS } from './shared/architectureProfiles';
import { createNode } from './shared/catalog';
import { evaluateConnection } from './shared/connectionRules';
import { createEmptyDiagram } from './shared/presets';
import type { AppError } from './shared/result';
import {
  transitionSaveState,
  transitionSimulationState,
  type CanvasToolMode,
  type SaveState,
  type SimulationState,
  type WorkspaceTab,
} from './shared/stateMachines';
import type {
  ChallengePreset,
  ClusterKind,
  ClusterZone,
  ComponentKind,
  ConnectionEdge,
  DiagramState,
  NodeConfig,
  SystemRequirements,
  ThemeMode,
} from './shared/types';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function getInitialSidebarOpen(): boolean {
  if (typeof window === 'undefined') {
    return true;
  }
  return window.innerWidth >= 768;
}

const Lab = lazy(async () => ({ default: (await import('./modules/lab/Lab')).Lab }));

export function App():ReactElement {
  const [file,open]=useState<Design|null>(null);
  const [theme,setTheme]=useState<ThemeMode>(loadThemeFromStorage);
  const toggle=():void=>setTheme(prev=>prev==='dark'?'light':'dark');
  useEffect(()=>{document.documentElement.classList.toggle('dark',theme==='dark');saveThemeToStorage(theme)},[theme]);
  return file ? <Editor key={file.id} file={file} open={open} theme={theme} toggle={toggle}/> : <ErrorBoundary viewName="Design library"><Home open={open} theme={theme} toggle={toggle}/></ErrorBoundary>
}

function Editor({file,open,theme,toggle}:{file:Design;open:(f:Design|null)=>void;theme:ThemeMode;toggle:()=>void}):ReactElement {
  const [diagram,setDiagram]=useState<DiagramState>(file.diagram);
  const [bannerError,setBannerError]=useState<AppError|null>(null);
  const savedRef=useRef<DiagramState>(file.diagram);
  const latest=useRef<DiagramState>(diagram);
  latest.current=diagram;
  const flush=useCallback(():boolean=>{
    if(latest.current===savedRef.current)return true;
    const result=writeDesign({...file,diagram:latest.current,updated:Date.now()});
    if(!result.ok){setBannerError(result.error);return false}
    savedRef.current=latest.current;return true;
  },[file]);
  const newFile=useCallback((d:DiagramState):void=>{
    if(!flush())return;
    const result=createDesign(d);
    if(result.ok)open(result.value);else setBannerError(result.error);
  },[flush,open]);
  useEffect(()=>{
    function leave(event:BeforeUnloadEvent):void{if(!flush()){event.preventDefault();event.returnValue=true}}
    window.addEventListener('beforeunload',leave);
    return ()=>window.removeEventListener('beforeunload',leave);
  },[flush]);

  const [past, setPast] = useState<readonly DiagramState[]>([]);
  const [future, setFuture] = useState<readonly DiagramState[]>([]);

  const [saveState, setSaveState] = useState<SaveState>({ kind: 'idle' });
  const [simState, setSimState] = useState<SimulationState>({ kind: 'idle' });
  const [toolMode, setToolMode] = useState<CanvasToolMode>('select');
  const [inspectorTab, setInspectorTab] = useState<WorkspaceTab>('whiteboard');

  const [paletteOpen, setPaletteOpen] = useState<boolean>(() => getInitialSidebarOpen());
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(() => getInitialSidebarOpen());
  const [labOpen, setLabOpen] = useState<boolean>(false);
  const [studioOpen, setStudioOpen] = useState<boolean>(false);
  const [studioTab, setStudioTab] = useState<StudioTab>('schema');
  const [commandOpen, setCommandOpen] = useState<boolean>(false);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [selectedNodeIds, setSelectedNodeIds] = useState<readonly string[]>([]);
  const [selectedNoteIds, setSelectedNoteIds] = useState<readonly string[]>([]);
  const [selectedClusterIds, setSelectedClusterIds] = useState<readonly string[]>([]);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ readonly x: number; readonly y: number }>({ x: 0, y: 0 });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const moveStartSnapshotRef = useRef<DiagramState | null>(null);

  const report = simState.kind === 'completed' ? simState.report : null;

  // Debounced auto-save controller driven by explicit SaveState machine
  useEffect(() => {
    if (diagram === savedRef.current) {
      return;
    }

    setSaveState((prev) => {
      const next = transitionSaveState(prev, { type: 'MARK_DIRTY', nowMs: Date.now() });
      return next.ok ? next.value : prev;
    });

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = window.setTimeout(() => {
      const startState = transitionSaveState({ kind: 'dirty', pendingSinceMs: Date.now() }, {
        type: 'START_SAVE',
        nowMs: Date.now(),
      });
      if (!startState.ok) {
        return;
      }
      setSaveState(startState.value);
      const saved = writeDesign({...file,diagram,updated:Date.now()});
      if(saved.ok)savedRef.current=diagram;
      const done = saved.ok
        ? transitionSaveState(startState.value, { type: 'SAVE_SUCCEEDED', nowMs: Date.now() })
        : transitionSaveState(startState.value, { type: 'SAVE_FAILED', error: saved.error });
      if (!saved.ok) {
        setBannerError(saved.error);
      }
      if (done.ok) {
        setSaveState(done.value);
      }
    }, 350);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [diagram,file]);

  const commitDiagram = useCallback(
    (updater: (prev: DiagramState) => DiagramState): void => {
      setDiagram((prev) => {
        const next = updater(prev);
        if (next === prev) {
          return prev;
        }
        setPast((h) => [...h.slice(-49), prev]);
        setFuture([]);
        return next;
      });
    },
    [],
  );

  const handleUndo = useCallback((): void => {
    const previous = past[past.length - 1];
    if (!previous) {
      return;
    }
    setPast((prevPast) => prevPast.slice(0, -1));
    setFuture((prevFuture) => [diagram, ...prevFuture.slice(0, 49)]);
    setDiagram(previous);
  }, [diagram, past]);

  const handleRedo = useCallback((): void => {
    const next = future[0];
    if (!next) {
      return;
    }
    setFuture((prevFuture) => prevFuture.slice(1));
    setPast((prevPast) => [...prevPast.slice(-49), diagram]);
    setDiagram(next);
  }, [diagram, future]);

  const handleDeleteNode = useCallback(
    (nodeId: string): void => {
      commitDiagram((prev) => ({
        ...prev,
        nodes: prev.nodes.filter((n) => n.id !== nodeId),
        edges: prev.edges.filter((e) => e.sourceId !== nodeId && e.targetId !== nodeId),
      }));
      setSelectedNodeId((id) => (id === nodeId ? null : id));
      setConnectSourceId((id) => (id === nodeId ? null : id));
    },
    [commitDiagram],
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string): void => {
      commitDiagram((prev) => ({
        ...prev,
        edges: prev.edges.filter((e) => e.id !== edgeId),
      }));
      setSelectedEdgeId((id) => (id === edgeId ? null : id));
    },
    [commitDiagram],
  );

  const handleClearBulkSelection = useCallback((): void => {
    setSelectedNodeIds([]);
    setSelectedNoteIds([]);
    setSelectedClusterIds([]);
  }, []);

  const handleBulkDelete = useCallback((): void => {
    const nodeSet = new Set(selectedNodeIds);
    const noteSet = new Set(selectedNoteIds);
    const clusterSet = new Set(selectedClusterIds);
    if (nodeSet.size === 0 && noteSet.size === 0 && clusterSet.size === 0) {
      return;
    }
    commitDiagram((prev) => ({
      ...prev,
      nodes: prev.nodes.filter((n) => !nodeSet.has(n.id)),
      edges: prev.edges.filter((e) => !nodeSet.has(e.sourceId) && !nodeSet.has(e.targetId)),
      notes: prev.notes.filter((n) => !noteSet.has(n.id)),
      clusters: (prev.clusters ?? []).filter((c) => !clusterSet.has(c.id)),
    }));
    setSelectedNodeId((id) => (id && nodeSet.has(id) ? null : id));
    setConnectSourceId((id) => (id && nodeSet.has(id) ? null : id));
    handleClearBulkSelection();
  }, [commitDiagram, handleClearBulkSelection, selectedClusterIds, selectedNodeIds, selectedNoteIds]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (document.querySelector('dialog.lab[open]')) return;
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((open) => !open);
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        if (isTyping) {
          return;
        }
        event.preventDefault();
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if (isTyping) {
        return;
      }

      switch (event.key.toLowerCase()) {
        case 'v':
          setToolMode('select');
          break;
        case 'c':
          setToolMode('connect');
          break;
        case 't':
          setToolMode('text');
          break;
        case 'escape':
          setConnectSourceId(null);
          handleClearBulkSelection();
          setToolMode('select');
          break;
        case 'delete':
        case 'backspace':
          if (selectedNodeIds.length > 0 || selectedNoteIds.length > 0 || selectedClusterIds.length > 0) {
            event.preventDefault();
            handleBulkDelete();
          } else if (selectedNodeId) {
            event.preventDefault();
            handleDeleteNode(selectedNodeId);
          } else if (selectedEdgeId) {
            event.preventDefault();
            handleDeleteEdge(selectedEdgeId);
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleBulkDelete,
    handleClearBulkSelection,
    handleDeleteEdge,
    handleDeleteNode,
    handleRedo,
    handleUndo,
    selectedClusterIds.length,
    selectedEdgeId,
    selectedNodeId,
    selectedNodeIds.length,
    selectedNoteIds.length,
  ]);

  const handleAddComponent = useCallback(
    (kind: ComponentKind): void => {
      const id = makeId('node');
      const offset = (diagram.nodes.length % 8) * 32;
      const x = Math.round((-pan.x + 120 + offset) / zoom);
      const y = Math.round((-pan.y + 120 + offset) / zoom);
      const newNode = createNode(id, kind, x, y);
      commitDiagram((prev) => ({ ...prev, nodes: [...prev.nodes, newNode] }));
      setSelectedNodeId(id);
      setSelectedEdgeId(null);
      setInspectorTab('whiteboard');
      if (window.innerWidth < 768) {
        setPaletteOpen(false);
      }
    },
    [commitDiagram, diagram.nodes.length, pan.x, pan.y, zoom],
  );

  const handleMoveNode = useCallback(
    (nodeId: string, x: number, y: number, commitHistory: boolean): void => {
      if (!commitHistory) {
        setDiagram((prev) => {
          if (!moveStartSnapshotRef.current) {
            moveStartSnapshotRef.current = prev;
          }
          return {
            ...prev,
            nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, x, y } : n)),
          };
        });
        return;
      }

      const snapshot = moveStartSnapshotRef.current;
      moveStartSnapshotRef.current = null;
      if (snapshot) {
        setPast((h) => [...h.slice(-49), snapshot]);
        setFuture([]);
      }
      setDiagram((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, x, y } : n)),
      }));
    },
    [],
  );

  const handleMoveNote = useCallback(
    (noteId: string, x: number, y: number, commitHistory: boolean): void => {
      if (!commitHistory) {
        setDiagram((prev) => {
          if (!moveStartSnapshotRef.current) {
            moveStartSnapshotRef.current = prev;
          }
          return {
            ...prev,
            notes: prev.notes.map((n) => (n.id === noteId ? { ...n, x, y } : n)),
          };
        });
        return;
      }
      const snapshot = moveStartSnapshotRef.current;
      moveStartSnapshotRef.current = null;
      if (snapshot) {
        setPast((h) => [...h.slice(-49), snapshot]);
        setFuture([]);
      }
      setDiagram((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === noteId ? { ...n, x, y } : n)),
      }));
    },
    [],
  );

  const handleRenameNode = useCallback(
    (nodeId: string, label: string): void => {
      commitDiagram((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, label } : n)),
      }));
    },
    [commitDiagram],
  );

  const handleUpdateNodeConfig = useCallback(
    (nodeId: string, patch: Partial<NodeConfig>): void => {
      commitDiagram((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          n.id === nodeId ? { ...n, config: { ...n.config, ...patch } } : n,
        ),
      }));
    },
    [commitDiagram],
  );

  const handleCompleteConnect = useCallback(
    (targetId: string): void => {
      if (!connectSourceId || connectSourceId === targetId) {
        setConnectSourceId(null);
        return;
      }
      const exists = diagram.edges.some(
        (e) => e.sourceId === connectSourceId && e.targetId === targetId,
      );
      if (!exists) {
        const sourceNode = diagram.nodes.find((n) => n.id === connectSourceId);
        const targetNode = diagram.nodes.find((n) => n.id === targetId);
        const verdict =
          sourceNode && targetNode
            ? evaluateConnection(sourceNode.kind, targetNode.kind)
            : null;
        const protocol =
          verdict?.defaultProtocol ??
          (targetNode?.kind === 'message_queue' ? 'Async Queue' : 'HTTPS');
        const newEdge: ConnectionEdge = {
          id: makeId('edge'),
          sourceId: connectSourceId,
          targetId,
          label: protocol,
          protocol,
        };
        commitDiagram((prev) => ({ ...prev, edges: [...prev.edges, newEdge] }));
        setSelectedEdgeId(newEdge.id);
        setSelectedNodeId(null);

        if (verdict && verdict.level !== 'valid') {
          setBannerError({
            code: 'VALIDATION_ERROR',
            message: `${sourceNode?.label ?? 'Source'} → ${targetNode?.label ?? 'Target'}: ${verdict.reason ?? ''} ${verdict.suggestion ?? ''}`.trim(),
          });
        } else {
          setBannerError(null);
        }
      }
      setConnectSourceId(null);
    },
    [commitDiagram, connectSourceId, diagram.edges, diagram.nodes],
  );

  const handleUpdateEdge = useCallback(
    (
      edgeId: string,
      patch: Partial<Pick<ConnectionEdge, 'label' | 'protocol' | 'payloadSchema'>>,
    ): void => {
      commitDiagram((prev) => ({
        ...prev,
        edges: prev.edges.map((e) => (e.id === edgeId ? { ...e, ...patch } : e)),
      }));
    },
    [commitDiagram],
  );

  const handleAddNoteAt = useCallback(
    (x: number, y: number): string => {
      const id = makeId('note');
      commitDiagram((prev) => ({
        ...prev,
        notes: [...prev.notes, { id, text: '', x, y }],
      }));
      setToolMode('select');
      return id;
    },
    [commitDiagram],
  );

  const handleUpdateNote = useCallback((noteId: string, text: string): void => {
    setDiagram((prev) => ({
      ...prev,
      notes: prev.notes.map((n) => (n.id === noteId ? { ...n, text } : n)),
    }));
  }, []);

  const handleDeleteNote = useCallback(
    (noteId: string): void => {
      commitDiagram((prev) => ({
        ...prev,
        notes: prev.notes.filter((n) => n.id !== noteId),
      }));
    },
    [commitDiagram],
  );

  const handleAddCluster = useCallback(
    (kind: ClusterKind): void => {
      const id = makeId('cluster');
      const existing = diagram.clusters ?? [];
      const offset = (existing.length % 5) * 40;
      const newCluster: ClusterZone = {
        id,
        name: `${CLUSTER_KIND_LABELS[kind]} ${existing.length + 1}`,
        kind,
        x: Math.round((-pan.x + 80 + offset) / zoom),
        y: Math.round((-pan.y + 80 + offset) / zoom),
        width: kind === 'region' ? 680 : kind === 'vpc' ? 540 : 380,
        height: kind === 'region' ? 400 : kind === 'vpc' ? 320 : 250,
      };
      commitDiagram((prev) => ({
        ...prev,
        clusters: [...(prev.clusters ?? []), newCluster],
      }));
      if (window.innerWidth < 768) {
        setPaletteOpen(false);
      }
    },
    [commitDiagram, diagram.clusters, pan.x, pan.y, zoom],
  );

  const handleMoveCluster = useCallback(
    (clusterId: string, x: number, y: number, commitHistory: boolean): void => {
      if (!commitHistory) {
        setDiagram((prev) => {
          if (!moveStartSnapshotRef.current) {
            moveStartSnapshotRef.current = prev;
          }
          return {
            ...prev,
            clusters: (prev.clusters ?? []).map((c) =>
              c.id === clusterId ? { ...c, x, y } : c,
            ),
          };
        });
        return;
      }
      const snapshot = moveStartSnapshotRef.current;
      moveStartSnapshotRef.current = null;
      if (snapshot) {
        setPast((h) => [...h.slice(-49), snapshot]);
        setFuture([]);
      }
      setDiagram((prev) => ({
        ...prev,
        clusters: (prev.clusters ?? []).map((c) =>
          c.id === clusterId ? { ...c, x, y } : c,
        ),
      }));
    },
    [],
  );

  const handleRenameCluster = useCallback(
    (clusterId: string, name: string): void => {
      commitDiagram((prev) => ({
        ...prev,
        clusters: (prev.clusters ?? []).map((c) =>
          c.id === clusterId ? { ...c, name } : c,
        ),
      }));
    },
    [commitDiagram],
  );

  const handleDeleteCluster = useCallback(
    (clusterId: string): void => {
      commitDiagram((prev) => ({
        ...prev,
        clusters: (prev.clusters ?? []).filter((c) => c.id !== clusterId),
      }));
    },
    [commitDiagram],
  );

  const handleUpdateRequirements = useCallback(
    (patch: Partial<SystemRequirements>): void => {
      commitDiagram((prev) => ({
        ...prev,
        requirements: { ...prev.requirements, ...patch },
      }));
    },
    [commitDiagram],
  );

  const handleLoadPreset = useCallback(
    (preset: ChallengePreset, includeStarterNodes: boolean): void => {
      commitDiagram(() => ({
        version: 1,
        title: preset.title,
        activeChallengeId: preset.id,
        nodes: includeStarterNodes ? preset.starterNodes : [],
        edges: includeStarterNodes ? preset.starterEdges : [],
        notes: [],
        requirements: preset.requirements,
      }));
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      handleClearBulkSelection();
      setConnectSourceId(null);
      setSimState({ kind: 'idle' });
      setBannerError(null);
      setPan({ x: 0, y: 0 });
      setZoom(1);
      setInspectorTab('requirements');
      if (window.innerWidth < 768) {
        setPaletteOpen(false);
      }
    },
    [commitDiagram, handleClearBulkSelection],
  );

  const handleClearCanvas = useCallback((): void => {
    commitDiagram(() => createEmptyDiagram());
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    handleClearBulkSelection();
    setConnectSourceId(null);
    setSimState({ kind: 'idle' });
    setBannerError(null);
    setPan({ x: 0, y: 0 });
    setZoom(1);
  }, [commitDiagram, handleClearBulkSelection]);

  const handleRunSimulation = useCallback((): void => {
    const validating = transitionSimulationState(simState, { type: 'BEGIN_VALIDATION' });
    if (!validating.ok) {
      return;
    }
    setSimState(validating.value);
    const result = runSimulation(diagram);
    if (!result.ok) {
      const failed = transitionSimulationState(validating.value, {
        type: 'SIMULATION_FAILED',
        error: result.error,
      });
      if (failed.ok) {
        setSimState(failed.value);
      }
      setBannerError(result.error);
      return;
    }

    const running = transitionSimulationState(validating.value, {
      type: 'VALIDATION_PASSED',
      nowMs: Date.now(),
    });
    const completed = running.ok
      ? transitionSimulationState(running.value, {
          type: 'SIMULATION_COMPLETED',
          report: result.value,
        })
      : transitionSimulationState(validating.value, {
          type: 'SIMULATION_COMPLETED',
          report: result.value,
        });

    if (completed.ok) {
      setSimState(completed.value);
    }
    setBannerError(null);
    setInspectorTab('report');
    setInspectorOpen(true);
  }, [diagram, simState]);

  const handleExport = useCallback((): void => {
    const json = exportDiagramJson(diagram);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${(diagram.title || 'system-design').toLowerCase().replace(/\s+/g, '-')}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }, [diagram]);

  const handleImportFile = useCallback(
    async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) {
        return;
      }
      try {
        const raw = await file.text();
        const parsed = parseDiagramJson(raw);
        if (!parsed.ok) {
          setBannerError(parsed.error);
          return;
        }
        newFile(parsed.value);
      } catch (cause: unknown) {
        setBannerError({
          code: 'IMPORT_PARSE_ERROR',
          message: 'Failed to read imported file.',
          cause,
        });
      }
    },
    [newFile],
  );

  const selectedNode = diagram.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge = diagram.edges.find((e) => e.id === selectedEdgeId) ?? null;

  const toolButtonClass = (active: boolean): string =>
    `inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
      active
        ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-200'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
    }`;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Toolbar (horizontally scrollable on phones, wrapped on md+) */}
      <header className="z-20 flex shrink-0 items-center gap-2 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 flex-nowrap md:flex-wrap dark:border-slate-800 dark:bg-slate-900">
        <button type="button" className={toolButtonClass(false)} title="Home" aria-label="Home" onClick={()=>{if(flush())open(null)}}><House className="h-4 w-4"/>Home</button>
        <button type="button" className={toolButtonClass(false)} title="New design" aria-label="New design" onClick={()=>newFile(createEmptyDiagram())}><FilePlus2 className="h-4 w-4"/>New</button>
        {!paletteOpen && (
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open components sidebar"
            className={toolButtonClass(false)}
          >
            <PanelLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Palette</span>
          </button>
        )}

        <div className="flex shrink-0 items-center gap-2 pr-2">
          <span
            title="Strata"
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-slate-900 to-teal-900 text-[11px] font-bold tracking-tight text-amber-300 ring-1 ring-emerald-500/40"
          >
            ST
          </span>
          <input
            type="text"
            value={diagram.title}
            placeholder="Untitled design"
            aria-label="Diagram title"
            onChange={(e) => setDiagram((prev) => ({ ...prev, title: e.target.value }))}
            className="w-32 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 hover:border-slate-200 focus:border-indigo-400 focus:bg-white focus:outline-none sm:w-44 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-700 dark:focus:bg-slate-800"
          />
        </div>

        <div className="h-5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" />

        {/* Canvas Tools */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setToolMode('select')}
            aria-label="Select tool"
            className={toolButtonClass(toolMode === 'select')}
          >
            <MousePointer2 className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Select</span>
          </button>
          <button
            type="button"
            onClick={() => setToolMode('connect')}
            aria-label="Connect tool"
            className={toolButtonClass(toolMode === 'connect')}
          >
            <Link2 className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Connect</span>
          </button>
          <button
            type="button"
            onClick={() => setToolMode('pan')}
            aria-label="Pan tool"
            className={toolButtonClass(toolMode === 'pan')}
          >
            <Hand className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Pan</span>
          </button>
          <button
            type="button"
            onClick={() => setToolMode('text')}
            aria-label="Note tool"
            className={toolButtonClass(toolMode === 'text')}
          >
            <StickyNote className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Note</span>
          </button>
        </div>

        <div className="h-5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" />

        {/* Undo / Redo */}
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={past.length === 0}
            aria-label="Undo"
            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            aria-label="Redo"
            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>

        {/* Zoom controls */}
        <div className="hidden shrink-0 items-center gap-0.5 sm:flex">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))}
            aria-label="Zoom out"
            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-center text-xs font-medium text-slate-600 dark:text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2, Number((z + 0.1).toFixed(2))))}
            aria-label="Zoom in"
            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            aria-label="Reset view"
            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <SaveStatusBadge state={saveState} />

          <button
            type="button"
            onClick={() => {
              setStudioTab('schema');
              setStudioOpen(true);
            }}
            aria-label="Open Studio"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            <span className="hidden sm:inline">Studio</span>
          </button>

          <button
            type="button"
            onClick={() => {
              commitDiagram((prev) => ({ ...prev, nodes: autoLayoutDiagram(prev, 'LR') }));
            }}
            aria-label="Auto-layout"
            title="Auto-layout left to right"
            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            aria-label="Open command palette"
            title="Command Palette (⌘K)"
            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Command className="h-4 w-4" />
          </button>

          <button type="button" onClick={() => setLabOpen(true)} className="shrink-0 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200">Learning lab</button>
          <button
            type="button"
            onClick={handleRunSimulation}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500"
          >
            <Play className="h-3.5 w-3.5" />
            Simulate
          </button>

          <button
            type="button"
            onClick={handleExport}
            aria-label="Export JSON"
            title="Export diagram as JSON"
            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Import JSON"
            title="Import diagram JSON"
            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Upload className="h-4 w-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={(e) => {
              void handleImportFile(e);
            }}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleClearCanvas}
            aria-label="Clear whiteboard"
            title="Clear whiteboard"
            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
          >
            <Trash2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={toggle}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {!inspectorOpen && (
            <button
              type="button"
              onClick={() => setInspectorOpen(true)}
              aria-label="Open inspector sidebar"
              className={toolButtonClass(false)}
            >
              <PanelRight className="h-4 w-4" />
              <span className="hidden sm:inline">Inspector</span>
            </button>
          )}
        </div>
      </header>

      {/* Actionable error banner */}
      {bannerError && (
        <div
          role="alert"
          className="flex shrink-0 items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/70 dark:text-rose-200"
        >
          <span>
            <strong>{bannerError.code}:</strong> {bannerError.message}
          </span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setBannerError(null)}
            className="rounded p-0.5 hover:bg-rose-100 dark:hover:bg-rose-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main workspace shell */}
      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        <PaletteSidebar
          isOpen={paletteOpen}
          activeChallengeId={diagram.activeChallengeId}
          onClose={() => setPaletteOpen(false)}
          onAddComponent={handleAddComponent}
          onAddCluster={handleAddCluster}
          onLoadPreset={handleLoadPreset}
        />

        <div className="min-w-0 flex-1">
          <ErrorBoundary viewName="Whiteboard">
            <WhiteboardCanvas
              nodes={diagram.nodes}
              edges={diagram.edges}
              notes={diagram.notes}
              clusters={diagram.clusters ?? []}
              toolMode={toolMode}
              selectedNodeId={selectedNodeId}
              selectedEdgeId={selectedEdgeId}
              selectedNodeIds={selectedNodeIds}
              selectedNoteIds={selectedNoteIds}
              selectedClusterIds={selectedClusterIds}
              connectSourceId={connectSourceId}
              zoom={zoom}
              pan={pan}
              report={report}
              onPanChange={setPan}
              onZoomChange={setZoom}
              onSelectNode={(id) => {
                setSelectedNodeId(id);
                if (id) {
                  handleClearBulkSelection();
                  setInspectorTab('whiteboard');
                }
              }}
              onSelectEdge={(id) => {
                setSelectedEdgeId(id);
                if (id) {
                  handleClearBulkSelection();
                  setInspectorTab('whiteboard');
                }
              }}
              onBulkSelect={({ nodeIds, noteIds, clusterIds }) => {
                setSelectedNodeIds(nodeIds);
                setSelectedNoteIds(noteIds);
                setSelectedClusterIds(clusterIds);
                setSelectedNodeId(nodeIds.length === 1 ? (nodeIds[0] ?? null) : null);
                setSelectedEdgeId(null);
              }}
              onBulkDelete={handleBulkDelete}
              onClearBulkSelection={handleClearBulkSelection}
              onMoveNode={handleMoveNode}
              onRenameNode={handleRenameNode}
              onDeleteNode={handleDeleteNode}
              onDeleteEdge={handleDeleteEdge}
              onStartConnect={setConnectSourceId}
              onCompleteConnect={handleCompleteConnect}
              onCancelConnect={() => setConnectSourceId(null)}
              onAddNoteAt={handleAddNoteAt}
              onUpdateNote={handleUpdateNote}
              onDeleteNote={handleDeleteNote}
              onMoveNote={handleMoveNote}
              onMoveCluster={handleMoveCluster}
              onRenameCluster={handleRenameCluster}
              onDeleteCluster={handleDeleteCluster}
              onLoadPreset={handleLoadPreset}
            />
          </ErrorBoundary>
        </div>

        <InspectorSidebar
          isOpen={inspectorOpen}
          activeTab={inspectorTab}
          selectedNode={selectedNode}
          selectedEdge={selectedEdge}
          requirements={diagram.requirements}
          report={report}
          onTabChange={setInspectorTab}
          onClose={() => setInspectorOpen(false)}
          onUpdateNodeLabel={handleRenameNode}
          onUpdateNodeConfig={handleUpdateNodeConfig}
          onDeleteNode={handleDeleteNode}
          onUpdateEdge={handleUpdateEdge}
          onDeleteEdge={handleDeleteEdge}
          onUpdateRequirements={handleUpdateRequirements}
          onRunSimulation={handleRunSimulation}
        />
      </main>

      {labOpen && <ErrorBoundary viewName="Learning lab">
        <Suspense fallback={<span role="status">Opening learning lab…</span>}>
        <Lab d={diagram} selected={selectedNodeId} close={() => setLabOpen(false)}
          restore={(snapshot: DiagramState): void => {
            commitDiagram(() => snapshot);
            handleClearBulkSelection();
            setSelectedNodeId(null);
            setSelectedEdgeId(null);
            setConnectSourceId(null);
            setSimState({ kind: 'idle' });
            setLabOpen(false);
          }} />
        </Suspense>
      </ErrorBoundary>}
      <StudioDrawer
        isOpen={studioOpen}
        activeTab={studioTab}
        diagram={diagram}
        report={report}
        onTabChange={setStudioTab}
        onClose={() => setStudioOpen(false)}
        onUpdateSchemas={(schemas: readonly TableSchema[]) => {
          commitDiagram((prev) => ({ ...prev, schemas }));
        }}
        onUpdateApiEndpoints={(apiEndpoints) => {
          commitDiagram((prev) => ({ ...prev, apiEndpoints }));
        }}
        onApplyRequirements={handleUpdateRequirements}
        onToggleKillNode={(nodeId: string) => {
          commitDiagram((prev) => {
            const cur = prev.killedNodeIds ?? [];
            const next = cur.includes(nodeId) ? cur.filter((id) => id !== nodeId) : [...cur, nodeId];
            return { ...prev, killedNodeIds: next };
          });
        }}
        onToggleKillCluster={(clusterId: string) => {
          commitDiagram((prev) => {
            const cur = prev.killedClusterIds ?? [];
            const next = cur.includes(clusterId) ? cur.filter((id) => id !== clusterId) : [...cur, clusterId];
            return { ...prev, killedClusterIds: next };
          });
        }}
        onLoadScenario={(scenario: InterviewScenario) => {
          handleUpdateRequirements({
            name: scenario.title,
            targetReadRps: scenario.targetReadRps,
            targetWriteRps: scenario.targetWriteRps,
            totalDataSizeGb: scenario.totalDataSizeGb,
            maxP95LatencyMs: scenario.maxP95LatencyMs,
            minAvailabilityPct: scenario.minAvailabilityPct,
            avgPayloadKb: scenario.avgPayloadKb,
            requireAsyncWrite: scenario.requireAsyncWrite,
            requireCdnForRead: scenario.requireCdnForRead,
          });
          setInspectorTab('requirements');
          setInspectorOpen(true);
        }}
        onRunSimulation={handleRunSimulation}
      />

      <CommandPalette
        isOpen={commandOpen}
        onClose={() => setCommandOpen(false)}
        onAddComponent={handleAddComponent}
        onOpenStudio={(tab: StudioTab) => {
          setStudioTab(tab);
          setStudioOpen(true);
        }}
        onAutoLayout={() => {
          commitDiagram((prev) => ({ ...prev, nodes: autoLayoutDiagram(prev, 'LR') }));
        }}
        onRunSimulation={handleRunSimulation}
        onToggleTheme={toggle}
      />
    </div>
  );
}
export default App;

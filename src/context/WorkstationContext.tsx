import { onAuthStateChanged, User } from 'firebase/auth';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  AgentMacro,
  AgentMacroStepTemplate,
  AgentTaskRun,
  BibTeXEntry,
  ClientRpcCommand,
  DesktopAppId,
  DesktopTelemetrySnapshot,
  LabNotebookPreset,
  OSWindowBounds,
  OSWindowPayload,
  OSWindowState,
  OralExamSession,
  PaperDraft,
  SupportedLanguage,
  SynthesisBrief,
  WindowSnapZone,
  WorkspaceContextSnapshot,
  WorkspaceLayoutPreset,
} from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import {
  auth,
  createOralExamCloud,
  deleteCloudDocument,
  ensureUserProfile,
  fetchUserCloudBundle,
  signInWithGooglePopup,
  signOutFirebase,
  upsertBriefCloud,
  upsertLabPresetCloud,
  upsertPaperCloud,
} from '../lib/firebase.ts';
import { offlineStore, SyncCollectionName } from '../lib/offlineStore.ts';

export interface LabController {
  setParameters: (params: Record<string, unknown>) => Promise<{ summary: string; data?: Record<string, unknown> }>;
}

export interface PythonController {
  writeAndRun: (title: string, code: string) => Promise<{
    ok: boolean;
    stdout: string;
    stderr: string;
    plotTitle?: string;
    plotPointCount?: number;
    variablesCount: number;
  }>;
}

export interface ComposerController {
  updatePaper: (opts: {
    mode: 'create' | 'append_section' | 'set_abstract';
    title?: string;
    authors?: string;
    abstract?: string;
    sectionTitle?: string;
    latexContent?: string;
  }) => Promise<{ summary: string; paperId: string; sectionCount: number }>;
  appendBibtex: (entry: BibTeXEntry, citeInBody?: boolean) => Promise<{ summary: string; bibCount: number }>;
}

export const APP_CATALOG_META: Record<
  DesktopAppId,
  { title: string; defaultBounds: OSWindowBounds }
> = {
  explore: { title: 'Discovery Explorer', defaultBounds: { x: 24, y: 18, w: 920, h: 610 } },
  galaxy: { title: '3D Knowledge Galaxy', defaultBounds: { x: 44, y: 24, w: 940, h: 620 } },
  labs: { title: '3D Science & Math Labs', defaultBounds: { x: 28, y: 20, w: 960, h: 620 } },
  python: { title: 'Python Wasm Sandbox', defaultBounds: { x: 64, y: 36, w: 880, h: 600 } },
  internet: { title: 'Global Internet Atlas', defaultBounds: { x: 48, y: 28, w: 920, h: 610 } },
  study: { title: 'Collaborative Study Rooms', defaultBounds: { x: 56, y: 32, w: 920, h: 610 } },
  composer: { title: 'LaTeX Paper Composer', defaultBounds: { x: 84, y: 30, w: 960, h: 620 } },
  disciplines: { title: 'Divisions & Taxonomy', defaultBounds: { x: 40, y: 24, w: 900, h: 600 } },
  graph: { title: '2D Epistemic Matrix', defaultBounds: { x: 52, y: 32, w: 900, h: 600 } },
  research: { title: 'Scholarly Archives', defaultBounds: { x: 68, y: 36, w: 900, h: 600 } },
  learning: { title: 'Learning Paths & Quizzes', defaultBounds: { x: 52, y: 30, w: 880, h: 590 } },
  compare: { title: 'Concept Comparator', defaultBounds: { x: 60, y: 32, w: 900, h: 600 } },
  ai: { title: 'AI Synthesis Studio', defaultBounds: { x: 44, y: 24, w: 900, h: 610 } },
  timeline: { title: 'Historical Chronicle', defaultBounds: { x: 64, y: 32, w: 900, h: 600 } },
  workspace: { title: 'Personal Workspace', defaultBounds: { x: 72, y: 36, w: 880, h: 600 } },
  community: { title: 'Community Editorial', defaultBounds: { x: 56, y: 28, w: 880, h: 590 } },
  admin: { title: 'Admin Governance', defaultBounds: { x: 60, y: 30, w: 880, h: 590 } },
  article: { title: 'Monograph Reader', defaultBounds: { x: 36, y: 20, w: 860, h: 610 } },
  task_monitor: { title: 'Agent Task Monitor', defaultBounds: { x: 140, y: 48, w: 720, h: 540 } },
};

const STARTER_MACROS: AgentMacro[] = [
  {
    id: 'macro-quantum-paper',
    name: 'Quantum Well Sweep + LaTeX Draft',
    triggerPhrase: 'run quantum well sweep and draft latex',
    description: 'Opens Split Lab + Composer, tunes 1D Quantum Well, runs NumPy eigenstate sweep in Python Wasm, and drafts results with BibTeX citation.',
    recordedSteps: [
      { label: 'Split Python & Paper Composer', toolName: 'arrangeWorkspaceLayout', args: { preset: 'split_lab_paper', leftApp: 'python', rightApp: 'composer' } },
      { label: 'Tune 1D Quantum Well (L=1.8nm)', toolName: 'setLabParameters', args: { domain: 'quantum', qN1: 2, qN2: 4, mixWeight: 0.4, boxWidthNm: 1.8 } },
      {
        label: 'Run NumPy Eigenvalue Sweep',
        toolName: 'writeAndRunPython',
        args: {
          title: '1D Quantum Well Eigen-Sweep (Macro)',
          code: `import numpy as np\nL_nm = 1.8\nn_vals = np.arange(1, 6)\nE1 = 0.37603 / (L_nm ** 2)\nenergies = E1 * (n_vals ** 2)\nx = np.linspace(0, L_nm, 180)\nprob = (2.0 / L_nm) * (np.sin(2 * np.pi * x / L_nm) ** 2)\nfor n, e in zip(n_vals, energies):\n    print(f"n={n}: E={e:.4f} eV")\nplot_data = {"title": "Quantum Probability Density n=2", "xLabel": "x (nm)", "yLabel": "|Psi_2|^2", "x": x, "y": prob}`,
        },
      },
      {
        label: 'Append Findings to LaTeX Paper',
        toolName: 'createOrUpdatePaperDraft',
        args: {
          mode: 'append_section',
          sectionTitle: 'Macro Quantum Eigenstate Verification',
          latexContent: 'Automated Pyodide diagonalization confirms $E_n \\propto n^2 / L^2$ scaling for $L = 1.8\\,\\text{nm}$.\n$$E_2 = 4 E_1 \\approx 0.464\\,\\text{eV}$$',
        },
      },
    ],
    createdAt: 1700000000000,
  },
  {
    id: 'macro-bohr-bio',
    name: 'Bohr Hemoglobin Shift & Python Kinetics',
    triggerPhrase: 'run bohr shift simulation',
    description: 'Opens 3D Biology Hemoglobin tetramer at tissue acidosis (pH 7.12) alongside Python Hill-equation saturation plotting.',
    recordedSteps: [
      { label: 'Arrange Split Lab + Python', toolName: 'arrangeWorkspaceLayout', args: { preset: 'split_lab_paper', leftApp: 'labs', rightApp: 'python' } },
      { label: 'Shift Hemoglobin pH to 7.12', toolName: 'setLabParameters', args: { domain: 'biology', bioSimId: 'hemoglobin_bohr', bloodPh: 7.12, pCo2MmHg: 64 } },
      {
        label: 'Plot Hill Bohr Dissociation',
        toolName: 'writeAndRunPython',
        args: {
          title: 'Bohr Effect Hill Kinetics',
          code: `import numpy as np\npo2 = np.linspace(0, 100, 200)\np50_rest, p50_shift = 26.8, 36.5\ny1 = 100 * (po2**2.8) / (po2**2.8 + p50_rest**2.8)\ny2 = 100 * (po2**2.8) / (po2**2.8 + p50_shift**2.8)\nprint(f"Delta saturation at 40 mmHg: +{(y1[80]-y2[80]):.1f}%")\nplot_data = {"title": "Bohr Shift O2 Dissociation", "xLabel": "pO2 (mmHg)", "yLabel": "pH 7.40", "yLabel2": "pH 7.12", "x": po2, "y": y1, "y2": y2}`,
        },
      },
    ],
    createdAt: 1700000000100,
  },
];

interface WorkstationContextValue {
  // Context Bus
  contextSnapshot: WorkspaceContextSnapshot;
  updateContextSnapshot: (partial: Partial<WorkspaceContextSnapshot>) => void;
  setActiveArticleContext: (article?: WorkspaceContextSnapshot['activeArticle']) => void;
  setActiveLabContext: (lab?: WorkspaceContextSnapshot['activeLab']) => void;
  setActiveStudyRoomContext: (room?: WorkspaceContextSnapshot['activeStudyRoom']) => void;

  // OS Multi-Window Desktop Workspace
  desktopMode: boolean;
  setDesktopMode: (enabled: boolean) => void;
  layoutPreset: WorkspaceLayoutPreset;
  windows: OSWindowState[];
  focusedWindowId: string | null;
  openWindow: (appId: DesktopAppId, payload?: OSWindowPayload, snapZone?: WindowSnapZone) => string;
  focusWindow: (windowId: string) => void;
  closeWindow: (windowId: string) => void;
  minimizeWindow: (windowId: string, minimized?: boolean) => void;
  snapWindow: (windowId: string, snapZone: WindowSnapZone) => void;
  updateWindowBounds: (windowId: string, bounds: Partial<OSWindowBounds>) => void;
  updateWindowPayload: (windowId: string, payload: Partial<OSWindowPayload>) => void;
  applyLayoutPreset: (preset: WorkspaceLayoutPreset, opts?: { leftApp?: DesktopAppId; rightApp?: DesktopAppId }) => void;

  // Live Telemetry & Programmatic Controllers
  registerLabController: (ctrl: LabController | null) => void;
  registerPythonController: (ctrl: PythonController | null) => void;
  registerComposerController: (ctrl: ComposerController | null) => void;
  updateLabTelemetry: (lab?: DesktopTelemetrySnapshot['activeLabParams']) => void;
  updatePythonTelemetry: (py?: DesktopTelemetrySnapshot['pythonWorkspace']) => void;
  updateComposerTelemetry: (comp?: DesktopTelemetrySnapshot['paperComposerState']) => void;
  getDesktopTelemetry: () => DesktopTelemetrySnapshot;

  // Autonomous Task Queue & Spotlight & Macros
  spotlightOpen: boolean;
  setSpotlightOpen: (open: boolean) => void;
  taskMonitorOpen: boolean;
  setTaskMonitorOpen: (open: boolean) => void;
  activeTaskRun: AgentTaskRun | null;
  taskHistory: AgentTaskRun[];
  macros: AgentMacro[];
  startAutonomousGoal: (goal: string, macroSteps?: AgentMacroStepTemplate[]) => Promise<AgentTaskRun | null>;
  pauseTaskRun: () => Promise<void>;
  resumeTaskRun: () => Promise<void>;
  cancelTaskRun: () => Promise<void>;
  confirmTaskStep: (approved: boolean) => Promise<void>;
  saveMacro: (macro: AgentMacro) => Promise<void>;
  saveMacroFromRun: (run: AgentTaskRun, name?: string) => Promise<AgentMacro | null>;
  deleteMacro: (id: string) => Promise<void>;

  // Firebase Auth & Sync State
  firebaseUser: User | null;
  authReady: boolean;
  isOnline: boolean;
  pendingSyncCount: number;
  syncError: string | null;
  clearSyncError: () => void;
  signInGoogle: () => Promise<void>;
  signOutGoogle: () => Promise<void>;
  flushSyncQueue: () => Promise<void>;

  // Persisted Research Entities (Offline + Cloud Synced)
  briefs: SynthesisBrief[];
  papers: PaperDraft[];
  oralExams: OralExamSession[];
  labPresets: LabNotebookPreset[];
  saveBrief: (brief: SynthesisBrief) => Promise<void>;
  deleteBrief: (id: string) => Promise<void>;
  savePaper: (paper: PaperDraft) => Promise<void>;
  deletePaper: (id: string) => Promise<void>;
  saveOralExam: (exam: OralExamSession) => Promise<void>;
  saveLabPreset: (preset: LabNotebookPreset) => Promise<void>;
  deleteLabPreset: (id: string) => Promise<void>;

  // Cross-module actions
  activeComposerPaperId: string | null;
  openPaperInComposer: (paper: PaperDraft) => void;
  insertBriefIntoComposer: (brief: SynthesisBrief) => void;
}

const WorkstationContext = createContext<WorkstationContextValue | null>(null);

function makeInitialWindow(): OSWindowState {
  return {
    windowId: 'win-explore',
    appId: 'explore',
    title: APP_CATALOG_META.explore.title,
    bounds: { ...APP_CATALOG_META.explore.defaultBounds },
    snapZone: 'maximized',
    zIndex: 10,
    minimized: false,
  };
}

export const WorkstationProvider: React.FC<{
  children: React.ReactNode;
  language: SupportedLanguage;
  activeView: string;
  onRequestNavigate?: (view: string) => void;
  onSyncExternalAppState?: (appId: DesktopAppId, payload?: OSWindowPayload) => void;
}> = ({ children, language, activeView, onRequestNavigate, onSyncExternalAppState }) => {
  const [contextSnapshot, setContextSnapshot] = useState<WorkspaceContextSnapshot>({
    activeView,
    language,
  });

  // OS Multi-Window State
  const [desktopMode, setDesktopMode] = useState(true);
  const [layoutPreset, setLayoutPreset] = useState<WorkspaceLayoutPreset>('focus');
  const [windows, setWindows] = useState<OSWindowState[]>([makeInitialWindow()]);
  const [focusedWindowId, setFocusedWindowId] = useState<string | null>('win-explore');
  const zCounterRef = useRef(12);

  // Spotlight & Agent Task Queue State
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [taskMonitorOpen, setTaskMonitorOpen] = useState(false);
  const [activeTaskRun, setActiveTaskRun] = useState<AgentTaskRun | null>(null);
  const [taskHistory, setTaskHistory] = useState<AgentTaskRun[]>([]);
  const [macros, setMacros] = useState<AgentMacro[]>(STARTER_MACROS);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [briefs, setBriefs] = useState<SynthesisBrief[]>([]);
  const [papers, setPapers] = useState<PaperDraft[]>([]);
  const [oralExams, setOralExams] = useState<OralExamSession[]>([]);
  const [labPresets, setLabPresets] = useState<LabNotebookPreset[]>([]);
  const [activeComposerPaperId, setActiveComposerPaperId] = useState<string | null>(null);

  const languageRef = useRef(language);
  languageRef.current = language;
  const userRef = useRef(firebaseUser);
  userRef.current = firebaseUser;
  const onlineRef = useRef(isOnline);
  onlineRef.current = isOnline;
  const windowsRef = useRef(windows);
  windowsRef.current = windows;
  const focusedRef = useRef(focusedWindowId);
  focusedRef.current = focusedWindowId;
  const layoutPresetRef = useRef(layoutPreset);
  layoutPresetRef.current = layoutPreset;
  const contextRef = useRef(contextSnapshot);
  contextRef.current = contextSnapshot;

  // Programmatic Subsystem Refs & Live Telemetry Refs
  const labCtrlRef = useRef<LabController | null>(null);
  const pythonCtrlRef = useRef<PythonController | null>(null);
  const composerCtrlRef = useRef<ComposerController | null>(null);

  const labTelemetryRef = useRef<DesktopTelemetrySnapshot['activeLabParams']>(undefined);
  const pythonTelemetryRef = useRef<DesktopTelemetrySnapshot['pythonWorkspace']>(undefined);
  const composerTelemetryRef = useRef<DesktopTelemetrySnapshot['paperComposerState']>(undefined);
  const selectedTextRef = useRef<string>('');
  const activeRunAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setContextSnapshot((prev) => ({ ...prev, activeView, language }));
  }, [activeView, language]);

  // Live DOM selection capture for screen awareness
  useEffect(() => {
    const onSelection = () => {
      const sel = window.getSelection()?.toString().trim() || '';
      selectedTextRef.current = sel.slice(0, 400);
    };
    document.addEventListener('selectionchange', onSelection);
    return () => document.removeEventListener('selectionchange', onSelection);
  }, []);

  // Keyboard shortcuts: Cmd/Ctrl+K or Cmd/Ctrl+Space opens Spotlight
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === 'k' || e.code === 'Space')) {
        e.preventDefault();
        setSpotlightOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Load offline IndexedDB cache + desktop layout + macros
  const reloadLocalCache = useCallback(async () => {
    const [local, savedMacros] = await Promise.all([offlineStore.listAll(), offlineStore.listMacros()]);
    setBriefs(local.briefs);
    setPapers(local.papers);
    setOralExams(local.oralExams);
    setLabPresets(local.labPresets);
    setPendingSyncCount(local.queueCount);
    if (savedMacros.length > 0) {
      setMacros(savedMacros);
    } else {
      for (const sm of STARTER_MACROS) {
        await offlineStore.putMacro(sm);
      }
      setMacros(STARTER_MACROS);
    }
  }, []);

  useEffect(() => {
    void reloadLocalCache();
    void offlineStore.loadDesktopLayout().then((saved) => {
      if (saved && Array.isArray(saved.windows) && saved.windows.length > 0) {
        setWindows(saved.windows);
        setLayoutPreset(saved.preset);
        setFocusedWindowId(saved.focusedWindowId);
        const maxZ = saved.windows.reduce((acc, w) => Math.max(acc, w.zIndex), 12);
        zCounterRef.current = maxZ + 1;
      }
    });
  }, [reloadLocalCache]);

  // Persist desktop layout cleanly (debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      void offlineStore.saveDesktopLayout({
        id: 'active',
        preset: layoutPreset,
        windows,
        focusedWindowId,
        updatedAt: Date.now(),
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [layoutPreset, windows, focusedWindowId]);

  // Flush queued mutations when online & signed in
  const flushSyncQueue = useCallback(async () => {
    const u = userRef.current;
    if (!u || !u.emailVerified || !onlineRef.current) return;
    try {
      await ensureUserProfile(u, languageRef.current);
      const queue = await offlineStore.getQueue();
      for (const item of queue) {
        if (item.action === 'delete') {
          await deleteCloudDocument(u.uid, item.collection, item.docId);
        } else if (item.payload) {
          if (item.collection === 'briefs') {
            await upsertBriefCloud(u.uid, item.payload as SynthesisBrief);
            await offlineStore.putLocal('briefs', { ...(item.payload as SynthesisBrief), syncStatus: 'synced' });
          } else if (item.collection === 'papers') {
            await upsertPaperCloud(u.uid, item.payload as PaperDraft);
            await offlineStore.putLocal('papers', { ...(item.payload as PaperDraft), syncStatus: 'synced' });
          } else if (item.collection === 'oralExams') {
            await createOralExamCloud(u.uid, item.payload as OralExamSession);
            await offlineStore.putLocal('oralExams', { ...(item.payload as OralExamSession), syncStatus: 'synced' });
          } else if (item.collection === 'labPresets') {
            await upsertLabPresetCloud(u.uid, item.payload as LabNotebookPreset);
            await offlineStore.putLocal('labPresets', { ...(item.payload as LabNotebookPreset), syncStatus: 'synced' });
          }
        }
        await offlineStore.removeQueueItem(item.id);
      }

      const cloud = await fetchUserCloudBundle(u.uid);
      for (const b of cloud.briefs) await offlineStore.putLocal('briefs', b);
      for (const p of cloud.papers) await offlineStore.putLocal('papers', p);
      for (const e of cloud.oralExams) await offlineStore.putLocal('oralExams', e);
      for (const lp of cloud.labPresets) await offlineStore.putLocal('labPresets', lp);

      await reloadLocalCache();
      setSyncError(null);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Cloud synchronization failed.');
    }
  }, [reloadLocalCache]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      onlineRef.current = true;
      void flushSyncQueue();
    };
    const onOffline = () => {
      setIsOnline(false);
      onlineRef.current = false;
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushSyncQueue]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      userRef.current = user;
      setAuthReady(true);
      if (user && user.emailVerified && onlineRef.current) {
        await flushSyncQueue();
      }
    });
    return unsub;
  }, [flushSyncQueue]);

  // --- Window Manager Engine ---
  const focusWindow = useCallback((windowId: string) => {
    const nextZ = ++zCounterRef.current;
    setWindows((prev) =>
      prev.map((w) => (w.windowId === windowId ? { ...w, zIndex: nextZ, minimized: false } : w))
    );
    setFocusedWindowId(windowId);
  }, []);

  const openWindow = useCallback(
    (appId: DesktopAppId, payload?: OSWindowPayload, snapZone?: WindowSnapZone): string => {
      onSyncExternalAppState?.(appId, payload);
      const nextZ = ++zCounterRef.current;
      const existing = windowsRef.current.find((w) => w.appId === appId);
      if (existing) {
        const mergedPayload = payload ? { ...existing.appPayload, ...payload } : existing.appPayload;
        const resolvedSnap = snapZone || existing.snapZone;
        setWindows((prev) =>
          prev.map((w) =>
            w.windowId === existing.windowId
              ? {
                  ...w,
                  zIndex: nextZ,
                  minimized: false,
                  snapZone: resolvedSnap,
                  appPayload: mergedPayload,
                }
              : w
          )
        );
        setFocusedWindowId(existing.windowId);
        return existing.windowId;
      }

      const meta = APP_CATALOG_META[appId] || APP_CATALOG_META.explore;
      const offset = (windowsRef.current.length % 5) * 26;
      const newId = `win-${appId}-${Date.now().toString(36).slice(-4)}`;
      const defaultSnap: WindowSnapZone =
        snapZone || (layoutPresetRef.current === 'focus' ? 'maximized' : 'free');

      const win: OSWindowState = {
        windowId: newId,
        appId,
        title: meta.title,
        bounds: {
          x: meta.defaultBounds.x + offset,
          y: meta.defaultBounds.y + offset,
          w: meta.defaultBounds.w,
          h: meta.defaultBounds.h,
        },
        snapZone: defaultSnap,
        zIndex: nextZ,
        minimized: false,
        appPayload: payload,
      };
      setWindows((prev) => [...prev, win]);
      setFocusedWindowId(newId);
      return newId;
    },
    [onSyncExternalAppState]
  );

  const closeWindow = useCallback((windowId: string) => {
    setWindows((prev) => {
      const filtered = prev.filter((w) => w.windowId !== windowId);
      if (filtered.length === 0) {
        const home = makeInitialWindow();
        setFocusedWindowId(home.windowId);
        return [home];
      }
      if (focusedRef.current === windowId) {
        const top = [...filtered].sort((a, b) => b.zIndex - a.zIndex)[0];
        setFocusedWindowId(top?.windowId || null);
      }
      return filtered;
    });
  }, []);

  const minimizeWindow = useCallback((windowId: string, minimized?: boolean) => {
    setWindows((prev) =>
      prev.map((w) =>
        w.windowId === windowId ? { ...w, minimized: typeof minimized === 'boolean' ? minimized : !w.minimized } : w
      )
    );
  }, []);

  const snapWindow = useCallback((windowId: string, snapZone: WindowSnapZone) => {
    const nextZ = ++zCounterRef.current;
    setWindows((prev) =>
      prev.map((w) => (w.windowId === windowId ? { ...w, snapZone, minimized: false, zIndex: nextZ } : w))
    );
    setFocusedWindowId(windowId);
  }, []);

  const updateWindowBounds = useCallback((windowId: string, bounds: Partial<OSWindowBounds>) => {
    setWindows((prev) =>
      prev.map((w) =>
        w.windowId === windowId
          ? { ...w, snapZone: 'free', bounds: { ...w.bounds, ...bounds } }
          : w
      )
    );
  }, []);

  const updateWindowPayload = useCallback((windowId: string, payload: Partial<OSWindowPayload>) => {
    setWindows((prev) =>
      prev.map((w) =>
        w.windowId === windowId ? { ...w, appPayload: { ...w.appPayload, ...payload } } : w
      )
    );
  }, []);

  const applyLayoutPreset = useCallback(
    (preset: WorkspaceLayoutPreset, opts?: { leftApp?: DesktopAppId; rightApp?: DesktopAppId }) => {
      setLayoutPreset(preset);
      const nextZ = ++zCounterRef.current;

      if (preset === 'focus') {
        const fId = focusedRef.current || windowsRef.current[0]?.windowId;
        if (fId) {
          setWindows((prev) =>
            prev.map((w) => (w.windowId === fId ? { ...w, snapZone: 'maximized', minimized: false, zIndex: nextZ } : w))
          );
        }
        return;
      }

      if (preset === 'split_lab_paper') {
        const leftId: DesktopAppId = opts?.leftApp || 'python';
        const rightId: DesktopAppId = opts?.rightApp || 'composer';
        const winLeft: OSWindowState = {
          windowId: `win-${leftId}`,
          appId: leftId,
          title: APP_CATALOG_META[leftId].title,
          bounds: { x: 12, y: 12, w: 620, h: 620 },
          snapZone: 'left',
          zIndex: nextZ,
          minimized: false,
        };
        const winRight: OSWindowState = {
          windowId: `win-${rightId}`,
          appId: rightId,
          title: APP_CATALOG_META[rightId].title,
          bounds: { x: 640, y: 12, w: 620, h: 620 },
          snapZone: 'right',
          zIndex: nextZ + 1,
          minimized: false,
        };
        zCounterRef.current = nextZ + 2;
        setWindows([winLeft, winRight]);
        setFocusedWindowId(winRight.windowId);
        return;
      }

      if (preset === 'quad_observatory') {
        const defs: Array<{ appId: DesktopAppId; zone: WindowSnapZone }> = [
          { appId: 'labs', zone: 'top-left' },
          { appId: 'python', zone: 'top-right' },
          { appId: 'article', zone: 'bottom-left' },
          { appId: 'composer', zone: 'bottom-right' },
        ];
        const spawned: OSWindowState[] = defs.map((d, idx) => ({
          windowId: `win-${d.appId}`,
          appId: d.appId,
          title: APP_CATALOG_META[d.appId].title,
          bounds: { ...APP_CATALOG_META[d.appId].defaultBounds },
          snapZone: d.zone,
          zIndex: nextZ + idx,
          minimized: false,
        }));
        zCounterRef.current = nextZ + defs.length + 1;
        setWindows(spawned);
        setFocusedWindowId(spawned[0].windowId);
        return;
      }

      // Freeform cascade
      setWindows((prev) =>
        prev.map((w, idx) => ({
          ...w,
          snapZone: 'free',
          minimized: false,
          bounds: {
            x: 24 + idx * 34,
            y: 20 + idx * 28,
            w: 760,
            h: 540,
          },
          zIndex: nextZ + idx,
        }))
      );
    },
    []
  );

  // --- Live Telemetry & Subsystem Registrations ---
  const registerLabController = useCallback((ctrl: LabController | null) => {
    labCtrlRef.current = ctrl;
  }, []);

  const registerPythonController = useCallback((ctrl: PythonController | null) => {
    pythonCtrlRef.current = ctrl;
  }, []);

  const registerComposerController = useCallback((ctrl: ComposerController | null) => {
    composerCtrlRef.current = ctrl;
  }, []);

  const updateLabTelemetry = useCallback((lab?: DesktopTelemetrySnapshot['activeLabParams']) => {
    labTelemetryRef.current = lab;
  }, []);

  const updatePythonTelemetry = useCallback((py?: DesktopTelemetrySnapshot['pythonWorkspace']) => {
    pythonTelemetryRef.current = py;
  }, []);

  const updateComposerTelemetry = useCallback((comp?: DesktopTelemetrySnapshot['paperComposerState']) => {
    composerTelemetryRef.current = comp;
  }, []);

  const getDesktopTelemetry = useCallback((): DesktopTelemetrySnapshot => {
    const art = contextRef.current.activeArticle;
    return {
      timestamp: Date.now(),
      layoutPreset: layoutPresetRef.current,
      focusedWindowId: focusedRef.current,
      openWindows: windowsRef.current.map((w) => ({
        windowId: w.windowId,
        appId: w.appId,
        title: w.title,
        snapZone: w.snapZone,
        minimized: w.minimized,
        isFocused: w.windowId === focusedRef.current,
      })),
      activeMonograph: art
        ? {
            id: art.id,
            title: art.title,
            disciplineName: art.disciplineName,
            selectedText: selectedTextRef.current || undefined,
          }
        : undefined,
      activeLabParams: labTelemetryRef.current,
      pythonWorkspace: pythonTelemetryRef.current,
      paperComposerState: composerTelemetryRef.current,
    };
  }, []);

  // Wait briefly for dynamically spawned OS window controllers to mount
  const waitForController = async <T,>(ref: React.MutableRefObject<T | null>, timeoutMs = 3000): Promise<T | null> => {
    const start = Date.now();
    while (!ref.current && Date.now() - start < timeoutMs) {
      await new Promise((r) => setTimeout(r, 60));
    }
    return ref.current;
  };

  // Execute Server->Client RPC commands cleanly
  const handleClientRpc = useCallback(
    async (cmd: ClientRpcCommand) => {
      let ok = true;
      let outputSummary = 'Completed';
      let errorMsg: string | undefined;
      let extraData: Record<string, unknown> = {};

      try {
        switch (cmd.toolName) {
          case 'arrangeWorkspaceLayout': {
            const preset = (String(cmd.args.preset || 'split_lab_paper') as WorkspaceLayoutPreset);
            const leftApp = cmd.args.leftApp as DesktopAppId | undefined;
            const rightApp = cmd.args.rightApp as DesktopAppId | undefined;
            setDesktopMode(true);
            applyLayoutPreset(preset, { leftApp, rightApp });
            outputSummary = `Arranged workspace into "${preset}" layout.`;
            break;
          }
          case 'openDesktopWindow': {
            const appId = (String(cmd.args.appId || 'explore') as DesktopAppId);
            const snap = cmd.args.snapZone as WindowSnapZone | undefined;
            const payload: OSWindowPayload = {
              articleId: typeof cmd.args.articleId === 'string' ? cmd.args.articleId : undefined,
              labTab: cmd.args.labTab as OSWindowPayload['labTab'],
              query: typeof cmd.args.query === 'string' ? cmd.args.query : undefined,
              provider: typeof cmd.args.provider === 'string' ? cmd.args.provider : undefined,
            };
            setDesktopMode(true);
            openWindow(appId, payload, snap);
            outputSummary = `Focused desktop window "${APP_CATALOG_META[appId]?.title || appId}".`;
            break;
          }
          case 'setLabParameters': {
            setDesktopMode(true);
            const domain = String(cmd.args.domain || 'quantum') as NonNullable<OSWindowPayload['labTab']>;
            openWindow('labs', { labTab: domain });
            const ctrl = await waitForController(labCtrlRef, 3000);
            if (!ctrl) {
              throw new Error('3D Science Labs window failed to mount controller in time.');
            }
            const res = await ctrl.setParameters(cmd.args);
            outputSummary = res.summary;
            if (res.data) extraData = res.data;
            break;
          }
          case 'writeAndRunPython': {
            setDesktopMode(true);
            openWindow('python');
            const ctrl = await waitForController(pythonCtrlRef, 3000);
            if (!ctrl) {
              throw new Error('Python Wasm Sandbox window failed to mount controller in time.');
            }
            const pyTitle = String(cmd.args.title || 'Agent Computation');
            const pyCode = String(cmd.args.code || 'print("Ready")');
            const runOut = await ctrl.writeAndRun(pyTitle, pyCode);
            ok = runOut.ok;
            outputSummary = runOut.ok
              ? `Python executed (${runOut.variablesCount} vars${
                  runOut.plotPointCount ? `, plot "${runOut.plotTitle}" (${runOut.plotPointCount} pts)` : ''
                }). Stdout: ${runOut.stdout.trim() || '(no stdout)'}`
              : `Python error: ${runOut.stderr}`;
            if (!runOut.ok) errorMsg = runOut.stderr;
            break;
          }
          case 'createOrUpdatePaperDraft': {
            setDesktopMode(true);
            openWindow('composer');
            const ctrl = await waitForController(composerCtrlRef, 3000);
            if (!ctrl) {
              throw new Error('LaTeX Paper Composer failed to mount controller in time.');
            }
            const mode = (String(cmd.args.mode || 'append_section') as 'create' | 'append_section' | 'set_abstract');
            const compOut = await ctrl.updatePaper({
              mode,
              title: typeof cmd.args.title === 'string' ? cmd.args.title : undefined,
              authors: typeof cmd.args.authors === 'string' ? cmd.args.authors : undefined,
              abstract: typeof cmd.args.abstract === 'string' ? cmd.args.abstract : undefined,
              sectionTitle: typeof cmd.args.sectionTitle === 'string' ? cmd.args.sectionTitle : undefined,
              latexContent: typeof cmd.args.latexContent === 'string' ? cmd.args.latexContent : undefined,
            });
            outputSummary = compOut.summary;
            break;
          }
          case 'appendBibtexReference': {
            setDesktopMode(true);
            openWindow('composer');
            const ctrl = await waitForController(composerCtrlRef, 3000);
            if (!ctrl) {
              throw new Error('LaTeX Paper Composer failed to mount controller in time.');
            }
            const bibOut = await ctrl.appendBibtex(
              {
                key: String(cmd.args.key || `ref${Date.now()}`),
                entryType: ((cmd.args.entryType as BibTeXEntry['entryType']) || 'article'),
                title: String(cmd.args.title || 'Untitled Reference'),
                author: String(cmd.args.author || 'Scholar'),
                year: String(cmd.args.year || new Date().getFullYear()),
                journal: typeof cmd.args.journal === 'string' ? cmd.args.journal : undefined,
                doi: typeof cmd.args.doi === 'string' ? cmd.args.doi : undefined,
                url: typeof cmd.args.url === 'string' ? cmd.args.url : undefined,
              },
              Boolean(cmd.args.citeInBody)
            );
            outputSummary = bibOut.summary;
            break;
          }
          default:
            ok = false;
            outputSummary = `Unsupported client RPC tool: ${cmd.toolName}`;
        }
      } catch (err) {
        ok = false;
        errorMsg = err instanceof Error ? err.message : String(err);
        outputSummary = errorMsg;
      }

      // Send receipt + updated telemetry immediately back to the suspended server orchestrator
      const telemetry = getDesktopTelemetry();
      await api
        .submitAgentRpcReceipt(cmd.runId, {
          rpcId: cmd.rpcId,
          runId: cmd.runId,
          stepId: cmd.stepId,
          ok,
          outputSummary,
          error: errorMsg,
          data: { ...extraData, telemetry },
        })
        .catch(() => {});
    },
    [applyLayoutPreset, getDesktopTelemetry, openWindow]
  );

  // Start an Autonomous Plan-and-Execute Task Run
  const startAutonomousGoal = useCallback(
    async (goal: string, macroSteps?: AgentMacroStepTemplate[]): Promise<AgentTaskRun | null> => {
      const clean = goal.trim();
      if (!clean) return null;

      // Cancel any running task smoothly if interrupted by new goal
      if (activeRunAbortRef.current) {
        activeRunAbortRef.current.abort();
        activeRunAbortRef.current = null;
      }

      const controller = new AbortController();
      activeRunAbortRef.current = controller;
      setTaskMonitorOpen(true);

      let latestRun: AgentTaskRun | null = null;
      try {
        await api.startAgentRunStream(
          {
            goal: clean,
            language: languageRef.current,
            telemetry: getDesktopTelemetry(),
            macroSteps,
          },
          {
            onInit: (run) => {
              latestRun = run;
              setActiveTaskRun(run);
            },
            onUpdate: (run) => {
              latestRun = run;
              setActiveTaskRun({ ...run, steps: [...run.steps] });
            },
            onRpc: (cmd) => {
              void handleClientRpc(cmd);
            },
            onComplete: (run) => {
              latestRun = run;
              setActiveTaskRun({ ...run, steps: [...run.steps] });
              setTaskHistory((prev) => [run, ...prev.filter((r) => r.runId !== run.runId)].slice(0, 12));
            },
            onError: (errMsg, run) => {
              if (run) {
                latestRun = { ...run, status: 'failed', finalSummary: errMsg };
                setActiveTaskRun(latestRun);
              }
            },
          },
          controller.signal
        );
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setActiveTaskRun((prev) =>
            prev
              ? {
                  ...prev,
                  status: 'failed',
                  finalSummary: err instanceof Error ? err.message : 'Agent run aborted.',
                }
              : null
          );
        }
      } finally {
        if (activeRunAbortRef.current === controller) {
          activeRunAbortRef.current = null;
        }
      }
      return latestRun;
    },
    [getDesktopTelemetry, handleClientRpc]
  );

  const pauseTaskRun = useCallback(async () => {
    if (!activeTaskRun) return;
    await api.controlAgentRun(activeTaskRun.runId, 'pause').catch(() => {});
  }, [activeTaskRun]);

  const resumeTaskRun = useCallback(async () => {
    if (!activeTaskRun) return;
    await api.controlAgentRun(activeTaskRun.runId, 'resume').catch(() => {});
  }, [activeTaskRun]);

  const cancelTaskRun = useCallback(async () => {
    if (activeTaskRun) {
      await api.controlAgentRun(activeTaskRun.runId, 'cancel').catch(() => {});
    }
    activeRunAbortRef.current?.abort();
    activeRunAbortRef.current = null;
    setActiveTaskRun((prev) => (prev ? { ...prev, status: 'cancelled' } : null));
  }, [activeTaskRun]);

  const confirmTaskStep = useCallback(
    async (approved: boolean) => {
      if (!activeTaskRun) return;
      await api.controlAgentRun(activeTaskRun.runId, approved ? 'approve' : 'skip').catch(() => {});
    },
    [activeTaskRun]
  );

  const saveMacro = useCallback(async (macro: AgentMacro) => {
    await offlineStore.putMacro(macro);
    setMacros(await offlineStore.listMacros());
  }, []);

  const saveMacroFromRun = useCallback(
    async (run: AgentTaskRun, name?: string): Promise<AgentMacro | null> => {
      const doneSteps = run.steps.filter((s) => s.status === 'done');
      if (doneSteps.length === 0) return null;
      const macro: AgentMacro = {
        id: `macro-${Date.now()}`,
        name: name?.trim() || run.goal.slice(0, 46),
        triggerPhrase: run.goal.toLowerCase().slice(0, 64),
        description: `Automated ${doneSteps.length}-step workflow captured from Command OS Task Queue.`,
        recordedSteps: doneSteps.map((s) => ({
          label: s.label,
          toolName: s.toolName,
          args: s.args,
        })),
        createdAt: Date.now(),
      };
      await saveMacro(macro);
      return macro;
    },
    [saveMacro]
  );

  const deleteMacro = useCallback(async (id: string) => {
    await offlineStore.deleteMacro(id);
    setMacros(await offlineStore.listMacros());
  }, []);

  const updateContextSnapshot = useCallback((partial: Partial<WorkspaceContextSnapshot>) => {
    setContextSnapshot((prev) => ({ ...prev, ...partial }));
  }, []);

  const setActiveArticleContext = useCallback((article?: WorkspaceContextSnapshot['activeArticle']) => {
    setContextSnapshot((prev) => ({ ...prev, activeArticle: article }));
  }, []);

  const setActiveLabContext = useCallback((lab?: WorkspaceContextSnapshot['activeLab']) => {
    setContextSnapshot((prev) => ({ ...prev, activeLab: lab }));
  }, []);

  const setActiveStudyRoomContext = useCallback((room?: WorkspaceContextSnapshot['activeStudyRoom']) => {
    setContextSnapshot((prev) => ({ ...prev, activeStudyRoom: room }));
  }, []);

  const signInGoogle = async () => {
    setSyncError(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Google Sign-In cancelled or blocked.');
    }
  };

  const signOutGoogle = async () => {
    await signOutFirebase();
  };

  const persistEntity = async <T extends { id: string; updatedAt: number; syncStatus?: 'synced' | 'queued' | 'local' }>(
    col: SyncCollectionName,
    item: T,
    cloudWriter: (uid: string, val: T) => Promise<void>
  ) => {
    const u = userRef.current;
    const canSyncNow = Boolean(u && u.emailVerified && onlineRef.current);
    const localRecord: T = { ...item, syncStatus: canSyncNow ? 'synced' : u ? 'queued' : 'local' };
    await offlineStore.putLocal(col, localRecord as never);

    if (canSyncNow && u) {
      try {
        await ensureUserProfile(u, languageRef.current);
        await cloudWriter(u.uid, localRecord);
        setSyncError(null);
      } catch (err) {
        const queuedItem = { ...item, syncStatus: 'queued' as const };
        await offlineStore.putLocal(col, queuedItem as never);
        await offlineStore.enqueueMutation({
          collection: col,
          action: 'upsert',
          docId: item.id,
          payload: queuedItem as never,
        });
        setSyncError(err instanceof Error ? err.message : 'Queued locally due to sync error.');
      }
    } else if (u) {
      await offlineStore.enqueueMutation({
        collection: col,
        action: 'upsert',
        docId: item.id,
        payload: localRecord as never,
      });
    }
    await reloadLocalCache();
  };

  const removeEntity = async (col: SyncCollectionName, id: string) => {
    await offlineStore.deleteLocal(col, id);
    const u = userRef.current;
    if (u && u.emailVerified && onlineRef.current) {
      try {
        await deleteCloudDocument(u.uid, col, id);
      } catch {
        await offlineStore.enqueueMutation({ collection: col, action: 'delete', docId: id });
      }
    } else if (u) {
      await offlineStore.enqueueMutation({ collection: col, action: 'delete', docId: id });
    }
    await reloadLocalCache();
  };

  const saveBrief = (brief: SynthesisBrief) => persistEntity('briefs', brief, upsertBriefCloud);
  const deleteBrief = (id: string) => removeEntity('briefs', id);
  const savePaper = (paper: PaperDraft) => persistEntity('papers', paper, upsertPaperCloud);
  const deletePaper = (id: string) => removeEntity('papers', id);
  const saveOralExam = (exam: OralExamSession) => persistEntity('oralExams', exam, createOralExamCloud);
  const saveLabPreset = (preset: LabNotebookPreset) => persistEntity('labPresets', preset, upsertLabPresetCloud);
  const deleteLabPreset = (id: string) => removeEntity('labPresets', id);

  const openPaperInComposer = (paper: PaperDraft) => {
    setActiveComposerPaperId(paper.id);
    if (desktopMode) {
      openWindow('composer', { paperId: paper.id });
    } else {
      onRequestNavigate?.('study:composer');
    }
  };

  const insertBriefIntoComposer = async (brief: SynthesisBrief) => {
    const newId = `paper-${Date.now()}`;
    const bibEntries = brief.citations.map((c, idx) => ({
      key: `ref${idx + 1}`,
      entryType: (c.sourceType === 'paper' ? 'article' : 'misc') as 'article' | 'misc',
      title: c.title,
      author: c.venue || 'Universal Knowledge Archive',
      year: String(new Date().getFullYear()),
      journal: c.venue || 'Open Research Feed',
      doi: c.doi,
      url: c.url,
    }));
    const citeList = bibEntries.map((b) => `\\cite{${b.key}}`).join(', ');
    const draft: PaperDraft = {
      id: newId,
      title: brief.title,
      authors: firebaseUser?.displayName || 'Universal Knowledge Scholar',
      abstract: `Multi-source research synthesis generated for "${brief.query}". Epistemic verdict: ${brief.epistemicVerdict}.`,
      latexBody: `\\section{Introduction}\n${brief.summaryMarkdown}\n\n\\section{Epistemic Assessment}\nGrounded verification across ${brief.citations.length} retrieved sources (${citeList || 'repository corpus'}).\n`,
      bibtexEntries: bibEntries,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await savePaper(draft);
    setActiveComposerPaperId(newId);
    if (desktopMode) {
      openWindow('composer', { paperId: newId });
    } else {
      onRequestNavigate?.('study:composer');
    }
  };

  return (
    <WorkstationContext.Provider
      value={{
        contextSnapshot,
        updateContextSnapshot,
        setActiveArticleContext,
        setActiveLabContext,
        setActiveStudyRoomContext,
        desktopMode,
        setDesktopMode,
        layoutPreset,
        windows,
        focusedWindowId,
        openWindow,
        focusWindow,
        closeWindow,
        minimizeWindow,
        snapWindow,
        updateWindowBounds,
        updateWindowPayload,
        applyLayoutPreset,
        registerLabController,
        registerPythonController,
        registerComposerController,
        updateLabTelemetry,
        updatePythonTelemetry,
        updateComposerTelemetry,
        getDesktopTelemetry,
        spotlightOpen,
        setSpotlightOpen,
        taskMonitorOpen,
        setTaskMonitorOpen,
        activeTaskRun,
        taskHistory,
        macros,
        startAutonomousGoal,
        pauseTaskRun,
        resumeTaskRun,
        cancelTaskRun,
        confirmTaskStep,
        saveMacro,
        saveMacroFromRun,
        deleteMacro,
        firebaseUser,
        authReady,
        isOnline,
        pendingSyncCount,
        syncError,
        clearSyncError: () => setSyncError(null),
        signInGoogle,
        signOutGoogle,
        flushSyncQueue,
        briefs,
        papers,
        oralExams,
        labPresets,
        saveBrief,
        deleteBrief,
        savePaper,
        deletePaper,
        saveOralExam,
        saveLabPreset,
        deleteLabPreset,
        activeComposerPaperId,
        openPaperInComposer,
        insertBriefIntoComposer,
      }}
    >
      {children}
    </WorkstationContext.Provider>
  );
};

export function useWorkstation(): WorkstationContextValue {
  const ctx = useContext(WorkstationContext);
  if (!ctx) {
    throw new Error('useWorkstation must be used within WorkstationProvider');
  }
  return ctx;
}

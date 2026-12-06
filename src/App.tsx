import {
  Activity,
  ChevronDown,
  ChevronUp,
  Command,
  Globe,
  LayoutGrid,
  Mic,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { getLanguageOption, WORLD_LANGUAGES } from '../shared/languages.ts';
import {
  DesktopAppId,
  KnowledgeArticle,
  OSWindowPayload,
  SupportedLanguage,
  UserSession,
} from '../shared/types.ts';
import { AiAssistantView } from './components/AiAssistantView.tsx';
import { ArticleReader } from './components/ArticleReader.tsx';
import { CollaborativeStudyView, StudySubTab } from './components/CollaborativeStudyView.tsx';
import { CommunityAndAdminView } from './components/CommunityAndAdminView.tsx';
import { CompareConceptsView } from './components/CompareConceptsView.tsx';
import { ComputationalLabView, LabTab } from './components/ComputationalLabView.tsx';
import { DesktopWorkspace } from './components/DesktopWorkspace.tsx';
import { DisciplineExplorer } from './components/DisciplineExplorer.tsx';
import { DiscoveryHome } from './components/DiscoveryHome.tsx';
import { InternetAtlasView } from './components/InternetAtlasView.tsx';
import { KnowledgeGalaxy3DView } from './components/KnowledgeGalaxy3DView.tsx';
import { KnowledgeGraphView } from './components/KnowledgeGraphView.tsx';
import { KnowledgeTimelineView } from './components/KnowledgeTimelineView.tsx';
import { LearningCenterView } from './components/LearningCenterView.tsx';
import { LiveVoiceAgent } from './components/LiveVoiceAgent.tsx';
import { PwaAndSyncControls } from './components/PwaControls.tsx';
import { ResearchLibraryView } from './components/ResearchLibraryView.tsx';
import { SpotlightCommandModal } from './components/SpotlightCommandModal.tsx';
import { WorkspaceView } from './components/WorkspaceView.tsx';
import { useWorkstation, WorkstationProvider } from './context/WorkstationContext.tsx';
import { AgentCommandAction, api, BootstrapPayload, getAuthToken, setAuthToken } from './lib/api.ts';

type ViewId =
  | 'explore'
  | 'galaxy'
  | 'labs'
  | 'internet'
  | 'study'
  | 'disciplines'
  | 'graph'
  | 'research'
  | 'learning'
  | 'compare'
  | 'ai'
  | 'timeline'
  | 'workspace'
  | 'community'
  | 'admin'
  | 'article';

interface SharedShellState {
  view: ViewId;
  setView: React.Dispatch<React.SetStateAction<ViewId>>;
  previousView: ViewId;
  setPreviousView: React.Dispatch<React.SetStateAction<ViewId>>;
  language: SupportedLanguage;
  setLanguage: React.Dispatch<React.SetStateAction<SupportedLanguage>>;
  selectedDisciplineId?: string;
  setSelectedDisciplineId: React.Dispatch<React.SetStateAction<string | undefined>>;
  activeArticleId: string;
  setActiveArticleId: React.Dispatch<React.SetStateAction<string>>;
  synthesizedArticle?: KnowledgeArticle;
  setSynthesizedArticle: React.Dispatch<React.SetStateAction<KnowledgeArticle | undefined>>;
  activeStudyRoomId: string;
  setActiveStudyRoomId: React.Dispatch<React.SetStateAction<string>>;
  studySubTab: StudySubTab;
  setStudySubTab: React.Dispatch<React.SetStateAction<StudySubTab>>;
  studySyncNonce: number;
  setStudySyncNonce: React.Dispatch<React.SetStateAction<number>>;
  labInitialTab?: LabTab;
  setLabInitialTab: React.Dispatch<React.SetStateAction<LabTab | undefined>>;
  labInitialExpr?: string;
  setLabInitialExpr: React.Dispatch<React.SetStateAction<string | undefined>>;
  compareLeftId?: string;
  setCompareLeftId: React.Dispatch<React.SetStateAction<string | undefined>>;
  compareRightId?: string;
  setCompareRightId: React.Dispatch<React.SetStateAction<string | undefined>>;
  graphFromId?: string;
  setGraphFromId: React.Dispatch<React.SetStateAction<string | undefined>>;
  graphToId?: string;
  setGraphToId: React.Dispatch<React.SetStateAction<string | undefined>>;
  researchQuery?: string;
  setResearchQuery: React.Dispatch<React.SetStateAction<string | undefined>>;
  researchProvider?: string;
  setResearchProvider: React.Dispatch<React.SetStateAction<string | undefined>>;
  atlasQuery?: string;
  setAtlasQuery: React.Dispatch<React.SetStateAction<string | undefined>>;
  aiInitialPrompt?: string;
  setAiInitialPrompt: React.Dispatch<React.SetStateAction<string | undefined>>;
  aiDocumentId?: string;
  setAiDocumentId: React.Dispatch<React.SetStateAction<string | undefined>>;
  aiRequestNonce: number;
  setAiRequestNonce: React.Dispatch<React.SetStateAction<number>>;
  workspaceRefreshKey: number;
  setWorkspaceRefreshKey: React.Dispatch<React.SetStateAction<number>>;
  speechCommand: { nonce: number; action: 'read_article' | 'stop_speaking' } | null;
  setSpeechCommand: React.Dispatch<React.SetStateAction<{ nonce: number; action: 'read_article' | 'stop_speaking' } | null>>;
}

function WorkstationShell({ state }: { state: SharedShellState }) {
  const {
    view,
    setView,
    previousView,
    setPreviousView,
    language,
    setLanguage,
    selectedDisciplineId,
    setSelectedDisciplineId,
    activeArticleId,
    setActiveArticleId,
    synthesizedArticle,
    setSynthesizedArticle,
    activeStudyRoomId,
    setActiveStudyRoomId,
    studySubTab,
    setStudySubTab,
    studySyncNonce,
    setStudySyncNonce,
    labInitialTab,
    setLabInitialTab,
    labInitialExpr,
    setLabInitialExpr,
    compareLeftId,
    setCompareLeftId,
    compareRightId,
    setCompareRightId,
    graphFromId,
    setGraphFromId,
    graphToId,
    setGraphToId,
    researchQuery,
    setResearchQuery,
    researchProvider,
    setResearchProvider,
    atlasQuery,
    setAtlasQuery,
    aiInitialPrompt,
    setAiInitialPrompt,
    aiDocumentId,
    setAiDocumentId,
    aiRequestNonce,
    setAiRequestNonce,
    workspaceRefreshKey,
    setWorkspaceRefreshKey,
    speechCommand,
    setSpeechCommand,
  } = state;

  const {
    desktopMode,
    setDesktopMode,
    openWindow,
    spotlightOpen,
    setSpotlightOpen,
    taskMonitorOpen,
    setTaskMonitorOpen,
    activeTaskRun,
    startAutonomousGoal,
  } = useWorkstation();

  const [bootstrap, setBootstrap] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [darkMode, setDarkMode] = useState(true);
  const [user, setUser] = useState<UserSession | null>(null);
  const [adminClaimed, setAdminClaimed] = useState(false);

  // Classic Console Chrome Controls
  const [leftRailOpen, setLeftRailOpen] = useState(true);
  const [bottomTrayOpen, setBottomTrayOpen] = useState(false);
  const [expandedRailDiv, setExpandedRailDiv] = useState<string | null>(null);
  const [trayNoteTitle, setTrayNoteTitle] = useState('');
  const [trayNoteBody, setTrayNoteBody] = useState('');
  const [traySaving, setTraySaving] = useState(false);

  // Persistent Top Spotlight Input Bar
  const [spotlightBarInput, setSpotlightBarInput] = useState('');

  const [synthesizingTopic, setSynthesizingTopic] = useState<string | null>(null);
  const [synthesisError, setSynthesisError] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [oralExamTopic, setOralExamTopic] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setBootstrap(data);
      setAdminClaimed(data.adminClaimed);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load Universal Knowledge repository.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshBootstrap();
    api
      .authStatus()
      .then((st) => {
        setAdminClaimed(st.adminClaimed);
        if (st.user) {
          setUser(st.user);
        } else if (getAuthToken()) {
          setAuthToken(null);
        }
      })
      .catch(() => {});
  }, [refreshBootstrap]);

  useEffect(() => {
    api.getWorkspace().then((ws) => setBookmarks(ws.bookmarks)).catch(() => {});
  }, [user, workspaceRefreshKey]);

  const navigate = (nextView: string, disciplineFilter?: string) => {
    setSynthesisError(null);
    if (nextView === 'study:composer') {
      setStudySubTab('composer');
      setPreviousView('study');
      setView('study');
      if (desktopMode) {
        openWindow('composer');
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    if (nextView === 'study:archive') {
      setStudySubTab('archive');
      setPreviousView('study');
      setView('study');
      if (desktopMode) {
        openWindow('study');
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    if (nextView.startsWith('labs:')) {
      const subLab = nextView.split(':')[1] as LabTab;
      setLabInitialTab(subLab);
      setPreviousView('labs');
      setView('labs');
      if (desktopMode) {
        if (subLab === 'python') openWindow('python');
        else openWindow('labs', { labTab: subLab });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    if (nextView === 'study') {
      setStudySubTab('rooms');
    }
    if (nextView === 'disciplines' && disciplineFilter) {
      setSelectedDisciplineId(disciplineFilter);
    }
    if (nextView !== 'article') {
      setPreviousView(nextView as ViewId);
    }
    if (nextView !== 'ai') {
      setAiInitialPrompt(undefined);
      setAiDocumentId(undefined);
    }
    setView(nextView as ViewId);
    if (desktopMode) {
      openWindow(nextView as DesktopAppId, disciplineFilter ? { disciplineFilter } : undefined);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const launchOralExam = (topic: string) => {
    setOralExamTopic(topic);
    setVoiceOpen(true);
  };

  const openArticle = (articleId: string) => {
    setSynthesisError(null);
    setPreviousView(view === 'article' ? previousView : view);
    setAiInitialPrompt(undefined);
    setAiDocumentId(undefined);
    setSynthesizedArticle(undefined);
    setActiveArticleId(articleId);
    setView('article');
    if (desktopMode) {
      openWindow('article', { articleId });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openTopic = async (
    topic: string,
    disciplineName: string,
    subdisciplineName: string,
    disciplineId: string
  ) => {
    setSynthesizingTopic(topic);
    setSynthesisError(null);
    try {
      const res = await api.synthesizeTopic({
        topic,
        disciplineName,
        subdisciplineName,
        disciplineId,
        saveToRepository: true,
      });
      setPreviousView(view === 'article' ? previousView : view);
      setSynthesizedArticle(res.article);
      setActiveArticleId(res.article.id);
      setView('article');
      if (res.synthesized) {
        void refreshBootstrap();
      }
      if (desktopMode) {
        openWindow('article', { articleId: res.article.id });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      setSynthesisError(
        err instanceof Error ? err.message : `Could not synthesize "${topic}". Please check connectivity.`
      );
    } finally {
      setSynthesizingTopic(null);
    }
  };

  const toggleBookmark = async (articleId: string) => {
    try {
      const res = await api.toggleBookmark(articleId);
      setBookmarks(res.bookmarks);
    } catch (err) {
      setSynthesisError(err instanceof Error ? err.message : 'Unable to update bookmark.');
    }
  };

  const askAiWithPrompt = (question: string) => {
    setAiInitialPrompt(question);
    setAiDocumentId(undefined);
    setAiRequestNonce((n) => n + 1);
    setView('ai');
    if (desktopMode) {
      openWindow('ai', { aiPrompt: question });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const chatWithDocument = (docId: string, title: string) => {
    const prompt = `Summarize the key claims, methodology, and open questions in "${title}".`;
    setAiDocumentId(docId);
    setAiInitialPrompt(prompt);
    setAiRequestNonce((n) => n + 1);
    setView('ai');
    if (desktopMode) {
      openWindow('ai', { aiDocumentId: docId, aiPrompt: prompt });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleTrayQuickNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trayNoteBody.trim()) return;
    setTraySaving(true);
    try {
      await api.addStudyNote(activeStudyRoomId, {
        title: trayNoteTitle.trim() || 'Workstation Scratchpad Note',
        content: trayNoteBody.trim(),
        linkedArticleId: view === 'article' ? activeArticleId : undefined,
      });
      setTrayNoteTitle('');
      setTrayNoteBody('');
      setStudySyncNonce((n) => n + 1);
    } finally {
      setTraySaving(false);
    }
  };

  const executeAgentActions = (actions: AgentCommandAction[]) => {
    for (const act of actions) {
      switch (act.type) {
        case 'navigate':
          navigate(act.view, act.disciplineFilter);
          break;
        case 'open_article':
          openArticle(act.articleId);
          break;
        case 'synthesize_topic':
          void openTopic(act.topic, act.disciplineName, act.subdisciplineName, act.disciplineId);
          break;
        case 'compare_concepts':
          setCompareLeftId(act.conceptAId);
          setCompareRightId(act.conceptBId);
          void refreshBootstrap();
          if (desktopMode) {
            openWindow('compare', { compareLeftId: act.conceptAId, compareRightId: act.conceptBId });
          } else {
            navigate('compare');
          }
          break;
        case 'open_lab':
          setLabInitialTab(act.tab);
          if (act.expression) setLabInitialExpr(act.expression);
          if (desktopMode) {
            if (act.tab === 'python') openWindow('python');
            else openWindow('labs', { labTab: act.tab, labExpression: act.expression });
          } else {
            navigate('labs');
          }
          break;
        case 'search_research':
          setResearchQuery(act.query);
          setResearchProvider(act.provider || 'all');
          if (desktopMode) {
            openWindow('research', { query: act.query, provider: act.provider || 'all' });
          } else {
            navigate('research');
          }
          break;
        case 'search_internet_atlas':
          setAtlasQuery(act.query);
          if (desktopMode) {
            openWindow('internet', { query: act.query });
          } else {
            navigate('internet');
          }
          break;
        case 'find_graph_path':
          setGraphFromId(act.fromId);
          setGraphToId(act.toId);
          if (desktopMode) {
            openWindow('galaxy', { graphFromId: act.fromId, graphToId: act.toId });
          } else {
            navigate('galaxy');
          }
          break;
        case 'change_language':
          setLanguage(act.languageCode as SupportedLanguage);
          break;
        case 'set_theme':
          setDarkMode(act.theme === 'dark');
          break;
        case 'bookmark_article':
          setWorkspaceRefreshKey((k) => k + 1);
          break;
        case 'control_audio':
          setSpeechCommand({ nonce: Date.now(), action: act.action });
          break;
        case 'create_note':
          setWorkspaceRefreshKey((k) => k + 1);
          break;
        case 'study_note':
        case 'study_flashcard':
          setActiveStudyRoomId(act.roomId);
          setStudySyncNonce((n) => n + 1);
          break;
      }
    }
  };

  const handleSpotlightBarSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const goal = spotlightBarInput.trim();
    if (!goal) {
      setSpotlightOpen(true);
      return;
    }
    setSpotlightBarInput('');
    setDesktopMode(true);
    void startAutonomousGoal(goal);
  };

  const isRunningTask =
    activeTaskRun &&
    (activeTaskRun.status === 'running' ||
      activeTaskRun.status === 'paused' ||
      activeTaskRun.status === 'awaiting_confirm');

  return (
    <div
      className={`${
        desktopMode && !loading && !loadError && bootstrap ? 'h-screen overflow-hidden' : 'min-h-screen'
      } flex flex-col bg-[#F8FAFC] text-[#0F172A] dark:bg-[#07090E] dark:text-[#E6ECF5] transition-colors`}
    >
      {/* Strict 3-Zone Top Bar Contract: Wordmark + Mode | Persistent Spotlight Bar | Queue + Voice + Ask AI */}
      <header className="border-b border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#07090E] shrink-0">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          {/* Zone 1: Wordmark & OS Desktop / Console Toggle */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('explore')}
              className="text-base sm:text-lg font-display font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Universal Knowledge
            </button>
            <div className="hidden sm:inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0E17] p-0.5 text-[11px] font-mono shrink-0">
              <button
                type="button"
                onClick={() => setDesktopMode(true)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded whitespace-nowrap cursor-pointer ${
                  desktopMode
                    ? 'bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 font-medium'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <LayoutGrid className="w-3 h-3" />
                <span>OS</span>
              </button>
              <button
                type="button"
                onClick={() => setDesktopMode(false)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded whitespace-nowrap cursor-pointer ${
                  !desktopMode
                    ? 'bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 font-medium'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Monitor className="w-3 h-3" />
                <span>Console</span>
              </button>
            </div>
          </div>

          {/* Zone 2: Persistent Spotlight Command OS Bar */}
          <form
            onSubmit={handleSpotlightBarSubmit}
            className="hidden md:flex flex-1 max-w-xl items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F18] focus-within:border-cyan-500/70 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
            <input
              type="text"
              value={spotlightBarInput}
              onChange={(e) => setSpotlightBarInput(e.target.value)}
              placeholder="Command OS AI: chain 3D labs, Python Wasm, Internet Atlas, or LaTeX..."
              className="flex-1 bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none min-w-0"
            />
            <button
              type="button"
              onClick={() => setSpotlightOpen(true)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px] font-mono text-slate-500 dark:text-slate-400 hover:border-cyan-500 cursor-pointer shrink-0"
              title="Open Spotlight Launcher (⌘K)"
            >
              <Command className="w-2.5 h-2.5" />
              <span>K</span>
            </button>
          </form>

          {/* Zone 3: Task Queue HUD Trigger + Ask AI */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (desktopMode) setTaskMonitorOpen(!taskMonitorOpen);
                else setSpotlightOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isRunningTask || taskMonitorOpen
                  ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-cyan-500/60'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>
                {activeTaskRun
                  ? `Queue · ${activeTaskRun.steps.filter((s) => s.status === 'done').length}/${activeTaskRun.steps.length}`
                  : 'Task Queue'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigate('ai')}
              className="px-4 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ask AI
            </button>
          </div>
        </div>
      </header>

      {/* Compact Workstation Environment Strip */}
      <div className="border-b border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0B0E17] shrink-0">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
            {!desktopMode && (
              <button
                type="button"
                onClick={() => setLeftRailOpen((o) => !o)}
                aria-label="Toggle division navigator rail"
                className="hidden lg:inline-flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-cyan-500/60 cursor-pointer mr-1"
              >
                {leftRailOpen ? <PanelLeftClose className="w-3.5 h-3.5" /> : <PanelLeftOpen className="w-3.5 h-3.5" />}
                <span className="font-mono text-[11px]">Index</span>
              </button>
            )}
            {(desktopMode
              ? ([
                  { id: 'explore', label: 'Explorer' },
                  { id: 'galaxy', label: '3D Galaxy' },
                  { id: 'labs', label: '3D Labs' },
                  { id: 'python', label: 'Python' },
                  { id: 'composer', label: 'Paper' },
                  { id: 'internet', label: 'Atlas' },
                  { id: 'study', label: 'Study' },
                  { id: 'disciplines', label: 'Disciplines' },
                  { id: 'research', label: 'Research' },
                  { id: 'workspace', label: 'Workspace' },
                  { id: 'admin', label: 'Admin' },
                ] as Array<{ id: DesktopAppId; label: string }>)
              : ([
                  { id: 'explore', label: 'Explore' },
                  { id: 'galaxy', label: '3D Galaxy' },
                  { id: 'labs', label: 'Labs' },
                  { id: 'internet', label: 'Atlas' },
                  { id: 'study', label: 'Study' },
                  { id: 'disciplines', label: 'Disciplines' },
                  { id: 'graph', label: '2D Matrix' },
                  { id: 'research', label: 'Research' },
                  { id: 'learning', label: 'Learning' },
                  { id: 'compare', label: 'Compare' },
                  { id: 'timeline', label: 'Timeline' },
                  { id: 'workspace', label: 'Workspace' },
                  { id: 'community', label: 'Community' },
                  { id: 'admin', label: 'Admin' },
                ] as Array<{ id: ViewId; label: string }>)
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (desktopMode) {
                    openWindow(item.id as DesktopAppId);
                  } else {
                    navigate(item.id);
                  }
                }}
                className={`px-2 py-1 rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  !desktopMode && view === item.id
                    ? 'bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-cyan-300 font-medium'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PwaAndSyncControls />
            <button
              type="button"
              onClick={() => setVoiceOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border cursor-pointer whitespace-nowrap transition-colors ${
                voiceOpen
                  ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-cyan-500/60'
              }`}
            >
              <Mic className="w-3 h-3" />
              <span>Voice OS</span>
            </button>
            <button
              type="button"
              onClick={() => setSpotlightOpen(true)}
              className="md:hidden inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap"
            >
              <Command className="w-3 h-3" />
              <span>Spotlight</span>
            </button>
            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
              <Globe className="w-3.5 h-3.5" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                aria-label="Preferred knowledge language"
                className="bg-transparent text-xs text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer max-w-[150px]"
              >
                {WORLD_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-white dark:bg-[#0E131D]">
                    {l.nativeName === l.name ? l.name : `${l.nativeName} (${l.name})`}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle dark or light theme"
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400 cursor-pointer whitespace-nowrap"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>

            {user ? (
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span className="truncate max-w-[110px] font-mono text-[11px]">
                  {user.displayName} · {user.role}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAuthToken(null);
                    setUser(null);
                  }}
                  className="text-slate-500 hover:text-rose-500 cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => (desktopMode ? openWindow('admin') : navigate('admin'))}
                className="text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer whitespace-nowrap"
              >
                {adminClaimed ? 'Sign In' : 'Setup Admin'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Topic Synthesis Feedback Banner */}
      {(synthesizingTopic || synthesisError) && (
        <div className="max-w-[1600px] mx-auto w-full px-4 sm:px-6 pt-2 shrink-0">
          {synthesizingTopic && (
            <div className="p-2.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-xs text-cyan-700 dark:text-cyan-300">
              Synthesizing structured encyclopedic monograph for “{synthesizingTopic}” across open internet feeds...
            </div>
          )}
          {synthesisError && (
            <div className="p-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
              <span>{synthesisError}</span>
              <button
                type="button"
                onClick={() => setSynthesisError(null)}
                className="underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Content Surface: OS Multi-Window Desktop OR Classic Split-Console */}
      {loading ? (
        <div className="flex-1 py-24 text-center text-sm text-slate-500 dark:text-slate-400">
          Initializing Universal Knowledge Command OS...
        </div>
      ) : loadError || !bootstrap ? (
        <div className="flex-1 max-w-3xl mx-auto w-full p-8">
          <div className="p-8 rounded-xl border border-rose-500/30 bg-rose-500/5 text-sm text-rose-600 dark:text-rose-300">
            {loadError || 'Unable to connect to repository backend.'}
          </div>
        </div>
      ) : desktopMode ? (
        <DesktopWorkspace
          bootstrap={bootstrap}
          darkMode={darkMode}
          language={language}
          user={user}
          adminClaimed={adminClaimed}
          bookmarks={bookmarks}
          activeArticleId={activeArticleId}
          synthesizedArticle={synthesizedArticle}
          activeStudyRoomId={activeStudyRoomId}
          studySubTab={studySubTab}
          studySyncNonce={studySyncNonce}
          workspaceRefreshKey={workspaceRefreshKey}
          labInitialTab={labInitialTab}
          labInitialExpr={labInitialExpr}
          compareLeftId={compareLeftId}
          compareRightId={compareRightId}
          graphFromId={graphFromId}
          graphToId={graphToId}
          researchQuery={researchQuery}
          researchProvider={researchProvider}
          atlasQuery={atlasQuery}
          aiInitialPrompt={aiInitialPrompt}
          aiDocumentId={aiDocumentId}
          aiRequestNonce={aiRequestNonce}
          selectedDisciplineId={selectedDisciplineId}
          speechCommand={speechCommand}
          onChangeLanguage={setLanguage}
          onToggleBookmark={(id) => void toggleBookmark(id)}
          onNavigate={navigate}
          onOpenArticle={openArticle}
          onOpenTopic={openTopic}
          onAskAiWithPrompt={askAiWithPrompt}
          onChatWithDocument={chatWithDocument}
          onStartOralExam={launchOralExam}
          onChangeStudyRoomId={setActiveStudyRoomId}
          onStudyNoteSynced={() => setStudySyncNonce((n) => n + 1)}
          onRefreshBootstrap={refreshBootstrap}
          onAuthChange={(nextUser, claimed) => {
            setUser(nextUser);
            if (typeof claimed === 'boolean') setAdminClaimed(claimed);
          }}
        />
      ) : (
        <>
          <div className="flex-1 max-w-[1600px] w-full mx-auto flex min-h-0">
            {leftRailOpen && (
              <aside
                aria-label="Knowledge Divisions & Workstation Navigator"
                className="hidden lg:flex flex-col w-72 shrink-0 border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B0E17] p-4 space-y-5 overflow-y-auto max-h-[calc(100vh-110px)] sticky top-0"
              >
                <div className="space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-600 dark:text-cyan-400">
                    Workstation Index
                  </div>
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {bootstrap.stats.divisionsCount} Divs · {bootstrap.stats.articlesCount} Monographs ·{' '}
                    {bootstrap.stats.graphConnectionsCount} Edges
                  </div>
                </div>

                <div className="space-y-1 flex-1 overflow-y-auto pr-1">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-slate-500 pb-1">
                    Academic Divisions A–L
                  </div>
                  {bootstrap.disciplines.map((d) => {
                    const isExpanded = expandedRailDiv === d.id;
                    const divArticles = bootstrap.articles.filter((a) => a.disciplineId === d.id);
                    return (
                      <div key={d.id} className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => setExpandedRailDiv(isExpanded ? null : d.id)}
                          className={`w-full text-left px-2.5 py-1.5 rounded text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            isExpanded
                              ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-cyan-300 font-medium'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <span className="truncate">
                            <span className="font-mono text-[11px] text-cyan-600 dark:text-cyan-400 mr-1.5">
                              {d.code}
                            </span>
                            {d.name}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                            {divArticles.length}
                          </span>
                        </button>
                        {isExpanded && (
                          <div className="pl-5 pr-1 py-1 space-y-1 border-l border-slate-200 dark:border-slate-800 ml-2.5">
                            <button
                              type="button"
                              onClick={() => navigate('disciplines', d.id)}
                              className="w-full text-left text-[11px] font-mono text-cyan-600 dark:text-cyan-400 hover:underline py-0.5 cursor-pointer"
                            >
                              Open Division Taxonomy →
                            </button>
                            {divArticles.slice(0, 6).map((art) => (
                              <button
                                key={art.id}
                                type="button"
                                onClick={() => openArticle(art.id)}
                                className={`w-full text-left text-[11px] py-0.5 truncate cursor-pointer ${
                                  view === 'article' && activeArticleId === art.id
                                    ? 'text-amber-600 dark:text-amber-400 font-medium'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                                }`}
                              >
                                {art.title}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                    Active Study Room
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('study')}
                    className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#07090E] hover:border-cyan-500/60 text-left cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs font-medium text-slate-900 dark:text-slate-100">
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Users className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                        <span className="truncate font-mono">#{activeStudyRoomId}</span>
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Open shared notes &amp; SM-2 flashcards
                    </div>
                  </button>
                </div>
              </aside>
            )}

            <main className="flex-1 min-w-0 px-4 sm:px-6 pt-6 pb-8">
              {view === 'explore' && (
                <DiscoveryHome
                  data={bootstrap}
                  onOpenArticle={openArticle}
                  onOpenTopic={openTopic}
                  onNavigate={navigate}
                  onAskAiWithPrompt={askAiWithPrompt}
                />
              )}
              {view === 'galaxy' && (
                <KnowledgeGalaxy3DView
                  disciplines={bootstrap.disciplines}
                  darkMode={darkMode}
                  initialPathFromId={graphFromId}
                  initialPathToId={graphToId}
                  onOpenArticle={openArticle}
                />
              )}
              {view === 'disciplines' && (
                <DisciplineExplorer
                  disciplines={bootstrap.disciplines}
                  articles={bootstrap.articles}
                  initialDisciplineId={selectedDisciplineId}
                  onOpenArticle={openArticle}
                  onOpenTopic={openTopic}
                  onRefreshBootstrap={refreshBootstrap}
                />
              )}
              {view === 'article' && (
                <ArticleReader
                  articleId={activeArticleId}
                  initialArticle={synthesizedArticle}
                  bookmarked={bookmarks.includes(activeArticleId)}
                  language={language}
                  onChangeLanguage={setLanguage}
                  onToggleBookmark={(id) => void toggleBookmark(id)}
                  onBack={() => navigate(previousView)}
                  onOpenArticle={openArticle}
                  onAskAi={askAiWithPrompt}
                  onStartOralExam={launchOralExam}
                  speechCommand={speechCommand}
                />
              )}
              {view === 'graph' && (
                <KnowledgeGraphView
                  disciplines={bootstrap.disciplines}
                  initialPathFromId={graphFromId}
                  initialPathToId={graphToId}
                  onOpenArticle={openArticle}
                />
              )}
              {view === 'research' && (
                <ResearchLibraryView initialQuery={researchQuery} initialProvider={researchProvider} />
              )}
              {view === 'learning' && <LearningCenterView onOpenArticle={openArticle} />}
              {view === 'labs' && (
                <ComputationalLabView
                  darkMode={darkMode}
                  initialTab={labInitialTab}
                  initialExpression={labInitialExpr}
                  onOpenArticleBySlug={(title) => {
                    const found = bootstrap.articles.find(
                      (a) => a.title.toLowerCase().includes(title.toLowerCase()) || a.slug === title.toLowerCase()
                    );
                    if (found) openArticle(found.id);
                    else navigate('disciplines');
                  }}
                />
              )}
              {view === 'compare' && (
                <CompareConceptsView
                  articles={bootstrap.articles}
                  initialLeftId={compareLeftId}
                  initialRightId={compareRightId}
                  onOpenArticle={openArticle}
                  onAskAiWithPrompt={askAiWithPrompt}
                />
              )}
              {view === 'internet' && (
                <InternetAtlasView
                  disciplines={bootstrap.disciplines}
                  initialQuery={atlasQuery}
                  onOpenTopic={openTopic}
                />
              )}
              {view === 'study' && (
                <CollaborativeStudyView
                  articles={bootstrap.articles}
                  user={user}
                  roomId={activeStudyRoomId}
                  initialSubTab={studySubTab}
                  onChangeRoomId={setActiveStudyRoomId}
                  onOpenArticle={openArticle}
                  onStartOralExam={launchOralExam}
                  externalSyncNonce={studySyncNonce}
                />
              )}
              {view === 'ai' && (
                <AiAssistantView
                  language={language}
                  initialPrompt={aiInitialPrompt}
                  initialDocumentId={aiDocumentId}
                  promptNonce={aiRequestNonce}
                  activeStudyRoomId={activeStudyRoomId}
                  onOpenArticle={openArticle}
                  onStartOralExam={launchOralExam}
                  onStudyNoteSynced={() => setStudySyncNonce((n) => n + 1)}
                />
              )}
              {view === 'timeline' && (
                <KnowledgeTimelineView disciplines={bootstrap.disciplines} onOpenArticle={openArticle} />
              )}
              {view === 'workspace' && (
                <WorkspaceView
                  articles={bootstrap.articles}
                  refreshKey={workspaceRefreshKey}
                  onOpenArticle={openArticle}
                  onChatWithDocument={chatWithDocument}
                />
              )}
              {(view === 'community' || view === 'admin') && (
                <CommunityAndAdminView
                  initialTab={view === 'admin' ? 'admin' : 'community'}
                  disciplines={bootstrap.disciplines}
                  user={user}
                  adminClaimed={adminClaimed}
                  onAuthChange={(nextUser, claimed) => {
                    setUser(nextUser);
                    if (typeof claimed === 'boolean') setAdminClaimed(claimed);
                  }}
                  onRefreshBootstrap={refreshBootstrap}
                />
              )}
            </main>
          </div>

          <section
            aria-label="Workstation Telemetry and Study Scratchpad"
            className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0E17] mt-auto"
          >
            <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
              <button
                type="button"
                onClick={() => setBottomTrayOpen((o) => !o)}
                className="inline-flex items-center gap-2 font-mono text-[11px] text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 cursor-pointer"
              >
                {bottomTrayOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                <span>
                  Workstation Tray · Study Room #{activeStudyRoomId} · {getLanguageOption(language).name}
                </span>
              </button>

              <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                <span>
                  {bootstrap.stats.articlesCount} Monographs · {bootstrap.stats.graphConnectionsCount} Epistemic Bridges
                </span>
                <button type="button" onClick={() => navigate('galaxy')} className="hover:text-cyan-500 cursor-pointer">
                  3D Galaxy
                </button>
                <button type="button" onClick={() => navigate('study')} className="hover:text-cyan-500 cursor-pointer">
                  Open Study Room
                </button>
                <button type="button" onClick={() => navigate('research')} className="hover:text-cyan-500 cursor-pointer">
                  8 Scholarly Archives
                </button>
              </div>
            </div>

            {bottomTrayOpen && (
              <div className="max-w-[1600px] mx-auto px-4 sm:px-6 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800/70 grid grid-cols-1 lg:grid-cols-12 gap-4">
                <form
                  onSubmit={(e) => void handleTrayQuickNote(e)}
                  className="lg:col-span-7 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center"
                >
                  <input
                    type="text"
                    value={trayNoteTitle}
                    onChange={(e) => setTrayNoteTitle(e.target.value)}
                    placeholder="Note heading..."
                    className="sm:w-44 px-3 py-1.5 text-xs rounded bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-cyan-500"
                  />
                  <input
                    type="text"
                    value={trayNoteBody}
                    onChange={(e) => setTrayNoteBody(e.target.value)}
                    placeholder={`Push collaborative note directly to #${activeStudyRoomId}...`}
                    className="flex-1 px-3 py-1.5 text-xs rounded bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    type="submit"
                    disabled={traySaving}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3 h-3" />
                    <span>{traySaving ? 'Syncing...' : 'Sync Note'}</span>
                  </button>
                </form>
                <div className="lg:col-span-5 flex flex-wrap items-center justify-end gap-2 text-xs">
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">Room Switch:</span>
                  {(['quantum-foundations', 'cosmos-relativity', 'bio-computation'] as const).map((rId) => (
                    <button
                      key={rId}
                      type="button"
                      onClick={() => {
                        setActiveStudyRoomId(rId);
                        navigate('study');
                      }}
                      className={`px-2.5 py-1 rounded border text-[11px] font-mono cursor-pointer ${
                        activeStudyRoomId === rId
                          ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      #{rId}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </>
      )}

      <SpotlightCommandModal
        isOpen={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        bootstrap={bootstrap}
        onOpenArticle={openArticle}
        onChangeLanguage={setLanguage}
        onToggleTheme={() => setDarkMode((d) => !d)}
        darkMode={darkMode}
      />

      <LiveVoiceAgent
        language={language}
        activeArticleId={view === 'article' ? activeArticleId : undefined}
        activeStudyRoomId={activeStudyRoomId}
        isOpen={voiceOpen}
        initialOralTopic={oralExamTopic}
        onToggleOpen={setVoiceOpen}
        onExecuteActions={executeAgentActions}
        onOpenArticle={openArticle}
      />
    </div>
  );
}

export default function App() {
  const [view, setView] = useState<ViewId>('explore');
  const [previousView, setPreviousView] = useState<ViewId>('explore');
  const [language, setLanguage] = useState<SupportedLanguage>(() => {
    try {
      return localStorage.getItem('uk_preferred_lang') || 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('uk_preferred_lang', language);
    } catch {
      // ignore storage errors
    }
  }, [language]);

  const [selectedDisciplineId, setSelectedDisciplineId] = useState<string | undefined>(undefined);
  const [activeArticleId, setActiveArticleId] = useState<string>('');
  const [synthesizedArticle, setSynthesizedArticle] = useState<KnowledgeArticle | undefined>(undefined);
  const [activeStudyRoomId, setActiveStudyRoomId] = useState('quantum-foundations');
  const [studySubTab, setStudySubTab] = useState<StudySubTab>('rooms');
  const [studySyncNonce, setStudySyncNonce] = useState<number>(0);

  const [labInitialTab, setLabInitialTab] = useState<LabTab | undefined>(undefined);
  const [labInitialExpr, setLabInitialExpr] = useState<string | undefined>(undefined);
  const [compareLeftId, setCompareLeftId] = useState<string | undefined>(undefined);
  const [compareRightId, setCompareRightId] = useState<string | undefined>(undefined);
  const [graphFromId, setGraphFromId] = useState<string | undefined>(undefined);
  const [graphToId, setGraphToId] = useState<string | undefined>(undefined);
  const [researchQuery, setResearchQuery] = useState<string | undefined>(undefined);
  const [researchProvider, setResearchProvider] = useState<string | undefined>(undefined);
  const [atlasQuery, setAtlasQuery] = useState<string | undefined>(undefined);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | undefined>(undefined);
  const [aiDocumentId, setAiDocumentId] = useState<string | undefined>(undefined);
  const [aiRequestNonce, setAiRequestNonce] = useState<number>(0);
  const [workspaceRefreshKey, setWorkspaceRefreshKey] = useState<number>(0);
  const [speechCommand, setSpeechCommand] = useState<{ nonce: number; action: 'read_article' | 'stop_speaking' } | null>(null);

  const handleRequestNavigate = useCallback((nextView: string) => {
    if (nextView === 'study:composer') {
      setStudySubTab('composer');
      setView('study');
      return;
    }
    if (nextView === 'study:archive') {
      setStudySubTab('archive');
      setView('study');
      return;
    }
    if (nextView.startsWith('labs:')) {
      const subLab = nextView.split(':')[1] as LabTab;
      setLabInitialTab(subLab);
      setView('labs');
      return;
    }
    setView(nextView as ViewId);
  }, []);

  const handleSyncExternalAppState = useCallback((appId: DesktopAppId, payload?: OSWindowPayload) => {
    if (!payload) return;
    if (payload.articleId) {
      setSynthesizedArticle(undefined);
      setActiveArticleId(payload.articleId);
    }
    if (payload.labTab) setLabInitialTab(payload.labTab);
    if (payload.labExpression) setLabInitialExpr(payload.labExpression);
    if (payload.roomId) setActiveStudyRoomId(payload.roomId);
    if (payload.disciplineFilter) setSelectedDisciplineId(payload.disciplineFilter);
    if (payload.graphFromId) setGraphFromId(payload.graphFromId);
    if (payload.graphToId) setGraphToId(payload.graphToId);
    if (payload.compareLeftId) setCompareLeftId(payload.compareLeftId);
    if (payload.compareRightId) setCompareRightId(payload.compareRightId);
    if (payload.query && appId === 'research') {
      setResearchQuery(payload.query);
      if (payload.provider) setResearchProvider(payload.provider);
    }
    if (payload.query && appId === 'internet') {
      setAtlasQuery(payload.query);
    }
    if (payload.aiPrompt) {
      setAiInitialPrompt(payload.aiPrompt);
      setAiDocumentId(payload.aiDocumentId);
      setAiRequestNonce((n) => n + 1);
    }
  }, []);

  return (
    <WorkstationProvider
      language={language}
      activeView={view}
      onRequestNavigate={handleRequestNavigate}
      onSyncExternalAppState={handleSyncExternalAppState}
    >
      <WorkstationShell
        state={{
          view,
          setView,
          previousView,
          setPreviousView,
          language,
          setLanguage,
          selectedDisciplineId,
          setSelectedDisciplineId,
          activeArticleId,
          setActiveArticleId,
          synthesizedArticle,
          setSynthesizedArticle,
          activeStudyRoomId,
          setActiveStudyRoomId,
          studySubTab,
          setStudySubTab,
          studySyncNonce,
          setStudySyncNonce,
          labInitialTab,
          setLabInitialTab,
          labInitialExpr,
          setLabInitialExpr,
          compareLeftId,
          setCompareLeftId,
          compareRightId,
          setCompareRightId,
          graphFromId,
          setGraphFromId,
          graphToId,
          setGraphToId,
          researchQuery,
          setResearchQuery,
          researchProvider,
          setResearchProvider,
          atlasQuery,
          setAtlasQuery,
          aiInitialPrompt,
          setAiInitialPrompt,
          aiDocumentId,
          setAiDocumentId,
          aiRequestNonce,
          setAiRequestNonce,
          workspaceRefreshKey,
          setWorkspaceRefreshKey,
          speechCommand,
          setSpeechCommand,
        }}
      />
    </WorkstationProvider>
  );
}

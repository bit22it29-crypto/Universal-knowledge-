import {
  Activity,
  BookOpen,
  Code2,
  Columns2,
  Compass,
  FileText,
  FlaskConical,
  Globe,
  Layers,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Minus,
  Network,
  Orbit,
  PanelLeft,
  PanelRight,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  DesktopAppId,
  KnowledgeArticle,
  OSWindowState,
  SupportedLanguage,
  UserSession,
} from '../../shared/types.ts';
import { useWorkstation } from '../context/WorkstationContext.tsx';
import { BootstrapPayload } from '../lib/api.ts';
import { AgentTaskMonitorPanel } from './AgentTaskMonitorPanel.tsx';
import { AiAssistantView } from './AiAssistantView.tsx';
import { ArticleReader } from './ArticleReader.tsx';
import { CollaborativeStudyView, StudySubTab } from './CollaborativeStudyView.tsx';
import { CommunityAndAdminView } from './CommunityAndAdminView.tsx';
import { CompareConceptsView } from './CompareConceptsView.tsx';
import { ComputationalLabView, LabTab } from './ComputationalLabView.tsx';
import { DisciplineExplorer } from './DisciplineExplorer.tsx';
import { DiscoveryHome } from './DiscoveryHome.tsx';
import { InternetAtlasView } from './InternetAtlasView.tsx';
import { KnowledgeGalaxy3DView } from './KnowledgeGalaxy3DView.tsx';
import { KnowledgeGraphView } from './KnowledgeGraphView.tsx';
import { KnowledgeTimelineView } from './KnowledgeTimelineView.tsx';
import { LearningCenterView } from './LearningCenterView.tsx';
import { PaperComposerView } from './PaperComposerView.tsx';
import { PythonSandboxPanel } from './PythonSandboxPanel.tsx';
import { ResearchLibraryView } from './ResearchLibraryView.tsx';
import { WorkspaceView } from './WorkspaceView.tsx';

export interface DesktopWorkspaceProps {
  bootstrap: BootstrapPayload;
  darkMode: boolean;
  language: SupportedLanguage;
  user: UserSession | null;
  adminClaimed: boolean;
  bookmarks: string[];
  activeArticleId: string;
  synthesizedArticle?: KnowledgeArticle;
  activeStudyRoomId: string;
  studySubTab: StudySubTab;
  studySyncNonce: number;
  workspaceRefreshKey: number;
  labInitialTab?: LabTab;
  labInitialExpr?: string;
  compareLeftId?: string;
  compareRightId?: string;
  graphFromId?: string;
  graphToId?: string;
  researchQuery?: string;
  researchProvider?: string;
  atlasQuery?: string;
  aiInitialPrompt?: string;
  aiDocumentId?: string;
  aiRequestNonce: number;
  selectedDisciplineId?: string;
  speechCommand: { nonce: number; action: 'read_article' | 'stop_speaking' } | null;
  onChangeLanguage: (lang: SupportedLanguage) => void;
  onToggleBookmark: (id: string) => void;
  onNavigate: (view: string, disciplineFilter?: string) => void;
  onOpenArticle: (id: string) => void;
  onOpenTopic: (topic: string, disc: string, sub: string, discId: string) => void;
  onAskAiWithPrompt: (prompt: string) => void;
  onChatWithDocument: (docId: string, title: string) => void;
  onStartOralExam: (topic: string) => void;
  onChangeStudyRoomId: (roomId: string) => void;
  onStudyNoteSynced: () => void;
  onRefreshBootstrap: () => Promise<void>;
  onAuthChange: (user: UserSession | null, claimed?: boolean) => void;
}

const PINNED_DOCK_APPS: Array<{
  appId: DesktopAppId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { appId: 'explore', label: 'Explorer', icon: Compass },
  { appId: 'galaxy', label: '3D Galaxy', icon: Orbit },
  { appId: 'labs', label: '3D Labs', icon: FlaskConical },
  { appId: 'python', label: 'Python', icon: Code2 },
  { appId: 'composer', label: 'Paper', icon: FileText },
  { appId: 'internet', label: 'Atlas', icon: Globe },
  { appId: 'study', label: 'Study', icon: Users },
  { appId: 'ai', label: 'Synthesis', icon: Sparkles },
  { appId: 'task_monitor', label: 'Task Queue', icon: Activity },
];

function getAppIcon(appId: DesktopAppId) {
  const found = PINNED_DOCK_APPS.find((p) => p.appId === appId);
  if (found) return found.icon;
  if (appId === 'article') return BookOpen;
  if (appId === 'graph') return Network;
  return Layers;
}

function getWindowFrameStyle(win: OSWindowState): React.CSSProperties {
  const gap = 8;
  switch (win.snapZone) {
    case 'maximized':
      return { left: gap, top: gap, width: `calc(100% - ${gap * 2}px)`, height: `calc(100% - ${gap * 2}px)` };
    case 'left':
      return { left: gap, top: gap, width: `calc(50% - ${gap * 1.5}px)`, height: `calc(100% - ${gap * 2}px)` };
    case 'right':
      return { left: `calc(50% + ${gap * 0.5}px)`, top: gap, width: `calc(50% - ${gap * 1.5}px)`, height: `calc(100% - ${gap * 2}px)` };
    case 'top-left':
      return { left: gap, top: gap, width: `calc(50% - ${gap * 1.5}px)`, height: `calc(50% - ${gap * 1.5}px)` };
    case 'top-right':
      return { left: `calc(50% + ${gap * 0.5}px)`, top: gap, width: `calc(50% - ${gap * 1.5}px)`, height: `calc(50% - ${gap * 1.5}px)` };
    case 'bottom-left':
      return { left: gap, top: `calc(50% + ${gap * 0.5}px)`, width: `calc(50% - ${gap * 1.5}px)`, height: `calc(50% - ${gap * 1.5}px)` };
    case 'bottom-right':
      return { left: `calc(50% + ${gap * 0.5}px)`, top: `calc(50% + ${gap * 0.5}px)`, width: `calc(50% - ${gap * 1.5}px)`, height: `calc(50% - ${gap * 1.5}px)` };
    default:
      return {
        left: `${Math.max(4, win.bounds.x)}px`,
        top: `${Math.max(4, win.bounds.y)}px`,
        width: `${Math.max(380, win.bounds.w)}px`,
        height: `${Math.max(280, win.bounds.h)}px`,
      };
  }
}

export const DesktopWorkspace: React.FC<DesktopWorkspaceProps> = (props) => {
  const {
    windows,
    focusedWindowId,
    layoutPreset,
    openWindow,
    focusWindow,
    closeWindow,
    minimizeWindow,
    snapWindow,
    updateWindowBounds,
    applyLayoutPreset,
    activeTaskRun,
    taskMonitorOpen,
    setTaskMonitorOpen,
    pauseTaskRun,
    resumeTaskRun,
    cancelTaskRun,
  } = useWorkstation();

  const desktopRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<{
    kind: 'move' | 'resize';
    windowId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  useEffect(() => {
    if (!dragState) return;
    const onPointerMove = (e: PointerEvent) => {
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      if (dragState.kind === 'move') {
        updateWindowBounds(dragState.windowId, {
          x: Math.max(4, dragState.origX + dx),
          y: Math.max(4, dragState.origY + dy),
        });
      } else {
        updateWindowBounds(dragState.windowId, {
          w: Math.max(420, dragState.origW + dx),
          h: Math.max(300, dragState.origH + dy),
        });
      }
    };
    const onPointerUp = () => setDragState(null);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [dragState, updateWindowBounds]);

  const startDragMove = (e: React.PointerEvent, win: OSWindowState) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    focusWindow(win.windowId);

    const containerRect = desktopRef.current?.getBoundingClientRect();
    let origX = win.bounds.x;
    let origY = win.bounds.y;
    let origW = win.bounds.w;
    let origH = win.bounds.h;
    if (win.snapZone !== 'free' && containerRect) {
      origX = 24;
      origY = 20;
      origW = Math.min(820, containerRect.width - 48);
      origH = Math.min(580, containerRect.height - 40);
      updateWindowBounds(win.windowId, { x: origX, y: origY, w: origW, h: origH });
    }

    setDragState({
      kind: 'move',
      windowId: win.windowId,
      startX: e.clientX,
      startY: e.clientY,
      origX,
      origY,
      origW,
      origH,
    });
  };

  const startResize = (e: React.PointerEvent, win: OSWindowState) => {
    e.preventDefault();
    e.stopPropagation();
    focusWindow(win.windowId);
    const el = (e.currentTarget as HTMLElement).closest('[data-os-window]') as HTMLElement | null;
    const rect = el?.getBoundingClientRect();
    setDragState({
      kind: 'resize',
      windowId: win.windowId,
      startX: e.clientX,
      startY: e.clientY,
      origX: win.bounds.x,
      origY: win.bounds.y,
      origW: rect ? rect.width : win.bounds.w,
      origH: rect ? rect.height : win.bounds.h,
    });
  };

  const renderWindowBody = (win: OSWindowState) => {
    const p = win.appPayload;
    switch (win.appId) {
      case 'explore':
        return (
          <DiscoveryHome
            data={props.bootstrap}
            onOpenArticle={props.onOpenArticle}
            onOpenTopic={props.onOpenTopic}
            onNavigate={props.onNavigate}
            onAskAiWithPrompt={props.onAskAiWithPrompt}
          />
        );
      case 'galaxy':
        return (
          <KnowledgeGalaxy3DView
            disciplines={props.bootstrap.disciplines}
            darkMode={props.darkMode}
            initialPathFromId={p?.graphFromId || props.graphFromId}
            initialPathToId={p?.graphToId || props.graphToId}
            onOpenArticle={props.onOpenArticle}
          />
        );
      case 'labs':
        return (
          <ComputationalLabView
            darkMode={props.darkMode}
            initialTab={p?.labTab || props.labInitialTab}
            initialExpression={p?.labExpression || props.labInitialExpr}
            onOpenArticleBySlug={(title) => {
              const found = props.bootstrap.articles.find(
                (a) => a.title.toLowerCase().includes(title.toLowerCase()) || a.slug === title.toLowerCase()
              );
              if (found) props.onOpenArticle(found.id);
              else openWindow('disciplines');
            }}
          />
        );
      case 'python':
        return <PythonSandboxPanel />;
      case 'composer':
        return <PaperComposerView articles={props.bootstrap.articles} />;
      case 'internet':
        return (
          <InternetAtlasView
            disciplines={props.bootstrap.disciplines}
            initialQuery={p?.query || props.atlasQuery}
            onOpenTopic={props.onOpenTopic}
          />
        );
      case 'study':
        return (
          <CollaborativeStudyView
            articles={props.bootstrap.articles}
            user={props.user}
            roomId={p?.roomId || props.activeStudyRoomId}
            initialSubTab={props.studySubTab}
            onChangeRoomId={props.onChangeStudyRoomId}
            onOpenArticle={props.onOpenArticle}
            onStartOralExam={props.onStartOralExam}
            externalSyncNonce={props.studySyncNonce}
          />
        );
      case 'disciplines':
        return (
          <DisciplineExplorer
            disciplines={props.bootstrap.disciplines}
            articles={props.bootstrap.articles}
            initialDisciplineId={p?.disciplineFilter || props.selectedDisciplineId}
            onOpenArticle={props.onOpenArticle}
            onOpenTopic={props.onOpenTopic}
            onRefreshBootstrap={props.onRefreshBootstrap}
          />
        );
      case 'article': {
        const targetId = p?.articleId || props.activeArticleId || props.bootstrap.articles[0]?.id || '';
        return (
          <ArticleReader
            articleId={targetId}
            initialArticle={props.synthesizedArticle}
            bookmarked={props.bookmarks.includes(targetId)}
            language={props.language}
            onChangeLanguage={props.onChangeLanguage}
            onToggleBookmark={props.onToggleBookmark}
            onBack={() => openWindow('explore')}
            onOpenArticle={props.onOpenArticle}
            onAskAi={props.onAskAiWithPrompt}
            onStartOralExam={props.onStartOralExam}
            speechCommand={props.speechCommand}
          />
        );
      }
      case 'graph':
        return (
          <KnowledgeGraphView
            disciplines={props.bootstrap.disciplines}
            initialPathFromId={p?.graphFromId || props.graphFromId}
            initialPathToId={p?.graphToId || props.graphToId}
            onOpenArticle={props.onOpenArticle}
          />
        );
      case 'research':
        return (
          <ResearchLibraryView
            initialQuery={p?.query || props.researchQuery}
            initialProvider={p?.provider || props.researchProvider}
          />
        );
      case 'learning':
        return <LearningCenterView onOpenArticle={props.onOpenArticle} />;
      case 'compare':
        return (
          <CompareConceptsView
            articles={props.bootstrap.articles}
            initialLeftId={p?.compareLeftId || props.compareLeftId}
            initialRightId={p?.compareRightId || props.compareRightId}
            onOpenArticle={props.onOpenArticle}
            onAskAiWithPrompt={props.onAskAiWithPrompt}
          />
        );
      case 'ai':
        return (
          <AiAssistantView
            language={props.language}
            initialPrompt={p?.aiPrompt || props.aiInitialPrompt}
            initialDocumentId={p?.aiDocumentId || props.aiDocumentId}
            promptNonce={props.aiRequestNonce}
            activeStudyRoomId={props.activeStudyRoomId}
            onOpenArticle={props.onOpenArticle}
            onStartOralExam={props.onStartOralExam}
            onStudyNoteSynced={props.onStudyNoteSynced}
          />
        );
      case 'timeline':
        return (
          <KnowledgeTimelineView
            disciplines={props.bootstrap.disciplines}
            onOpenArticle={props.onOpenArticle}
          />
        );
      case 'workspace':
        return (
          <WorkspaceView
            articles={props.bootstrap.articles}
            refreshKey={props.workspaceRefreshKey}
            onOpenArticle={props.onOpenArticle}
            onChatWithDocument={props.onChatWithDocument}
          />
        );
      case 'community':
      case 'admin':
        return (
          <CommunityAndAdminView
            initialTab={win.appId === 'admin' ? 'admin' : 'community'}
            disciplines={props.bootstrap.disciplines}
            user={props.user}
            adminClaimed={props.adminClaimed}
            onAuthChange={props.onAuthChange}
            onRefreshBootstrap={props.onRefreshBootstrap}
          />
        );
      case 'task_monitor':
        return <AgentTaskMonitorPanel />;
    }
  };

  const visibleWindows = [...windows].filter((w) => !w.minimized).sort((a, b) => a.zIndex - b.zIndex);
  const focusedWin = windows.find((w) => w.windowId === focusedWindowId) || visibleWindows[visibleWindows.length - 1] || windows[0];

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F1F5F9] dark:bg-[#05070C] relative overflow-hidden">
      {/* Desktop Environment Surface (lg+: spatial window manager) */}
      <div
        ref={desktopRef}
        className="hidden lg:block relative flex-1 min-h-[600px] overflow-hidden"
        style={{
          backgroundImage: props.darkMode
            ? 'radial-gradient(rgba(148,163,184,0.12) 1px, transparent 1px)'
            : 'radial-gradient(rgba(15,23,42,0.08) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      >
        {visibleWindows.map((win) => {
          const isFocused = win.windowId === focusedWindowId;
          const IconComp = getAppIcon(win.appId);
          return (
            <section
              key={win.windowId}
              data-os-window={win.windowId}
              aria-label={win.title}
              onPointerDown={() => {
                if (!isFocused) focusWindow(win.windowId);
              }}
              style={{
                ...getWindowFrameStyle(win),
                zIndex: win.zIndex,
              }}
              className={`absolute flex flex-col rounded-xl border bg-white dark:bg-[#0B0F18] overflow-hidden transition-shadow ${
                isFocused
                  ? 'border-cyan-500/80 shadow-2xl ring-1 ring-cyan-500/20'
                  : 'border-slate-300 dark:border-slate-800 shadow-lg opacity-[0.98]'
              }`}
            >
              {/* Calibrated 34px Window Chrome Titlebar */}
              <div
                onPointerDown={(e) => startDragMove(e, win)}
                onDoubleClick={() => snapWindow(win.windowId, win.snapZone === 'maximized' ? 'free' : 'maximized')}
                className={`h-9 px-3 border-b flex items-center justify-between gap-2 select-none cursor-grab active:cursor-grabbing shrink-0 ${
                  isFocused
                    ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#101624]'
                    : 'border-slate-200/80 dark:border-slate-800/80 bg-slate-100/70 dark:bg-[#080B12]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <IconComp
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isFocused ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400'
                    }`}
                  />
                  <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {win.title}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 uppercase hidden xl:inline">
                    {win.snapZone}
                  </span>
                </div>

                {/* Snap & Window Controls */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => snapWindow(win.windowId, 'left')}
                    title="Snap Left 50%"
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-cyan-500 cursor-pointer"
                  >
                    <PanelLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => snapWindow(win.windowId, 'right')}
                    title="Snap Right 50%"
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-cyan-500 cursor-pointer"
                  >
                    <PanelRight className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      snapWindow(win.windowId, win.snapZone === 'maximized' ? 'free' : 'maximized')
                    }
                    title={win.snapZone === 'maximized' ? 'Restore Window' : 'Maximize Window'}
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-cyan-500 cursor-pointer"
                  >
                    {win.snapZone === 'maximized' ? (
                      <Minimize2 className="w-3 h-3" />
                    ) : (
                      <Maximize2 className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => minimizeWindow(win.windowId, true)}
                    title="Minimize to Dock"
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-amber-500 cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => closeWindow(win.windowId)}
                    title="Close Window"
                    className="p-1 rounded hover:bg-rose-500/15 text-slate-500 hover:text-rose-500 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Window Scrollable Module Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-white dark:bg-[#07090E]">
                {renderWindowBody(win)}
              </div>

              {/* Resize Grip when Freeform */}
              {win.snapZone === 'free' && (
                <div
                  onPointerDown={(e) => startResize(e, win)}
                  title="Drag to resize window"
                  className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize flex items-end justify-end p-0.5 text-slate-400 hover:text-cyan-500"
                >
                  <span className="w-2 h-2 border-r-2 border-b-2 border-current" />
                </div>
              )}
            </section>
          );
        })}

        {/* Floating Live Agent Task Queue HUD Overlay */}
        {taskMonitorOpen && focusedWin?.appId !== 'task_monitor' && (
          <aside
            aria-label="Live Agent Task Queue Overlay"
            className="absolute top-3 right-3 z-40 w-[440px] max-w-[calc(100%-24px)] rounded-xl border border-cyan-500/50 bg-white/95 dark:bg-[#0B101A]/95 backdrop-blur-xl shadow-2xl overflow-hidden"
          >
            <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#080B13]">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-900 dark:text-slate-100">
                <Activity className="w-3.5 h-3.5 text-cyan-500" />
                <span>Command OS Agent Task Queue</span>
                {activeTaskRun && (
                  <span className="font-mono text-[10px] uppercase text-cyan-600 dark:text-cyan-400">
                    {activeTaskRun.status}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setTaskMonitorOpen(false);
                    openWindow('task_monitor');
                  }}
                  className="text-[10px] font-mono text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                >
                  Pop Out
                </button>
                <button
                  type="button"
                  onClick={() => setTaskMonitorOpen(false)}
                  aria-label="Close Task Queue HUD"
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="p-3 max-h-[65vh] overflow-y-auto">
              <AgentTaskMonitorPanel compact={false} />
            </div>
          </aside>
        )}
      </div>

      {/* Responsive Mobile/Tablet Single-Pane Adaptive Window Switcher (< lg) */}
      <div className="lg:hidden flex-1 flex flex-col min-h-0">
        {taskMonitorOpen && (
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101A]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono uppercase text-cyan-600 dark:text-cyan-400">
                Command OS Task Queue
              </span>
              <button
                type="button"
                onClick={() => setTaskMonitorOpen(false)}
                className="text-xs text-slate-400 cursor-pointer"
              >
                Hide
              </button>
            </div>
            <AgentTaskMonitorPanel compact />
          </div>
        )}
        <div className="flex-1 overflow-y-auto p-4 bg-white dark:bg-[#07090E]">
          {focusedWin ? renderWindowBody(focusedWin) : null}
        </div>
      </div>

      {/* Bottom Desktop OS Taskbar & Dock */}
      <footer
        aria-label="OS Desktop Dock and Layout Controls"
        className="h-12 px-3 sm:px-4 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#080B13]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0 z-30"
      >
        {/* Pinned Quick Launch & Open Window Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1">
          {PINNED_DOCK_APPS.map((item) => {
            const openMatch = windows.find((w) => w.appId === item.appId);
            const isActive = openMatch && openMatch.windowId === focusedWindowId && !openMatch.minimized;
            const Icon = item.icon;
            return (
              <button
                key={item.appId}
                type="button"
                onClick={() => {
                  if (openMatch && isActive) minimizeWindow(openMatch.windowId, true);
                  else openWindow(item.appId);
                }}
                className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-slate-900 text-white dark:bg-cyan-500/15 dark:text-cyan-300 border border-cyan-500/40 font-medium'
                    : openMatch
                      ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{item.label}</span>
                {openMatch && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isActive ? 'bg-cyan-400' : openMatch.minimized ? 'bg-amber-500' : 'bg-slate-400'
                    }`}
                  />
                )}
              </button>
            );
          })}

          {/* Dynamic extra open windows (Article, Research, Compare, etc.) */}
          {windows
            .filter((w) => !PINNED_DOCK_APPS.some((p) => p.appId === w.appId))
            .map((w) => {
              const isActive = w.windowId === focusedWindowId && !w.minimized;
              const Icon = getAppIcon(w.appId);
              return (
                <button
                  key={w.windowId}
                  type="button"
                  onClick={() => (isActive ? minimizeWindow(w.windowId, true) : focusWindow(w.windowId))}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 cursor-pointer border ${
                    isActive
                      ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/50 font-medium'
                      : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="max-w-[110px] truncate">{w.title}</span>
                </button>
              );
            })}
        </div>

        {/* Right: Spatial Layout Presets & Live Agent Status */}
        <div className="flex items-center gap-2 shrink-0">
          {activeTaskRun && (activeTaskRun.status === 'running' || activeTaskRun.status === 'paused') && (
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-[11px] font-mono text-cyan-700 dark:text-cyan-300 tabular-nums">
              <button
                type="button"
                onClick={() => setTaskMonitorOpen(!taskMonitorOpen)}
                className="hover:underline cursor-pointer"
              >
                Step {activeTaskRun.steps.length}: {activeTaskRun.status.toUpperCase()}
              </button>
              <button
                type="button"
                onClick={() => void (activeTaskRun.status === 'paused' ? resumeTaskRun() : pauseTaskRun())}
                className="px-1.5 py-0.5 rounded bg-white/60 dark:bg-slate-900/60 cursor-pointer"
              >
                {activeTaskRun.status === 'paused' ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                onClick={() => void cancelTaskRun()}
                className="text-rose-500 hover:underline cursor-pointer"
              >
                Stop
              </button>
            </div>
          )}

          <div className="hidden lg:inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E131D] p-0.5 text-[11px] font-mono">
            <button
              type="button"
              onClick={() => applyLayoutPreset('focus')}
              title="Focus Maximized Window"
              className={`px-2 py-1 rounded cursor-pointer ${
                layoutPreset === 'focus'
                  ? 'bg-white dark:bg-slate-800 text-cyan-600 dark:text-cyan-300 shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              Focus
            </button>
            <button
              type="button"
              onClick={() => applyLayoutPreset('split_lab_paper')}
              title="Split Screen: Python + Paper Composer"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded cursor-pointer ${
                layoutPreset === 'split_lab_paper'
                  ? 'bg-white dark:bg-slate-800 text-cyan-600 dark:text-cyan-300 shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <Columns2 className="w-3 h-3" />
              <span>Split</span>
            </button>
            <button
              type="button"
              onClick={() => applyLayoutPreset('quad_observatory')}
              title="Quad 4-Window Observatory"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded cursor-pointer ${
                layoutPreset === 'quad_observatory'
                  ? 'bg-white dark:bg-slate-800 text-cyan-600 dark:text-cyan-300 shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <LayoutGrid className="w-3 h-3" />
              <span>Quad</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

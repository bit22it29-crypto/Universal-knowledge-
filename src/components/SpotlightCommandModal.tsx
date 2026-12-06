import {
  Activity,
  BookOpen,
  Code2,
  FileText,
  FlaskConical,
  Globe,
  LayoutGrid,
  Play,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { WORLD_LANGUAGES } from '../../shared/languages.ts';
import { DesktopAppId, SupportedLanguage, WorkspaceLayoutPreset } from '../../shared/types.ts';
import { useWorkstation } from '../context/WorkstationContext.tsx';
import { BootstrapPayload } from '../lib/api.ts';

interface SpotlightCommandModalProps {
  isOpen: boolean;
  onClose: () => void;
  bootstrap: BootstrapPayload | null;
  onOpenArticle: (articleId: string) => void;
  onChangeLanguage: (lang: SupportedLanguage) => void;
  onToggleTheme: () => void;
  darkMode: boolean;
}

const AUTONOMOUS_PROMPT_TEMPLATES = [
  {
    title: 'Quantum Well Sweep + NumPy Verification + LaTeX Section',
    prompt:
      'Arrange split Python and Paper Composer windows, set 1D quantum well width to 1.8nm with n1=2 and n2=4, run a NumPy eigenvalue sweep in Python Wasm, and draft a LaTeX results section with citations.',
  },
  {
    title: 'Bohr Hemoglobin Shift + Tissue O2 Kinetics + Study Note',
    prompt:
      'Set the 3D Biology hemoglobin lab to tissue acidosis pH 7.12, run a Python Bohr Hill saturation curve comparing pH 7.40 vs 7.12, and save a study room note.',
  },
  {
    title: 'Kepler Eccentric Orbit + Vis-Viva Script + Paper Draft',
    prompt:
      'Configure Keplerian orbit at a=1.65 AU and e=0.54, plot orbital velocity vs eccentric anomaly in Python Wasm, and generate a LaTeX summary.',
  },
];

interface SpotlightItem {
  id: string;
  group: 'Autonomous Workflow' | 'Desktop Windows & Layouts' | 'Saved Macros' | 'Monographs' | 'Languages';
  title: string;
  subtitle: string;
  icon: 'agent' | 'window' | 'macro' | 'article' | 'lang' | 'lab' | 'python' | 'composer';
  run: () => void;
}

export const SpotlightCommandModal: React.FC<SpotlightCommandModalProps> = ({
  isOpen,
  onClose,
  bootstrap,
  onOpenArticle,
  onChangeLanguage,
  onToggleTheme,
  darkMode,
}) => {
  const { openWindow, applyLayoutPreset, startAutonomousGoal, macros, setDesktopMode } = useWorkstation();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const items = useMemo<SpotlightItem[]>(() => {
    const q = query.trim();
    const lower = q.toLowerCase();
    const list: SpotlightItem[] = [];

    // 1. Always offer direct autonomous multi-step execution when user types any prompt
    if (q.length >= 3) {
      list.push({
        id: 'agent-run-custom',
        group: 'Autonomous Workflow',
        title: `Run Autonomous OS Agent: "${q}"`,
        subtitle: 'Plan & chain multi-step tools across windows, 3D labs, Python Wasm, Internet Atlas, and LaTeX',
        icon: 'agent',
        run: () => {
          setDesktopMode(true);
          void startAutonomousGoal(q);
        },
      });
    }

    // 2. Suggested multi-step agent templates
    for (const tpl of AUTONOMOUS_PROMPT_TEMPLATES) {
      if (!lower || tpl.title.toLowerCase().includes(lower) || tpl.prompt.toLowerCase().includes(lower)) {
        list.push({
          id: `tpl-${tpl.title}`,
          group: 'Autonomous Workflow',
          title: tpl.title,
          subtitle: tpl.prompt.slice(0, 92) + '...',
          icon: 'agent',
          run: () => {
            setDesktopMode(true);
            void startAutonomousGoal(tpl.prompt);
          },
        });
      }
    }

    // 3. Saved Macros
    for (const m of macros) {
      if (!lower || m.name.toLowerCase().includes(lower) || m.triggerPhrase.includes(lower)) {
        list.push({
          id: `mac-${m.id}`,
          group: 'Saved Macros',
          title: `Macro: ${m.name}`,
          subtitle: `${m.recordedSteps.length} automated steps — ${m.description}`,
          icon: 'macro',
          run: () => {
            setDesktopMode(true);
            void startAutonomousGoal(m.name, m.recordedSteps);
          },
        });
      }
    }

    // 4. Desktop Windows & Spatial Presets
    const windowOps: Array<{
      id: string;
      title: string;
      subtitle: string;
      icon: SpotlightItem['icon'];
      appId?: DesktopAppId;
      preset?: WorkspaceLayoutPreset;
      custom?: () => void;
    }> = [
      { id: 'lay-split', title: 'Layout: Split Screen (Python + LaTeX Composer)', subtitle: 'Tile computation and manuscript editor side-by-side', icon: 'window', preset: 'split_lab_paper' },
      { id: 'lay-quad', title: 'Layout: 4-Window Observatory Quad', subtitle: 'Open 3D Labs, Python Wasm, Monograph Reader & Paper Composer', icon: 'window', preset: 'quad_observatory' },
      { id: 'lay-free', title: 'Layout: Freeform Floating Desktop', subtitle: 'Cascade open windows cleanly for drag & resize', icon: 'window', preset: 'freeform' },
      { id: 'win-python', title: 'Open Window: Python & NumPy/SymPy Wasm Sandbox', subtitle: 'Client-side WebAssembly Python execution + plotter', icon: 'python', appId: 'python' },
      { id: 'win-composer', title: 'Open Window: LaTeX & BibTeX Paper Composer', subtitle: 'Live KaTeX academic typesetting & export', icon: 'composer', appId: 'composer' },
      { id: 'win-labs', title: 'Open Window: 3D Science Labs (Physics, Chem, Bio)', subtitle: 'Quantum well, Kepler orbits, benzene orbitals & Bohr hemoglobin', icon: 'lab', appId: 'labs' },
      { id: 'win-galaxy', title: 'Open Window: 3D Knowledge Galaxy', subtitle: 'Spatial Three.js discipline constellation', icon: 'window', appId: 'galaxy' },
      { id: 'win-atlas', title: 'Open Window: Global Internet Atlas', subtitle: 'Live Wikipedia, Wikidata, NASA imagery, GitHub & papers', icon: 'window', appId: 'internet' },
      { id: 'win-study', title: 'Open Window: Collaborative Study Rooms', subtitle: 'Real-time WebSocket notes & SM-2 flashcard decks', icon: 'window', appId: 'study' },
      { id: 'win-task', title: 'Open Window: Agent Task Queue & Telemetry Monitor', subtitle: 'Inspect live runs, macros & screen telemetry', icon: 'agent', appId: 'task_monitor' },
      { id: 'act-theme', title: darkMode ? 'Switch Desktop to Light Archival Mode' : 'Switch Desktop to Obsidian Dark Mode', subtitle: 'Toggle visual contrast palette', icon: 'window', custom: onToggleTheme },
    ];

    for (const op of windowOps) {
      if (!lower || op.title.toLowerCase().includes(lower) || op.subtitle.toLowerCase().includes(lower)) {
        list.push({
          id: op.id,
          group: 'Desktop Windows & Layouts',
          title: op.title,
          subtitle: op.subtitle,
          icon: op.icon,
          run: () => {
            setDesktopMode(true);
            if (op.preset) applyLayoutPreset(op.preset);
            else if (op.appId) openWindow(op.appId);
            else op.custom?.();
          },
        });
      }
    }

    // 5. Monographs
    if (bootstrap) {
      const arts = bootstrap.articles
        .filter(
          (a) =>
            !lower ||
            a.title.toLowerCase().includes(lower) ||
            a.disciplineName.toLowerCase().includes(lower)
        )
        .slice(0, lower ? 7 : 3);
      for (const a of arts) {
        list.push({
          id: `art-${a.id}`,
          group: 'Monographs',
          title: a.title,
          subtitle: `${a.disciplineName} · Open in Monograph Reader Window`,
          icon: 'article',
          run: () => onOpenArticle(a.id),
        });
      }
    }

    // 6. Languages
    if (lower.length >= 2) {
      const langs = WORLD_LANGUAGES.filter(
        (l) =>
          l.name.toLowerCase().includes(lower) ||
          l.nativeName.toLowerCase().includes(lower) ||
          l.code.toLowerCase() === lower
      ).slice(0, 4);
      for (const l of langs) {
        list.push({
          id: `lang-${l.code}`,
          group: 'Languages',
          title: `Switch Language: ${l.name} (${l.nativeName})`,
          subtitle: `Update global interface & AI voice language (${l.code})`,
          icon: 'lang',
          run: () => onChangeLanguage(l.code),
        });
      }
    }

    return list;
  }, [query, macros, bootstrap, darkMode, openWindow, applyLayoutPreset, startAutonomousGoal, setDesktopMode, onOpenArticle, onChangeLanguage, onToggleTheme]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((p) => (items.length === 0 ? 0 : (p + 1) % items.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((p) => (items.length === 0 ? 0 : (p - 1 + items.length) % items.length));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].run();
      onClose();
    }
  };

  const renderIcon = (kind: SpotlightItem['icon']) => {
    switch (kind) {
      case 'agent':
        return <Sparkles className="w-4 h-4 text-cyan-500 shrink-0" />;
      case 'macro':
        return <Play className="w-4 h-4 text-emerald-500 shrink-0" />;
      case 'python':
        return <Code2 className="w-4 h-4 text-cyan-500 shrink-0" />;
      case 'composer':
        return <FileText className="w-4 h-4 text-amber-500 shrink-0" />;
      case 'lab':
        return <FlaskConical className="w-4 h-4 text-cyan-500 shrink-0" />;
      case 'article':
        return <BookOpen className="w-4 h-4 text-slate-400 shrink-0" />;
      case 'lang':
        return <Globe className="w-4 h-4 text-emerald-500 shrink-0" />;
      default:
        return <LayoutGrid className="w-4 h-4 text-slate-400 shrink-0" />;
    }
  };

  let lastGroup = '';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 dark:bg-black/75 backdrop-blur-xs flex items-start justify-center pt-[9vh] px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command OS Spotlight Launcher"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E131D] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-cyan-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Command OS AI goal, open window, replay macro, or jump to monograph..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Spotlight"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-1">
          {items.map((item, idx) => {
            const showHeader = item.group !== lastGroup;
            lastGroup = item.group;
            const selected = idx === activeIndex;
            return (
              <React.Fragment key={item.id}>
                {showHeader && (
                  <div className="px-3 pt-2.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {item.group}
                  </div>
                )}
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {renderIcon(item.icon)}
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-medium truncate">{item.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  {selected && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-cyan-600 dark:text-cyan-400 shrink-0">
                      <Activity className="w-3 h-3" />
                      Enter
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#07090E] flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span>↑↓ Navigate · Enter Execute · ⌘K Toggle Spotlight</span>
          <span>Live Screen Telemetry Armed</span>
        </div>
      </div>
    </div>
  );
};

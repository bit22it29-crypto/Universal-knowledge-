import {
  BookOpen,
  Check,
  ExternalLink,
  FileText,
  FlaskConical,
  Globe,
  Layers,
  Mic,
  Save,
  ScrollText,
  Send,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getLanguageOption } from '../../shared/languages.ts';
import {
  SupportedLanguage,
  SynthesisBrief,
  SynthesisCitation,
  WorkspaceContextSnapshot,
  WorkspaceDocument,
} from '../../shared/types.ts';
import { useWorkstation } from '../context/WorkstationContext.tsx';
import { api, ApiError } from '../lib/api.ts';

interface AiAssistantViewProps {
  language: SupportedLanguage;
  initialPrompt?: string;
  initialDocumentId?: string;
  promptNonce?: number;
  activeStudyRoomId?: string;
  onOpenArticle: (id: string) => void;
  onStartOralExam?: (topic: string) => void;
  onStudyNoteSynced?: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isErrorNotice?: boolean;
  citedArticles?: Array<{ id: string; title: string; disciplineName: string; epistemicStatus: string }>;
  citedPapers?: Array<{ id: string; title: string; doi?: string; sourceUrl: string }>;
  webSources?: Array<{ title: string; url: string }>;
}

const STARTER_PROMPTS = [
  'How does consciousness emerge from the human brain?',
  'What is the relationship between quantum mechanics and information theory?',
  'How does the Bohr effect shift oxygen-hemoglobin binding in tissues?',
  'Compare Global Neuronal Workspace Theory and Integrated Information Theory.',
];

const BRIEF_STARTERS = [
  'Synthesize experimental evidence and open questions on Quantum Decoherence in Macroscopic Systems',
  'Compare CRISPR prime editing mechanisms against base editing with primary literature',
  'Connect Keplerian orbital perturbations to General Relativistic perihelion precession',
];

function renderCitedLine(
  text: string,
  citations: SynthesisCitation[],
  selectedCiteIndex: number | null,
  onSelectCite: (idx: number) => void
) {
  const parts = text.split(/(\[\d+\])/g);
  return parts.map((part, i) => {
    const match = part.match(/^\[(\d+)\]$/);
    if (!match) return <React.Fragment key={i}>{part}</React.Fragment>;
    const num = Number(match[1]);
    const cite = citations.find((c) => c.index === num);
    const active = selectedCiteIndex === num;
    return (
      <button
        key={i}
        type="button"
        onClick={() => onSelectCite(num)}
        title={cite ? `${cite.title} (${cite.venue || cite.sourceType})` : `Citation ${num}`}
        className={`inline-flex items-center justify-center mx-0.5 px-1.5 py-0 text-[10px] font-mono rounded border align-super cursor-pointer transition-colors ${
          active
            ? 'border-cyan-500 bg-cyan-500 text-slate-950 font-semibold'
            : cite
              ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20'
              : 'border-slate-300 dark:border-slate-700 text-slate-500'
        }`}
      >
        {num}
      </button>
    );
  });
}

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({
  language,
  initialPrompt,
  initialDocumentId,
  promptNonce,
  activeStudyRoomId = 'quantum-foundations',
  onOpenArticle,
  onStartOralExam,
  onStudyNoteSynced,
}) => {
  const {
    contextSnapshot,
    briefs,
    saveBrief,
    deleteBrief,
    insertBriefIntoComposer,
  } = useWorkstation();

  const [studioMode, setStudioMode] = useState<'brief' | 'chat'>('brief');

  // Context injection toggles
  const [includeArticleCtx, setIncludeArticleCtx] = useState(true);
  const [includeLabCtx, setIncludeLabCtx] = useState(true);
  const [includeRoomCtx, setIncludeRoomCtx] = useState(true);

  const effectiveContextSnapshot = useMemo<WorkspaceContextSnapshot>(
    () => ({
      activeView: contextSnapshot.activeView,
      language,
      activeArticle: includeArticleCtx ? contextSnapshot.activeArticle : undefined,
      activeLab: includeLabCtx ? contextSnapshot.activeLab : undefined,
      activeStudyRoom: includeRoomCtx ? contextSnapshot.activeStudyRoom : undefined,
      activePaperTitle: contextSnapshot.activePaperTitle,
    }),
    [contextSnapshot, language, includeArticleCtx, includeLabCtx, includeRoomCtx]
  );

  // Brief Studio state
  const [briefQuery, setBriefQuery] = useState('');
  const [briefUrlsText, setBriefUrlsText] = useState('');
  const [includeWebBrief, setIncludeWebBrief] = useState(true);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefPhase, setBriefPhase] = useState<{ phase: string; message: string } | null>(null);
  const [activeBrief, setActiveBrief] = useState<SynthesisBrief | null>(null);
  const [briefEngine, setBriefEngine] = useState<string>('');
  const [selectedCiteIndex, setSelectedCiteIndex] = useState<number | null>(null);
  const [briefSavedNotice, setBriefSavedNotice] = useState<string | null>(null);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [deepJobId, setDeepJobId] = useState<string | null>(null);
  const [deepJobStatus, setDeepJobStatus] = useState<string | null>(null);

  // Chat Q&A state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'standard' | 'compare' | 'learning_path' | 'research_synthesis' | 'explain_equation'>(
    'standard'
  );
  const [useWebGrounding, setUseWebGrounding] = useState(false);
  const [documents, setDocuments] = useState<WorkspaceDocument[]>([]);
  const [selectedDocId, setSelectedDocId] = useState(initialDocumentId || '');
  const [loading, setLoading] = useState(false);

  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;
  const loadingRef = useRef(loading);
  loadingRef.current = loading;
  const lastProcessedNonceRef = useRef<number>(0);

  useEffect(() => {
    api.getWorkspace().then((ws) => setDocuments(ws.documents)).catch(() => {});
  }, []);

  useEffect(() => {
    if (initialDocumentId !== undefined) {
      setSelectedDocId(initialDocumentId);
      if (initialDocumentId) setStudioMode('chat');
    }
  }, [initialDocumentId]);

  const sendQuestion = async (questionText: string, docIdOverride?: string) => {
    const clean = questionText.trim();
    if (!clean || loadingRef.current) return;

    const effectiveDocId = docIdOverride !== undefined ? docIdOverride : selectedDocId;
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: clean };
    const nextHistory = [...messagesRef.current, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    loadingRef.current = true;

    try {
      const res = await api.askAi({
        question: clean,
        history: nextHistory
          .filter((m) => !m.isErrorNotice)
          .slice(-6)
          .map((m) => ({ role: m.role, text: m.text })),
        language,
        mode,
        useWebGrounding,
        documentId: effectiveDocId || undefined,
        contextSnapshot: effectiveContextSnapshot,
      });

      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.answer,
        citedArticles: res.citedArticles,
        citedPapers: res.citedPapers,
        webSources: res.webSources,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      const citedArticles = (apiErr?.data?.citedArticles as ChatMessage['citedArticles']) || [];
      const citedPapers = (apiErr?.data?.citedPapers as ChatMessage['citedPapers']) || [];
      const msg = err instanceof Error ? err.message : 'Unable to reach AI Knowledge Assistant.';

      const fallbackMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        isErrorNotice: true,
        text: `${msg}${
          citedArticles.length > 0 || citedPapers.length > 0
            ? '\n\nMatching verified monographs and academic papers retrieved locally from the repository are linked below.'
            : ''
        }`,
        citedArticles,
        citedPapers,
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setLoading(false);
      loadingRef.current = false;
    }
  };

  useEffect(() => {
    if (initialPrompt && promptNonce && promptNonce !== lastProcessedNonceRef.current) {
      lastProcessedNonceRef.current = promptNonce;
      setStudioMode('chat');
      sendQuestion(initialPrompt, initialDocumentId || '');
    }
  }, [promptNonce, initialPrompt, initialDocumentId]);

  const handleSynthesizeBrief = async (customQuery?: string) => {
    const q = (customQuery ?? briefQuery).trim();
    if (!q || briefLoading) return;
    setBriefQuery(q);
    setBriefLoading(true);
    setBriefError(null);
    setBriefSavedNotice(null);
    setSelectedCiteIndex(null);
    setBriefPhase({ phase: 'retrieving', message: 'Connecting to repository corpus and open archives...' });

    const urls = briefUrlsText
      .split(/[\s,\n]+/)
      .map((u) => u.trim())
      .filter((u) => /^https?:\/\//i.test(u));

    try {
      const res = await api.synthesizeBriefStream(
        {
          query: q,
          language,
          contextSnapshot: effectiveContextSnapshot,
          includeWeb: includeWebBrief,
          urls,
        },
        (phase, message) => setBriefPhase({ phase, message })
      );
      setActiveBrief(res.brief);
      setBriefEngine(res.engine);
      setBriefPhase(null);
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : 'Unable to synthesize research brief.');
      setBriefPhase(null);
    } finally {
      setBriefLoading(false);
    }
  };

  const handleLaunchDeepResearch = async () => {
    const q = briefQuery.trim();
    if (!q) return;
    setBriefError(null);
    try {
      const started = await api.startDeepResearch({ query: q, contextSnapshot: effectiveContextSnapshot });
      setDeepJobId(started.interactionId);
      setDeepJobStatus(started.status);
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : 'Deep Research agent unavailable.');
    }
  };

  const handlePollDeepResearch = async () => {
    if (!deepJobId) return;
    try {
      const res = await api.pollDeepResearch(deepJobId);
      setDeepJobStatus(res.status);
      if (res.status === 'completed' && res.reportText) {
        setActiveBrief({
          id: `deep-${Date.now()}`,
          title: briefQuery.trim().slice(0, 88) || 'Deep Research Report',
          query: briefQuery.trim(),
          summaryMarkdown: res.reportText,
          epistemicVerdict: 'Deep Research Agent Report',
          contextLabel: 'Multi-Step Autonomous Web & Academic Synthesis',
          citations: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
          syncStatus: 'local',
        });
        setBriefEngine('Gemini Deep Research Agent');
        setDeepJobId(null);
      }
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : 'Unable to poll Deep Research job.');
    }
  };

  const handleSaveBrief = async () => {
    if (!activeBrief) return;
    await saveBrief(activeBrief);
    setBriefSavedNotice('Saved to offline IndexedDB & cloud sync queue.');
    setTimeout(() => setBriefSavedNotice(null), 2600);
  };

  const handlePushToStudyRoom = async () => {
    if (!activeBrief) return;
    await api.addStudyNote(activeStudyRoomId, {
      title: `Brief: ${activeBrief.title}`,
      content: activeBrief.summaryMarkdown.slice(0, 1200),
      linkedArticleId: contextSnapshot.activeArticle?.id,
    });
    onStudyNoteSynced?.();
    setBriefSavedNotice(`Pushed key takeaways to Study Room #${activeStudyRoomId}.`);
    setTimeout(() => setBriefSavedNotice(null), 2600);
  };

  const selectedCitation = useMemo(
    () => (activeBrief && selectedCiteIndex ? activeBrief.citations.find((c) => c.index === selectedCiteIndex) : null),
    [activeBrief, selectedCiteIndex]
  );

  return (
    <div className="space-y-6 pb-16">
      {/* Studio Header + Active Workspace Context Bus Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-widest text-cyan-600 dark:text-cyan-400">
              Context-Aware Research Intelligence · Verified Provenance
            </p>
            <h1 className="text-2xl sm:text-3xl font-display font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              AI Research Synthesis &amp; Command Studio
            </h1>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 bg-slate-50 dark:bg-[#07090E] w-fit">
            <button
              type="button"
              onClick={() => setStudioMode('brief')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                studioMode === 'brief'
                  ? 'bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Cited Synthesis Briefs
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('chat')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                studioMode === 'chat'
                  ? 'bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Knowledge Chat &amp; Docs
            </button>
          </div>
        </div>

        {/* Live Workspace Context Bus Strip */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
            Live Context Bus:
          </span>

          {contextSnapshot.activeArticle ? (
            <button
              type="button"
              onClick={() => setIncludeArticleCtx((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono text-[11px] cursor-pointer transition-colors ${
                includeArticleCtx
                  ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-400 line-through'
              }`}
            >
              <BookOpen className="w-3 h-3" />
              <span>Article: {contextSnapshot.activeArticle.title}</span>
            </button>
          ) : (
            <span className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-400">
              No active monograph
            </span>
          )}

          {contextSnapshot.activeLab ? (
            <button
              type="button"
              onClick={() => setIncludeLabCtx((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono text-[11px] cursor-pointer transition-colors ${
                includeLabCtx
                  ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-400 line-through'
              }`}
            >
              <FlaskConical className="w-3 h-3" />
              <span>Lab: {contextSnapshot.activeLab.presetName}</span>
            </button>
          ) : (
            <span className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-400">
              No active lab preset
            </span>
          )}

          {contextSnapshot.activeStudyRoom && (
            <button
              type="button"
              onClick={() => setIncludeRoomCtx((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono text-[11px] cursor-pointer transition-colors ${
                includeRoomCtx
                  ? 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-400 line-through'
              }`}
            >
              <Users className="w-3 h-3" />
              <span>Room: #{contextSnapshot.activeStudyRoom.id}</span>
            </button>
          )}
        </div>
      </div>

      {/* MODE 1: MULTI-SOURCE CITED SYNTHESIS BRIEF STUDIO */}
      {studioMode === 'brief' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 4: Query Config + Saved Briefs */}
          <aside className="lg:col-span-4 space-y-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Research Synthesis Prompt
                </label>
                <textarea
                  rows={3}
                  value={briefQuery}
                  onChange={(e) => setBriefQuery(e.target.value)}
                  placeholder="Enter a cross-disciplinary research question or synthesize active monograph & lab data..."
                  className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Specific URLs to Verify (Optional)
                </label>
                <input
                  type="text"
                  value={briefUrlsText}
                  onChange={(e) => setBriefUrlsText(e.target.value)}
                  placeholder="https://arxiv.org/abs/... (comma separated)"
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeWebBrief}
                  onChange={(e) => setIncludeWebBrief(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700"
                />
                <Globe className="w-3.5 h-3.5 text-cyan-500" />
                <span>Ground with Live Web &amp; Open Archives</span>
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={briefLoading || !briefQuery.trim()}
                  onClick={() => void handleSynthesizeBrief()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{briefLoading ? 'Synthesizing...' : 'Generate Cited Brief'}</span>
                </button>
                <button
                  type="button"
                  disabled={!briefQuery.trim()}
                  onClick={() => void handleLaunchDeepResearch()}
                  title="Requires server GEMINI_API_KEY"
                  className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-cyan-500/60 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  Deep Research
                </button>
              </div>

              {deepJobId && (
                <div className="p-3 rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-xs flex items-center justify-between gap-2">
                  <span className="font-mono text-cyan-700 dark:text-cyan-300">
                    Deep Job: {deepJobStatus || 'running'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handlePollDeepResearch()}
                    className="px-2 py-1 rounded bg-cyan-600 text-white text-[11px] font-mono cursor-pointer"
                  >
                    Check Status
                  </button>
                </div>
              )}
            </div>

            {/* Brief Templates */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Quick Synthesis Prompts
              </div>
              {BRIEF_STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void handleSynthesizeBrief(s)}
                  className="w-full text-left p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 hover:border-cyan-500/60 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>

            {/* Persisted Cloud/Offline Briefs */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <span>Saved Briefs ({briefs.length})</span>
                <span>IndexedDB + Cloud</span>
              </div>
              {briefs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No saved research briefs yet. Generate a brief above and click Save.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {briefs.map((b) => (
                    <div
                      key={b.id}
                      className={`p-2.5 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                        activeBrief?.id === b.id
                          ? 'border-cyan-500 bg-cyan-500/10'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveBrief(b);
                          setSelectedCiteIndex(null);
                        }}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">{b.title}</div>
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                          {b.citations.length} citations · {b.syncStatus || 'local'}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteBrief(b.id)}
                        aria-label="Delete saved brief"
                        className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>

          {/* Right 8: Rendered Brief + Clickable Citation Inspector */}
          <section className="lg:col-span-8 space-y-5">
            {briefPhase && (
              <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-cyan-700 dark:text-cyan-300">
                  <span className="uppercase tracking-wider">Phase: {briefPhase.phase}</span>
                  <span>Streaming Verified Sources</span>
                </div>
                <div className="text-xs text-slate-700 dark:text-slate-200">{briefPhase.message}</div>
              </div>
            )}

            {briefError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300">
                {briefError}
              </div>
            )}

            {activeBrief ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                      <span className="px-2 py-0.5 rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                        {activeBrief.epistemicVerdict}
                      </span>
                      {briefEngine && <span className="text-slate-500 dark:text-slate-400">{briefEngine}</span>}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-editorial font-semibold text-slate-900 dark:text-slate-100">
                      {activeBrief.title}
                    </h2>
                    {activeBrief.contextLabel && (
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        Context: {activeBrief.contextLabel}
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Toolbar */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSaveBrief()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-cyan-500" />
                    <span>Save Brief</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void insertBriefIntoComposer(activeBrief)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
                  >
                    <ScrollText className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Insert into LaTeX Paper</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePushToStudyRoom()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5 text-amber-500" />
                    <span>Push to Study Room #{activeStudyRoomId}</span>
                  </button>
                  {onStartOralExam && (
                    <button
                      type="button"
                      onClick={() => onStartOralExam(activeBrief.title)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>Start Oral Exam on Brief</span>
                    </button>
                  )}
                </div>

                {briefSavedNotice && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-600 dark:text-emerald-400">
                    <Check className="w-3.5 h-3.5" />
                    <span>{briefSavedNotice}</span>
                  </div>
                )}

                {/* Brief Body with Inline Clickable [n] Citation Badges */}
                <div className="space-y-3 text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-200">
                  {activeBrief.summaryMarkdown.split('\n').map((line, lineIdx) => {
                    const trimmed = line.trim();
                    if (!trimmed) return <div key={lineIdx} className="h-1" />;
                    if (trimmed.startsWith('### ')) {
                      return (
                        <h3 key={lineIdx} className="text-base font-display font-semibold text-cyan-700 dark:text-cyan-300 pt-2">
                          {renderCitedLine(trimmed.slice(4), activeBrief.citations, selectedCiteIndex, setSelectedCiteIndex)}
                        </h3>
                      );
                    }
                    if (trimmed.startsWith('## ')) {
                      return (
                        <h3 key={lineIdx} className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100 pt-2">
                          {renderCitedLine(trimmed.slice(3), activeBrief.citations, selectedCiteIndex, setSelectedCiteIndex)}
                        </h3>
                      );
                    }
                    return (
                      <p key={lineIdx}>
                        {renderCitedLine(trimmed, activeBrief.citations, selectedCiteIndex, setSelectedCiteIndex)}
                      </p>
                    );
                  })}
                </div>

                {/* Selected Citation Verification Inspector */}
                {selectedCitation && (
                  <div className="p-4 rounded-xl border border-cyan-500/50 bg-cyan-500/5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono text-cyan-700 dark:text-cyan-300">
                      <span>
                        Citation [{selectedCitation.index}] · {selectedCitation.sourceType.toUpperCase()}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedCiteIndex(null)}
                        className="underline cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {selectedCitation.title}
                    </div>
                    {selectedCitation.venue && (
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400">{selectedCitation.venue}</div>
                    )}
                    {selectedCitation.snippet && (
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {selectedCitation.snippet}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-3 pt-1">
                      {selectedCitation.articleId && (
                        <button
                          type="button"
                          onClick={() => onOpenArticle(selectedCitation.articleId!)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Open Repository Monograph</span>
                        </button>
                      )}
                      {selectedCitation.url && (
                        <a
                          href={selectedCitation.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Verify Primary Source URL</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {/* Complete Reference Footnotes */}
                {activeBrief.citations.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Verified Source Ledger ({activeBrief.citations.length})
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {activeBrief.citations.map((c) => (
                        <button
                          key={c.index}
                          type="button"
                          onClick={() => setSelectedCiteIndex(c.index)}
                          className={`text-left p-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                            selectedCiteIndex === c.index
                              ? 'border-cyan-500 bg-cyan-500/10'
                              : 'border-slate-200 dark:border-slate-800 hover:border-cyan-500/50'
                          }`}
                        >
                          <div className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400">
                            [{c.index}] {c.venue || c.sourceType}
                          </div>
                          <div className="font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
                            {c.title}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-12 text-center space-y-3">
                <p className="font-editorial text-2xl text-slate-900 dark:text-slate-100">
                  Synthesize multi-source briefs with inline citation provenance.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
                  Combine repository monographs, peer-reviewed DOIs from OpenAlex/arXiv/PubMed, live web grounding, and your currently active Lab or Article context into exportable briefs.
                </p>
              </div>
            )}
          </section>
        </div>
      )}

      {/* MODE 2: CONVERSATIONAL KNOWLEDGE CHAT & DOCUMENT Q&A */}
      {studioMode === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <aside className="lg:col-span-4 space-y-5">
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  Synthesis Mode
                </label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as typeof mode)}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                >
                  <option value="standard">Cross-Disciplinary Q&amp;A</option>
                  <option value="compare">Compare Theories &amp; Evidence</option>
                  <option value="explain_equation">Explain Mathematical Equations</option>
                  <option value="learning_path">Generate Personalized Learning Path</option>
                  <option value="research_synthesis">Academic Research Synthesis</option>
                </select>
              </div>

              {documents.length > 0 && (
                <div className="space-y-2">
                  <label className="block text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                    Ground in Workspace Document
                  </label>
                  <select
                    value={selectedDocId}
                    onChange={(e) => setSelectedDocId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  >
                    <option value="">Repository Knowledge Base Only</option>
                    {documents.map((d) => (
                      <option key={d.id} value={d.id}>
                        Document: {d.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <label className="flex items-center gap-2.5 text-xs text-stone-700 dark:text-slate-300 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useWebGrounding}
                  onChange={(e) => setUseWebGrounding(e.target.checked)}
                  className="rounded border-stone-300 dark:border-slate-700"
                />
                <Globe className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>Prioritize live internet research grounding</span>
              </label>
              <div className="pt-2 border-t border-stone-100 dark:border-slate-800/80 text-xs text-stone-500 dark:text-slate-400">
                Response language:{' '}
                <span className="font-medium text-stone-800 dark:text-slate-200">
                  {getLanguageOption(language).nativeName} ({getLanguageOption(language).name})
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-2.5">
              <div className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Multidisciplinary Questions
              </div>
              {STARTER_PROMPTS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => void sendQuestion(sp)}
                  className="w-full text-left p-2.5 text-xs rounded-lg border border-stone-200 dark:border-slate-800 hover:border-cyan-500/60 transition-colors text-stone-700 dark:text-slate-300 cursor-pointer"
                >
                  {sp}
                </button>
              ))}
            </div>
          </aside>

          <section className="lg:col-span-8 flex flex-col rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] min-h-[560px]">
            <div className="flex-1 p-6 space-y-6 overflow-y-auto max-h-[580px]">
              {messages.length === 0 ? (
                <div className="py-16 text-center space-y-3 max-w-md mx-auto">
                  <p className="font-display text-xl text-stone-900 dark:text-slate-100">
                    Ask across any discipline.
                  </p>
                  <p className="text-sm text-stone-500 dark:text-slate-400">
                    Responses automatically inject your enabled Workspace Context (open article, active lab parameters, and study room) alongside repository monographs and scholarly papers.
                  </p>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    dir={m.role === 'assistant' && getLanguageOption(language).rtl ? 'rtl' : 'ltr'}
                    className={`space-y-3 ${
                      m.role === 'user'
                        ? 'ml-auto max-w-xl bg-stone-100 dark:bg-slate-800/80 p-4 rounded-xl'
                        : 'border-b border-stone-100 dark:border-slate-800/80 pb-6 last:border-0'
                    }`}
                  >
                    <div className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                      {m.role === 'user'
                        ? 'Inquiry'
                        : m.isErrorNotice
                          ? 'Repository Retrieval Notice'
                          : `Grounded Synthesis · Language: ${language.toUpperCase()}`}
                    </div>
                    <div
                      className={`text-sm sm:text-base leading-relaxed whitespace-pre-wrap ${
                        m.isErrorNotice ? 'text-amber-700 dark:text-amber-300' : 'text-stone-800 dark:text-slate-200'
                      }`}
                    >
                      {m.text}
                    </div>

                    {m.citedArticles && m.citedArticles.length > 0 && (
                      <div className="pt-2 space-y-1.5">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                          Retrieved Repository Monographs
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {m.citedArticles.map((ca) => (
                            <button
                              key={ca.id}
                              type="button"
                              onClick={() => onOpenArticle(ca.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
                            >
                              <BookOpen className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                              <span>{ca.title}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {m.citedPapers && m.citedPapers.length > 0 && (
                      <div className="pt-1 space-y-1">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                          Matched Academic Papers
                        </div>
                        {m.citedPapers.map((cp) => (
                          <a
                            key={cp.id}
                            href={cp.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1.5 text-xs text-cyan-700 dark:text-cyan-400 hover:underline"
                          >
                            <FileText className="w-3 h-3 shrink-0" />
                            <span>{cp.title}</span>
                            {cp.doi && <span className="font-mono opacity-75">({cp.doi})</span>}
                          </a>
                        ))}
                      </div>
                    )}

                    {m.webSources && m.webSources.length > 0 && (
                      <div className="pt-1 space-y-1">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                          Web Grounding Sources
                        </div>
                        {m.webSources.map((ws, idx) => (
                          <a
                            key={idx}
                            href={ws.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1.5 text-xs text-cyan-700 dark:text-cyan-400 hover:underline"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span>{ws.title}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
              {loading && (
                <div className="text-xs font-mono text-cyan-600 dark:text-cyan-400">
                  Retrieving knowledge records and synthesizing response...
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendQuestion(input);
              }}
              className="p-4 border-t border-stone-200 dark:border-slate-800 flex gap-2 items-center"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask a cross-disciplinary question, request a comparison, or analyze an equation..."
                className="flex-1 px-4 py-2.5 text-sm rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                <span>Synthesize</span>
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
};

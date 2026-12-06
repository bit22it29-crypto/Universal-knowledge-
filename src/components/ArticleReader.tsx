import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Brain,
  Check,
  Copy,
  Download,
  ExternalLink,
  Languages,
  MessageSquare,
  RefreshCw,
  Send,
  Square,
  Volume2,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { WORLD_LANGUAGES, getLanguageOption } from '../../shared/languages.ts';
import {
  DiscussionComment,
  KnowledgeArticle,
  ReadingMode,
  SupportedLanguage,
} from '../../shared/types.ts';
import { useWorkstation } from '../context/WorkstationContext.tsx';
import { api } from '../lib/api.ts';
import {
  exportMonographMarkdown,
  formatArticleApa,
  formatArticleBibTeX,
  pickVoiceForLocale,
  resolveSpeechLocale,
} from '../lib/exportUtils.ts';

interface ArticleReaderProps {
  articleId: string;
  initialArticle?: KnowledgeArticle;
  bookmarked: boolean;
  language: SupportedLanguage;
  onChangeLanguage?: (lang: SupportedLanguage) => void;
  onToggleBookmark: (articleId: string) => void;
  onBack: () => void;
  onOpenArticle: (id: string) => void;
  onAskAi: (question: string) => void;
  onStartOralExam?: (topic: string) => void;
  speechCommand?: { nonce: number; action: 'read_article' | 'stop_speaking' } | null;
}

interface TranslatedMonographState {
  language: string;
  translatedTitle: string;
  translatedShortDefinition: string;
  translatedActiveProse: string;
  translatedDetailedExplanation: string;
  translatedHistoricalDevelopment: string;
  translatedPrinciples: string[];
  translatedApplications: string[];
  translatedOpenQuestions: string[];
  translationNotice?: string;
}

const READING_LABELS: { id: ReadingMode; label: string }[] = [
  { id: 'eli10', label: "Explain Like I'm 10" },
  { id: 'beginner', label: 'Beginner' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
  { id: 'university', label: 'University' },
  { id: 'researcher', label: 'Researcher' },
];

export const ArticleReader: React.FC<ArticleReaderProps> = ({
  articleId,
  initialArticle,
  bookmarked,
  language,
  onChangeLanguage,
  onToggleBookmark,
  onBack,
  onOpenArticle,
  onAskAi,
  onStartOralExam,
  speechCommand,
}) => {
  const { setActiveArticleContext } = useWorkstation();
  const [article, setArticle] = useState<KnowledgeArticle | null>(initialArticle || null);
  const [discussions, setDiscussions] = useState<DiscussionComment[]>([]);
  const [loading, setLoading] = useState(!initialArticle);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [readingMode, setReadingMode] = useState<ReadingMode>('intermediate');
  const [translated, setTranslated] = useState<TranslatedMonographState | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [enrichNotice, setEnrichNotice] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [copiedCite, setCopiedCite] = useState<string | null>(null);
  const translationCacheRef = useRef<Map<string, TranslatedMonographState>>(new Map());

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      setScrollProgress(Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    setTranslated(null);
    setShowOriginal(false);
    setActionError(null);
    setLoadError(null);
    setEnrichNotice(null);
    setImgFailed(false);

    if (initialArticle && initialArticle.id === articleId) {
      setArticle(initialArticle);
      setLoading(false);
      let cancelled = false;
      api
        .getCommunity()
        .then((res) => {
          if (!cancelled) setDiscussions(res.discussions.filter((d) => d.articleId === articleId));
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }

    let cancelled = false;
    setLoading(true);
    api
      .getArticle(articleId)
      .then((res) => {
        if (!cancelled) {
          setArticle(res.article);
          setDiscussions(res.discussions);
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Unable to load article.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [articleId, initialArticle]);

  useEffect(() => {
    if (!article) return;
    setActiveArticleContext({
      id: article.id,
      title: article.title,
      disciplineName: article.disciplineName,
      subdisciplineName: article.subdisciplineName,
      shortDefinition: article.shortDefinition,
      epistemicStatus: article.epistemicStatus,
    });
    return () => {
      setActiveArticleContext(undefined);
    };
  }, [article, setActiveArticleContext]);

  const runFullTranslation = async (targetLang: string, mode: ReadingMode, force = false) => {
    if (!article || targetLang.toLowerCase() === 'en') {
      setTranslated(null);
      return;
    }
    const cacheKey = `${article.id}::${mode}::${targetLang}`;
    const cached = !force ? translationCacheRef.current.get(cacheKey) : undefined;
    if (cached) {
      setTranslated(cached);
      return;
    }
    setActionError(null);
    setTranslating(true);
    try {
      const res = await api.translateFullArticle(article.id, targetLang, mode);
      translationCacheRef.current.set(cacheKey, res);
      setTranslated(res);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setTranslating(false);
    }
  };

  useEffect(() => {
    if (!article) return;
    if (language.toLowerCase() === 'en') {
      setTranslated(null);
      setShowOriginal(false);
      return;
    }
    if (!showOriginal) {
      runFullTranslation(language, readingMode);
    }
  }, [article?.id, language, readingMode, showOriginal]);

  useEffect(() => {
    if (!speechCommand || !article || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speechCommand.action === 'stop_speaking') {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    } else if (speechCommand.action === 'read_article') {
      window.speechSynthesis.cancel();
      const canUseTrans =
        Boolean(translated) &&
        !showOriginal &&
        language.toLowerCase() !== 'en' &&
        translated!.language.toLowerCase() === language.toLowerCase().replace(/^zh$/, 'zh-cn');
      const titleText = canUseTrans ? translated!.translatedTitle : article.title;
      const defText = canUseTrans ? translated!.translatedShortDefinition : article.shortDefinition;
      const proseText = canUseTrans
        ? translated!.translatedActiveProse
        : article.readingModes[readingMode] || article.detailedExplanation;
      const utterance = new SpeechSynthesisUtterance(`${titleText}. ${defText} ${proseText.slice(0, 2200)}`);
      const locale = resolveSpeechLocale(language);
      utterance.lang = locale;
      const voice = pickVoiceForLocale(locale);
      if (voice) utterance.voice = voice;
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(utterance);
    }
  }, [speechCommand?.nonce]);

  const handleTranslate = () => {
    if (language.toLowerCase() === 'en') return;
    if (translated && !showOriginal) {
      setShowOriginal(true);
    } else {
      setShowOriginal(false);
      runFullTranslation(language, readingMode, !translated);
    }
  };

  const handleEnrichLive = async () => {
    if (!article || enriching) return;
    setActionError(null);
    setEnrichNotice(null);
    setEnriching(true);
    try {
      const res = await api.enrichArticle(article.id);
      setArticle(res.article);
      setDiscussions(res.discussions);
      setImgFailed(false);
      setEnrichNotice(
        `Enriched from live internet archives: ${res.article.citations.length} citations and ${res.article.furtherReading.length} books/references indexed.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to enrich monograph from open internet.');
    } finally {
      setEnriching(false);
    }
  };

  const handlePostDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!article) return;
    if (!commentBody.trim()) {
      setActionError('Please enter a comment before posting.');
      return;
    }
    setActionError(null);
    setPostingComment(true);
    try {
      const added = await api.postDiscussion({ articleId: article.id, body: commentBody });
      setDiscussions((prev) => [added, ...prev]);
      setCommentBody('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to post discussion comment.');
    } finally {
      setPostingComment(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-stone-500 dark:text-slate-400">
        Loading monograph and verified citations...
      </div>
    );
  }

  if (loadError || !article) {
    return (
      <div className="p-8 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] space-y-4">
        <p className="text-sm text-rose-600 dark:text-rose-400">{loadError || 'Article not found.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 cursor-pointer"
        >
          Return to Explore
        </button>
      </div>
    );
  }

  const langMeta = getLanguageOption(language);
  const usingTranslation =
    Boolean(translated) &&
    !showOriginal &&
    language.toLowerCase() !== 'en' &&
    translated!.language.toLowerCase() === language.toLowerCase().replace(/^zh$/, 'zh-cn');

  const activeTitle = usingTranslation ? translated!.translatedTitle : article.title;
  const activeShortDefinition = usingTranslation ? translated!.translatedShortDefinition : article.shortDefinition;
  const activeLevelProse = usingTranslation
    ? translated!.translatedActiveProse
    : article.readingModes[readingMode] || article.detailedExplanation;
  const activeDetailedExplanation = usingTranslation
    ? translated!.translatedDetailedExplanation
    : article.detailedExplanation;
  const activeHistoricalDevelopment = usingTranslation
    ? translated!.translatedHistoricalDevelopment
    : article.historicalDevelopment;
  const activePrinciples =
    usingTranslation && translated!.translatedPrinciples.length > 0
      ? translated!.translatedPrinciples
      : article.fundamentalPrinciples;
  const activeApplications =
    usingTranslation && translated!.translatedApplications.length > 0
      ? translated!.translatedApplications
      : article.practicalApplications;
  const activeOpenQuestions =
    usingTranslation && translated!.translatedOpenQuestions.length > 0
      ? translated!.translatedOpenQuestions
      : article.controversiesAndOpenQuestions;

  const totalWords = [
    activeShortDefinition,
    activeLevelProse,
    activeDetailedExplanation,
    activeHistoricalDevelopment,
  ]
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const readingMinutes = Math.max(2, Math.round(totalWords / 210));

  const handleToggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setActionError('Speech playback is not supported in this browser.');
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      `${activeTitle}. ${activeShortDefinition} ${activeLevelProse.slice(0, 2200)}`
    );
    const locale = resolveSpeechLocale(language);
    utterance.lang = locale;
    const voice = pickVoiceForLocale(locale);
    if (voice) utterance.voice = voice;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleCopyCitation = async (format: 'bibtex' | 'apa') => {
    const text = format === 'bibtex' ? formatArticleBibTeX(article) : formatArticleApa(article);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCite(format);
      setTimeout(() => setCopiedCite(null), 2200);
    } catch {
      setActionError('Unable to copy citation to clipboard.');
    }
  };

  const handleDownloadMarkdown = () => {
    const md = exportMonographMarkdown(article, {
      title: activeTitle,
      shortDefinition: activeShortDefinition,
      detailedExplanation: activeDetailedExplanation,
      historicalDevelopment: activeHistoricalDevelopment,
      principles: activePrinciples,
      applications: activeApplications,
      openQuestions: activeOpenQuestions,
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${article.slug}-${usingTranslation ? language : 'en'}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="pb-16 space-y-8 relative">
      {/* Subtle 2px Viewport Reading Progress Hairline */}
      <div className="fixed top-0 left-0 right-0 h-0.5 bg-transparent z-40 pointer-events-none">
        <div
          className="h-full bg-cyan-500 transition-[width] duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 dark:border-slate-800 pb-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-100 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {onChangeLanguage && (
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0E131D]">
              <Languages className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <select
                value={language}
                onChange={(e) => {
                  setShowOriginal(false);
                  onChangeLanguage(e.target.value);
                }}
                aria-label="Translate monograph language"
                className="bg-transparent text-xs text-stone-800 dark:text-slate-200 focus:outline-none cursor-pointer max-w-[175px]"
              >
                {WORLD_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-white dark:bg-[#0E131D]">
                    {l.nativeName === l.name ? l.name : `${l.nativeName} (${l.name})`}
                  </option>
                ))}
              </select>
            </label>
          )}
          {language.toLowerCase() !== 'en' && (
            <button
              type="button"
              onClick={handleTranslate}
              disabled={translating}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0E131D] hover:border-cyan-500 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <span>
                {translating
                  ? `Translating (${langMeta.name})...`
                  : showOriginal
                    ? `Show ${langMeta.nativeName}`
                    : 'Show Original (EN)'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleBookmark(article.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0E131D] hover:border-cyan-500 cursor-pointer whitespace-nowrap"
          >
            {bookmarked ? (
              <>
                <BookmarkCheck className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>Saved in Workspace</span>
              </>
            ) : (
              <>
                <Bookmark className="w-3.5 h-3.5" />
                <span>Bookmark</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleEnrichLive}
            disabled={enriching}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0E131D] hover:border-cyan-500 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 ${enriching ? 'animate-spin' : ''}`} />
            <span>{enriching ? 'Fetching Web...' : 'Enrich Live from Internet'}</span>
          </button>
          <button
            type="button"
            onClick={() => onAskAi(`Explain the open questions and cross-disciplinary connections of ${article.title}.`)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 hover:opacity-90 cursor-pointer whitespace-nowrap"
          >
            <Brain className="w-3.5 h-3.5" />
            <span>Ask AI About Topic</span>
          </button>
          {onStartOralExam && (
            <button
              type="button"
              onClick={() => onStartOralExam(article.title)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-cyan-500/50 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 cursor-pointer whitespace-nowrap"
            >
              <span>Oral Exam</span>
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} className="underline cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {enrichNotice && (
        <div className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-4">
          <span>{enrichNotice}</span>
          <button type="button" onClick={() => setEnrichNotice(null)} className="underline cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {usingTranslation && translated?.translationNotice && (
        <div className="p-3.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300">
          {translated.translationNotice}
        </div>
      )}

      {/* Asymmetric Reading Canvas + Right Margin Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Main Essay Column (70%) */}
        <article dir={usingTranslation && langMeta.rtl ? 'rtl' : 'ltr'} className="lg:col-span-8 space-y-8">
          <header id="sec-overview" className="space-y-4">
            <div className="text-xs font-mono text-stone-500 dark:text-slate-400 tabular-nums">
              {article.topicPath.join(' / ')} · {article.epistemicStatus} · {readingMinutes} min read ({totalWords.toLocaleString()} words)
              {usingTranslation ? ` · ${langMeta.nativeName}` : ''}
            </div>
            <h1 className="text-3xl sm:text-5xl font-display font-medium tracking-tight text-stone-900 dark:text-slate-100 text-balance">
              {activeTitle}
            </h1>
            <p className="text-lg text-stone-700 dark:text-slate-300 leading-relaxed max-w-prose">
              {activeShortDefinition}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleToggleSpeech}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] hover:border-cyan-500 cursor-pointer whitespace-nowrap"
              >
                {speaking ? <Square className="w-3 h-3 text-rose-500" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />}
                <span>{speaking ? 'Stop Audio' : 'Listen'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopyCitation('bibtex')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] hover:border-cyan-500 cursor-pointer whitespace-nowrap"
              >
                {copiedCite === 'bibtex' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCite === 'bibtex' ? 'Copied BibTeX' : 'Copy BibTeX'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopyCitation('apa')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] hover:border-cyan-500 cursor-pointer whitespace-nowrap"
              >
                {copiedCite === 'apa' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCite === 'apa' ? 'Copied APA' : 'Copy APA'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] hover:border-cyan-500 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export .md</span>
              </button>
            </div>
            {article.coverImage && !imgFailed && (
              <figure className="rounded-xl overflow-hidden border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-[#0E131D] max-w-2xl">
                <img
                  src={article.coverImage}
                  alt={`Visual reference for ${article.title}`}
                  onError={() => setImgFailed(true)}
                  className="w-full max-h-72 object-contain bg-white dark:bg-[#0B0F17]"
                />
              </figure>
            )}
          </header>

          {/* Disclaimers / Outdated or Draft Notices */}
          {(article.clinicalDisclaimer || article.outdatedNotice) && (
            <div className="p-4 rounded-lg border border-amber-500/30 bg-amber-500/5 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                {article.outdatedNotice && <p>{article.outdatedNotice}</p>}
                {article.clinicalDisclaimer && <p>{article.clinicalDisclaimer}</p>}
              </div>
            </div>
          )}

          {/* 6 Reading Level Switcher */}
          <section className="space-y-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Reading Depth Mode
              </span>
              <span className="text-xs text-stone-500 dark:text-slate-400">
                Quality Index {article.qualityScore}/100 · Updated {article.updatedAt}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-stone-100 dark:bg-[#07090E]">
              {READING_LABELS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setReadingMode(m.id);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    readingMode === m.id
                      ? 'bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-cyan-300'
                      : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="text-base text-stone-800 dark:text-slate-200 leading-[1.75] max-w-prose whitespace-pre-line">
              {translating ? 'Translating full monograph...' : activeLevelProse}
            </p>
          </section>

          {/* Detailed Explanation */}
          <section id="sec-synthesis" className="space-y-3 max-w-prose">
            <h2 className="text-xl font-display font-medium text-stone-900 dark:text-slate-100">
              01. Detailed Technical Synthesis
            </h2>
            <p
              className={`text-base text-stone-700 dark:text-slate-300 leading-[1.78] whitespace-pre-line ${
                !(usingTranslation && langMeta.rtl)
                  ? 'first-letter:text-4xl first-letter:font-display first-letter:font-medium first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:leading-none'
                  : ''
              }`}
            >
              {activeDetailedExplanation}
            </p>
          </section>

          {/* Historical Development */}
          <section id="sec-history" className="space-y-3 max-w-prose pt-4 border-t border-stone-200 dark:border-slate-800">
            <h2 className="text-xl font-display font-medium text-stone-900 dark:text-slate-100">
              02. Historical Development
            </h2>
            <p className="text-base text-stone-700 dark:text-slate-300 leading-[1.78] whitespace-pre-line">
              {activeHistoricalDevelopment}
            </p>
          </section>

          {/* Fundamental Principles & Theories */}
          {activePrinciples.length > 0 && (
            <section id="sec-principles" className="space-y-4 max-w-prose pt-4 border-t border-stone-200 dark:border-slate-800">
              <h2 className="text-xl font-display font-medium text-stone-900 dark:text-slate-100">
                03. Fundamental Principles &amp; Competing Frameworks
              </h2>
              <ul className="space-y-2 text-sm sm:text-base text-stone-700 dark:text-slate-300 list-disc pl-5">
                {activePrinciples.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
              {article.importantTheories.length > 0 && (
                <div className="grid grid-cols-1 gap-3 pt-2">
                  {article.importantTheories.map((t, idx) => (
                    <div
                      key={`${t.name}-${idx}`}
                      className="p-4 rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D]"
                    >
                      <div className="text-xs font-mono text-cyan-600 dark:text-cyan-400">{t.status}</div>
                      <div className="font-medium text-stone-900 dark:text-slate-100 mt-0.5">{t.name}</div>
                      <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">{t.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Experiments & Empirical Evidence */}
          {(article.scientificExperiments.length > 0 || article.supportingEvidence.length > 0) && (
            <section className="space-y-4 max-w-prose pt-4 border-t border-stone-200 dark:border-slate-800">
              <h2 className="text-xl font-display font-medium text-stone-900 dark:text-slate-100">
                04. Key Experiments &amp; Evidence Evaluation
              </h2>
              {article.scientificExperiments.map((exp, idx) => (
                <div
                  key={`${exp.name}-${idx}`}
                  className="p-4 rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] space-y-1.5"
                >
                  <div className="text-xs font-mono text-stone-500 dark:text-slate-400">
                    {exp.year} · {exp.researchers}
                  </div>
                  <div className="font-medium text-stone-900 dark:text-slate-100">{exp.name}</div>
                  <p className="text-sm text-stone-600 dark:text-slate-400">{exp.summary}</p>
                  <p className="text-sm text-emerald-700 dark:text-emerald-400">Outcome: {exp.outcome}</p>
                </div>
              ))}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                {article.supportingEvidence.length > 0 && (
                  <div className="p-4 rounded-lg border border-stone-200 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Supporting Consensus / Findings
                    </div>
                    <ul className="text-xs sm:text-sm text-stone-600 dark:text-slate-300 space-y-1.5 list-disc pl-4">
                      {article.supportingEvidence.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {article.opposingEvidence.length > 0 && (
                  <div className="p-4 rounded-lg border border-stone-200 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      Limits &amp; Counter-Critiques
                    </div>
                    <ul className="text-xs sm:text-sm text-stone-600 dark:text-slate-300 space-y-1.5 list-disc pl-4">
                      {article.opposingEvidence.map((o, i) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Practical Applications & Real-World Examples */}
          {(activeApplications.length > 0 ||
            article.realWorldExamples.length > 0 ||
            activeOpenQuestions.length > 0 ||
            article.latestResearch.length > 0) && (
            <section className="space-y-3 max-w-prose pt-4 border-t border-stone-200 dark:border-slate-800">
              <h2 className="text-xl font-display font-medium text-stone-900 dark:text-slate-100">
                05. Applications &amp; Unresolved Questions
              </h2>
              {(activeApplications.length > 0 || article.realWorldExamples.length > 0) && (
                <ul className="text-sm sm:text-base text-stone-700 dark:text-slate-300 space-y-1.5 list-disc pl-5">
                  {activeApplications.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                  {article.realWorldExamples.map((ex, i) => (
                    <li key={`ex-${i}`}>{ex}</li>
                  ))}
                </ul>
              )}
              {(activeOpenQuestions.length > 0 || article.latestResearch.length > 0) && (
                <div className="pt-3 space-y-2">
                  <h3 className="text-sm font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Controversies &amp; Open Research Frontiers
                  </h3>
                  <ul className="text-sm text-stone-600 dark:text-slate-300 space-y-1.5 list-disc pl-5">
                    {activeOpenQuestions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                    {article.latestResearch.map((r, i) => (
                      <li key={`lr-${i}`}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* Scholarly Discussions */}
          <section className="space-y-4 max-w-prose pt-6 border-t border-stone-200 dark:border-slate-800">
            <h2 className="text-xl font-display font-medium text-stone-900 dark:text-slate-100 inline-flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
              <span>Scholarly Discussion &amp; Peer Notes</span>
            </h2>
            <form onSubmit={handlePostDiscussion} className="flex gap-2">
              <input
                type="text"
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Add a peer comment, clarification, or citation note..."
                className="flex-1 px-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
              />
              <button
                type="submit"
                disabled={postingComment}
                className="px-4 py-2.5 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-slate-100 dark:text-slate-900 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{postingComment ? 'Posting...' : 'Post'}</span>
              </button>
            </form>
            <div className="space-y-3">
              {discussions.length === 0 ? (
                <p className="text-xs text-stone-500 dark:text-slate-400">No peer notes recorded yet.</p>
              ) : (
                discussions.map((d) => (
                  <div
                    key={d.id}
                    className="p-4 rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] space-y-1"
                  >
                    <div className="text-xs text-stone-500 dark:text-slate-400">
                      <span className="font-medium text-stone-800 dark:text-slate-200">{d.authorName}</span> ·{' '}
                      {d.authorRole} · {d.createdAt.slice(0, 10)}
                    </div>
                    <p className="text-sm text-stone-700 dark:text-slate-300">{d.body}</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </article>

        {/* Right Margin Notes Rail (30%) */}
        <aside className="lg:col-span-4 space-y-6">
          {/* Chapter Outline Navigator */}
          <nav
            aria-label="Monograph sections"
            className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-2.5"
          >
            <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
              Monograph Outline
            </h3>
            <ul className="space-y-1.5 text-xs">
              {[
                { id: 'sec-overview', label: '00. Overview & Depth Mode' },
                { id: 'sec-synthesis', label: '01. Detailed Technical Synthesis' },
                { id: 'sec-history', label: '02. Historical Development' },
                { id: 'sec-principles', label: '03. Principles & Frameworks' },
              ].map((sec) => (
                <li key={sec.id}>
                  <a
                    href={`#${sec.id}`}
                    className="block py-1 text-stone-600 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-400 transition-colors"
                  >
                    {sec.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* Equations */}
          {article.mathematicalEquations.length > 0 && (
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-4">
              <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Mathematical Formalism
              </h3>
              {article.mathematicalEquations.map((eq, idx) => (
                <div key={`${eq.label}-${idx}`} className="space-y-1 border-b border-stone-100 dark:border-slate-800/80 pb-3 last:border-0 last:pb-0">
                  <div className="text-xs font-medium text-stone-800 dark:text-slate-200">{eq.label}</div>
                  <div className="p-2.5 rounded bg-stone-50 dark:bg-[#07090E] font-mono text-sm text-cyan-700 dark:text-cyan-300 overflow-x-auto">
                    {eq.formula}
                  </div>
                  <div className="text-xs text-stone-500 dark:text-slate-400">{eq.variables}</div>
                </div>
              ))}
            </div>
          )}

          {/* Contributors */}
          {article.importantContributors.length > 0 && (
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-3">
              <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Key Contributors
              </h3>
              <div className="space-y-3">
                {article.importantContributors.map((c, idx) => (
                  <div key={`${c.name}-${idx}`} className="text-xs space-y-0.5">
                    <div className="font-medium text-stone-900 dark:text-slate-100">
                      {c.name} <span className="font-mono text-stone-500 dark:text-slate-400">({c.era})</span>
                    </div>
                    <p className="text-stone-600 dark:text-slate-400">{c.contribution}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Citations & Further Reading */}
          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-3">
            <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
              Verified References &amp; Further Reading
            </h3>
            {article.citations.length === 0 && article.furtherReading.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Consult primary peer-reviewed literature via the Research Library.
              </p>
            ) : (
              <div className="space-y-3">
                {article.citations.map((cit, idx) => (
                  <div key={`${cit.id}-${idx}`} className="text-xs space-y-1 border-b border-stone-100 dark:border-slate-800/80 pb-2.5 last:border-0">
                    <div className="text-stone-500 dark:text-slate-400">{cit.classification} · {cit.year}</div>
                    <div className="font-medium text-stone-900 dark:text-slate-100">{cit.title}</div>
                    <div className="text-stone-600 dark:text-slate-400">{cit.authors} — {cit.venue}</div>
                    {cit.url && (
                      <a
                        href={cit.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-400 hover:underline"
                      >
                        <span>{cit.doi ? `DOI: ${cit.doi}` : 'Source'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
                {article.furtherReading.map((fr, idx) => (
                  <div key={`${fr.title}-${idx}`} className="text-xs space-y-0.5">
                    {fr.url ? (
                      <a
                        href={fr.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-cyan-700 dark:text-cyan-400 hover:underline"
                      >
                        <span>{fr.title}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <div className="font-medium text-stone-800 dark:text-slate-200">{fr.title}</div>
                    )}
                    <div className="text-stone-500 dark:text-slate-400">{fr.author} · {fr.type}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Follow Your Curiosity */}
          {article.relatedTopics.length > 0 && (
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-3">
              <h3 className="text-xs font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                Follow Your Curiosity
              </h3>
              <div className="space-y-2">
                {article.relatedTopics.map((rt, idx) => (
                  <button
                    key={`${rt.id}-${idx}`}
                    type="button"
                    onClick={() => onOpenArticle(rt.id)}
                    className="w-full text-left p-3 rounded-lg border border-stone-200 dark:border-slate-800 hover:border-cyan-500/60 transition-colors cursor-pointer"
                  >
                    <div className="text-sm font-medium text-stone-900 dark:text-slate-100">{rt.title}</div>
                    <div className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">{rt.relationship}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Version History */}
          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-2">
            <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
              Revision Provenance
            </h3>
            {article.versions.map((v, idx) => (
              <div key={`${v.version}-${idx}`} className="text-xs text-stone-600 dark:text-slate-400">
                <span className="font-mono">v{v.version}</span> · {v.updatedAt} · {v.editor} — {v.summary}
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
};

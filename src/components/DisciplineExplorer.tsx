import { ArrowRight, BookOpen, RefreshCw, Sparkles } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Discipline, KnowledgeArticle } from '../../shared/types.ts';
import { api } from '../lib/api.ts';

interface DisciplineExplorerProps {
  disciplines: Discipline[];
  articles: Array<
    Pick<KnowledgeArticle, 'id' | 'title' | 'disciplineId' | 'subdisciplineName' | 'epistemicStatus' | 'shortDefinition'>
  >;
  initialDisciplineId?: string;
  onOpenArticle: (id: string) => void;
  onOpenTopic: (topic: string, disciplineName: string, subdisciplineName: string, disciplineId: string) => void;
  onRefreshBootstrap?: () => Promise<void>;
}

export const DisciplineExplorer: React.FC<DisciplineExplorerProps> = ({
  disciplines,
  articles,
  initialDisciplineId,
  onOpenArticle,
  onOpenTopic,
  onRefreshBootstrap,
}) => {
  const [selectedId, setSelectedId] = useState<string>(initialDisciplineId || disciplines[0]?.id || '');
  const [showAllMonographs, setShowAllMonographs] = useState(false);
  const [populating, setPopulating] = useState(false);
  const [populateMsg, setPopulateMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialDisciplineId) {
      setSelectedId(initialDisciplineId);
      setShowAllMonographs(false);
      setPopulateMsg(null);
    }
  }, [initialDisciplineId]);

  const activeDiscipline = disciplines.find((d) => d.id === selectedId) || disciplines[0];
  const matchingArticles = articles.filter((a) => a.disciplineId === activeDiscipline?.id);
  const visibleMonographs = showAllMonographs ? matchingArticles : matchingArticles.slice(0, 6);

  if (!activeDiscipline) return null;

  const missingTopicsCount = activeDiscipline.subdisciplines.reduce((sum, sub) => {
    return (
      sum +
      sub.topics.filter((topic) => {
        const tLower = topic.trim().toLowerCase();
        return !articles.some((a) => {
          const aLower = a.title.toLowerCase();
          if (aLower === tLower) return true;
          if (a.disciplineId !== activeDiscipline.id) return false;
          return (
            tLower.length >= 5 &&
            new RegExp(`\\b${tLower.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}\\b`).test(aLower)
          );
        });
      }).length
    );
  }, 0);

  const handleBatchPopulate = async () => {
    setPopulating(true);
    setPopulateMsg(null);
    try {
      const res = await api.populateDiscipline(activeDiscipline.id);
      if (onRefreshBootstrap) await onRefreshBootstrap();
      setPopulateMsg(
        res.added > 0
          ? `Fetched and saved ${res.added} articles from open internet sources (${res.remaining} remaining).`
          : 'All topics in this division are already populated in the repository.'
      );
    } catch (err) {
      setPopulateMsg(err instanceof Error ? err.message : 'Unable to populate topics right now.');
    } finally {
      setPopulating(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pb-16">
      {/* Left Division Selector Rail */}
      <aside className="lg:col-span-4 space-y-2">
        <div className="pb-3 border-b border-stone-200 dark:border-slate-800">
          <h1 className="text-2xl font-display font-medium text-stone-900 dark:text-slate-100">
            Knowledge Taxonomy
          </h1>
          <p className="text-xs text-stone-500 dark:text-slate-400 mt-1">
            Select any division to browse subdisciplines, monographs, and topics.
          </p>
        </div>

        <div className="space-y-1 pt-2">
          {disciplines.map((d) => {
            const active = d.id === activeDiscipline.id;
            const topicCount = d.subdisciplines.reduce((sum, s) => sum + s.topics.length, 0);
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setSelectedId(d.id);
                  setShowAllMonographs(false);
                  setPopulateMsg(null);
                }}
                className={`w-full text-left px-3.5 py-3 rounded-lg transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                  active
                    ? 'bg-stone-900 text-white dark:bg-slate-800 dark:text-slate-100'
                    : 'hover:bg-stone-100 dark:hover:bg-slate-900 text-stone-700 dark:text-slate-300'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">
                    {d.code}. {d.name}
                  </div>
                </div>
                <span className="text-xs font-mono tabular-nums opacity-70 shrink-0">{topicCount}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Division Detail Stage */}
      <div className="lg:col-span-8 space-y-8">
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
              Division {activeDiscipline.code} · {activeDiscipline.subdisciplines.length} Subdisciplines ·{' '}
              {matchingArticles.length} Populated Articles
            </div>
            {missingTopicsCount > 0 && (
              <button
                type="button"
                disabled={populating}
                onClick={handleBatchPopulate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${populating ? 'animate-spin' : ''}`} />
                <span>{populating ? 'Fetching from Internet...' : `Populate ${missingTopicsCount} Missing Topics`}</span>
              </button>
            )}
          </div>
          <h2 className="text-3xl font-display font-medium text-stone-900 dark:text-slate-100">
            {activeDiscipline.name}
          </h2>
          <p className="text-sm sm:text-base text-stone-600 dark:text-slate-300 leading-relaxed">
            {activeDiscipline.summary}
          </p>
          {populateMsg && (
            <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-xs text-cyan-700 dark:text-cyan-300">
              {populateMsg}
            </div>
          )}
        </div>

        {/* Subdisciplines & Interactive Topic Grid */}
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-slate-800 pb-3">
            <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
              Subdisciplines &amp; Indexed Topics
            </h3>
            <span className="text-xs text-stone-500 dark:text-slate-400 inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>Click any topic to open its internet-sourced monograph</span>
            </span>
          </div>

          {activeDiscipline.subdisciplines.map((sub) => (
            <div
              key={sub.id}
              className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-4"
            >
              <div>
                <h4 className="text-xl font-display font-medium text-stone-900 dark:text-slate-100">{sub.name}</h4>
                <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">{sub.description}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-2">
                {sub.topics.map((topic) => {
                  const tLower = topic.trim().toLowerCase();
                  const directArticle = articles.find((a) => {
                    const aLower = a.title.toLowerCase();
                    if (aLower === tLower) return true;
                    if (a.disciplineId !== activeDiscipline.id) return false;
                    return (
                      tLower.length >= 5 &&
                      new RegExp(`\\b${tLower.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}\\b`).test(aLower)
                    );
                  });
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() =>
                        directArticle
                          ? onOpenArticle(directArticle.id)
                          : onOpenTopic(topic, activeDiscipline.name, sub.name, activeDiscipline.id)
                      }
                      className="text-left px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-slate-800 hover:border-cyan-500/60 hover:bg-stone-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-sm text-stone-800 dark:text-slate-200 truncate">{topic}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Verified & Populated Monographs in this Division */}
        {matchingArticles.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Indexed Monographs in {activeDiscipline.name} ({matchingArticles.length})
              </h3>
              {matchingArticles.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllMonographs((s) => !s)}
                  className="text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
                >
                  {showAllMonographs ? 'Show fewer' : `Show all ${matchingArticles.length} monographs`}
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleMonographs.map((art) => (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => onOpenArticle(art.id)}
                  className="text-left p-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] hover:border-cyan-500/60 transition-colors space-y-2 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs text-stone-500 dark:text-slate-400">
                    <span>
                      {art.subdisciplineName} · {art.epistemicStatus}
                    </span>
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  </div>
                  <div className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">{art.title}</div>
                  <p className="text-xs text-stone-600 dark:text-slate-400 line-clamp-2">{art.shortDefinition}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

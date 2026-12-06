import { ArrowRight, BookOpen, Compass, FlaskConical, GitCompare, Globe, Network, Search, Shuffle } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { api, BootstrapPayload, SearchPayload } from '../lib/api.ts';

interface DiscoveryHomeProps {
  data: BootstrapPayload;
  onOpenArticle: (id: string) => void;
  onOpenTopic: (topic: string, disciplineName: string, subdisciplineName: string, disciplineId: string) => void;
  onNavigate: (view: string, disciplineFilter?: string) => void;
  onAskAiWithPrompt: (question: string) => void;
}

export const DiscoveryHome: React.FC<DiscoveryHomeProps> = ({
  data,
  onOpenArticle,
  onOpenTopic,
  onNavigate,
  onAskAiWithPrompt,
}) => {
  const [query, setQuery] = useState('');
  const [disciplineFilter, setDisciplineFilter] = useState('all');
  const [searchResults, setSearchResults] = useState<SearchPayload | null>(null);
  const [searching, setSearching] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [monographDivisionTab, setMonographDivisionTab] = useState('all');
  const [showAllFeatured, setShowAllFeatured] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [archiveImgFailed, setArchiveImgFailed] = useState(false);

  const typeaheadMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return data.articles
      .filter(
        (a) =>
          (disciplineFilter === 'all' || a.disciplineId === disciplineFilter) &&
          (a.title.toLowerCase().includes(q) || a.subdisciplineName.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [query, disciplineFilter, data.articles]);

  const filteredFeaturedMonographs = useMemo(() => {
    const list =
      monographDivisionTab === 'all'
        ? data.articles
        : data.articles.filter((a) => a.disciplineId === monographDivisionTab);
    return showAllFeatured ? list : list.slice(0, 9);
  }, [data.articles, monographDivisionTab, showAllFeatured]);

  const totalMonographsInTab = useMemo(() => {
    return monographDivisionTab === 'all'
      ? data.articles.length
      : data.articles.filter((a) => a.disciplineId === monographDivisionTab).length;
  }, [data.articles, monographDivisionTab]);

  const runSearch = async (qStr: string, disc: string) => {
    if (!qStr.trim()) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    try {
      const res = await api.search(qStr, disc);
      setSearchResults(res);
    } finally {
      setSearching(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSearch(query, disciplineFilter);
  };

  const handleRandomDiscovery = () => {
    const pool = data.articles;
    if (pool.length === 0) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    onOpenArticle(pick.id);
  };

  return (
    <div className="space-y-16 pb-16">
      {/* Universal Search Bar & Hero Split */}
      <section className="space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <p className="text-xs font-mono uppercase tracking-widest text-cyan-600 dark:text-cyan-400">
                Open Multidisciplinary Repository
              </p>
              <h1 className="text-3xl sm:text-5xl font-display font-medium tracking-tight text-stone-900 dark:text-slate-100 leading-[1.12] text-balance">
                Humanity’s interconnected archive of verified inquiry.
              </h1>
              <p className="text-base sm:text-lg text-stone-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                Explore structured encyclopedic syntheses, live peer-reviewed literature, cross-disciplinary concept graphs, and source-grounded AI reasoning across twelve foundational divisions.
              </p>
            </div>

            {/* Universal Search Form */}
            <form onSubmit={handleSearch} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-stone-400 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 160)}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setShowSuggestions(true);
                    }}
                    placeholder="Search concepts, equations, papers, philosophers, or open questions..."
                    className="w-full pl-10 pr-4 py-3 text-sm rounded-lg bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800 text-stone-900 dark:text-slate-100 placeholder:text-stone-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                  />
                  {showSuggestions && typeaheadMatches.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0E131D] shadow-xl overflow-hidden">
                      {typeaheadMatches.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onMouseDown={() => onOpenArticle(m.id)}
                          className="w-full text-left px-3.5 py-2.5 text-xs border-b border-stone-100 dark:border-slate-800 last:border-0 hover:bg-stone-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="font-medium text-stone-900 dark:text-slate-100 truncate">{m.title}</span>
                          <span className="font-mono text-stone-400 dark:text-slate-400 shrink-0">
                            {m.disciplineName}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <select
                  value={disciplineFilter}
                  onChange={(e) => {
                    const nextDisc = e.target.value;
                    setDisciplineFilter(nextDisc);
                    if (query.trim()) {
                      runSearch(query, nextDisc);
                    }
                  }}
                  aria-label="Filter search by discipline"
                  className="px-3 py-3 text-sm rounded-lg bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800 text-stone-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                >
                  <option value="all">All Divisions</option>
                  {data.disciplines.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code}. {d.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={searching}
                  className="px-5 py-3 text-sm font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {searching ? 'Searching...' : 'Search'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500 dark:text-slate-400">
                <button
                  type="button"
                  onClick={handleRandomDiscovery}
                  className="inline-flex items-center gap-1.5 hover:text-stone-900 dark:hover:text-cyan-400 transition-colors cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Unexpected monograph</span>
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('labs')}
                  className="inline-flex items-center gap-1.5 hover:text-stone-900 dark:hover:text-cyan-400 transition-colors cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>Computational Lab</span>
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('compare')}
                  className="inline-flex items-center gap-1.5 hover:text-stone-900 dark:hover:text-cyan-400 transition-colors cursor-pointer"
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  <span>Compare concepts</span>
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('internet')}
                  className="inline-flex items-center gap-1.5 hover:text-stone-900 dark:hover:text-cyan-400 transition-colors cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Internet Atlas</span>
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('galaxy')}
                  className="inline-flex items-center gap-1.5 hover:text-stone-900 dark:hover:text-cyan-400 transition-colors cursor-pointer"
                >
                  <Network className="w-3.5 h-3.5" />
                  <span>3D Knowledge Galaxy</span>
                </button>
              </div>
            </form>
          </div>

          {/* Focal Visual Anchor */}
          <div className="lg:col-span-5 rounded-xl overflow-hidden border border-stone-200 dark:border-slate-800 bg-stone-100 dark:bg-[#0E131D] flex flex-col">
            {!heroImgFailed ? (
              <img
                src="/src/assets/images/hero_cosmic_observatory_1796284446421.jpg"
                alt="Observatory interferometer and cosmic filament archive"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-64 lg:h-full object-cover"
              />
            ) : (
              <div className="w-full h-64 lg:h-full bg-gradient-to-br from-slate-900 via-slate-800 to-cyan-950 flex items-center justify-center p-8 text-center">
                <span className="font-display text-lg text-slate-200">Universal Knowledge Observatory</span>
              </div>
            )}
          </div>
        </div>

        {/* Full-Width 4-Column Quantitative Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-stone-200 dark:bg-slate-800 border border-stone-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="bg-white dark:bg-[#0E131D] p-5">
            <p className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">Knowledge Divisions</p>
            <p className="text-2xl font-mono font-semibold tabular-nums mt-1 text-stone-900 dark:text-slate-100">
              {data.stats.divisionsCount}
            </p>
            <p className="text-xs text-stone-500 dark:text-slate-400 mt-1">Natural sciences to frontier tech</p>
          </div>
          <div className="bg-white dark:bg-[#0E131D] p-5">
            <p className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">Taxonomy Topics</p>
            <p className="text-2xl font-mono font-semibold tabular-nums mt-1 text-stone-900 dark:text-slate-100">
              {data.stats.topicsCount}
            </p>
            <p className="text-xs text-stone-500 dark:text-slate-400 mt-1">Across {data.stats.subdisciplinesCount} subdisciplines</p>
          </div>
          <div className="bg-white dark:bg-[#0E131D] p-5">
            <p className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">Graph Connections</p>
            <p className="text-2xl font-mono font-semibold tabular-nums mt-1 text-stone-900 dark:text-slate-100">
              {data.stats.graphConnectionsCount}
            </p>
            <p className="text-xs text-stone-500 dark:text-slate-400 mt-1">Typed cross-disciplinary edges</p>
          </div>
          <div className="bg-white dark:bg-[#0E131D] p-5">
            <p className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">Academic Indexing</p>
            <p className="text-2xl font-mono font-semibold tabular-nums mt-1 text-stone-900 dark:text-slate-100">
              OpenAlex · arXiv
            </p>
            <p className="text-xs text-stone-500 dark:text-slate-400 mt-1">Live open-access discovery</p>
          </div>
        </div>
      </section>

      {/* Live Search Results Panel (when active) */}
      {searchResults && (
        <section className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-6">
          <div className="flex items-center justify-between gap-4 border-b border-stone-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-xl font-display font-medium text-stone-900 dark:text-slate-100">
                Search Results for “{query}”
              </h2>
              <p className="text-xs text-stone-500 dark:text-slate-400 mt-1">
                {searchResults.articles.length} articles · {searchResults.topics.length} taxonomy topics ·{' '}
                {searchResults.papers.length} papers · {searchResults.timeline.length} historical milestones
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSearchResults(null)}
              className="px-3 py-1.5 text-xs font-medium rounded-md border border-stone-200 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Clear results
            </button>
          </div>

          {searchResults.articles.length === 0 &&
          searchResults.topics.length === 0 &&
          searchResults.papers.length === 0 &&
          searchResults.timeline.length === 0 ? (
            <div className="py-6 text-sm text-stone-500 dark:text-slate-400 space-y-3">
              <p>No exact local entry matched your query. Ask the AI Synthesis Engine or search OpenAlex/arXiv literature directly.</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onAskAiWithPrompt(query)}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-cyan-600 text-white hover:bg-cyan-500 cursor-pointer"
                >
                  Ask AI Assistant about “{query}”
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('research')}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 cursor-pointer"
                >
                  Search OpenAlex &amp; arXiv
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="space-y-3">
                <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  Knowledge Articles
                </h3>
                {searchResults.articles.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onOpenArticle(a.id)}
                    className="w-full text-left p-4 rounded-lg border border-stone-200 dark:border-slate-800 hover:border-cyan-500/60 transition-colors cursor-pointer"
                  >
                    <div className="text-xs text-stone-500 dark:text-slate-400">
                      {a.disciplineName} · {a.epistemicStatus}
                    </div>
                    <div className="font-medium text-stone-900 dark:text-slate-100 mt-1">{a.title}</div>
                    <p className="text-xs text-stone-600 dark:text-slate-400 mt-1 line-clamp-2">{a.shortDefinition}</p>
                  </button>
                ))}
              </div>
              <div className="space-y-3">
                <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  Taxonomy Topics
                </h3>
                <div className="space-y-2">
                  {searchResults.topics.slice(0, 6).map((t, i) => (
                    <button
                      key={`${t.topic}-${i}`}
                      type="button"
                      onClick={() => onOpenTopic(t.topic, t.disciplineName, t.subdisciplineName, t.disciplineId)}
                      className="w-full text-left p-3 rounded-lg border border-stone-200 dark:border-slate-800 hover:border-cyan-500/60 transition-colors cursor-pointer"
                    >
                      <div className="text-sm font-medium text-stone-900 dark:text-slate-100">{t.topic}</div>
                      <div className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
                        {t.disciplineName} / {t.subdisciplineName}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-3">
                <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  Research &amp; Milestones
                </h3>
                {searchResults.papers.slice(0, 3).map((p) => (
                  <a
                    key={p.id}
                    href={p.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block p-3 rounded-lg border border-stone-200 dark:border-slate-800 hover:border-cyan-500/60 transition-colors"
                  >
                    <div className="text-xs font-mono text-cyan-600 dark:text-cyan-400">{p.provider} · {p.publicationDate}</div>
                    <div className="text-sm font-medium text-stone-900 dark:text-slate-100 mt-1">{p.title}</div>
                  </a>
                ))}
                {searchResults.timeline.slice(0, 2).map((tl) => (
                  <button
                    key={tl.id}
                    type="button"
                    onClick={() => (tl.relatedArticleId ? onOpenArticle(tl.relatedArticleId) : onNavigate('timeline'))}
                    className="w-full text-left p-3 rounded-lg border border-stone-200 dark:border-slate-800 hover:border-amber-500/60 transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-mono text-amber-600 dark:text-amber-400">{tl.yearDisplay} · {tl.civilization}</div>
                    <div className="text-sm font-medium text-stone-900 dark:text-slate-100 mt-1">{tl.title}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Concept of the Day & Historical Discovery Spread */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-7 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
              Concept of the Day · {data.conceptOfTheDay.disciplineName} · {data.conceptOfTheDay.epistemicStatus}
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-medium text-stone-900 dark:text-slate-100">
              {data.conceptOfTheDay.title}
            </h2>
            <p className="text-sm sm:text-base text-stone-600 dark:text-slate-300 leading-relaxed">
              {data.conceptOfTheDay.shortDefinition}
            </p>
            {data.conceptOfTheDay.mathematicalEquations[0] && (
              <div className="p-4 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800/80">
                <div className="text-xs font-mono text-stone-500 dark:text-slate-400">
                  {data.conceptOfTheDay.mathematicalEquations[0].label}
                </div>
                <div className="text-base font-mono text-cyan-700 dark:text-cyan-300 mt-1">
                  {data.conceptOfTheDay.mathematicalEquations[0].formula}
                </div>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-stone-200 dark:border-slate-800">
            <span className="text-xs text-stone-500 dark:text-slate-400">
              {data.conceptOfTheDay.sourceClassification} · Updated {data.conceptOfTheDay.updatedAt}
            </span>
            <button
              type="button"
              onClick={() => onOpenArticle(data.conceptOfTheDay.id)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Read Full Monograph</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] overflow-hidden flex flex-col">
          <div className="h-44 overflow-hidden bg-stone-100 dark:bg-slate-900">
            {!archiveImgFailed ? (
              <img
                src="/src/assets/images/archive_historical_manuscript_1796284448343.jpg"
                alt="Historical astrolabe and geometry manuscript"
                referrerPolicy="no-referrer"
                onError={() => setArchiveImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-stone-800 to-stone-900" />
            )}
          </div>
          <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Milestone Archive · {data.discoveryOfTheDay.yearDisplay}
              </div>
              <h3 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100 mt-1">
                {data.discoveryOfTheDay.title}
              </h3>
              <p className="text-sm text-stone-600 dark:text-slate-400 mt-2 leading-relaxed">
                {data.discoveryOfTheDay.description}
              </p>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-stone-200 dark:border-slate-800 text-xs">
              <span className="text-stone-500 dark:text-slate-400">{data.discoveryOfTheDay.personOrGroup}</span>
              <button
                type="button"
                onClick={() => onNavigate('timeline')}
                className="inline-flex items-center gap-1 font-medium text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
              >
                <span>Explore Timeline</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Major Knowledge Divisions A–L */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-2xl font-display font-medium text-stone-900 dark:text-slate-100">
              Twelve Major Knowledge Divisions
            </h2>
            <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
              Extensible hierarchical taxonomy spanning empirical sciences, formal logic, humanities, law, and emerging frontiers.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('disciplines')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            <Compass className="w-4 h-4" />
            <span>Open full taxonomy index</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.disciplines.map((disc) => {
            const topicTotal = disc.subdisciplines.reduce((sum, s) => sum + s.topics.length, 0);
            return (
              <button
                key={disc.id}
                type="button"
                onClick={() => onNavigate('disciplines', disc.id)}
                className="text-left p-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] hover:border-cyan-500/60 transition-colors flex flex-col justify-between space-y-4 cursor-pointer"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono text-stone-500 dark:text-slate-400">
                    <span>Division {disc.code}</span>
                    <span className="tabular-nums">{topicTotal} topics</span>
                  </div>
                  <h3 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">{disc.name}</h3>
                  <p className="text-xs text-stone-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                    {disc.summary}
                  </p>
                </div>
                <div className="text-xs text-stone-500 dark:text-slate-400 pt-3 border-t border-stone-100 dark:border-slate-800/80 truncate">
                  {disc.subdisciplines.map((s) => s.name).join(' · ')}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Curated Monographs & Follow Your Curiosity */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-2xl font-display font-medium text-stone-900 dark:text-slate-100">
              Featured Encyclopedic Monographs
            </h2>
            <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
              Multi-level explanations from intuitive foundations to peer-reviewed research frontiers ({totalMonographsInTab} indexed).
            </p>
          </div>
          {totalMonographsInTab > 9 && (
            <button
              type="button"
              onClick={() => setShowAllFeatured((s) => !s)}
              className="text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              {showAllFeatured ? 'Show curated 9' : `Show all ${totalMonographsInTab} monographs`}
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-stone-100 dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setMonographDivisionTab('all');
              setShowAllFeatured(false);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              monographDivisionTab === 'all'
                ? 'bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-cyan-300'
                : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
            }`}
          >
            All ({data.articles.length})
          </button>
          {data.disciplines.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setMonographDivisionTab(d.id);
                setShowAllFeatured(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                monographDivisionTab === d.id
                  ? 'bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-cyan-300'
                  : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
              }`}
            >
              {d.code}. {d.name.split(' ')[0]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredFeaturedMonographs.map((art) => (
            <button
              key={art.id}
              type="button"
              onClick={() => onOpenArticle(art.id)}
              className="text-left p-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] hover:border-cyan-500/60 transition-colors flex flex-col justify-between space-y-4 cursor-pointer"
            >
              <div className="space-y-2">
                <div className="text-xs text-stone-500 dark:text-slate-400 truncate">
                  {art.disciplineName} · {art.epistemicStatus}
                </div>
                <h3 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">{art.title}</h3>
                <p className="text-sm text-stone-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                  {art.shortDefinition}
                </p>
              </div>
              <div className="flex items-center justify-between text-xs text-stone-500 dark:text-slate-400 pt-3 border-t border-stone-100 dark:border-slate-800/80">
                <span>{art.sourceClassification}</span>
                <span className="font-mono tabular-nums">{art.updatedAt}</span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};

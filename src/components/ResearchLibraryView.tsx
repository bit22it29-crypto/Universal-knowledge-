import { BookmarkPlus, Check, Copy, Download, ExternalLink, Search } from 'lucide-react';
import React, { useMemo, useEffect, useState } from 'react';
import { ResearchPaper } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { formatPaperApa, formatPaperBibTeX } from '../lib/exportUtils.ts';

interface ResearchLibraryViewProps {
  initialQuery?: string;
  initialProvider?: string;
}

export const ResearchLibraryView: React.FC<ResearchLibraryViewProps> = ({
  initialQuery,
  initialProvider,
}) => {
  const [query, setQuery] = useState(initialQuery || '');
  const [provider, setProvider] = useState(initialProvider || 'all');
  const [openAccessOnly, setOpenAccessOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'relevance' | 'newest' | 'references'>('relevance');
  const [papers, setPapers] = useState<ResearchPaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const runQuery = async (qStr: string, prov: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.searchResearch(qStr, prov);
      setPapers(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to query academic literature indexes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const qVal = initialQuery || '';
    const pVal = initialProvider || 'all';
    setQuery(qVal);
    setProvider(pVal);
    runQuery(qVal, pVal);
  }, [initialQuery, initialProvider]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runQuery(query, provider);
  };

  const handleSaveToWorkspace = async (p: ResearchPaper) => {
    setSavingId(p.id);
    setError(null);
    setSaveFeedback(null);
    try {
      await api.createNote({
        title: `Citation: ${p.title.slice(0, 80)}`,
        content: [
          `Authors: ${p.authors.join(', ')}`,
          `Publication: ${p.journalOrPublisher} (${p.publicationDate})`,
          `Provider: ${p.provider} · ${p.classification}`,
          p.doi ? `DOI: ${p.doi}` : '',
          `URL: ${p.sourceUrl}`,
          '',
          p.abstract,
        ]
          .filter(Boolean)
          .join('\n'),
      });
      setSavedIds((prev) => ({ ...prev, [p.id]: true }));
      setSaveFeedback(`Saved citation "${p.title.slice(0, 60)}" to Personal Workspace Notes.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save citation to workspace.');
    } finally {
      setSavingId(null);
    }
  };

  const visiblePapers = useMemo(() => {
    const base = openAccessOnly ? papers.filter((p) => p.openAccess) : papers.slice();
    if (sortBy === 'newest') {
      return base.sort((a, b) => b.publicationDate.localeCompare(a.publicationDate));
    }
    if (sortBy === 'references') {
      return base.sort((a, b) => b.referencesCount - a.referencesCount);
    }
    return base;
  }, [papers, openAccessOnly, sortBy]);

  const handleCopyPaperCitation = async (paper: ResearchPaper, mode: 'bib' | 'apa') => {
    const text = mode === 'bib' ? formatPaperBibTeX(paper) : formatPaperApa(paper);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(`${paper.id}-${mode}`);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError('Unable to copy citation to clipboard.');
    }
  };

  const handleExportAllBibTeX = () => {
    if (visiblePapers.length === 0) return;
    const content = visiblePapers.map((p) => formatPaperBibTeX(p)).join('\n\n');
    const blob = new Blob([content], { type: 'application/x-bibtex;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `universal-knowledge-references.bib`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8 pb-16">
      <div className="border-b border-stone-200 dark:border-slate-800 pb-5 space-y-4">
        <div>
          <h1 className="text-3xl font-display font-medium text-stone-900 dark:text-slate-100">
            Academic Research &amp; Open Literature Library
          </h1>
          <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
            Query peer-reviewed publications, biomedical records, open-access journals, textbooks, and archival texts across OpenAlex, arXiv, Crossref DOIs, PubMed, Europe PMC, DOAJ, Open Library, and Internet Archive.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search 8 open archives (e.g., CRISPR, relativity, macroeconomics, Plato)..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
            />
          </div>
          <select
            value={provider}
            onChange={(e) => {
              setProvider(e.target.value);
              runQuery(query, e.target.value);
            }}
            aria-label="Filter literature provider"
            className="px-3 py-2.5 text-sm rounded-lg bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800"
          >
            <option value="all">All Sources (8 Archives)</option>
            <option value="OpenAlex">OpenAlex</option>
            <option value="arXiv">arXiv Preprints</option>
            <option value="Crossref">Crossref DOIs</option>
            <option value="PubMed">PubMed / MEDLINE</option>
            <option value="Europe PMC">Europe PMC</option>
            <option value="DOAJ">DOAJ Open Journals</option>
            <option value="Open Library">Open Library Books</option>
            <option value="Internet Archive">Internet Archive</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort results"
            className="px-3 py-2.5 text-sm rounded-lg bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800"
          >
            <option value="relevance">Sort: Relevance</option>
            <option value="newest">Sort: Newest Year</option>
            <option value="references">Sort: Most Referenced</option>
          </select>
          <label className="inline-flex items-center gap-2 text-xs text-stone-600 dark:text-slate-300 px-2 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={openAccessOnly}
              onChange={(e) => setOpenAccessOnly(e.target.checked)}
              className="rounded border-stone-300 dark:border-slate-700"
            />
            <span>Open Access Only</span>
          </label>
          <button
            type="button"
            disabled={visiblePapers.length === 0}
            onClick={handleExportAllBibTeX}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer whitespace-nowrap disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .bib</span>
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 text-sm font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {loading ? 'Searching...' : 'Query Literature'}
          </button>
        </form>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {saveFeedback && (
        <div className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-4">
          <span>{saveFeedback}</span>
          <button type="button" onClick={() => setSaveFeedback(null)} className="underline cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-stone-500 dark:text-slate-400">
          Querying academic indexes...
        </div>
      ) : visiblePapers.length === 0 ? (
        <div className="py-12 text-center text-sm text-stone-500 dark:text-slate-400">
          No papers matched your filter. Try a broader query or disable the Open Access filter.
        </div>
      ) : (
        <div className="space-y-4">
          {visiblePapers.map((p) => {
            const isSaved = Boolean(savedIds[p.id]);
            const isSaving = savingId === p.id;
            return (
              <article
                key={p.id}
                className="p-6 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-stone-500 dark:text-slate-400">
                  <span>
                    {p.provider} · {p.classification} · {p.publicationDate}
                  </span>
                  <span>{p.openAccess ? 'Open Access Available' : 'Publisher Controlled Access'}</span>
                </div>
                <h2 className="text-xl font-display font-medium text-stone-900 dark:text-slate-100">{p.title}</h2>
                <div className="text-xs text-stone-600 dark:text-slate-400">
                  {p.authors.join(', ')} — <span className="italic">{p.journalOrPublisher}</span>
                </div>
                <p className="text-sm text-stone-700 dark:text-slate-300 leading-relaxed max-w-4xl">{p.abstract}</p>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-stone-100 dark:border-slate-800/80 text-xs">
                  <div className="text-stone-500 dark:text-slate-400">
                    {p.discipline} · {p.keywords.slice(0, 4).join(' / ')}
                    {p.referencesCount > 0 ? ` · ${p.referencesCount} references` : ''}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleCopyPaperCitation(p, 'bib')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 text-xs text-stone-700 dark:text-slate-300 cursor-pointer whitespace-nowrap"
                    >
                      {copiedId === `${p.id}-bib` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedId === `${p.id}-bib` ? 'Copied BibTeX' : 'BibTeX'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyPaperCitation(p, 'apa')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 text-xs text-stone-700 dark:text-slate-300 cursor-pointer whitespace-nowrap"
                    >
                      {copiedId === `${p.id}-apa` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedId === `${p.id}-apa` ? 'Copied APA' : 'APA'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSaving || isSaved}
                      onClick={() => handleSaveToWorkspace(p)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap ${
                        isSaved
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 cursor-default'
                          : 'border-stone-200 dark:border-slate-700 hover:border-cyan-500 text-stone-700 dark:text-slate-200 cursor-pointer disabled:opacity-50'
                      }`}
                    >
                      {isSaved ? <Check className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                      <span>{isSaving ? 'Saving...' : isSaved ? 'Saved to Notes' : 'Save to Workspace'}</span>
                    </button>
                    <a
                      href={p.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-cyan-700 dark:text-cyan-400 hover:underline whitespace-nowrap"
                    >
                      <span>{p.doi ? `DOI: ${p.doi}` : 'Open Source Record'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

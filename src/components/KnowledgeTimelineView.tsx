import { ArrowRight, BookOpen } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Discipline, TimelineEvent } from '../../shared/types.ts';
import { api } from '../lib/api.ts';

interface KnowledgeTimelineViewProps {
  disciplines: Discipline[];
  onOpenArticle: (id: string) => void;
}

export const KnowledgeTimelineView: React.FC<KnowledgeTimelineViewProps> = ({ disciplines, onOpenArticle }) => {
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [eraFilter, setEraFilter] = useState('all');
  const [disciplineFilter, setDisciplineFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [searchText, setSearchText] = useState('');

  useEffect(() => {
    api.getTimeline().then((res) => setEvents(res.events));
  }, []);

  const filtered = events.filter((ev) => {
    if (eraFilter !== 'all' && ev.era !== eraFilter) return false;
    if (disciplineFilter !== 'all' && ev.disciplineId !== disciplineFilter) return false;
    if (typeFilter !== 'all' && ev.discoveryType !== typeFilter) return false;
    if (searchText.trim()) {
      const q = searchText.toLowerCase();
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.personOrGroup.toLowerCase().includes(q) ||
        ev.civilization.toLowerCase().includes(q) ||
        ev.region.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-8 pb-16">
      <div className="border-b border-stone-200 dark:border-slate-800 pb-5 space-y-4">
        <div>
          <h1 className="text-3xl font-display font-medium text-stone-900 dark:text-slate-100">
            Chronological Timeline of Human Knowledge
          </h1>
          <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
            Trace mathematical axiomatization, scientific revolutions, biological breakthroughs, and computing across eras and civilizations.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Filter by person, region, or keyword..."
            className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800"
          />
          <select
            value={eraFilter}
            onChange={(e) => setEraFilter(e.target.value)}
            aria-label="Filter timeline by era"
            className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800"
          >
            <option value="all">All Historical Eras</option>
            <option value="Antiquity">Antiquity</option>
            <option value="Medieval & Islamic Golden Age">Medieval &amp; Islamic Golden Age</option>
            <option value="Scientific Revolution">Scientific Revolution</option>
            <option value="Industrial & Modern">Industrial &amp; Modern</option>
            <option value="Information & Quantum Age">Information &amp; Quantum Age</option>
          </select>
          <select
            value={disciplineFilter}
            onChange={(e) => setDisciplineFilter(e.target.value)}
            aria-label="Filter timeline by discipline"
            className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800"
          >
            <option value="all">All Divisions</option>
            {disciplines.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code}. {d.name}
              </option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter timeline by discovery type"
            className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800"
          >
            <option value="all">All Discovery Types</option>
            <option value="Theoretical">Theoretical</option>
            <option value="Experimental">Experimental</option>
            <option value="Technological">Technological</option>
            <option value="Medical">Medical</option>
          </select>
        </div>
      </div>

      <div className="space-y-4">
        {filtered.map((ev) => {
          const influencedNames = ev.influencedIds
            .map((id) => events.find((e) => e.id === id)?.title)
            .filter(Boolean);
          return (
            <div
              key={ev.id}
              className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 grid grid-cols-1 md:grid-cols-12 gap-5"
            >
              <div className="md:col-span-3 space-y-1">
                <div className="text-xl font-mono font-semibold tabular-nums text-cyan-600 dark:text-cyan-400">
                  {ev.yearDisplay}
                </div>
                <div className="text-xs text-stone-500 dark:text-slate-400">
                  {ev.era} · {ev.civilization}
                </div>
                <div className="text-xs text-stone-500 dark:text-slate-400">{ev.region}</div>
              </div>

              <div className="md:col-span-9 space-y-2.5">
                <div className="text-xs font-mono text-stone-500 dark:text-slate-400">
                  {ev.disciplineName} · {ev.discoveryType} · {ev.personOrGroup}
                </div>
                <h2 className="text-xl font-display font-medium text-stone-900 dark:text-slate-100">{ev.title}</h2>
                <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed">{ev.description}</p>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  {influencedNames.length > 0 ? (
                    <div className="text-xs text-amber-700 dark:text-amber-400 inline-flex items-center gap-1.5">
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      <span>Historically influenced: {influencedNames.join('; ')}</span>
                    </div>
                  ) : (
                    <span />
                  )}

                  {ev.relatedArticleId && (
                    <button
                      type="button"
                      onClick={() => onOpenArticle(ev.relatedArticleId!)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Open Monograph</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

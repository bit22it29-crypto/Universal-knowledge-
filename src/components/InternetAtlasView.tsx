import {
  BookOpen,
  Code2,
  Compass,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  PlusCircle,
  Search,
  Sparkles,
  Thermometer,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Discipline } from '../../shared/types.ts';
import { api, InternetAtlasData, InternetPulseData } from '../lib/api.ts';
import { formatPaperApa, formatPaperBibTeX } from '../lib/exportUtils.ts';

interface InternetAtlasViewProps {
  disciplines: Discipline[];
  initialQuery?: string;
  onOpenTopic: (topic: string, disciplineName: string, subdisciplineName: string, disciplineId: string) => void;
}

const PRESET_QUERIES = [
  'James Webb Space Telescope',
  'CRISPR',
  'Transformer (deep learning)',
  'Photosynthesis',
  'Byzantine Empire',
  'Tokyo',
  'Superconductivity',
];

export const InternetAtlasView: React.FC<InternetAtlasViewProps> = ({
  disciplines,
  initialQuery,
  onOpenTopic,
}) => {
  const [query, setQuery] = useState(initialQuery || '');
  const [pulse, setPulse] = useState<InternetPulseData | null>(null);
  const [pulseLoading, setPulseLoading] = useState(true);
  const [atlas, setAtlas] = useState<InternetAtlasData | null>(null);
  const [atlasLoading, setAtlasLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    api
      .getInternetPulse()
      .then((data) => setPulse(data))
      .catch(() => {})
      .finally(() => setPulseLoading(false));
  }, []);

  const runAtlasSearch = async (targetQuery: string) => {
    const clean = targetQuery.trim();
    if (!clean) return;
    setQuery(clean);
    setAtlasLoading(true);
    setError(null);
    try {
      const data = await api.queryInternetAtlas(clean);
      setAtlas(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch open-internet dossier.');
    } finally {
      setAtlasLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery && initialQuery.trim()) {
      runAtlasSearch(initialQuery);
    }
  }, [initialQuery]);

  const importTopicToRepository = (title: string) => {
    const defaultDisc = disciplines[0];
    if (!defaultDisc) return;
    onOpenTopic(
      title,
      defaultDisc.name,
      defaultDisc.subdisciplines[0]?.name || 'Interdisciplinary Synthesis',
      defaultDisc.id
    );
  };

  const copyCitation = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Header & Omnisource Search Bar */}
      <section className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="text-[11px] font-mono uppercase tracking-widest text-cyan-700 dark:text-cyan-400">
              Live Open-Internet Aggregator · Zero Paid Keys Required
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-medium text-stone-900 dark:text-slate-100">
              Global Internet Atlas &amp; Knowledge Pulse
            </h1>
            <p className="text-sm text-stone-600 dark:text-slate-400 leading-relaxed">
              Query Wikipedia, Wikidata, Wikimedia Commons, NASA Image Archives, GitHub Open Source, Free Dictionary, Open-Meteo telemetry, REST Countries, and 8 scholarly literature indexes in a single live sweep.
            </p>
          </div>
          {atlas && (
            <button
              type="button"
              onClick={() => setAtlas(null)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-800 hover:border-cyan-500/60 cursor-pointer"
            >
              Back to Live Global Pulse
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAtlasSearch(query);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any concept, scientist, place, galaxy, molecule, or open-source software..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
            />
          </div>
          <button
            type="submit"
            disabled={atlasLoading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 hover:opacity-90 cursor-pointer whitespace-nowrap"
          >
            <Globe className="w-4 h-4" />
            <span>{atlasLoading ? 'Sweeping Internet...' : 'Query All Networks'}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-mono text-[11px] uppercase tracking-wider text-stone-500 dark:text-slate-400 mr-1">
            Quick probes:
          </span>
          {PRESET_QUERIES.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => runAtlasSearch(preset)}
              className="px-2.5 py-1 rounded-md border border-stone-200 dark:border-slate-800 text-stone-700 dark:text-slate-300 hover:border-cyan-500/60 transition-colors cursor-pointer"
            >
              {preset}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}
      </section>

      {/* Omnisource Query Dossier */}
      {atlasLoading && (
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-12 text-center space-y-2">
          <div className="text-sm font-mono text-cyan-600 dark:text-cyan-400">
            Querying Wikipedia, Wikidata, NASA, GitHub, OpenAlex, arXiv, PubMed &amp; planetary feeds...
          </div>
        </div>
      )}

      {atlas && !atlasLoading && (
        <div className="space-y-8">
          {/* Core Encyclopedia + Lexicon + Import CTA */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <article className="lg:col-span-8 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                    Encyclopedic &amp; Ontological Record
                    {atlas.wikidata ? ` · Wikidata ${atlas.wikidata.id}` : ''}
                  </div>
                  <h2 className="text-2xl font-display font-medium text-stone-900 dark:text-slate-100 mt-1">
                    {atlas.encyclopedia?.title || atlas.query}
                  </h2>
                  {atlas.encyclopedia?.description && (
                    <p className="text-xs text-cyan-700 dark:text-cyan-400 mt-1">
                      {atlas.encyclopedia.description}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => importTopicToRepository(atlas.encyclopedia?.title || atlas.query)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 hover:opacity-90 cursor-pointer whitespace-nowrap"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Synthesize &amp; Save Monograph</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-5 items-start">
                {atlas.encyclopedia?.thumbnail && (
                  <img
                    src={atlas.encyclopedia.thumbnail}
                    alt={atlas.encyclopedia.title}
                    className="w-full sm:w-44 h-44 object-cover rounded-lg border border-stone-200 dark:border-slate-800 shrink-0"
                  />
                )}
                <div className="space-y-3 text-sm text-stone-700 dark:text-slate-300 leading-relaxed">
                  <p>{atlas.encyclopedia?.extract || 'No direct Wikipedia lead extract found for this exact string.'}</p>
                  <div className="flex flex-wrap items-center gap-4 pt-2 text-xs">
                    {atlas.encyclopedia && (
                      <a
                        href={atlas.encyclopedia.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-400 hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Wikipedia Source</span>
                      </a>
                    )}
                    {atlas.wikidata && (
                      <a
                        href={atlas.wikidata.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-400 hover:underline"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        <span>Wikidata ({atlas.wikidata.id})</span>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </article>

            {/* Lexicon + Planetary / Country Telemetry */}
            <aside className="lg:col-span-4 space-y-5">
              {atlas.dictionary && (
                <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-2.5">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                    Lexical &amp; Phonetic Analysis
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-lg text-stone-900 dark:text-slate-100">
                      {atlas.dictionary.word}
                    </span>
                    {atlas.dictionary.phonetic && (
                      <span className="font-mono text-xs text-cyan-700 dark:text-cyan-400">
                        {atlas.dictionary.phonetic}
                      </span>
                    )}
                  </div>
                  {atlas.dictionary.partOfSpeech && (
                    <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">
                      {atlas.dictionary.partOfSpeech}
                    </div>
                  )}
                  <p className="text-xs text-stone-700 dark:text-slate-300 leading-relaxed">
                    {atlas.dictionary.definition}
                  </p>
                  {atlas.dictionary.origin && (
                    <p className="text-[11px] text-stone-500 dark:text-slate-400 border-t border-stone-100 dark:border-slate-800 pt-2">
                      Etymology: {atlas.dictionary.origin}
                    </p>
                  )}
                </div>
              )}

              {(atlas.climateTelemetry || atlas.countryInfo) && (
                <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-3">
                  <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                    <Thermometer className="w-3.5 h-3.5" />
                    <span>Live Earth &amp; Geographic Telemetry</span>
                  </div>
                  {atlas.climateTelemetry && (
                    <div className="space-y-1.5 text-xs">
                      <div className="font-medium text-stone-900 dark:text-slate-100">
                        {atlas.climateTelemetry.locationName}
                        {atlas.climateTelemetry.country ? `, ${atlas.climateTelemetry.country}` : ''}
                      </div>
                      <div className="grid grid-cols-3 gap-2 font-mono tabular-nums pt-1">
                        <div className="p-2 rounded-lg bg-stone-50 dark:bg-[#07090E]">
                          <div className="text-[10px] text-stone-500">TEMP</div>
                          <div className="text-sm font-medium">{atlas.climateTelemetry.temperatureC}°C</div>
                        </div>
                        <div className="p-2 rounded-lg bg-stone-50 dark:bg-[#07090E]">
                          <div className="text-[10px] text-stone-500">WIND</div>
                          <div className="text-sm font-medium">{atlas.climateTelemetry.windSpeedKmh} km/h</div>
                        </div>
                        <div className="p-2 rounded-lg bg-stone-50 dark:bg-[#07090E]">
                          <div className="text-[10px] text-stone-500">HUMIDITY</div>
                          <div className="text-sm font-medium">{atlas.climateTelemetry.humidityPct}%</div>
                        </div>
                      </div>
                      <div className="text-[11px] font-mono text-stone-500 tabular-nums">
                        {atlas.climateTelemetry.latitude.toFixed(2)}°, {atlas.climateTelemetry.longitude.toFixed(2)}°
                        {atlas.climateTelemetry.elevationM ? ` · ${atlas.climateTelemetry.elevationM} m` : ''}
                      </div>
                    </div>
                  )}

                  {atlas.countryInfo && (
                    <div className="pt-2 border-t border-stone-100 dark:border-slate-800 space-y-1.5 text-xs">
                      <div className="flex items-center gap-2">
                        {atlas.countryInfo.flagUrl && (
                          <img src={atlas.countryInfo.flagUrl} alt={atlas.countryInfo.name} className="w-6 h-4 object-cover rounded-sm" />
                        )}
                        <span className="font-medium text-stone-900 dark:text-slate-100">
                          {atlas.countryInfo.officialName}
                        </span>
                      </div>
                      <div className="text-stone-600 dark:text-slate-400 tabular-nums">
                        Capital: {atlas.countryInfo.capital} · Region: {atlas.countryInfo.region}
                      </div>
                      <div className="text-stone-600 dark:text-slate-400 font-mono tabular-nums text-[11px]">
                        Pop: {atlas.countryInfo.population.toLocaleString()} · Area: {atlas.countryInfo.areaKm2.toLocaleString()} km²
                      </div>
                      {atlas.countryInfo.languages.length > 0 && (
                        <div className="text-stone-500 dark:text-slate-400 text-[11px]">
                          Languages: {atlas.countryInfo.languages.join(', ')}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {!atlas.dictionary && !atlas.climateTelemetry && !atlas.countryInfo && (
                <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-2 text-xs">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                    Multi-Network Coverage
                  </div>
                  <div className="space-y-1.5 font-mono tabular-nums text-stone-700 dark:text-slate-300">
                    <div>Academic Records: {atlas.papers.length}</div>
                    <div>Open-Source Repos: {atlas.githubRepos.length}</div>
                    <div>NASA Visuals: {atlas.nasaMedia.length}</div>
                    <div>Commons Media: {atlas.commonsMedia.length}</div>
                  </div>
                </div>
              )}
            </aside>
          </div>

          {/* NASA + Wikimedia Commons Visual Archive */}
          {(atlas.nasaMedia.length > 0 || atlas.commonsMedia.length > 0) && (
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <h3 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
                  NASA Space Imagery &amp; Wikimedia Commons Archive
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {atlas.nasaMedia.map((nm) => (
                  <a
                    key={nm.nasaId}
                    href={`https://images.nasa.gov/details/${encodeURIComponent(nm.nasaId)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="group rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] overflow-hidden hover:border-cyan-500/60 transition-colors"
                  >
                    <img src={nm.imageUrl} alt={nm.title} className="w-full h-40 object-cover" loading="lazy" />
                    <div className="p-3.5 space-y-1">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                        NASA {nm.center ? `· ${nm.center}` : ''} {nm.dateCreated ? `· ${nm.dateCreated}` : ''}
                      </div>
                      <div className="text-xs font-medium text-stone-900 dark:text-slate-100 line-clamp-2 group-hover:text-cyan-600 dark:group-hover:text-cyan-400">
                        {nm.title}
                      </div>
                    </div>
                  </a>
                ))}
                {atlas.commonsMedia.map((cm, idx) => (
                  <a
                    key={`${cm.title}-${idx}`}
                    href={cm.pageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="group rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] overflow-hidden hover:border-cyan-500/60 transition-colors"
                  >
                    <img src={cm.imageUrl} alt={cm.title} className="w-full h-40 object-cover" loading="lazy" />
                    <div className="p-3.5 space-y-1">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                        Wikimedia Commons
                      </div>
                      <div className="text-xs font-medium text-stone-900 dark:text-slate-100 line-clamp-2 group-hover:text-cyan-600 dark:group-hover:text-cyan-400">
                        {cm.title}
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            </section>
          )}

          {/* Open Source Engineering + Scholarly Literature */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* GitHub Open Source */}
            <section className="lg:col-span-5 space-y-4">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <h3 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
                  Open-Source Repositories
                </h3>
              </div>
              {atlas.githubRepos.length === 0 ? (
                <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 text-xs text-stone-500">
                  No public GitHub repositories matched this exact query.
                </div>
              ) : (
                <div className="space-y-3">
                  {atlas.githubRepos.map((repo) => (
                    <a
                      key={repo.fullName}
                      href={repo.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-4 hover:border-cyan-500/60 transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-stone-900 dark:text-slate-100 truncate">
                          {repo.fullName}
                        </span>
                        <span className="font-mono text-xs text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                          ★ {repo.stars.toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-stone-600 dark:text-slate-400 line-clamp-2">{repo.description}</p>
                      <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">
                        {repo.language}
                        {repo.license ? ` · ${repo.license}` : ''}
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </section>

            {/* Peer-Reviewed Academic Papers */}
            <section className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <h3 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
                  Scholarly Papers, Preprints &amp; Books
                </h3>
              </div>
              {atlas.papers.length === 0 ? (
                <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 text-xs text-stone-500">
                  No live scholarly records matched this exact query.
                </div>
              ) : (
                <div className="space-y-3">
                  {atlas.papers.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-stone-500 dark:text-slate-400">
                        <span>
                          {p.provider} · {p.publicationDate}
                        </span>
                        {p.openAccess && (
                          <span className="text-emerald-600 dark:text-emerald-400">Open Access</span>
                        )}
                      </div>
                      <a
                        href={p.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="block text-sm font-medium text-stone-900 dark:text-slate-100 hover:text-cyan-600 dark:hover:text-cyan-400"
                      >
                        {p.title}
                      </a>
                      <p className="text-xs text-stone-600 dark:text-slate-400 line-clamp-2">{p.abstract}</p>
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => copyCitation(`${p.id}-bib`, formatPaperBibTeX(p))}
                          className="font-mono text-stone-500 hover:text-cyan-600 dark:hover:text-cyan-400 cursor-pointer"
                        >
                          {copiedId === `${p.id}-bib` ? 'Copied BibTeX' : 'Copy BibTeX'}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyCitation(`${p.id}-apa`, formatPaperApa(p))}
                          className="font-mono text-stone-500 hover:text-cyan-600 dark:hover:text-cyan-400 cursor-pointer"
                        >
                          {copiedId === `${p.id}-apa` ? 'Copied APA' : 'Copy APA'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Live Global Knowledge Pulse (Default View) */}
      {!atlas && !atlasLoading && (
        <div className="space-y-8">
          {pulseLoading ? (
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-12 text-center text-sm text-stone-500">
              Synchronizing with Wikimedia Featured Feed and NASA Image Observatory...
            </div>
          ) : pulse ? (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {pulse.featuredArticle && (
                  <div className="lg:col-span-7 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-4">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                      Wikipedia Featured Monograph · {pulse.dateIso}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-5 items-start">
                      {pulse.featuredArticle.thumbnail && (
                        <img
                          src={pulse.featuredArticle.thumbnail}
                          alt={pulse.featuredArticle.title}
                          className="w-full sm:w-40 h-40 object-cover rounded-lg border border-stone-200 dark:border-slate-800 shrink-0"
                        />
                      )}
                      <div className="space-y-3">
                        <h2 className="text-2xl font-display font-medium text-stone-900 dark:text-slate-100">
                          {pulse.featuredArticle.title}
                        </h2>
                        <p className="text-sm text-stone-600 dark:text-slate-400 leading-relaxed line-clamp-4">
                          {pulse.featuredArticle.extract}
                        </p>
                        <div className="flex flex-wrap gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => runAtlasSearch(pulse.featuredArticle!.title)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Inspect Full Internet Dossier</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => importTopicToRepository(pulse.featuredArticle!.title)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-800 hover:border-cyan-500/60 cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>Open as Monograph</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {pulse.spaceHighlight && (
                  <div className="lg:col-span-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] overflow-hidden flex flex-col">
                    <img
                      src={pulse.spaceHighlight.imageUrl}
                      alt={pulse.spaceHighlight.title}
                      className="w-full h-48 object-cover"
                    />
                    <div className="p-5 space-y-2 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                          NASA Space Observatory Visual
                        </div>
                        <h3 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100 mt-1">
                          {pulse.spaceHighlight.title}
                        </h3>
                        <p className="text-xs text-stone-600 dark:text-slate-400 mt-1 line-clamp-3">
                          {pulse.spaceHighlight.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => runAtlasSearch(pulse.spaceHighlight!.title)}
                        className="text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline self-start pt-2 cursor-pointer"
                      >
                        Explore astronomy papers &amp; media →
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Most-Read & On This Day */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <section className="lg:col-span-7 space-y-4">
                  <h3 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
                    Trending Across Global Encyclopedia Readers
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {pulse.mostRead.map((item) => (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => runAtlasSearch(item.title)}
                        className="text-left rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-4 hover:border-cyan-500/60 transition-colors flex gap-3 items-start cursor-pointer"
                      >
                        {item.thumbnail && (
                          <img src={item.thumbnail} alt="" className="w-12 h-12 rounded-md object-cover shrink-0" />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-sm font-medium text-stone-900 dark:text-slate-100 truncate">
                            {item.title}
                          </div>
                          <div className="text-xs text-stone-500 dark:text-slate-400 line-clamp-2">
                            {item.description}
                          </div>
                          {item.views > 0 && (
                            <div className="text-[11px] font-mono text-cyan-700 dark:text-cyan-400 tabular-nums">
                              {item.views.toLocaleString()} daily readers
                            </div>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="lg:col-span-5 space-y-4">
                  <h3 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
                    On This Day in Human Chronicle
                  </h3>
                  <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] divide-y divide-stone-100 dark:divide-slate-800">
                    {pulse.onThisDay.map((ev, i) => (
                      <div key={i} className="p-4 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-medium text-cyan-700 dark:text-cyan-400 tabular-nums">
                            {ev.year}
                          </span>
                          {ev.articleTitle && (
                            <button
                              type="button"
                              onClick={() => runAtlasSearch(ev.articleTitle!)}
                              className="text-[11px] text-stone-500 hover:text-cyan-600 dark:hover:text-cyan-400 hover:underline cursor-pointer"
                            >
                              Probe {ev.articleTitle} →
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-stone-700 dark:text-slate-300 leading-relaxed">{ev.text}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
};

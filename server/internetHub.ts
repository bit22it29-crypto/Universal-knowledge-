import { ResearchPaper } from '../shared/types.ts';
import { queryAcademicLibrary } from './researchClient.ts';

const USER_AGENT = 'UniversalKnowledgePlatform/1.0 (https://universalknowledge.org)';

async function fetchJsonSafe<T>(url: string, timeoutMs = 6000, extraHeaders?: Record<string, string>): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        ...(extraHeaders || {}),
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface InternetPulsePayload {
  dateIso: string;
  featuredArticle?: {
    title: string;
    extract: string;
    thumbnail?: string;
    url: string;
  };
  mostRead: Array<{
    title: string;
    description: string;
    views: number;
    thumbnail?: string;
    url: string;
  }>;
  onThisDay: Array<{
    year: number;
    text: string;
    articleTitle?: string;
    url?: string;
  }>;
  spaceHighlight?: {
    title: string;
    description: string;
    imageUrl: string;
    nasaId: string;
    dateCreated?: string;
  };
}

export interface InternetAtlasPayload {
  query: string;
  fetchedAt: string;
  encyclopedia?: {
    title: string;
    description: string;
    extract: string;
    thumbnail?: string;
    url: string;
  };
  wikidata?: {
    id: string;
    label: string;
    description: string;
    url: string;
  };
  dictionary?: {
    word: string;
    phonetic?: string;
    partOfSpeech?: string;
    definition: string;
    origin?: string;
    synonyms: string[];
  };
  commonsMedia: Array<{
    title: string;
    imageUrl: string;
    pageUrl: string;
  }>;
  nasaMedia: Array<{
    nasaId: string;
    title: string;
    description: string;
    imageUrl: string;
    dateCreated?: string;
    center?: string;
  }>;
  githubRepos: Array<{
    name: string;
    fullName: string;
    description: string;
    stars: number;
    language: string;
    license?: string;
    url: string;
  }>;
  countryInfo?: {
    name: string;
    officialName: string;
    capital: string;
    region: string;
    population: number;
    areaKm2: number;
    languages: string[];
    currencies: string[];
    flagUrl?: string;
  };
  climateTelemetry?: {
    locationName: string;
    country: string;
    latitude: number;
    longitude: number;
    temperatureC: number;
    windSpeedKmh: number;
    humidityPct: number;
    elevationM?: number;
  };
  papers: ResearchPaper[];
}

let cachedPulse: { expiresAt: number; data: InternetPulsePayload } | null = null;
const atlasCache = new Map<string, { expiresAt: number; data: InternetAtlasPayload }>();

async function fetchNasaMedia(query: string, limit = 6) {
  const url = new URL('https://images-api.nasa.gov/search');
  url.searchParams.set('q', query);
  url.searchParams.set('media_type', 'image');
  url.searchParams.set('page_size', String(limit));

  const data = await fetchJsonSafe<{
    collection?: {
      items?: Array<{
        data?: Array<{
          nasa_id?: string;
          title?: string;
          description?: string;
          date_created?: string;
          center?: string;
        }>;
        links?: Array<{ href?: string; rel?: string }>;
      }>;
    };
  }>(url.toString(), 6000);

  return (data?.collection?.items || [])
    .map((item) => {
      const meta = item.data?.[0];
      const thumb = item.links?.find((l) => l.href && (l.rel === 'preview' || l.href.endsWith('.jpg')))?.href;
      if (!meta?.title || !meta?.nasa_id || !thumb) return null;
      return {
        nasaId: meta.nasa_id,
        title: meta.title,
        description: (meta.description || 'NASA archival visual record.').replace(/<[^>]+>/g, ' ').slice(0, 280),
        imageUrl: thumb,
        dateCreated: meta.date_created?.slice(0, 10),
        center: meta.center,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
}

export async function getInternetPulse(): Promise<InternetPulsePayload> {
  if (cachedPulse && cachedPulse.expiresAt > Date.now()) {
    return cachedPulse.data;
  }

  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');

  const [featuredFeed, nasaItems] = await Promise.all([
    fetchJsonSafe<{
      tfa?: {
        titles?: { normalized?: string };
        extract?: string;
        thumbnail?: { source?: string };
        content_urls?: { desktop?: { page?: string } };
      };
      mostread?: {
        articles?: Array<{
          titles?: { normalized?: string };
          normalizedtitle?: string;
          description?: string;
          views?: number;
          thumbnail?: { source?: string };
          content_urls?: { desktop?: { page?: string } };
        }>;
      };
      onthisday?: Array<{
        year?: number;
        text?: string;
        pages?: Array<{
          titles?: { normalized?: string };
          content_urls?: { desktop?: { page?: string } };
        }>;
      }>;
    }>(`https://en.wikipedia.org/api/rest_v1/feed/featured/${yyyy}/${mm}/${dd}`, 6500),
    fetchNasaMedia('nebula galaxy james webb', 3),
  ]);

  const featuredArticle = featuredFeed?.tfa?.titles?.normalized
    ? {
        title: featuredFeed.tfa.titles.normalized,
        extract: featuredFeed.tfa.extract || 'Featured encyclopedic entry.',
        thumbnail: featuredFeed.tfa.thumbnail?.source,
        url: featuredFeed.tfa.content_urls?.desktop?.page || 'https://en.wikipedia.org',
      }
    : undefined;

  const mostRead = (featuredFeed?.mostread?.articles || [])
    .filter((a) => {
      const t = a.normalizedtitle || a.titles?.normalized || '';
      return t && !/main page|special:/i.test(t);
    })
    .slice(0, 8)
    .map((a) => ({
      title: a.normalizedtitle || a.titles?.normalized || 'Topic',
      description: a.description || 'Trending global knowledge topic',
      views: a.views || 0,
      thumbnail: a.thumbnail?.source,
      url: a.content_urls?.desktop?.page || 'https://en.wikipedia.org',
    }));

  const onThisDay = (featuredFeed?.onthisday || [])
    .filter((e) => typeof e.year === 'number' && e.text)
    .slice(0, 7)
    .map((e) => ({
      year: e.year!,
      text: e.text!,
      articleTitle: e.pages?.[0]?.titles?.normalized,
      url: e.pages?.[0]?.content_urls?.desktop?.page,
    }));

  const payload: InternetPulsePayload = {
    dateIso: `${yyyy}-${mm}-${dd}`,
    featuredArticle,
    mostRead,
    onThisDay,
    spaceHighlight: nasaItems[0],
  };

  cachedPulse = { expiresAt: Date.now() + 1000 * 60 * 15, data: payload };
  return payload;
}

async function fetchWikiSummaryAndCommons(query: string) {
  const searchUrl = new URL('https://en.wikipedia.org/w/api.php');
  searchUrl.searchParams.set('action', 'query');
  searchUrl.searchParams.set('list', 'search');
  searchUrl.searchParams.set('srsearch', query);
  searchUrl.searchParams.set('srlimit', '1');
  searchUrl.searchParams.set('format', 'json');

  const searchRes = await fetchJsonSafe<{
    query?: { search?: Array<{ title?: string }> };
  }>(searchUrl.toString(), 5000);

  const bestTitle = searchRes?.query?.search?.[0]?.title || query;
  const summaryRes = await fetchJsonSafe<{
    title?: string;
    description?: string;
    extract?: string;
    thumbnail?: { source?: string };
    content_urls?: { desktop?: { page?: string } };
  }>(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(bestTitle.replace(/ /g, '_'))}`, 5500);

  const commonsUrl = new URL('https://commons.wikimedia.org/w/api.php');
  commonsUrl.searchParams.set('action', 'query');
  commonsUrl.searchParams.set('generator', 'search');
  commonsUrl.searchParams.set('gsrsearch', `${bestTitle} filetype:bitmap`);
  commonsUrl.searchParams.set('gsrnamespace', '6');
  commonsUrl.searchParams.set('gsrlimit', '4');
  commonsUrl.searchParams.set('prop', 'imageinfo');
  commonsUrl.searchParams.set('iiprop', 'url|mime');
  commonsUrl.searchParams.set('iiurlwidth', '640');
  commonsUrl.searchParams.set('format', 'json');

  const commonsData = await fetchJsonSafe<{
    query?: {
      pages?: Record<
        string,
        {
          title?: string;
          imageinfo?: Array<{ thumburl?: string; url?: string; descriptionurl?: string; mime?: string }>;
        }
      >;
    };
  }>(commonsUrl.toString(), 5500);

  const commonsMedia = Object.values(commonsData?.query?.pages || {})
    .map((p) => {
      const info = p.imageinfo?.[0];
      const img = info?.thumburl || info?.url;
      if (!img || (info?.mime && !info.mime.startsWith('image/'))) return null;
      return {
        title: (p.title || 'Wikimedia Media').replace(/^File:/i, '').replace(/\.[^.]+$/, ''),
        imageUrl: img,
        pageUrl: info?.descriptionurl || 'https://commons.wikimedia.org',
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const encyclopedia = summaryRes?.extract
    ? {
        title: summaryRes.title || bestTitle,
        description: summaryRes.description || 'Encyclopedic Topic',
        extract: summaryRes.extract,
        thumbnail: summaryRes.thumbnail?.source,
        url: summaryRes.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(bestTitle)}`,
      }
    : undefined;

  return { encyclopedia, commonsMedia };
}

async function fetchWikidataEntity(query: string) {
  const url = new URL('https://www.wikidata.org/w/api.php');
  url.searchParams.set('action', 'wbsearchentities');
  url.searchParams.set('search', query);
  url.searchParams.set('language', 'en');
  url.searchParams.set('limit', '1');
  url.searchParams.set('format', 'json');

  const data = await fetchJsonSafe<{
    search?: Array<{ id?: string; label?: string; description?: string; url?: string }>;
  }>(url.toString(), 4500);
  const item = data?.search?.[0];
  if (!item?.id) return undefined;
  return {
    id: item.id,
    label: item.label || query,
    description: item.description || 'Wikidata ontological item',
    url: item.url ? (item.url.startsWith('//') ? `https:${item.url}` : item.url) : `https://www.wikidata.org/wiki/${item.id}`,
  };
}

async function fetchDictionaryEntry(query: string) {
  const headword = query.trim().split(/\s+/)[0]?.replace(/[^a-zA-Z-]/g, '');
  if (!headword || headword.length < 2) return undefined;
  const data = await fetchJsonSafe<
    Array<{
      word?: string;
      phonetic?: string;
      origin?: string;
      meanings?: Array<{
        partOfSpeech?: string;
        definitions?: Array<{ definition?: string; synonyms?: string[] }>;
        synonyms?: string[];
      }>;
    }>
  >(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(headword.toLowerCase())}`, 4000);

  const entry = data?.[0];
  const firstMeaning = entry?.meanings?.[0];
  const firstDef = firstMeaning?.definitions?.[0]?.definition;
  if (!entry?.word || !firstDef) return undefined;
  return {
    word: entry.word,
    phonetic: entry.phonetic,
    partOfSpeech: firstMeaning?.partOfSpeech,
    definition: firstDef,
    origin: entry.origin,
    synonyms: (firstMeaning?.synonyms || firstMeaning?.definitions?.[0]?.synonyms || []).slice(0, 6),
  };
}

async function fetchGithubRepos(query: string) {
  const url = new URL('https://api.github.com/search/repositories');
  url.searchParams.set('q', query);
  url.searchParams.set('sort', 'stars');
  url.searchParams.set('per_page', '5');

  const data = await fetchJsonSafe<{
    items?: Array<{
      name?: string;
      full_name?: string;
      description?: string;
      stargazers_count?: number;
      language?: string;
      license?: { spdx_id?: string };
      html_url?: string;
    }>;
  }>(url.toString(), 5000, { Accept: 'application/vnd.github+json' });

  return (data?.items || [])
    .filter((r) => r.full_name && r.html_url)
    .map((r) => ({
      name: r.name || r.full_name!,
      fullName: r.full_name!,
      description: r.description || 'Open-source technical repository on GitHub.',
      stars: r.stargazers_count || 0,
      language: r.language || 'Multi-language',
      license: r.license?.spdx_id && r.license.spdx_id !== 'NOASSERTION' ? r.license.spdx_id : undefined,
      url: r.html_url!,
    }));
}

async function fetchGeoAndClimate(query: string) {
  const clean = query.trim();
  const [countries, geo] = await Promise.all([
    clean.split(/\s+/).length <= 3
      ? fetchJsonSafe<
          Array<{
            name?: { common?: string; official?: string };
            capital?: string[];
            region?: string;
            population?: number;
            area?: number;
            languages?: Record<string, string>;
            currencies?: Record<string, { name?: string; symbol?: string }>;
            flags?: { svg?: string; png?: string };
          }>
        >(`https://restcountries.com/v3.1/name/${encodeURIComponent(clean)}?fullText=false`, 4000)
      : Promise.resolve(null),
    clean.split(/\s+/).length <= 3
      ? fetchJsonSafe<{
          results?: Array<{
            name?: string;
            country?: string;
            latitude?: number;
            longitude?: number;
            elevation?: number;
            feature_code?: string;
          }>;
        }>(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=1&language=en&format=json`, 4000)
      : Promise.resolve(null),
  ]);

  const c = countries?.[0];
  const countryInfo = c?.name?.common
    ? {
        name: c.name.common,
        officialName: c.name.official || c.name.common,
        capital: c.capital?.[0] || 'N/A',
        region: c.region || 'Global',
        population: c.population || 0,
        areaKm2: c.area || 0,
        languages: Object.values(c.languages || {}).slice(0, 5),
        currencies: Object.values(c.currencies || {})
          .map((cur) => cur.name || '')
          .filter(Boolean)
          .slice(0, 3),
        flagUrl: c.flags?.svg || c.flags?.png,
      }
    : undefined;

  let climateTelemetry: InternetAtlasPayload['climateTelemetry'] | undefined;
  const loc = geo?.results?.[0];
  // Only show live weather telemetry if this actually matches a populated place or country
  if (loc && typeof loc.latitude === 'number' && typeof loc.longitude === 'number' && (countryInfo || /^(PPL|ADM|ISL)/.test(loc.feature_code || ''))) {
    const weather = await fetchJsonSafe<{
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        wind_speed_10m?: number;
      };
    }>(
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m`,
      4000
    );
    if (weather?.current && typeof weather.current.temperature_2m === 'number') {
      climateTelemetry = {
        locationName: loc.name || clean,
        country: loc.country || '',
        latitude: loc.latitude,
        longitude: loc.longitude,
        temperatureC: weather.current.temperature_2m,
        windSpeedKmh: weather.current.wind_speed_10m || 0,
        humidityPct: weather.current.relative_humidity_2m || 0,
        elevationM: loc.elevation,
      };
    }
  }

  return { countryInfo, climateTelemetry };
}

export async function queryInternetAtlas(query: string): Promise<InternetAtlasPayload> {
  const clean = query.trim();
  const key = clean.toLowerCase();
  const cached = atlasCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const [wikiBundle, wikidata, dictionary, nasaMedia, githubRepos, geoBundle, papers] = await Promise.all([
    fetchWikiSummaryAndCommons(clean),
    fetchWikidataEntity(clean),
    fetchDictionaryEntry(clean),
    fetchNasaMedia(clean, 4),
    fetchGithubRepos(clean),
    fetchGeoAndClimate(clean),
    queryAcademicLibrary(clean, 'all').catch(() => [] as ResearchPaper[]),
  ]);

  const payload: InternetAtlasPayload = {
    query: clean,
    fetchedAt: new Date().toISOString(),
    encyclopedia: wikiBundle.encyclopedia,
    wikidata,
    dictionary,
    commonsMedia: wikiBundle.commonsMedia,
    nasaMedia,
    githubRepos,
    countryInfo: geoBundle.countryInfo,
    climateTelemetry: geoBundle.climateTelemetry,
    papers: papers.slice(0, 12),
  };

  if (atlasCache.size > 80) atlasCache.clear();
  atlasCache.set(key, { expiresAt: Date.now() + 1000 * 60 * 10, data: payload });
  return payload;
}

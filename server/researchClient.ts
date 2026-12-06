import https from 'https';
import { ResearchPaper } from '../shared/types.ts';
import { getDb } from './db.ts';

interface CacheEntry {
  expiresAt: number;
  papers: ResearchPaper[];
}

const queryCache = new Map<string, CacheEntry>();

function sanitizeSearchTerms(query: string): string {
  return query.replace(/[()[\]{}"']/g, ' ').replace(/\s+/g, ' ').trim();
}

function fetchJsonIpv4<T>(urlStr: string, headers: Record<string, string>, timeoutMs = 8000): Promise<T | null> {
  return new Promise((resolve) => {
    const req = https.get(urlStr, { family: 4, headers, timeout: timeoutMs }, (res) => {
      if ((res.statusCode || 500) >= 400) {
        res.resume();
        resolve(null);
        return;
      }
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')) as T);
        } catch {
          resolve(null);
        }
      });
    });
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
    req.on('error', () => resolve(null));
  });
}

function reconstructAbstract(invertedIndex?: Record<string, number[]>): string {
  if (!invertedIndex) return 'Abstract not provided by publisher.';
  const words: string[] = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    for (const pos of positions) {
      words[pos] = word;
    }
  }
  return words.filter(Boolean).join(' ').slice(0, 600);
}

async function fetchOpenAlex(query: string): Promise<ResearchPaper[]> {
  const url = new URL('https://api.openalex.org/works');
  url.searchParams.set('search', query);
  url.searchParams.set('per-page', '6');
  url.searchParams.set(
    'select',
    'id,title,publication_date,authorships,primary_location,doi,abstract_inverted_index,concepts,referenced_works_count,open_access'
  );

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': 'UniversalKnowledgePlatform/1.0 (mailto:research@universalknowledge.org)' },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{
        id: string;
        title?: string;
        publication_date?: string;
        authorships?: Array<{ author?: { display_name?: string } }>;
        primary_location?: { source?: { display_name?: string } };
        doi?: string;
        abstract_inverted_index?: Record<string, number[]>;
        concepts?: Array<{ display_name?: string }>;
        referenced_works_count?: number;
        open_access?: { is_oa?: boolean; oa_url?: string };
      }>;
    };
    return (data.results || [])
      .filter((w) => w.title)
      .map((w) => ({
        id: `oa-${w.id.split('/').pop() || Math.random()}`,
        title: w.title || 'Untitled Work',
        authors: (w.authorships || []).slice(0, 5).map((a) => a.author?.display_name || 'Unknown Author'),
        publicationDate: w.publication_date || 'Unknown',
        abstract: reconstructAbstract(w.abstract_inverted_index),
        journalOrPublisher: w.primary_location?.source?.display_name || 'OpenAlex Indexed Source',
        doi: w.doi ? w.doi.replace('https://doi.org/', '') : undefined,
        sourceUrl: w.open_access?.oa_url || w.doi || w.id,
        discipline: w.concepts?.[0]?.display_name || 'Interdisciplinary',
        keywords: (w.concepts || []).slice(0, 4).map((c) => c.display_name || '').filter(Boolean),
        referencesCount: w.referenced_works_count || 0,
        openAccess: Boolean(w.open_access?.is_oa),
        provider: 'OpenAlex',
        classification: 'Peer-reviewed research',
      }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchArxiv(query: string): Promise<ResearchPaper[]> {
  const safeQuery = sanitizeSearchTerms(query) || query;
  const url = new URL('https://export.arxiv.org/api/query');
  url.searchParams.set('search_query', `all:${safeQuery}`);
  url.searchParams.set('start', '0');
  url.searchParams.set('max_results', '5');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url.toString(), { signal: controller.signal });
    if (!res.ok) return [];
    const xml = await res.text();
    const entries = xml.split('<entry>').slice(1);
    return entries.map((entry, i) => {
      const extract = (tag: string) => {
        const m = entry.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
        return m ? m[1].replace(/\s+/g, ' ').trim() : '';
      };
      const authorMatches = [...entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].map((m) => m[1].trim());
      const idUrl = extract('id');
      return {
        id: `arxiv-${i}-${Date.now()}`,
        title: extract('title') || 'arXiv Preprint',
        authors: authorMatches.slice(0, 5),
        publicationDate: extract('published').slice(0, 10) || 'Recent',
        abstract: extract('summary').slice(0, 600) || 'No abstract available.',
        journalOrPublisher: 'arXiv Preprint Archive',
        sourceUrl: idUrl || 'https://arxiv.org',
        discipline: 'Physics, Mathematics & Computer Science',
        keywords: ['Preprint', 'Open Access'],
        referencesCount: 0,
        openAccess: true,
        provider: 'arXiv',
        classification: 'Primary research',
      };
    });
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCrossref(query: string): Promise<ResearchPaper[]> {
  const url = new URL('https://api.crossref.org/works');
  url.searchParams.set('query', query);
  url.searchParams.set('rows', '5');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': 'UniversalKnowledgePlatform/1.0 (mailto:research@universalknowledge.org)' },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      message?: {
        items?: Array<{
          DOI?: string;
          title?: string[];
          author?: Array<{ given?: string; family?: string }>;
          published?: { 'date-parts'?: number[][] };
          abstract?: string;
          'container-title'?: string[];
          URL?: string;
          'references-count'?: number;
          subject?: string[];
        }>;
      };
    };
    return (data.message?.items || [])
      .filter((item) => item.title && item.title[0])
      .map((item, i) => {
        const dp = item.published?.['date-parts']?.[0];
        const pubDate = dp ? dp.join('-') : 'Indexed';
        const cleanAbstract = item.abstract
          ? item.abstract.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600)
          : 'Abstract metadata registered via Crossref DOI.';
        return {
          id: `cr-${i}-${item.DOI || Date.now()}`,
          title: item.title![0],
          authors: (item.author || [])
            .slice(0, 5)
            .map((a) => `${a.given || ''} ${a.family || ''}`.trim())
            .filter(Boolean),
          publicationDate: pubDate,
          abstract: cleanAbstract,
          journalOrPublisher: item['container-title']?.[0] || 'Crossref Registered Journal',
          doi: item.DOI,
          sourceUrl: item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : 'https://search.crossref.org'),
          discipline: item.subject?.[0] || 'Academic Literature',
          keywords: (item.subject || []).slice(0, 4),
          referencesCount: item['references-count'] || 0,
          openAccess: false,
          provider: 'Crossref',
          classification: 'Peer-reviewed research',
        };
      });
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPubMed(query: string): Promise<ResearchPaper[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const searchUrl = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi');
    searchUrl.searchParams.set('db', 'pubmed');
    searchUrl.searchParams.set('term', query);
    searchUrl.searchParams.set('retmax', '5');
    searchUrl.searchParams.set('retmode', 'json');

    const sRes = await fetch(searchUrl.toString(), { signal: controller.signal });
    if (!sRes.ok) return [];
    const sData = (await sRes.json()) as { esearchresult?: { idlist?: string[] } };
    const ids = sData.esearchresult?.idlist || [];
    if (ids.length === 0) return [];

    const sumUrl = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi');
    sumUrl.searchParams.set('db', 'pubmed');
    sumUrl.searchParams.set('id', ids.join(','));
    sumUrl.searchParams.set('retmode', 'json');

    const sumRes = await fetch(sumUrl.toString(), { signal: controller.signal });
    if (!sumRes.ok) return [];
    const sumData = (await sumRes.json()) as {
      result?: Record<
        string,
        {
          uid?: string;
          title?: string;
          pubdate?: string;
          fulljournalname?: string;
          source?: string;
          authors?: Array<{ name?: string }>;
          articleids?: Array<{ idtype?: string; value?: string }>;
        }
      >;
    };

    const resultMap = sumData.result || {};
    return ids
      .map((id) => resultMap[id])
      .filter((item): item is NonNullable<typeof item> => Boolean(item && item.title))
      .map((item) => {
        const doiObj = item.articleids?.find((a) => a.idtype === 'doi');
        const pmcObj = item.articleids?.find((a) => a.idtype === 'pmc');
        return {
          id: `pm-${item.uid}`,
          title: item.title!.replace(/\.$/, ''),
          authors: (item.authors || []).slice(0, 5).map((a) => a.name || 'PubMed Author'),
          publicationDate: item.pubdate || 'Indexed',
          abstract: `Indexed in NCBI PubMed (${item.fulljournalname || item.source || 'Biomedical Journal'}). Follow the source link to view the full abstract and PMC full text when open access.`,
          journalOrPublisher: item.fulljournalname || item.source || 'PubMed / MEDLINE',
          doi: doiObj?.value,
          sourceUrl: `https://pubmed.ncbi.nlm.nih.gov/${item.uid}/`,
          discipline: 'Medicine & Life Sciences',
          keywords: ['PubMed', 'MEDLINE', ...(pmcObj ? ['PMC Open Access'] : [])],
          referencesCount: 0,
          openAccess: Boolean(pmcObj),
          provider: 'PubMed',
          classification: 'Peer-reviewed research',
        };
      });
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchInternetArchive(query: string): Promise<ResearchPaper[]> {
  const safeQuery = sanitizeSearchTerms(query) || query;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const url = new URL('https://archive.org/advancedsearch.php');
    url.searchParams.set('q', `(${safeQuery}) AND mediatype:(texts)`);
    url.searchParams.set('fl[]', 'identifier,title,creator,year,publisher,description');
    url.searchParams.set('rows', '4');
    url.searchParams.set('output', 'json');

    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': 'UniversalKnowledgePlatform/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      response?: {
        docs?: Array<{
          identifier?: string;
          title?: string;
          creator?: string | string[];
          year?: string | number;
          publisher?: string | string[];
          description?: string | string[];
        }>;
      };
    };

    return (data.response?.docs || [])
      .filter((d) => d.identifier && d.title)
      .map((d) => {
        const creators = Array.isArray(d.creator) ? d.creator : d.creator ? [d.creator] : ['Archival Author'];
        const pub = Array.isArray(d.publisher) ? d.publisher[0] : d.publisher;
        const descRaw = Array.isArray(d.description) ? d.description.join(' ') : d.description || '';
        const cleanDesc = descRaw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        return {
          id: `ia-${d.identifier}`,
          title: d.title!,
          authors: creators.slice(0, 4),
          publicationDate: d.year ? String(d.year) : 'Archival',
          abstract:
            cleanDesc.slice(0, 500) ||
            'Digitized historical or scholarly text preserved in the Internet Archive open collection.',
          journalOrPublisher: pub || 'Internet Archive Open Library',
          sourceUrl: `https://archive.org/details/${encodeURIComponent(d.identifier!)}`,
          discipline: 'Archival & Historical Sources',
          keywords: ['Internet Archive', 'Open Text', 'Preservation'],
          referencesCount: 0,
          openAccess: true,
          provider: 'Internet Archive',
          classification: 'Primary research',
        };
      });
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchEuropePmc(query: string): Promise<ResearchPaper[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const url = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
    url.searchParams.set('query', query);
    url.searchParams.set('format', 'json');
    url.searchParams.set('pageSize', '5');
    url.searchParams.set('resultType', 'core');

    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': 'UniversalKnowledgePlatform/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      resultList?: {
        result?: Array<{
          id?: string;
          source?: string;
          title?: string;
          authorString?: string;
          pubYear?: string;
          journalTitle?: string;
          abstractText?: string;
          doi?: string;
          pmid?: string;
          pmcid?: string;
          isOpenAccess?: string;
        }>;
      };
    };

    return (data.resultList?.result || [])
      .filter((r) => r.title)
      .map((r, i) => {
        const cleanAbs = r.abstractText
          ? r.abstractText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600)
          : `Indexed in Europe PMC (${r.journalTitle || 'Life & Biomedical Sciences'}).`;
        const sourceUrl = r.pmcid
          ? `https://europepmc.org/article/PMC/${r.pmcid.replace(/^PMC/i, '')}`
          : r.doi
            ? `https://doi.org/${r.doi}`
            : r.pmid
              ? `https://europepmc.org/article/MED/${r.pmid}`
              : 'https://europepmc.org';
        return {
          id: `epmc-${r.id || i}`,
          title: r.title!.replace(/\.$/, ''),
          authors: (r.authorString || 'Europe PMC Authors').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 5),
          publicationDate: r.pubYear || 'Indexed',
          abstract: cleanAbs,
          journalOrPublisher: r.journalTitle || 'Europe PMC Archive',
          doi: r.doi,
          sourceUrl,
          discipline: 'Medicine, Biology & Life Sciences',
          keywords: ['Europe PMC', ...(r.pmcid ? ['PMC Full Text'] : [])],
          referencesCount: 0,
          openAccess: r.isOpenAccess === 'Y' || Boolean(r.pmcid),
          provider: 'Europe PMC',
          classification: 'Peer-reviewed research',
        };
      });
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchDoaj(query: string): Promise<ResearchPaper[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const url = `https://doaj.org/api/search/articles/${encodeURIComponent(query)}?pageSize=5`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'UniversalKnowledgePlatform/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{
        id?: string;
        bibjson?: {
          title?: string;
          author?: Array<{ name?: string }>;
          year?: string;
          journal?: { title?: string };
          abstract?: string;
          keywords?: string[];
          identifier?: Array<{ id?: string; type?: string }>;
          link?: Array<{ url?: string }>;
        };
      }>;
    };

    return (data.results || [])
      .filter((r) => r.bibjson?.title)
      .map((r, i) => {
        const b = r.bibjson!;
        const doiId = b.identifier?.find((id) => id.type?.toLowerCase() === 'doi')?.id;
        const linkUrl = b.link?.[0]?.url || (doiId ? `https://doi.org/${doiId}` : 'https://doaj.org');
        return {
          id: `doaj-${r.id || i}`,
          title: b.title!,
          authors: (b.author || []).slice(0, 5).map((a) => a.name || 'DOAJ Author'),
          publicationDate: b.year || 'Indexed',
          abstract: b.abstract
            ? b.abstract.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600)
            : 'Open-access peer-reviewed article indexed by the Directory of Open Access Journals (DOAJ).',
          journalOrPublisher: b.journal?.title || 'Directory of Open Access Journals',
          doi: doiId,
          sourceUrl: linkUrl,
          discipline: 'Open-Access Multidisciplinary Journal',
          keywords: (b.keywords || ['DOAJ', 'Open Access']).slice(0, 4),
          referencesCount: 0,
          openAccess: true,
          provider: 'DOAJ',
          classification: 'Peer-reviewed research',
        };
      });
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOpenLibrary(query: string): Promise<ResearchPaper[]> {
  const safeQuery = sanitizeSearchTerms(query) || query;
  const url = new URL('https://openlibrary.org/search.json');
  url.searchParams.set('q', safeQuery);
  url.searchParams.set('limit', '4');
  url.searchParams.set('fields', 'key,title,author_name,first_publish_year,publisher,subject,isbn');

  const data = await fetchJsonIpv4<{
    docs?: Array<{
      key?: string;
      title?: string;
      author_name?: string[];
      first_publish_year?: number;
      publisher?: string[];
      subject?: string[];
      isbn?: string[];
    }>;
  }>(url.toString(), { 'User-Agent': 'UniversalKnowledgePlatform/1.0' }, 8000);

  if (!data?.docs) return [];

  return data.docs
    .filter((d) => d.title && d.key)
    .map((d, i) => ({
      id: `ol-${(d.key || String(i)).replace(/\W+/g, '-')}`,
      title: d.title!,
      authors: (d.author_name || ['Canonical Author']).slice(0, 4),
      publicationDate: d.first_publish_year ? String(d.first_publish_year) : 'Book Edition',
      abstract: `Scholarly monograph / foundational textbook cataloged in Open Library.${
        d.subject?.length ? ` Subjects: ${d.subject.slice(0, 6).join(', ')}.` : ''
      }${d.isbn?.[0] ? ` ISBN: ${d.isbn[0]}.` : ''}`,
      journalOrPublisher: d.publisher?.[0] || 'Open Library Catalog',
      sourceUrl: `https://openlibrary.org${d.key}`,
      discipline: d.subject?.[0] || 'Academic Monograph & Textbook',
      keywords: (d.subject || ['Open Library', 'Textbook']).slice(0, 4),
      referencesCount: 0,
      openAccess: true,
      provider: 'Open Library',
      classification: 'Academic textbook',
    }));
}

export async function queryAcademicLibrary(query: string, providerFilter?: string): Promise<ResearchPaper[]> {
  const db = getDb();
  const cleanQuery = query.trim();

  if (!cleanQuery) {
    if (!providerFilter || providerFilter === 'all') return db.researchPapers;
    return db.researchPapers.filter((p) => p.provider === providerFilter);
  }

  const cacheKey = `${cleanQuery.toLowerCase()}::${providerFilter || 'all'}`;
  const cached = queryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.papers;
  }

  const localMatches = db.researchPapers.filter((p) => {
    if (providerFilter && providerFilter !== 'all' && p.provider !== providerFilter) return false;
    return (
      p.title.toLowerCase().includes(cleanQuery.toLowerCase()) ||
      p.abstract.toLowerCase().includes(cleanQuery.toLowerCase()) ||
      p.keywords.some((k) => k.toLowerCase().includes(cleanQuery.toLowerCase()))
    );
  });

  const tasks: Promise<ResearchPaper[]>[] = [];
  if (!providerFilter || providerFilter === 'all' || providerFilter === 'OpenAlex') {
    tasks.push(fetchOpenAlex(cleanQuery));
  }
  if (!providerFilter || providerFilter === 'all' || providerFilter === 'arXiv') {
    tasks.push(fetchArxiv(cleanQuery));
  }
  if (!providerFilter || providerFilter === 'all' || providerFilter === 'Crossref') {
    tasks.push(fetchCrossref(cleanQuery));
  }
  if (!providerFilter || providerFilter === 'all' || providerFilter === 'PubMed') {
    tasks.push(fetchPubMed(cleanQuery));
  }
  if (!providerFilter || providerFilter === 'all' || providerFilter === 'Europe PMC') {
    tasks.push(fetchEuropePmc(cleanQuery));
  }
  if (!providerFilter || providerFilter === 'all' || providerFilter === 'DOAJ') {
    tasks.push(fetchDoaj(cleanQuery));
  }
  if (!providerFilter || providerFilter === 'all' || providerFilter === 'Open Library') {
    tasks.push(fetchOpenLibrary(cleanQuery));
  }
  if (!providerFilter || providerFilter === 'all' || providerFilter === 'Internet Archive') {
    tasks.push(fetchInternetArchive(cleanQuery));
  }

  const remoteResults = (await Promise.all(tasks)).flat();
  const combined = [...localMatches, ...remoteResults];

  const seenTitles = new Set<string>();
  const seenIds = new Set<string>();
  const unique = combined.filter((p) => {
    const titleKey = p.title.toLowerCase().trim();
    if (seenTitles.has(titleKey) || seenIds.has(p.id)) return false;
    seenTitles.add(titleKey);
    seenIds.add(p.id);
    return true;
  });

  queryCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 5, papers: unique });
  return unique;
}

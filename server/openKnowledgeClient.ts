import {
  CitationEntry,
  EquationEntry,
  ExperimentEntry,
  KnowledgeArticle,
  QuizQuestion,
  ReadingMode,
  ResearchPaper,
  SupportedLanguage,
} from '../shared/types.ts';
import { isValidLanguageCode } from '../shared/languages.ts';
import { getDb, searchRepository } from './db.ts';
import { queryAcademicLibrary } from './researchClient.ts';

const USER_AGENT = 'UniversalKnowledgePlatform/1.0 (https://universalknowledge.org)';

interface WikiSearchMatch {
  title: string;
  snippet: string;
}

interface ParsedSection {
  heading: string;
  content: string;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 7000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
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

function parseWikiSections(extract: string): { lead: string; sections: ParsedSection[] } {
  const lines = extract.split('\n');
  const leadLines: string[] = [];
  const sections: ParsedSection[] = [];
  let currentHeading: string | null = null;
  let currentLines: string[] = [];

  for (const line of lines) {
    const headingMatch = line.match(/^={2,3}\s*(.+?)\s*={2,3}$/);
    if (headingMatch) {
      if (currentHeading !== null) {
        const text = currentLines.join('\n').trim();
        if (text) sections.push({ heading: currentHeading, content: text });
      }
      currentHeading = headingMatch[1].trim();
      currentLines = [];
    } else if (currentHeading === null) {
      leadLines.push(line);
    } else {
      currentLines.push(line);
    }
  }
  if (currentHeading !== null) {
    const text = currentLines.join('\n').trim();
    if (text) sections.push({ heading: currentHeading, content: text });
  }
  return { lead: leadLines.join('\n').trim(), sections };
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9(“"'])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 28);
}

function findSectionsByKeywords(sections: ParsedSection[], keywords: string[]): ParsedSection[] {
  return sections.filter((s) => keywords.some((k) => s.heading.toLowerCase().includes(k)));
}

function latexToReadable(tex: string): string {
  return tex
    .replace(/\\displaystyle\s*/g, '')
    .replace(/\\mathrm\{([^}]+)\}/g, '$1')
    .replace(/\\mathbf\{([^}]+)\}/g, '$1')
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\partial/g, '∂')
    .replace(/\\nabla/g, '∇')
    .replace(/\\hbar/g, 'ℏ')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\Sigma/g, 'Σ')
    .replace(/\\sum/g, '∑')
    .replace(/\\int/g, '∫')
    .replace(/\\infty/g, '∞')
    .replace(/\\approx/g, '≈')
    .replace(/\\neq/g, '≠')
    .replace(/\\leq|\\le/g, '≤')
    .replace(/\\geq|\\ge/g, '≥')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\pm/g, '±')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\mu/g, 'μ')
    .replace(/\\nu/g, 'ν')
    .replace(/\\pi/g, 'π')
    .replace(/\\rho/g, 'ρ')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\theta/g, 'θ')
    .replace(/\\phi/g, 'φ')
    .replace(/\\psi/g, 'ψ')
    .replace(/\\omega/g, 'ω')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\to|\\rightarrow/g, '→')
    .replace(/\\propto/g, '∝')
    .replace(/\\in/g, '∈')
    .replace(/\\left|\\right/g, '')
    .replace(/\\([a-zA-Z]+)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractEquationsFromWikitext(wikitext: string, domainName: string): EquationEntry[] {
  if (!wikitext) return [];
  const results: EquationEntry[] = [];
  const seen = new Set<string>();
  const regex = /<math[^>]*>([\s\S]*?)<\/math>/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(wikitext)) !== null && results.length < 4) {
    const raw = match[1].replace(/\n/g, ' ').trim();
    if (!/[=≈≤≥∝]|\\frac|\\sum|\\int/.test(raw)) continue;
    if (raw.length < 7 || raw.length > 140) continue;
    // Skip raw markup quirks
    if (raw.includes('\\begin{') || raw.includes('&')) continue;
    const readable = latexToReadable(raw);
    if (seen.has(readable) || readable.length < 6) continue;
    seen.add(readable);

    // Inspect preceding text for heading or label clue
    const ctxStart = Math.max(0, match.index - 220);
    const before = wikitext.slice(ctxStart, match.index);
    const headingMatch = [...before.matchAll(/={2,4}\s*([^=\n]+?)\s*={2,4}/g)].pop();
    const cleanSentence = before
      .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, '$1')
      .replace(/\{\{[^}]+\}\}/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .split(/[.!?]/)
      .pop()
      ?.trim();

    const label =
      (headingMatch?.[1] && `${headingMatch[1].trim()} Relation`) ||
      (cleanSentence && cleanSentence.length > 8 && cleanSentence.length < 75
        ? cleanSentence.replace(/[:;,]+$/, '')
        : `${domainName} Formulation ${results.length + 1}`);

    results.push({
      label,
      formula: readable,
      variables: 'Standard domain symbols as formulated in canonical literature',
      domain: domainName,
    });
  }

  if (results.length < 2) {
    const templateRegex = /\{\{\s*math\s*\|([^}]+)\}\}/gi;
    let tm: RegExpExecArray | null;
    while ((tm = templateRegex.exec(wikitext)) !== null && results.length < 4) {
      const cleaned = tm[1]
        .replace(/''+/g, '')
        .replace(/\{\{sup\|([^}]+)\}\}/gi, '^$1')
        .replace(/\{\{sub\|([^}]+)\}\}/gi, '_$1')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!/[=≈≤≥∝]/.test(cleaned) || cleaned.length < 5 || cleaned.length > 100) continue;
      if (seen.has(cleaned)) continue;
      seen.add(cleaned);
      results.push({
        label: `${domainName} Identity ${results.length + 1}`,
        formula: cleaned,
        variables: 'Domain variables as defined in reference text',
        domain: domainName,
      });
    }
  }
  return results;
}

function extractContributors(
  topic: string,
  lead: string,
  historyText: string,
  papers: ResearchPaper[]
): { name: string; era: string; contribution: string }[] {
  const contributors: { name: string; era: string; contribution: string }[] = [];
  const seenNames = new Set<string>();
  const combined = `${lead}\n${historyText}`;

  // Pattern 1: Named figures with lifespan e.g. "Isaac Newton (1642–1727)" or "Claude Shannon (1916-2001)"
  const lifeRegex = /([A-Z][a-z]+(?:\s+(?:van|von|de|al-|ibn|del|[A-Z][a-z.\-]+)){1,3})\s*\((\d{3,4})\s*[–-]\s*(\d{3,4}|present)\)/g;
  let m: RegExpExecArray | null;
  while ((m = lifeRegex.exec(combined)) !== null && contributors.length < 4) {
    const name = m[1].trim();
    if (seenNames.has(name.toLowerCase())) continue;
    seenNames.add(name.toLowerCase());
    const sent = splitSentences(combined).find((s) => s.includes(name));
    contributors.push({
      name,
      era: `${m[2]}–${m[3]}`,
      contribution: sent ? sent.slice(0, 260) : `Foundational contributions to ${topic}.`,
    });
  }

  // Pattern 2: Verbs paired with full names in historical narrative
  if (contributors.length < 4) {
    const sentences = splitSentences(combined);
    const roleVerbRegex =
      /(?:developed|formulated|founded|discovered|proposed|pioneered|coined|established|introduced|invented|proved)\s+by\s+([A-Z][a-z]+(?:\s+[A-Z][a-z.\-]+){1,2})/;
    for (const sent of sentences) {
      if (contributors.length >= 4) break;
      const vm = sent.match(roleVerbRegex);
      if (vm) {
        const name = vm[1].trim();
        if (
          name.length > 5 &&
          !/United|University|Institute|Academy|Society|World|International/.test(name) &&
          !seenNames.has(name.toLowerCase())
        ) {
          seenNames.add(name.toLowerCase());
          const yrMatch = sent.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/);
          contributors.push({
            name,
            era: yrMatch ? yrMatch[1] : 'Historical Pioneer',
            contribution: sent.slice(0, 260),
          });
        }
      }
    }
  }

  // Supplement with lead contemporary authors from peer-reviewed papers
  for (const p of papers) {
    if (contributors.length >= 4) break;
    const author = p.authors[0];
    if (
      author &&
      author !== 'Unknown Author' &&
      author !== 'Indexed Authors' &&
      author !== 'Archival Author' &&
      !seenNames.has(author.toLowerCase())
    ) {
      seenNames.add(author.toLowerCase());
      contributors.push({
        name: author,
        era: p.publicationDate.slice(0, 4) || 'Contemporary',
        contribution: `Authored "${p.title.slice(0, 120)}" (${p.journalOrPublisher}).`,
      });
    }
  }

  if (contributors.length === 0) {
    contributors.push({
      name: `Canonical Scholars of ${topic}`,
      era: 'Historical–Contemporary',
      contribution: `Primary literature indexed across ${papers.length > 0 ? 'academic archives' : 'open encyclopedic references'} documenting ${topic}.`,
    });
  }

  return contributors;
}

export interface WikiKnowledgeData {
  canonicalTitle: string;
  pageUrl: string;
  summary: string;
  lead: string;
  sections: ParsedSection[];
  externalLinks: string[];
  wikidataDescription?: string;
  thumbnailUrl?: string;
  wikitext: string;
}

export async function fetchOpenEncyclopediaTopic(
  topic: string,
  subdisciplineHint?: string
): Promise<WikiKnowledgeData | null> {
  const searchUrl = new URL('https://en.wikipedia.org/w/api.php');
  searchUrl.searchParams.set('action', 'query');
  searchUrl.searchParams.set('list', 'search');
  searchUrl.searchParams.set('srsearch', topic);
  searchUrl.searchParams.set('srlimit', '4');
  searchUrl.searchParams.set('format', 'json');

  const searchRes = await fetchJsonWithTimeout<{ query?: { search?: WikiSearchMatch[] } }>(searchUrl.toString());
  const candidates = searchRes?.query?.search || [];
  let chosenTitle = candidates[0]?.title || topic;

  if (subdisciplineHint && candidates.length > 1) {
    const hintLower = subdisciplineHint.toLowerCase();
    const better = candidates.find(
      (c) =>
        c.title.toLowerCase() === topic.toLowerCase() ||
        c.snippet.toLowerCase().includes(hintLower) ||
        c.title.toLowerCase().includes(hintLower)
    );
    if (better) chosenTitle = better.title;
  }

  const encodedTitle = encodeURIComponent(chosenTitle.replace(/\s+/g, '_'));
  const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodedTitle}`;

  const extractUrl = new URL('https://en.wikipedia.org/w/api.php');
  extractUrl.searchParams.set('action', 'query');
  extractUrl.searchParams.set('titles', chosenTitle);
  extractUrl.searchParams.set('prop', 'extracts|extlinks|pageimages');
  extractUrl.searchParams.set('explaintext', '1');
  extractUrl.searchParams.set('exsectionformat', 'wiki');
  extractUrl.searchParams.set('piprop', 'thumbnail');
  extractUrl.searchParams.set('pithumbsize', '960');
  extractUrl.searchParams.set('ellimit', '15');
  extractUrl.searchParams.set('redirects', '1');
  extractUrl.searchParams.set('format', 'json');

  const revUrl = new URL('https://en.wikipedia.org/w/api.php');
  revUrl.searchParams.set('action', 'query');
  revUrl.searchParams.set('titles', chosenTitle);
  revUrl.searchParams.set('prop', 'revisions');
  revUrl.searchParams.set('rvprop', 'content');
  revUrl.searchParams.set('rvslots', 'main');
  revUrl.searchParams.set('redirects', '1');
  revUrl.searchParams.set('format', 'json');

  const wikidataUrl = new URL('https://www.wikidata.org/w/api.php');
  wikidataUrl.searchParams.set('action', 'wbsearchentities');
  wikidataUrl.searchParams.set('search', topic);
  wikidataUrl.searchParams.set('language', 'en');
  wikidataUrl.searchParams.set('limit', '2');
  wikidataUrl.searchParams.set('format', 'json');

  const [summaryData, extractData, revData, wdData] = await Promise.all([
    fetchJsonWithTimeout<{
      title?: string;
      extract?: string;
      description?: string;
      content_urls?: { desktop?: { page?: string } };
      thumbnail?: { source?: string };
    }>(summaryUrl, 10000),
    fetchJsonWithTimeout<{
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            extract?: string;
            extlinks?: Array<{ '*'?: string }>;
            thumbnail?: { source?: string };
          }
        >;
      };
    }>(extractUrl.toString(), 12000),
    fetchJsonWithTimeout<{
      query?: {
        pages?: Record<
          string,
          {
            revisions?: Array<{ slots?: { main?: { '*'?: string } } }>;
          }
        >;
      };
    }>(revUrl.toString(), 10000),
    fetchJsonWithTimeout<{
      search?: Array<{ id?: string; description?: string; label?: string }>;
    }>(wikidataUrl.toString(), 8000),
  ]);

  const pages = extractData?.query?.pages ? Object.values(extractData.query.pages) : [];
  const pageObj = pages[0];
  const revPages = revData?.query?.pages ? Object.values(revData.query.pages) : [];
  const fullExtract = pageObj?.extract || summaryData?.extract || '';
  if (!fullExtract) return null;

  const { lead, sections } = parseWikiSections(fullExtract);
  const canonicalTitle = pageObj?.title || summaryData?.title || chosenTitle;
  const pageUrl =
    summaryData?.content_urls?.desktop?.page ||
    `https://en.wikipedia.org/wiki/${encodeURIComponent(canonicalTitle.replace(/\s+/g, '_'))}`;

  const externalLinks = (pageObj?.extlinks || [])
    .map((l) => l['*'] || '')
    .filter((u) => u.startsWith('https://'))
    .slice(0, 10);

  const rawThumb = pageObj?.thumbnail?.source || summaryData?.thumbnail?.source;
  const isGenericIcon =
    !rawThumb ||
    /Question_book|Commons-logo|Edit-clear|Ambox|Padlock|Wiki_letter|Symbol_|Text_document/i.test(rawThumb);

  const wikitext = revPages[0]?.revisions?.[0]?.slots?.main?.['*'] || '';

  return {
    canonicalTitle,
    pageUrl,
    summary: summaryData?.extract || splitSentences(lead).slice(0, 3).join(' '),
    lead,
    sections,
    externalLinks,
    wikidataDescription: wdData?.search?.[0]?.description || summaryData?.description,
    thumbnailUrl: isGenericIcon ? undefined : rawThumb,
    wikitext,
  };
}

export async function synthesizeArticleFromOpenInternet(
  topic: string,
  disciplineName: string,
  subdisciplineName: string,
  disciplineId: string
): Promise<KnowledgeArticle> {
  const db = getDb();
  const disc = db.disciplines.find((d) => d.id === disciplineId);
  const sub = disc?.subdisciplines.find((s) => s.name === subdisciplineName);

  const [wiki, papers] = await Promise.all([
    fetchOpenEncyclopediaTopic(topic, subdisciplineName),
    queryAcademicLibrary(topic, 'all').catch(() => [] as ResearchPaper[]),
  ]);

  const slug = topic
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const now = new Date().toISOString().slice(0, 10);

  const leadSentences = wiki ? splitSentences(wiki.lead) : [];
  const shortDefinition =
    (wiki?.summary && splitSentences(wiki.summary).slice(0, 3).join(' ')) ||
    `${topic} is a foundational subject within ${subdisciplineName} (${disciplineName})${
      sub?.description ? ` — ${sub.description}` : '.'
    }`;

  const historySections = wiki
    ? findSectionsByKeywords(wiki.sections, ['history', 'origin', 'etymology', 'background', 'development', 'evolution'])
    : [];
  const coreSections = wiki
    ? findSectionsByKeywords(wiki.sections, [
        'principle',
        'theory',
        'overview',
        'mechanism',
        'concept',
        'definition',
        'formulation',
        'architecture',
        'properties',
        'methodology',
        'classification',
        'types',
        'structure',
      ])
    : [];
  const appSections = wiki
    ? findSectionsByKeywords(wiki.sections, ['application', 'use', 'technology', 'practice', 'impact', 'industry', 'example', 'significance'])
    : [];
  const openSections = wiki
    ? findSectionsByKeywords(wiki.sections, ['criticism', 'controversy', 'open', 'debate', 'limit', 'challenge', 'future', 'unsolved'])
    : [];
  const experimentSections = wiki
    ? findSectionsByKeywords(wiki.sections, ['experiment', 'observation', 'evidence', 'empiric', 'test', 'case', 'measurement'])
    : [];

  const substantiveSections = (wiki?.sections || []).filter(
    (s) => !/see also|references|external links|notes|bibliography|further reading|sources/i.test(s.heading)
  );

  // Full multi-paragraph synthesis combining lead + up to 5 core/substantive sections
  const detailParts: string[] = [];
  if (wiki?.lead) detailParts.push(wiki.lead.slice(0, 2200));
  const chosenForDetail =
    coreSections.length >= 3
      ? coreSections.slice(0, 5)
      : [
          ...coreSections,
          ...substantiveSections.filter((s) => !coreSections.includes(s)),
        ].slice(0, 5);

  for (const sec of chosenForDetail) {
    detailParts.push(`${sec.heading}\n${sec.content.slice(0, 1400)}`);
  }
  const detailedExplanation =
    detailParts.join('\n\n') ||
    `${topic} sits within ${disciplineName} (${subdisciplineName}). Peer-reviewed and archival literature across OpenAlex, arXiv, Crossref, PubMed, Europe PMC, DOAJ, Open Library, and Internet Archive documents ${papers.length} active works on this subject.`;

  // Full Historical Development across multiple sections
  const historyText = historySections
    .slice(0, 3)
    .map((s) => `${s.heading}: ${s.content.slice(0, 1300)}`)
    .join('\n\n');
  const historicalDevelopment =
    historyText ||
    (leadSentences.slice(1, 6).join(' ') +
      ` Cataloged within Division ${disc?.code || ''} (${disciplineName}) under ${subdisciplineName}.`).trim();

  // Principles
  const principleSentences = chosenForDetail.flatMap((s) => splitSentences(s.content));
  const fundamentalPrinciples = [
    ...principleSentences.slice(0, 6),
    ...(sub?.topics ? sub.topics.filter((t) => t !== topic).slice(0, 3).map((t) => `Related domain pillar: ${t}`) : []),
  ].slice(0, 8);

  // Important Theories / Thematic Pillars
  const importantTheories =
    substantiveSections.length > 0
      ? substantiveSections.slice(0, 6).map((s) => ({
          name: s.heading,
          status: 'Established framework' as const,
          summary: splitSentences(s.content).slice(0, 3).join(' ') || s.content.slice(0, 300),
        }))
      : [
          {
            name: `${topic} Core Framework`,
            status: 'Established framework' as const,
            summary: shortDefinition,
          },
          ...papers.slice(0, 3).map((p) => ({
            name: p.title.slice(0, 90),
            status: 'Active hypothesis' as const,
            summary: p.abstract.slice(0, 240),
          })),
        ];

  // Mathematical Equations parsed from Wikipedia <math> & {{math}} tags
  const mathematicalEquations = wiki ? extractEquationsFromWikitext(wiki.wikitext, subdisciplineName) : [];

  // Contributors extracted from historical narrative + Wikidata/literature/Open Library authors
  const importantContributors = extractContributors(topic, wiki?.lead || '', historyText, papers);

  // Scientific Experiments / Empirical Milestones
  const scientificExperiments: ExperimentEntry[] = [];
  for (const expSec of experimentSections.slice(0, 2)) {
    const expSents = splitSentences(expSec.content);
    scientificExperiments.push({
      name: expSec.heading,
      year: expSec.content.match(/\b(1[5-9][0-9]{2}|20[0-2][0-9])\b/)?.[1] || 'Modern Era',
      researchers: importantContributors[0]?.name || 'Domain Investigators',
      summary: expSents.slice(0, 2).join(' ') || expSec.content.slice(0, 260),
      outcome: expSents[2] || 'Empirical evidence documented in standard academic references.',
    });
  }
  const researchPapersOnly = papers.filter((p) => p.provider !== 'Open Library');
  const openLibraryBooks = papers.filter((p) => p.provider === 'Open Library');

  for (const p of (researchPapersOnly.length > 0 ? researchPapersOnly : papers).slice(0, 3)) {
    if (scientificExperiments.length >= 4) break;
    scientificExperiments.push({
      name: p.title.slice(0, 115),
      year: p.publicationDate.slice(0, 4) || 'Recent',
      researchers: p.authors.slice(0, 3).join(', ') || p.provider,
      summary: p.abstract.slice(0, 280),
      outcome: `Published in ${p.journalOrPublisher} (${p.provider})${p.doi ? ` · DOI: ${p.doi}` : ''}.`,
    });
  }
  if (scientificExperiments.length === 0 && substantiveSections[0]) {
    const s = substantiveSections[0];
    const sents = splitSentences(s.content);
    scientificExperiments.push({
      name: `${topic} — ${s.heading}`,
      year: s.content.match(/\b(1[5-9][0-9]{2}|20[0-2][0-9])\b/)?.[1] || 'Established Record',
      researchers: importantContributors[0]?.name || `${subdisciplineName} Investigators`,
      summary: sents.slice(0, 2).join(' ') || s.content.slice(0, 260),
      outcome: sents[2] || `Documented empirical & scholarly basis for ${topic}.`,
    });
  }

  // Applications & Real-World Examples
  const appSentences = appSections.flatMap((s) => splitSentences(s.content));
  const practicalApplications = [
    ...appSentences.slice(0, 5),
    ...(appSentences.length < 4
      ? researchPapersOnly.slice(0, 3).map((p) => `${p.title} (${p.publicationDate}) — ${p.journalOrPublisher}`)
      : []),
  ].slice(0, 6);

  const exampleCandidates = substantiveSections
    .flatMap((s) => splitSentences(s.content))
    .filter((s) => /\b(example|for instance|such as|applied to|used in|observed in|in practice)\b/i.test(s));

  const realWorldExamples =
    appSentences.slice(5, 9).length > 0
      ? appSentences.slice(5, 9)
      : exampleCandidates.length > 0
        ? exampleCandidates.slice(0, 4)
        : leadSentences.slice(2, 5).length > 0
          ? leadSentences.slice(2, 5)
          : papers.slice(0, 3).map((p) => `${p.title} (${p.journalOrPublisher}, ${p.publicationDate})`);

  // Supporting & Opposing Evidence / Controversies
  const supportingEvidence = [
    ...(researchPapersOnly.length > 0 ? researchPapersOnly : papers).slice(0, 5).map(
      (p) =>
        `${p.title} (${p.authors.slice(0, 2).join(', ') || p.provider}, ${p.publicationDate}, ${p.provider}): ${p.abstract.slice(0, 240)}`
    ),
    ...(papers.length === 0 ? leadSentences.slice(0, 3) : []),
  ];

  const openSentences = openSections.flatMap((s) => splitSentences(s.content));
  const opposingEvidence =
    openSentences.slice(0, 4).length > 0
      ? openSentences.slice(0, 4)
      : [
          `Active methodological debate in ${topic} centers on boundary conditions, empirical measurement limits, and interdisciplinary synthesis across ${subdisciplineName}.`,
        ];

  const controversiesAndOpenQuestions =
    openSentences.slice(0, 4).length > 0
      ? openSentences.slice(0, 4)
      : [
          `How emerging datasets and formal models in ${subdisciplineName} refine open assumptions within ${topic}.`,
          `Cross-disciplinary integration between ${topic} and neighboring areas of ${disciplineName}.`,
        ];

  const relatedInDisc = db.articles
    .filter((a) => a.disciplineId === disciplineId && a.title.toLowerCase() !== topic.toLowerCase())
    .slice(0, 4);

  // Pick diverse citations across providers
  const diversePapers: ResearchPaper[] = [];
  const providerCounts = new Map<string, number>();
  for (const p of papers) {
    const cnt = providerCounts.get(p.provider) || 0;
    if (cnt < 2) {
      diversePapers.push(p);
      providerCounts.set(p.provider, cnt + 1);
    }
    if (diversePapers.length >= 10) break;
  }

  const citations: CitationEntry[] = [
    ...(wiki
      ? [
          {
            id: `cit-wiki-${slug}`,
            title: `${wiki.canonicalTitle} — Open Encyclopedia Reference`,
            authors: 'Wikipedia Community Editors (CC BY-SA 4.0)',
            year: now.slice(0, 4),
            venue: 'Wikipedia / Wikimedia Foundation',
            url: wiki.pageUrl,
            classification: 'General educational resource' as const,
          },
        ]
      : []),
    ...diversePapers.map((p, idx) => ({
      id: `cit-net-${slug}-${idx}`,
      title: p.title,
      authors: p.authors.join(', ') || 'Indexed Researchers',
      year: p.publicationDate.slice(0, 4) || 'Recent',
      venue: `${p.journalOrPublisher} (${p.provider})`,
      doi: p.doi,
      url: p.sourceUrl,
      classification: p.classification,
    })),
  ];

  const furtherReading = [
    ...openLibraryBooks.slice(0, 3).map((b) => ({
      title: b.title,
      author: b.authors.slice(0, 2).join(', '),
      type: `Open Library Textbook (${b.publicationDate})`,
      url: b.sourceUrl,
    })),
    ...(wiki
      ? [
          {
            title: `${wiki.canonicalTitle} (Full Encyclopedia Article)`,
            author: 'Wikimedia Foundation',
            type: 'Open Encyclopedia',
            url: wiki.pageUrl,
          },
        ]
      : []),
    ...(wiki?.externalLinks.slice(0, 5).map((link, i) => {
      let host = 'External Reference';
      try {
        host = new URL(link).hostname;
      } catch {
        // fallback hostname
      }
      return {
        title: `Primary Reference Link ${i + 1}`,
        author: host,
        type: 'External Source',
        url: link,
      };
    }) || []),
  ];

  const isMedicine = disciplineId === 'disc-medicine' || disciplineName.toLowerCase().includes('medicine');

  return {
    id: `art-net-${slug}`,
    slug,
    title: topic,
    disciplineId,
    disciplineName,
    subdisciplineName,
    topicPath: [disciplineName, subdisciplineName, topic],
    epistemicStatus: 'Established framework',
    sourceClassification: researchPapersOnly.length > 0 ? 'Peer-reviewed research' : 'Expert-reviewed reference',
    qualityScore: wiki && papers.length >= 4 ? 95 : wiki && papers.length > 0 ? 92 : 86,
    clinicalDisclaimer: isMedicine
      ? 'Educational and scientific reference only. Do not use this repository entry as a substitute for licensed clinical diagnosis or medical treatment.'
      : undefined,
    shortDefinition,
    detailedExplanation,
    readingModes: {
      eli10:
        leadSentences[0] ||
        `${topic} is an important part of ${subdisciplineName} that explains key patterns in ${disciplineName.toLowerCase()}.`,
      beginner: `${shortDefinition}${wiki?.wikidataDescription ? ` (${wiki.wikidataDescription})` : ''}`,
      intermediate: leadSentences.slice(0, 5).join(' ') || shortDefinition,
      advanced:
        chosenForDetail
          .slice(0, 3)
          .map((s) => `${s.heading}: ${s.content.slice(0, 950)}`)
          .join('\n\n') || detailedExplanation,
      university:
        substantiveSections
          .slice(0, 5)
          .map((s) => `${s.heading}: ${s.content.slice(0, 750)}`)
          .join('\n\n') || detailedExplanation,
      researcher:
        papers.length > 0
          ? `Indexed literature (${papers.length} works across OpenAlex, arXiv, Crossref, PubMed, Europe PMC, DOAJ, Open Library & Internet Archive):\n\n` +
            diversePapers
              .slice(0, 6)
              .map((p) => `• ${p.title} (${p.publicationDate}, ${p.provider}) — ${p.abstract.slice(0, 260)}`)
              .join('\n\n')
          : detailedExplanation,
    },
    historicalDevelopment,
    fundamentalPrinciples,
    importantTheories,
    mathematicalEquations,
    practicalApplications,
    realWorldExamples,
    importantContributors,
    scientificExperiments,
    supportingEvidence,
    opposingEvidence,
    relatedTopics: relatedInDisc.map((a) => ({
      id: a.id,
      title: a.title,
      relationship: `Related monograph in ${a.disciplineName}`,
    })),
    controversiesAndOpenQuestions,
    latestResearch: (researchPapersOnly.length > 0 ? researchPapersOnly : papers)
      .slice(0, 6)
      .map((p) => `${p.title} (${p.provider}, ${p.publicationDate})${p.doi ? ` · DOI: ${p.doi}` : ''}`),
    citations,
    furtherReading,
    versions: [
      {
        version: 1,
        updatedAt: now,
        editor: 'Open-Internet Knowledge Aggregator',
        summary: `Deep multi-archive synthesis from Wikipedia, Wikidata, Open Library, and ${papers.length} academic & archival records.`,
      },
    ],
    updatedAt: now,
    coverImage: wiki?.thumbnailUrl,
  };
}

export async function enrichArticleFromOpenInternet(existing: KnowledgeArticle): Promise<KnowledgeArticle> {
  const fresh = await synthesizeArticleFromOpenInternet(
    existing.title,
    existing.disciplineName,
    existing.subdisciplineName,
    existing.disciplineId
  );
  const now = new Date().toISOString().slice(0, 10);

  const seenCitTitles = new Set(existing.citations.map((c) => c.title.toLowerCase()));
  const seenCitIds = new Set(existing.citations.map((c) => c.id));
  const newCitations = fresh.citations
    .filter((c) => !seenCitTitles.has(c.title.toLowerCase()))
    .map((c, i) => {
      let nextId = c.id;
      if (seenCitIds.has(nextId)) {
        nextId = `${c.id}-enr-${Date.now().toString(36)}-${i}`;
      }
      seenCitIds.add(nextId);
      return { ...c, id: nextId };
    });
  const mergedCitations = [...existing.citations, ...newCitations].slice(0, 14);

  const seenReadingTitles = new Set(existing.furtherReading.map((f) => f.title.toLowerCase()));
  const mergedFurtherReading = [
    ...existing.furtherReading,
    ...fresh.furtherReading.filter((f) => !seenReadingTitles.has(f.title.toLowerCase())),
  ].slice(0, 10);

  const seenContrib = new Set(existing.importantContributors.map((c) => c.name.toLowerCase()));
  const mergedContributors = [
    ...existing.importantContributors,
    ...fresh.importantContributors.filter((c) => !seenContrib.has(c.name.toLowerCase())),
  ].slice(0, 8);

  const seenExp = new Set(existing.scientificExperiments.map((e) => e.name.toLowerCase()));
  const mergedExperiments = [
    ...existing.scientificExperiments,
    ...fresh.scientificExperiments.filter((e) => !seenExp.has(e.name.toLowerCase())),
  ].slice(0, 6);

  const seenEq = new Set(existing.mathematicalEquations.map((e) => e.formula));
  const mergedEquations = [
    ...existing.mathematicalEquations,
    ...fresh.mathematicalEquations.filter((e) => !seenEq.has(e.formula)),
  ].slice(0, 6);

  const seenLatest = new Set(existing.latestResearch);
  const mergedLatest = [
    ...existing.latestResearch,
    ...fresh.latestResearch.filter((l) => !seenLatest.has(l)),
  ].slice(0, 8);

  const isAutoAggregator =
    existing.id.startsWith('art-net-') &&
    existing.versions.every((v) => v.editor.includes('Open-Internet'));

  return {
    ...existing,
    detailedExplanation:
      isAutoAggregator && fresh.detailedExplanation.length > existing.detailedExplanation.length
        ? fresh.detailedExplanation
        : existing.detailedExplanation,
    historicalDevelopment:
      isAutoAggregator && fresh.historicalDevelopment.length > existing.historicalDevelopment.length
        ? fresh.historicalDevelopment
        : existing.historicalDevelopment,
    importantTheories:
      existing.importantTheories.length < fresh.importantTheories.length && isAutoAggregator
        ? fresh.importantTheories
        : existing.importantTheories,
    mathematicalEquations: mergedEquations,
    importantContributors: mergedContributors,
    scientificExperiments: mergedExperiments,
    latestResearch: mergedLatest,
    citations: mergedCitations,
    furtherReading: mergedFurtherReading,
    coverImage: existing.coverImage || fresh.coverImage,
    updatedAt: now,
    versions: [
      ...existing.versions,
      {
        version: existing.versions.length + 1,
        updatedAt: now,
        editor: 'Open-Internet Live Enrichment',
        summary: `Enriched live with ${mergedCitations.length} multi-archive citations, Open Library texts, and open encyclopedia records.`,
      },
    ],
  };
}

const translationChunkCache = new Map<string, string>();
const monographTranslationCache = new Map<string, TranslatedMonographPayload>();
let myMemoryCooldownUntil = 0;

// Languages among WORLD_LANGUAGES not supported by Wikimedia MinT NLLB/IndicTrans2
const MINT_UNSUPPORTED_LANGS = new Set(['la', 'haw']);
const APERTIUM_SUPPORTED_LANGS = new Set(['ca', 'es', 'sh']);

export interface TranslatedMonographPayload {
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

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function htmlFragmentToPlainText(fragment: string): string {
  return decodeHtmlEntities(
    fragment
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/?(?:span|div|b|strong|i|em|u|a|font)[^>]*>/gi, '')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

function normalizeTranslationLangCode(lang: string): string {
  const trimmed = lang.trim();
  const lower = trimmed.toLowerCase();
  if (lower === 'zh' || lower === 'zh-cn' || lower === 'zh-hans') return 'zh-CN';
  if (lower === 'zh-tw' || lower === 'zh-hant') return 'zh-TW';
  if (lower === 'he' || lower === 'iw') return 'he';
  return trimmed;
}

function resolveMintLangCode(normLang: string): string {
  const lower = normLang.toLowerCase();
  if (lower === 'zh-cn' || lower === 'zh-tw') return 'zh';
  return lower;
}

async function convertSimplifiedToTraditionalChinese(texts: string[]): Promise<string[]> {
  if (texts.length === 0) return [];
  const joined = texts.map((t, i) => `UKSEG${i}B ${t} UKSEG${i}E`).join('\n\n');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const body = new URLSearchParams({
      action: 'parse',
      text: joined,
      variant: 'zh-tw',
      contentmodel: 'wikitext',
      prop: 'text',
      disablelimitreport: '1',
      format: 'json',
    });
    const res = await fetch('https://zh.wikipedia.org/w/api.php', {
      method: 'POST',
      headers: {
        'User-Agent': USER_AGENT,
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: body.toString(),
      signal: controller.signal,
    });
    if (!res.ok) return texts;
    const data = (await res.json()) as { parse?: { text?: { '*'?: string } } };
    const html = data?.parse?.text?.['*'] || '';
    if (!html) return texts;
    const plain = decodeHtmlEntities(
      html
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<\/p>\s*<p[^>]*>/gi, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
    );
    return texts.map((orig, i) => {
      const m = plain.match(new RegExp(`UKSEG${i}B\\s*([\\s\\S]*?)\\s*UKSEG${i}E`));
      return m?.[1]?.trim() || orig;
    });
  } catch {
    return texts;
  } finally {
    clearTimeout(timer);
  }
}

async function translateHtmlBatchViaEndpoint(
  url: string,
  bodyPayload: Record<string, unknown>,
  expectedCount: number,
  extractHtml: (data: Record<string, unknown>) => string | undefined,
  timeoutMs = 12000
): Promise<string[] | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'User-Agent': USER_AGENT,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    const rawHtml = extractHtml(data);
    if (!rawHtml) return null;
    const matches = [...rawHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)];
    if (matches.length !== expectedCount) return null;
    return matches.map((m) => htmlFragmentToPlainText(m[1]));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function translateBatchViaMintOrApertium(batch: string[], normLang: string): Promise<string[] | null> {
  const mintLang = resolveMintLangCode(normLang);
  if (MINT_UNSUPPORTED_LANGS.has(mintLang)) return null;

  const html = `<div>${batch.map((t) => `<p>${escapeHtml(t).replace(/\n+/g, '<br/>')}</p>`).join('')}</div>`;

  // Tier 1: Wikimedia CXServer MinT (supports 253 languages cleanly with <p> batching)
  let translated = await translateHtmlBatchViaEndpoint(
    `https://cxserver.wikimedia.org/v2/translate/en/${encodeURIComponent(mintLang)}/MinT`,
    { html },
    batch.length,
    (d) => (typeof d.contents === 'string' ? d.contents : undefined),
    12000
  );

  // Tier 2: Direct Wikimedia MinT API fallback
  if (!translated) {
    translated = await translateHtmlBatchViaEndpoint(
      'https://translate.wmcloud.org/api/translate',
      {
        format: 'html',
        source_language: 'en',
        target_language: mintLang,
        content: batch.map((t) => `<p>${escapeHtml(t).replace(/\n+/g, '<br/>')}</p>`).join(''),
      },
      batch.length,
      (d) => (typeof d.translation === 'string' ? d.translation : undefined),
      14000
    );
  }

  // Tier 2b: Wikimedia CXServer Apertium fallback for supported European pairs
  if (!translated && APERTIUM_SUPPORTED_LANGS.has(mintLang)) {
    translated = await translateHtmlBatchViaEndpoint(
      `https://cxserver.wikimedia.org/v2/translate/en/${encodeURIComponent(mintLang)}/Apertium`,
      { html },
      batch.length,
      (d) => (typeof d.contents === 'string' ? d.contents : undefined),
      9000
    );
  }

  if (!translated) return null;

  if (normLang === 'zh-TW') {
    translated = await convertSimplifiedToTraditionalChinese(translated);
  }

  return translated;
}

async function translateChunkMyMemory(text: string, targetLang: string): Promise<string> {
  const clean = text.trim();
  if (!clean) return '';
  const normalizedLang = normalizeTranslationLangCode(targetLang);
  if (normalizedLang.toLowerCase() === 'en') return clean;

  const cacheKey = `${normalizedLang}::${clean}`;
  const cached = translationChunkCache.get(cacheKey);
  if (cached) return cached;

  if (Date.now() < myMemoryCooldownUntil) {
    return clean;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const url = new URL('https://api.mymemory.translated.net/get');
    url.searchParams.set('q', clean.slice(0, 480));
    url.searchParams.set('langpair', `en|${normalizedLang}`);
    url.searchParams.set('de', 'research@universalknowledge.org');

    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': USER_AGENT },
      signal: controller.signal,
    });
    if (res.status === 429) {
      myMemoryCooldownUntil = Date.now() + 15 * 60 * 1000;
      return clean;
    }
    if (!res.ok) return clean;
    const data = (await res.json()) as {
      responseStatus?: number;
      responseData?: { translatedText?: string };
    };

    const candidate = data?.responseData?.translatedText;
    if (candidate && /MYMEMORY WARNING|YOU USED ALL AVAILABLE/i.test(candidate)) {
      myMemoryCooldownUntil = Date.now() + 15 * 60 * 1000;
      return clean;
    }
    const isInvalid =
      !candidate ||
      data?.responseStatus !== 200 ||
      /QUERY LENGTH LIMIT|INVALID LANGUAGE|PLEASE SELECT TWO DISTINCT/i.test(candidate);

    if (!isInvalid && candidate) {
      const decoded = decodeHtmlEntities(candidate).trim();
      if (translationChunkCache.size > 6000) {
        translationChunkCache.clear();
      }
      translationChunkCache.set(cacheKey, decoded);
      return decoded;
    }
  } catch {
    // ignore transient network error
  } finally {
    clearTimeout(timer);
  }
  return clean;
}

async function runWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function run() {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) break;
      results[idx] = await worker(items[idx]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, Math.max(1, items.length)) }, () => run()));
  return results;
}

function splitParagraphIntoChunks(para: string, maxLen = 750): string[] {
  const trimmed = para.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxLen) return [trimmed];

  const sentences = trimmed.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = '';
  for (const s of sentences) {
    if (!s.trim()) continue;
    if (s.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      for (let i = 0; i < s.length; i += maxLen) {
        chunks.push(s.slice(i, i + maxLen));
      }
    } else if ((current + ' ' + s).length > maxLen) {
      chunks.push(current);
      current = s;
    } else {
      current = current ? `${current} ${s}` : s;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function buildHtmlBatches(uniqueTexts: string[], maxChars = 2200, maxItems = 12): string[][] {
  const batches: string[][] = [];
  let current: string[] = [];
  let currentLen = 0;

  for (const text of uniqueTexts) {
    if (
      current.length >= maxItems ||
      (current.length > 0 && currentLen + text.length > maxChars)
    ) {
      batches.push(current);
      current = [];
      currentLen = 0;
    }
    current.push(text);
    currentLen += text.length;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

async function translateStringsBatch(
  inputs: string[],
  normLang: string
): Promise<{ results: string[]; translatedCount: number; nonEmptyCount: number; translatedAny: boolean }> {
  if (normLang.toLowerCase() === 'en') {
    return { results: inputs, translatedCount: 0, nonEmptyCount: inputs.length, translatedAny: false };
  }

  const output = inputs.slice();
  const uncachedSet = new Set<string>();
  const mintLang = resolveMintLangCode(normLang);
  const supportsMint = !MINT_UNSUPPORTED_LANGS.has(mintLang);

  for (let i = 0; i < inputs.length; i++) {
    const clean = inputs[i].trim();
    if (!clean) continue;
    const cached = translationChunkCache.get(`${normLang}::${clean}`);
    if (cached) {
      output[i] = cached;
    } else {
      uncachedSet.add(clean);
    }
  }

  const uncachedList = Array.from(uncachedSet);
  const resolvedMap = new Map<string, string>();

  if (uncachedList.length > 0) {
    if (supportsMint) {
      // Split any huge segments so every <p> fits comfortably inside MinT context window
      const expandedToSource: Array<{ seg: string; srcIdx: number }> = [];
      uncachedList.forEach((src, srcIdx) => {
        const segs = splitParagraphIntoChunks(src, 850);
        for (const seg of segs) {
          expandedToSource.push({ seg, srcIdx });
        }
      });

      const batches = buildHtmlBatches(
        expandedToSource.map((e) => e.seg),
        2200,
        12
      );
      const batchOutputs = await runWithConcurrency(batches, 3, (b) => translateBatchViaMintOrApertium(b, normLang));
      const flatTranslated: Array<string | null> = [];
      batches.forEach((b, bIdx) => {
        const res = batchOutputs[bIdx];
        if (res && res.length === b.length) {
          flatTranslated.push(...res);
        } else {
          for (let k = 0; k < b.length; k++) flatTranslated.push(null);
        }
      });

      const groupedParts = new Map<number, string[]>();
      const failedSources = new Set<number>();
      expandedToSource.forEach((entry, flatIdx) => {
        const tr = flatTranslated[flatIdx];
        if (tr === null) {
          failedSources.add(entry.srcIdx);
        } else {
          const arr = groupedParts.get(entry.srcIdx) || [];
          arr.push(tr);
          groupedParts.set(entry.srcIdx, arr);
        }
      });

      uncachedList.forEach((src, srcIdx) => {
        if (!failedSources.has(srcIdx)) {
          const joined = (groupedParts.get(srcIdx) || []).join(' ').trim();
          if (joined) {
            resolvedMap.set(src, joined);
            if (translationChunkCache.size > 6000) translationChunkCache.clear();
            translationChunkCache.set(`${normLang}::${src}`, joined);
          }
        }
      });

      // Fallback to MyMemory only for any segments that failed both MinT endpoints
      const stillPending = uncachedList.filter((s) => !resolvedMap.has(s));
      if (stillPending.length > 0 && Date.now() >= myMemoryCooldownUntil) {
        const mmResults = await runWithConcurrency(stillPending.slice(0, 12), 3, (s) =>
          translateChunkMyMemory(s.slice(0, 480), normLang)
        );
        stillPending.slice(0, 12).forEach((s, idx) => {
          if (mmResults[idx] && mmResults[idx] !== s) {
            resolvedMap.set(s, mmResults[idx]);
          }
        });
      }
    } else {
      // Languages not supported by MinT (e.g. Latin, Hawaiian): try MyMemory on bounded chunks
      const bounded = uncachedList.slice(0, 24);
      const mmResults = await runWithConcurrency(bounded, 3, (s) =>
        translateChunkMyMemory(s.slice(0, 480), normLang)
      );
      bounded.forEach((s, idx) => {
        if (mmResults[idx] && mmResults[idx] !== s) {
          resolvedMap.set(s, mmResults[idx]);
        }
      });
    }
  }

  let translatedCount = 0;
  let nonEmptyCount = 0;
  for (let i = 0; i < inputs.length; i++) {
    const clean = inputs[i].trim();
    if (!clean) continue;
    nonEmptyCount++;
    const cachedOrResolved = resolvedMap.get(clean) || translationChunkCache.get(`${normLang}::${clean}`);
    if (cachedOrResolved) {
      output[i] = cachedOrResolved;
    }
    if (output[i].trim() !== clean) {
      translatedCount++;
    }
  }

  return { results: output, translatedCount, nonEmptyCount, translatedAny: translatedCount > 0 };
}

export async function translateWithFreeInternet(
  title: string,
  text: string,
  targetLanguage: SupportedLanguage
): Promise<{ translatedTitle: string; translatedText: string }> {
  const norm = normalizeTranslationLangCode(targetLanguage);
  if (norm.toLowerCase() === 'en' || !isValidLanguageCode(norm)) {
    return { translatedTitle: title, translatedText: text };
  }

  const paragraphs = text.split(/\n+/).filter((p) => p.trim().length > 0);
  const cappedParagraphs = paragraphs.slice(0, 32);
  const queue = [title, ...cappedParagraphs];

  const { results } = await translateStringsBatch(queue, norm);
  return {
    translatedTitle: results[0] || title,
    translatedText: results.slice(1).join('\n\n') || text,
  };
}

async function fetchWikipediaLangTitle(englishTitle: string, targetLang: string): Promise<string | null> {
  const lower = targetLang.toLowerCase();
  const wikiLang = lower === 'zh-tw' || lower === 'zh-cn' || lower === 'zh' ? 'zh' : lower.split('-')[0];
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('titles', englishTitle);
  url.searchParams.set('prop', 'langlinks');
  url.searchParams.set('lllang', wikiLang);
  url.searchParams.set('redirects', '1');
  url.searchParams.set('format', 'json');
  const data = await fetchJsonWithTimeout<{
    query?: { pages?: Record<string, { langlinks?: Array<{ '*'?: string }> }> };
  }>(url.toString(), 4000);
  const page = data?.query?.pages ? Object.values(data.query.pages)[0] : undefined;
  return page?.langlinks?.[0]?.['*'] || null;
}

async function fetchTargetWikipediaExtract(
  nativeTitle: string,
  targetLang: string
): Promise<{ summary: string; detail: string; history: string } | null> {
  const lower = targetLang.toLowerCase();
  const wikiLang = lower === 'zh-tw' || lower === 'zh-cn' || lower === 'zh' ? 'zh' : lower.split('-')[0];
  const url = new URL(`https://${wikiLang}.wikipedia.org/w/api.php`);
  url.searchParams.set('action', 'query');
  url.searchParams.set('titles', nativeTitle);
  url.searchParams.set('prop', 'extracts');
  url.searchParams.set('explaintext', '1');
  url.searchParams.set('exsectionformat', 'wiki');
  url.searchParams.set('redirects', '1');
  url.searchParams.set('format', 'json');

  const data = await fetchJsonWithTimeout<{
    query?: { pages?: Record<string, { extract?: string }> };
  }>(url.toString(), 6000);
  const page = data?.query?.pages ? Object.values(data.query.pages)[0] : undefined;
  const fullExtract = page?.extract?.trim();
  if (!fullExtract) return null;

  const { lead, sections } = parseWikiSections(fullExtract);
  const substantive = sections.filter(
    (s) => !/bibliographia|nexu|notae|references|external links|see also/i.test(s.heading)
  );
  const summary = lead.split(/\n+/)[0]?.slice(0, 600) || fullExtract.slice(0, 500);
  const detail = [
    lead.slice(0, 1800),
    ...substantive.slice(0, 4).map((s) => `${s.heading}\n${s.content.slice(0, 1100)}`),
  ]
    .filter(Boolean)
    .join('\n\n');
  const historySec = substantive.find((s) => /histor|orig/i.test(s.heading));
  const history = historySec ? `${historySec.heading}: ${historySec.content.slice(0, 1200)}` : lead.slice(0, 900);

  return { summary, detail, history };
}

export async function translateMonographFields(
  article: KnowledgeArticle,
  readingMode: ReadingMode,
  targetLanguage: SupportedLanguage
): Promise<TranslatedMonographPayload> {
  const norm = normalizeTranslationLangCode(targetLanguage);
  const activeProse = article.readingModes[readingMode] || article.detailedExplanation;
  if (norm.toLowerCase() === 'en' || !isValidLanguageCode(norm)) {
    return {
      language: 'en',
      translatedTitle: article.title,
      translatedShortDefinition: article.shortDefinition,
      translatedActiveProse: activeProse,
      translatedDetailedExplanation: article.detailedExplanation,
      translatedHistoricalDevelopment: article.historicalDevelopment,
      translatedPrinciples: article.fundamentalPrinciples,
      translatedApplications: article.practicalApplications,
      translatedOpenQuestions: article.controversiesAndOpenQuestions,
    };
  }

  const cacheKey = `${article.id}::${readingMode}::${norm}`;
  const cached = monographTranslationCache.get(cacheKey);
  if (cached) return cached;

  const activeParagraphs = activeProse
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 12);
  const detailParagraphs = article.detailedExplanation
    .slice(0, 4600)
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 14);
  const historyParagraphs = article.historicalDevelopment
    .slice(0, 2000)
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 8);
  const principlesList = article.fundamentalPrinciples.slice(0, 6);
  const appsList = article.practicalApplications.slice(0, 5);
  const openList = article.controversiesAndOpenQuestions.slice(0, 4);

  const flatQueue: string[] = [
    article.title,
    article.shortDefinition,
    ...activeParagraphs,
    ...detailParagraphs,
    ...historyParagraphs,
    ...principlesList,
    ...appsList,
    ...openList,
  ];

  const [wikiNativeTitle, batchResult] = await Promise.all([
    fetchWikipediaLangTitle(article.title, norm).catch(() => null),
    translateStringsBatch(flatQueue, norm),
  ]);

  let cursor = 0;
  const takeOne = () => batchResult.results[cursor++] || '';
  const takeMany = (count: number) => {
    const slice = batchResult.results.slice(cursor, cursor + count);
    cursor += count;
    return slice;
  };

  const mtTitle = takeOne();
  let translatedTitle = wikiNativeTitle || mtTitle || article.title;
  if (norm === 'zh-TW' && wikiNativeTitle) {
    const [convertedTitle] = await convertSimplifiedToTraditionalChinese([wikiNativeTitle]);
    translatedTitle = convertedTitle || wikiNativeTitle;
  }

  let translatedShortDefinition = takeOne() || article.shortDefinition;
  let translatedActiveProse = takeMany(activeParagraphs.length).join('\n\n') || activeProse;
  let translatedDetailedExplanation = takeMany(detailParagraphs.length).join('\n\n') || article.detailedExplanation;
  let translatedHistoricalDevelopment = takeMany(historyParagraphs.length).join('\n\n') || article.historicalDevelopment;
  const translatedPrinciples = takeMany(principlesList.length);
  const translatedApplications = takeMany(appsList.length);
  const translatedOpenQuestions = takeMany(openList.length);
  let translationNotice: string | undefined;

  const sufficientlyTranslated =
    batchResult.nonEmptyCount > 0 &&
    batchResult.translatedCount >= Math.min(3, Math.ceil(batchResult.nonEmptyCount * 0.25));

  // Tier 4 fallback: if machine translation couldn't translate sufficiently (e.g. Latin/Hawaiian when MyMemory quota is capped),
  // pull authentic native Wikipedia monograph content when a langlink exists!
  if (!sufficientlyTranslated && wikiNativeTitle) {
    const nativeWiki = await fetchTargetWikipediaExtract(wikiNativeTitle, norm).catch(() => null);
    if (nativeWiki) {
      translatedShortDefinition = nativeWiki.summary || translatedShortDefinition;
      translatedActiveProse = nativeWiki.summary || translatedActiveProse;
      translatedDetailedExplanation = nativeWiki.detail || translatedDetailedExplanation;
      translatedHistoricalDevelopment = nativeWiki.history || translatedHistoricalDevelopment;
      translationNotice = `Rendered from native ${norm.toUpperCase()} Wikipedia encyclopedia edition (${wikiNativeTitle}).`;
    }
  } else if (!sufficientlyTranslated) {
    translationNotice = 'Automatic translation service temporarily busy for this language pair; showing original English monograph.';
  }

  const payload: TranslatedMonographPayload = {
    language: norm,
    translatedTitle,
    translatedShortDefinition,
    translatedActiveProse,
    translatedDetailedExplanation,
    translatedHistoricalDevelopment,
    translatedPrinciples,
    translatedApplications,
    translatedOpenQuestions,
    translationNotice,
  };

  if (sufficientlyTranslated || translationNotice?.startsWith('Rendered from native')) {
    if (monographTranslationCache.size > 400) {
      monographTranslationCache.clear();
    }
    monographTranslationCache.set(cacheKey, payload);
  }
  return payload;
}

export async function answerWithOpenInternet(req: {
  question: string;
  language?: SupportedLanguage;
  mode?: 'standard' | 'compare' | 'learning_path' | 'research_synthesis' | 'explain_equation';
  documentContext?: { title: string; content: string };
}) {
  const db = getDb();
  const q = req.question.trim();
  const searchRes = searchRepository(q);
  const topArticles = searchRes.articles.slice(0, 4);

  const [wiki, livePapers] = await Promise.all([
    fetchOpenEncyclopediaTopic(q),
    queryAcademicLibrary(q, 'all').catch(() => [] as ResearchPaper[]),
  ]);

  const topPapers = livePapers.slice(0, 5);
  const relatedNodes = db.graphEdges
    .filter((e) =>
      topArticles.some((a) => e.source.includes(a.slug.slice(0, 6)) || e.target.includes(a.slug.slice(0, 6)))
    )
    .slice(0, 4);

  const webSources: Array<{ title: string; url: string }> = [];
  if (wiki) {
    webSources.push({ title: `Wikipedia: ${wiki.canonicalTitle}`, url: wiki.pageUrl });
    for (const ext of wiki.externalLinks.slice(0, 3)) {
      let host = 'External Source';
      try {
        host = new URL(ext).hostname;
      } catch {
        // fallback
      }
      webSources.push({ title: `Reference (${host})`, url: ext });
    }
  }
  for (const p of topPapers.slice(0, 4)) {
    webSources.push({ title: `${p.provider}: ${p.title}`, url: p.sourceUrl });
  }

  const lines: string[] = [];

  if (req.documentContext) {
    const terms = q
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3);
    const sentences = splitSentences(req.documentContext.content);
    const matched = sentences
      .map((s) => ({
        s,
        hits: terms.filter((t) => s.toLowerCase().includes(t)).length,
      }))
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 4)
      .map((m) => m.s);

    lines.push(`### Document Analysis: ${req.documentContext.title}`);
    lines.push(
      matched.length > 0
        ? matched.map((m) => `> ${m}`).join('\n\n')
        : req.documentContext.content.slice(0, 900)
    );
    lines.push('');
  }

  if (topArticles.length > 0) {
    lines.push('### Repository Verified Knowledge');
    for (const art of topArticles.slice(0, 2)) {
      lines.push(`**${art.title}** (${art.disciplineName} · ${art.epistemicStatus})`);
      lines.push(art.shortDefinition);
      if (req.mode === 'explain_equation' && art.mathematicalEquations.length > 0) {
        lines.push(
          'Key formalisms:\n' +
            art.mathematicalEquations.map((eq) => `- **${eq.label}**: \`${eq.formula}\` (${eq.variables})`).join('\n')
        );
      } else if (req.mode === 'learning_path' && art.fundamentalPrinciples.length > 0) {
        lines.push('Core learning pillars:\n' + art.fundamentalPrinciples.slice(0, 4).map((p) => `- ${p}`).join('\n'));
      }
      lines.push('');
    }
  }

  if (wiki) {
    lines.push(`### Open Encyclopedia Synthesis: ${wiki.canonicalTitle}`);
    lines.push(wiki.summary);
    const keySection = wiki.sections.find(
      (s) => !/see also|references|external links|notes|bibliography/i.test(s.heading)
    );
    if (keySection) {
      lines.push(`\n**${keySection.heading}**\n${splitSentences(keySection.content).slice(0, 3).join(' ')}`);
    }
    lines.push('');
  }

  if (topPapers.length > 0) {
    lines.push('### Live Academic Literature, Textbooks & Archives');
    for (const p of topPapers.slice(0, 5)) {
      lines.push(
        `- **${p.title}** (${p.authors.slice(0, 2).join(', ') || p.provider}, ${p.publicationDate}, ${p.provider}) — *${p.journalOrPublisher}*${p.doi ? ` · DOI: ${p.doi}` : ''}\n  ${p.abstract.slice(0, 220)}`
      );
    }
    lines.push('');
  }

  if (lines.length === 0) {
    lines.push(
      `No direct encyclopedia or paper records were returned for "${q}". Try rephrasing with canonical academic keywords or search directly in the Research Library.`
    );
  } else {
    lines.push(
      '*Synthesized from live open internet archives (Wikipedia, Wikidata, OpenAlex, arXiv, Crossref, PubMed, Europe PMC, DOAJ, Open Library, and Internet Archive) and repository monographs.*'
    );
  }

  let answer = lines.join('\n');
  if (req.language && req.language.toLowerCase() !== 'en') {
    const translated = await translateWithFreeInternet(q, answer.slice(0, 6000), req.language).catch(() => null);
    if (translated?.translatedText) {
      answer = translated.translatedText;
    }
  }

  return {
    answer,
    citedArticles: topArticles.map((a) => ({
      id: a.id,
      title: a.title,
      disciplineName: a.disciplineName,
      epistemicStatus: a.epistemicStatus,
    })),
    citedPapers: topPapers.map((p) => ({
      id: p.id,
      title: p.title,
      doi: p.doi,
      sourceUrl: p.sourceUrl,
    })),
    webSources,
    relatedConnections: relatedNodes,
  };
}

export async function generateOpenInternetQuiz(topic: string, contextText: string): Promise<QuizQuestion[]> {
  const wiki = await fetchOpenEncyclopediaTopic(topic);
  const rawSentences = splitSentences((wiki?.lead || '') + ' ' + (wiki?.sections[0]?.content || '') + ' ' + contextText);
  const leadFact = rawSentences[0] || `${topic} is an established domain of academic study.`;
  const secondFact = rawSentences[1] || `Empirical evidence and theoretical modeling guide research in ${topic}.`;
  const sectionNames = (wiki?.sections || [])
    .map((s) => s.heading)
    .filter((h) => !/see also|references|external links|notes|bibliography/i.test(h));

  return [
    {
      id: `open-q-${Date.now()}-1`,
      question: `Which statement best characterizes the core scope of ${wiki?.canonicalTitle || topic}?`,
      options: [
        leadFact.slice(0, 150),
        `A purely fictional literary genre unrelated to empirical or formal study.`,
        `A deprecated 16th-century alchemy notation no longer used in scholarship.`,
        `An isolated hardware driver specification for local printers.`,
      ],
      correctIndex: 0,
      explanation: leadFact,
    },
    {
      id: `open-q-${Date.now()}-2`,
      question: `In scholarly literature on ${wiki?.canonicalTitle || topic}, which aspect represents an active foundational pillar?`,
      options: [
        `Exclusive reliance on unverified anecdote without peer review.`,
        secondFact.slice(0, 150),
        `Complete rejection of quantitative measurement or historical documentation.`,
        `Random guessing without reproducible methodology.`,
      ],
      correctIndex: 1,
      explanation: secondFact,
    },
    {
      id: `open-q-${Date.now()}-3`,
      question: `Which major thematic domain appears in standard encyclopedic coverage of ${wiki?.canonicalTitle || topic}?`,
      options: [
        sectionNames[0] ? `${sectionNames[0]} and formal principles` : `Theoretical foundations and empirical applications`,
        `Astrological horoscopes`,
        `Unrelated culinary baking temperatures`,
        `Proprietary video game cheat codes`,
      ],
      correctIndex: 0,
      explanation: `Standard scholarly coverage of ${wiki?.canonicalTitle || topic} examines ${sectionNames.slice(0, 3).join(', ') || 'foundational principles and empirical applications'}.`,
    },
    {
      id: `open-q-${Date.now()}-4`,
      question: `How should claims regarding ${wiki?.canonicalTitle || topic} be verified according to scientific epistemology?`,
      options: [
        `By accepting single unreviewed social media posts.`,
        `By cross-checking primary citations, DOIs, and reproducible evidence.`,
        `By ignoring contradictory experimental observations.`,
        `By treating speculative hypotheses as settled consensus without testing.`,
      ],
      correctIndex: 1,
      explanation: `Rigorous inquiry requires primary peer-reviewed citations, empirical reproducibility, and clear distinction between consensus and open hypotheses.`,
    },
  ];
}

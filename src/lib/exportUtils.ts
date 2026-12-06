import { KnowledgeArticle, ResearchPaper } from '../../shared/types.ts';

export function formatArticleBibTeX(article: KnowledgeArticle): string {
  const key = article.slug.replace(/[^a-z0-9]/gi, '_') || 'uk_entry';
  const year = (article.updatedAt || '2026').slice(0, 4);
  const authors = article.importantContributors
    .slice(0, 3)
    .map((c) => c.name)
    .join(' and ');
  return `@article{${key}_${year},
  title = {${article.title}},
  author = {${authors || 'Universal Knowledge Editorial Archive'}},
  journal = {Universal Knowledge Repository — ${article.disciplineName}},
  year = {${year}},
  note = {${article.epistemicStatus}; ${article.sourceClassification}}
}`;
}

export function formatArticleApa(article: KnowledgeArticle): string {
  const year = (article.updatedAt || '2026').slice(0, 4);
  const contributors = article.importantContributors.slice(0, 2).map((c) => c.name).join(', ');
  return `${contributors || 'Universal Knowledge Archive'} (${year}). ${article.title}. In ${article.disciplineName} (${article.subdisciplineName}). Universal Knowledge Repository.`;
}

export function formatPaperBibTeX(paper: ResearchPaper): string {
  const firstAuthor = (paper.authors[0] || 'Scholar').split(/\s+/).pop()?.replace(/[^a-z0-9]/gi, '') || 'Ref';
  const year = (paper.publicationDate || '2026').slice(0, 4);
  const key = `${firstAuthor}_${year}_${paper.id.slice(-5)}`.toLowerCase();
  return `@article{${key},
  title = {${paper.title}},
  author = {${paper.authors.join(' and ') || 'Unknown Author'}},
  journal = {${paper.journalOrPublisher}},
  year = {${year}},${paper.doi ? `\n  doi = {${paper.doi}},` : ''}
  url = {${paper.sourceUrl}}
}`;
}

export function formatPaperApa(paper: ResearchPaper): string {
  const year = (paper.publicationDate || 'n.d.').slice(0, 4);
  const authorList =
    paper.authors.length > 3
      ? `${paper.authors.slice(0, 3).join(', ')}, et al.`
      : paper.authors.join(', ') || 'Unknown Author';
  return `${authorList} (${year}). ${paper.title}. ${paper.journalOrPublisher}.${paper.doi ? ` https://doi.org/${paper.doi}` : ` ${paper.sourceUrl}`}`;
}

export function exportMonographMarkdown(
  article: KnowledgeArticle,
  overrides?: {
    title?: string;
    shortDefinition?: string;
    detailedExplanation?: string;
    historicalDevelopment?: string;
    principles?: string[];
    applications?: string[];
    openQuestions?: string[];
  }
): string {
  const title = overrides?.title || article.title;
  const shortDef = overrides?.shortDefinition || article.shortDefinition;
  const detail = overrides?.detailedExplanation || article.detailedExplanation;
  const history = overrides?.historicalDevelopment || article.historicalDevelopment;
  const principles = overrides?.principles || article.fundamentalPrinciples;
  const apps = overrides?.applications || article.practicalApplications;
  const open = overrides?.openQuestions || article.controversiesAndOpenQuestions;

  return `# ${title}

**Taxonomy:** ${article.topicPath.join(' / ')}
**Epistemic Status:** ${article.epistemicStatus} · **Source:** ${article.sourceClassification}
**Updated:** ${article.updatedAt}

> ${shortDef}

## 01. Detailed Technical Synthesis

${detail}

## 02. Historical Development

${history}

## 03. Fundamental Principles

${principles.map((p) => `- ${p}`).join('\n')}

## 04. Key Mathematical Formalisms

${
  article.mathematicalEquations.length > 0
    ? article.mathematicalEquations.map((eq) => `- **${eq.label}**: \`${eq.formula}\` (${eq.variables})`).join('\n')
    : '_No formal equations cataloged._'
}

## 05. Practical Applications & Open Questions

${apps.map((a) => `- ${a}`).join('\n')}

### Open Questions & Debates
${open.map((q) => `- ${q}`).join('\n')}

## References

${article.citations.map((c) => `- ${c.authors} (${c.year}). *${c.title}*. ${c.venue}. ${c.url || ''}`).join('\n')}
`;
}

export function resolveSpeechLocale(langCode: string): string {
  const lower = langCode.toLowerCase();
  const map: Record<string, string> = {
    en: 'en-US',
    hi: 'hi-IN',
    es: 'es-ES',
    fr: 'fr-FR',
    ar: 'ar-SA',
    'zh-cn': 'zh-CN',
    'zh-tw': 'zh-TW',
    bn: 'bn-IN',
    pt: 'pt-PT',
    ru: 'ru-RU',
    ja: 'ja-JP',
    de: 'de-DE',
    ko: 'ko-KR',
    ur: 'ur-PK',
    id: 'id-ID',
    tr: 'tr-TR',
    it: 'it-IT',
    vi: 'vi-VN',
    fa: 'fa-IR',
    ta: 'ta-IN',
    te: 'te-IN',
    mr: 'mr-IN',
    gu: 'gu-IN',
    kn: 'kn-IN',
    ml: 'ml-IN',
    pa: 'pa-IN',
    th: 'th-TH',
    nl: 'nl-NL',
    pl: 'pl-PL',
    uk: 'uk-UA',
    ro: 'ro-RO',
    el: 'el-GR',
    he: 'he-IL',
    sv: 'sv-SE',
    no: 'nb-NO',
    da: 'da-DK',
    fi: 'fi-FI',
    sw: 'sw-KE',
  };
  return map[lower] || langCode;
}

export function pickVoiceForLocale(locale: string): SpeechSynthesisVoice | undefined {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return undefined;
  const lower = locale.toLowerCase();
  const base = lower.split('-')[0];
  return (
    voices.find((v) => v.lang.toLowerCase() === lower) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(base))
  );
}


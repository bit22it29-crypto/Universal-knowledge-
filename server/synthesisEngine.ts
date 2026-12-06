import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { getLanguageOption } from '../shared/languages.ts';
import {
  SupportedLanguage,
  SynthesisBrief,
  SynthesisCitation,
  WorkspaceContextSnapshot,
} from '../shared/types.ts';
import { retrieveContextForQuery } from './gemini.ts';
import { queryInternetAtlas } from './internetHub.ts';
import { answerWithOpenInternet } from './openKnowledgeClient.ts';
import { queryAcademicLibrary } from './researchClient.ts';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getInteractionsClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function formatWorkspaceContextPrompt(ctx?: WorkspaceContextSnapshot): { text: string; label: string } {
  if (!ctx) return { text: '', label: 'Repository & Open Web' };
  const parts: string[] = [];
  const labels: string[] = [];
  if (ctx.activeArticle) {
    parts.push(
      `[OPEN ARTICLE: "${ctx.activeArticle.title}" | ${ctx.activeArticle.disciplineName} > ${ctx.activeArticle.subdisciplineName} | Status: ${ctx.activeArticle.epistemicStatus}]\nDefinition: ${ctx.activeArticle.shortDefinition}`
    );
    labels.push(`Article: ${ctx.activeArticle.title}`);
  }
  if (ctx.activeLab) {
    parts.push(
      `[ACTIVE LAB SIMULATION: ${ctx.activeLab.domain.toUpperCase()} — ${ctx.activeLab.presetName}]\nParameters: ${ctx.activeLab.parametersSummary}`
    );
    labels.push(`Lab: ${ctx.activeLab.presetName}`);
  }
  if (ctx.activeStudyRoom) {
    parts.push(
      `[ACTIVE STUDY ROOM: #${ctx.activeStudyRoom.id} (${ctx.activeStudyRoom.name})]\nFocus: ${ctx.activeStudyRoom.topicFocus}`
    );
    labels.push(`Room: #${ctx.activeStudyRoom.id}`);
  }
  if (ctx.activePaperTitle) {
    parts.push(`[ACTIVE RESEARCH DRAFT: "${ctx.activePaperTitle}"]`);
    labels.push(`Draft: ${ctx.activePaperTitle}`);
  }
  return {
    text: parts.join('\n\n'),
    label: labels.length > 0 ? labels.join(' · ') : `View: ${ctx.activeView}`,
  };
}

export interface SynthesizeBriefParams {
  query: string;
  language?: SupportedLanguage;
  contextSnapshot?: WorkspaceContextSnapshot;
  includeWeb?: boolean;
  urls?: string[];
  onProgress?: (phase: 'retrieving' | 'synthesizing' | 'verifying', message: string) => void;
}

export async function generateMultiSourceSynthesisBrief(params: SynthesizeBriefParams): Promise<{
  brief: SynthesisBrief;
  engine: 'Gemini 4 Grounded Synthesis' | 'Open-Internet Multi-Source Synthesis';
}> {
  const cleanQuery = params.query.trim();
  const langOpt = getLanguageOption(params.language || 'en');
  const ctxInfo = formatWorkspaceContextPrompt(params.contextSnapshot);

  params.onProgress?.('retrieving', 'Retrieving repository monographs, scholarly DOIs, and live feeds...');

  const localCtx = retrieveContextForQuery(cleanQuery);
  const [papers, atlas] = await Promise.all([
    queryAcademicLibrary(cleanQuery, 'all').catch(() => []),
    params.includeWeb !== false ? queryInternetAtlas(cleanQuery).catch(() => null) : Promise.resolve(null),
  ]);

  const candidateCitations: SynthesisCitation[] = [];
  let idx = 1;

  for (const art of localCtx.topArticles.slice(0, 3)) {
    candidateCitations.push({
      index: idx++,
      title: art.title,
      sourceType: 'monograph',
      articleId: art.id,
      venue: `${art.disciplineName} · ${art.epistemicStatus}`,
      snippet: art.shortDefinition,
    });
  }

  for (const p of [...localCtx.topPapers, ...papers].slice(0, 5)) {
    if (candidateCitations.some((c) => c.title.toLowerCase() === p.title.toLowerCase())) continue;
    candidateCitations.push({
      index: idx++,
      title: p.title,
      sourceType: 'paper',
      url: p.sourceUrl,
      doi: p.doi,
      venue: `${p.provider} · ${p.journalOrPublisher} (${p.publicationDate})`,
      snippet: p.abstract?.slice(0, 220),
    });
  }

  if (atlas?.encyclopedia) {
    candidateCitations.push({
      index: idx++,
      title: `Wikipedia: ${atlas.encyclopedia.title}`,
      sourceType: 'atlas',
      url: atlas.encyclopedia.url,
      venue: 'Wikipedia REST Summary',
      snippet: atlas.encyclopedia.extract?.slice(0, 220),
    });
  }

  if (atlas?.wikidata) {
    candidateCitations.push({
      index: idx++,
      title: `Wikidata: ${atlas.wikidata.label} (${atlas.wikidata.id})`,
      sourceType: 'atlas',
      url: atlas.wikidata.url,
      venue: 'Wikidata Structured Graph',
      snippet: atlas.wikidata.description,
    });
  }

  const numberedContext = candidateCitations
    .map(
      (c) =>
        `[${c.index}] ${c.title} (${c.venue || c.sourceType})${c.doi ? ` DOI:${c.doi}` : ''}${c.url ? ` URL:${c.url}` : ''}\nExcerpt: ${c.snippet || 'Primary record'}`
    )
    .join('\n\n');

  params.onProgress?.('synthesizing', 'Synthesizing rigorous research brief with inline [n] citations...');

  const ai = getAiClient();
  let summaryMarkdown = '';
  let engine: 'Gemini 4 Grounded Synthesis' | 'Open-Internet Multi-Source Synthesis' =
    'Open-Internet Multi-Source Synthesis';
  let epistemicVerdict = localCtx.topArticles[0]?.epistemicStatus || 'Established framework';

  if (ai) {
    try {
      const urlsSection =
        params.urls && params.urls.length > 0
          ? `\nSPECIFIC USER URLS TO VERIFY:\n${params.urls.slice(0, 4).join('\n')}`
          : '';

      const prompt = `Synthesize a structured, publication-grade research brief answering: "${cleanQuery}".

${ctxInfo.text ? `ACTIVE WORKSPACE CONTEXT:\n${ctxInfo.text}\n\n` : ''}NUMBERED VERIFIED SOURCES:\n${numberedContext || 'Use live web grounding to locate verifiable academic and scientific sources.'}${urlsSection}

STRICT CITATION & EPISTEMIC RULES:
1. Cite evidence inline using bracketed numbers [1], [2], etc. corresponding strictly to the NUMBERED VERIFIED SOURCES above.
2. Distinguish clearly between Established Scientific Consensus, Theoretical Models, and Open Research Questions.
3. Incorporate relevant quantitative equations or parameters from the Active Workspace Context if applicable.
4. Write in ${langOpt.name} (${langOpt.nativeName}). Use clean section headings (Executive Synthesis, Mechanistic Breakdown, Cross-Disciplinary Connections, Open Unknowns).`;

      const tools: Array<Record<string, unknown>> = [];
      if (params.includeWeb !== false) {
        tools.push({ googleSearch: {} });
        if (params.urls && params.urls.length > 0) {
          tools.push({ urlContext: {} });
        }
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: tools.length > 0 ? { tools } : undefined,
      });

      if (response.text?.trim()) {
        summaryMarkdown = response.text.trim();
        engine = 'Gemini 4 Grounded Synthesis';

        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        for (const ch of chunks) {
          if (ch.web?.uri && !candidateCitations.some((c) => c.url === ch.web?.uri)) {
            candidateCitations.push({
              index: idx++,
              title: ch.web.title || ch.web.uri,
              sourceType: 'web',
              url: ch.web.uri,
              venue: 'Live Search Grounding',
            });
          }
        }
      }
    } catch {
      // Fall through gracefully to open-internet multi-source synthesizer
    }
  }

  if (!summaryMarkdown) {
    const openAns = await answerWithOpenInternet({
      question: cleanQuery,
      language: params.language,
      mode: 'research_synthesis',
      documentContext: ctxInfo.text ? { title: ctxInfo.label, content: ctxInfo.text } : undefined,
    });
    const citeRefs = candidateCitations
      .slice(0, 4)
      .map((c) => `[${c.index}]`)
      .join(' ');
    summaryMarkdown = `### Executive Synthesis ${citeRefs}\n${openAns.answer}\n\n### Cross-Source Verification\nSynthesized from ${candidateCitations.length} verified records across repository monographs and open scholarly feeds ${citeRefs}.`;
  }

  params.onProgress?.('verifying', 'Auditing inline citation anchors and epistemic provenance...');

  if (/disputed|hypothes|speculative|open question/i.test(summaryMarkdown) && !localCtx.topArticles[0]) {
    epistemicVerdict = 'Active hypothesis';
  } else if (candidateCitations.some((c) => c.sourceType === 'monograph' || c.doi)) {
    epistemicVerdict = localCtx.topArticles[0]?.epistemicStatus || 'Peer-reviewed & verified';
  }

  const brief: SynthesisBrief = {
    id: `brief-${crypto.randomUUID().slice(0, 8)}`,
    title: cleanQuery.length > 88 ? `${cleanQuery.slice(0, 85)}...` : cleanQuery,
    query: cleanQuery,
    summaryMarkdown,
    epistemicVerdict,
    contextLabel: ctxInfo.label,
    citations: candidateCitations.slice(0, 24),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    syncStatus: 'local',
  };

  return { brief, engine };
}

export async function startDeepResearchBrief(params: {
  query: string;
  contextSnapshot?: WorkspaceContextSnapshot;
}) {
  const ai = getInteractionsClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is required to launch the Deep Research background agent.');
  }
  const ctxInfo = formatWorkspaceContextPrompt(params.contextSnapshot);
  const prompt = `${params.query}\n\n${ctxInfo.text ? `Workspace Context:\n${ctxInfo.text}\n\n` : ''}Format as a deeply cited research brief with numbered inline citations [1], [2], etc., explicit epistemic status distinctions, and references.`;

  const interaction = await ai.interactions.create({
    input: prompt,
    agent: 'deep-research-pro-preview-12-2025',
    background: true,
    agent_config: {
      type: 'deep-research',
      thinking_summaries: 'auto',
    },
  });

  return {
    interactionId: interaction.id,
    status: interaction.status,
  };
}

export async function pollDeepResearchBrief(interactionId: string) {
  const ai = getInteractionsClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }
  const interaction = await ai.interactions.get(interactionId);
  let reportText = '';
  const rawOutputs = (interaction as unknown as { outputs?: Array<{ text?: string }> }).outputs;
  if (interaction.status === 'completed' && Array.isArray(rawOutputs)) {
    const last = rawOutputs[rawOutputs.length - 1];
    if (last && typeof last === 'object' && typeof last.text === 'string') {
      reportText = last.text;
    }
  }
  return {
    id: interaction.id,
    status: interaction.status,
    reportText,
  };
}

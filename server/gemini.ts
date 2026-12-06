import { GoogleGenAI, Type } from '@google/genai';
import { getLanguageOption } from '../shared/languages.ts';
import { KnowledgeArticle, QuizQuestion, SupportedLanguage, WorkspaceContextSnapshot } from '../shared/types.ts';
import { getDb, searchRepository } from './db.ts';

export class GeminiServiceError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'GeminiServiceError';
    this.statusCode = statusCode;
  }
}

function normalizeGeminiError(err: unknown): GeminiServiceError {
  const raw = err instanceof Error ? err.message : String(err);
  let parsedMsg = raw;
  let code = 500;

  try {
    const obj = JSON.parse(raw) as { error?: { code?: number; message?: string; status?: string } };
    if (obj?.error) {
      parsedMsg = obj.error.message || raw;
      code = obj.error.code || 500;
    }
  } catch {
    // raw string
  }

  const lower = parsedMsg.toLowerCase();
  if (code === 403 || lower.includes('permission_denied') || lower.includes('free tier is not available')) {
    return new GeminiServiceError(
      'Gemini API access requires a billing-enabled or valid API key in Settings > Secrets.',
      403
    );
  }
  if (code === 400 || lower.includes('api_key_invalid') || lower.includes('api key not valid')) {
    return new GeminiServiceError(
      'The configured Gemini API key is invalid. Please update it in Settings > Secrets.',
      400
    );
  }
  if (code === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return new GeminiServiceError(
      'Gemini API quota limit reached. Please wait briefly or select a billing-enabled key in Settings > Secrets.',
      429
    );
  }
  return new GeminiServiceError(parsedMsg, code >= 400 && code < 600 ? code : 500);
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new GeminiServiceError(
      'GEMINI_API_KEY is not configured. Please set it in Settings > Secrets.',
      400
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatTargetLanguage(code: SupportedLanguage): string {
  const opt = getLanguageOption(code);
  return `${opt.name} (${opt.nativeName})`;
}

export interface RagAssistantRequest {
  question: string;
  history?: { role: 'user' | 'assistant'; text: string }[];
  language?: SupportedLanguage;
  mode?: 'standard' | 'compare' | 'learning_path' | 'research_synthesis' | 'explain_equation';
  useWebGrounding?: boolean;
  documentContext?: { title: string; content: string };
  contextSnapshot?: WorkspaceContextSnapshot;
}

export function retrieveContextForQuery(question: string) {
  const db = getDb();
  const searchRes = searchRepository(question);
  const topArticles = searchRes.articles.slice(0, 4);
  const topPapers = searchRes.papers.slice(0, 3);
  const relatedNodes = db.graphEdges
    .filter((e) =>
      topArticles.some(
        (a) =>
          e.source.includes(a.slug.slice(0, 6)) ||
          e.target.includes(a.slug.slice(0, 6)) ||
          a.relatedTopics.some((rt) => rt.title.toLowerCase().includes(e.description.toLowerCase().slice(0, 12)))
      )
    )
    .slice(0, 4);

  return { topArticles, topPapers, relatedNodes };
}

export async function askKnowledgeAssistant(req: RagAssistantRequest) {
  const ai = getClient();
  const { topArticles, topPapers, relatedNodes } = retrieveContextForQuery(req.question);

  const retrievedContext = topArticles
    .map(
      (a) =>
        `[ARTICLE: ${a.title} | Discipline: ${a.disciplineName} > ${a.subdisciplineName} | Epistemic Status: ${a.epistemicStatus} | Source Tier: ${a.sourceClassification}]\nDefinition: ${a.shortDefinition}\nKey Explanation: ${a.detailedExplanation}\nEquations: ${a.mathematicalEquations.map((e) => `${e.label}: ${e.formula}`).join('; ') || 'None'}\nOpen Questions: ${a.controversiesAndOpenQuestions.join(' ')}\nCitations: ${a.citations.map((c) => `${c.authors} (${c.year}) "${c.title}" ${c.doi ? 'DOI:' + c.doi : ''}`).join(' | ')}`
    )
    .join('\n\n');

  const retrievedPapers = topPapers
    .map(
      (p) =>
        `[PAPER: ${p.title} (${p.publicationDate}) | ${p.journalOrPublisher} | DOI: ${p.doi || 'N/A'} | URL: ${p.sourceUrl}]\nAbstract: ${p.abstract}`
    )
    .join('\n\n');

  const docSnippet = req.documentContext
    ? `\n\n[USER UPLOADED DOCUMENT: ${req.documentContext.title}]\n${req.documentContext.content.slice(0, 12000)}`
    : '';

  const ctxLines: string[] = [];
  if (req.contextSnapshot?.activeArticle) {
    ctxLines.push(
      `OPEN ARTICLE: "${req.contextSnapshot.activeArticle.title}" (${req.contextSnapshot.activeArticle.disciplineName}) — ${req.contextSnapshot.activeArticle.shortDefinition}`
    );
  }
  if (req.contextSnapshot?.activeLab) {
    ctxLines.push(
      `ACTIVE LAB: ${req.contextSnapshot.activeLab.domain.toUpperCase()} (${req.contextSnapshot.activeLab.presetName}) — ${req.contextSnapshot.activeLab.parametersSummary}`
    );
  }
  if (req.contextSnapshot?.activeStudyRoom) {
    ctxLines.push(
      `ACTIVE STUDY ROOM: #${req.contextSnapshot.activeStudyRoom.id} (${req.contextSnapshot.activeStudyRoom.name})`
    );
  }
  const activeContextSnippet = ctxLines.length > 0 ? `\n\nACTIVE WORKSPACE CONTEXT:\n${ctxLines.join('\n')}` : '';

  const targetLang = formatTargetLanguage(req.language || 'en');

  const systemInstruction = `You are the Universal Knowledge Synthesis Engine—an academic, multidisciplinary research assistant grounded in verified human knowledge.

CRITICAL EPISTEMIC RULES:
1. Ground your answer in the retrieved repository entries, active workspace context, and papers below whenever relevant, citing exact article titles, authors, DOIs, or URLs.
2. NEVER invent references, DOIs, equations, discoveries, or historical facts. If something is uncertain or outside your verified context, explicitly say so.
3. Explicitly distinguish between:
   - **Established Consensus / Verified Facts**
   - **Theoretical Frameworks / Models**
   - **Active Hypotheses / Disputed Claims**
   - **Open Unknowns / Knowledge Gaps**
4. Mode requested: ${req.mode || 'standard'}.
5. Respond in ${targetLang}. When responding in a language other than English, preserve key original scientific terminology in parentheses alongside translated terms.
6. Format cleanly with clear Markdown headings and concise paragraphs. At the end, suggest 2–3 cross-disciplinary "Follow Your Curiosity" concepts from the repository.`;

  const historyText = (req.history || [])
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.text}`)
    .join('\n\n');

  const fullPrompt = `RETRIEVED KNOWLEDGE BASE CONTEXT:\n${retrievedContext || 'No direct local article match; synthesize rigorously from verified scientific consensus and clearly note when local repository coverage is still expanding.'}\n\nRETRIEVED RESEARCH RECORDS:\n${retrievedPapers || 'None'}${docSnippet}${activeContextSnippet}\n\nCONVERSATION HISTORY:\n${historyText || 'None'}\n\nCURRENT QUESTION:\n${req.question}`;

  const config: Record<string, unknown> = {
    systemInstruction,
  };
  if (req.useWebGrounding) {
    config.tools = [{ googleSearch: {} }];
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: fullPrompt,
      config,
    });

    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const webSources = groundingChunks
      .filter((c) => c.web?.uri)
      .map((c) => ({ title: c.web?.title || c.web?.uri || 'Web Source', url: c.web?.uri || '' }));

    return {
      answer: response.text || 'Unable to generate a response.',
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
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

export async function synthesizeTopicArticle(
  topic: string,
  disciplineName: string,
  subdisciplineName: string,
  disciplineId: string
): Promise<KnowledgeArticle> {
  const ai = getClient();

  const prompt = `Create a rigorous, factually accurate encyclopedic knowledge entry for the topic "${topic}" under "${disciplineName} > ${subdisciplineName}".

STRICT INTEGRITY RULES:
- Do NOT invent fake DOIs, fake papers, fake experiments, or fabricated researcher quotes. Only include well-established real historical contributors, standard equations, and verifiable open educational textbooks or omit DOI if unsure.
- Distinguish established scientific consensus from active hypotheses or philosophical arguments.
- Provide concise, substantive explanations across all 6 reading levels (eli10, beginner, intermediate, advanced, university, researcher).`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            shortDefinition: { type: Type.STRING },
            detailedExplanation: { type: Type.STRING },
            epistemicStatus: { type: Type.STRING },
            eli10: { type: Type.STRING },
            beginner: { type: Type.STRING },
            intermediate: { type: Type.STRING },
            advanced: { type: Type.STRING },
            university: { type: Type.STRING },
            researcher: { type: Type.STRING },
            historicalDevelopment: { type: Type.STRING },
            fundamentalPrinciples: { type: Type.ARRAY, items: { type: Type.STRING } },
            practicalApplications: { type: Type.ARRAY, items: { type: Type.STRING } },
            realWorldExamples: { type: Type.ARRAY, items: { type: Type.STRING } },
            supportingEvidence: { type: Type.ARRAY, items: { type: Type.STRING } },
            controversiesAndOpenQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            equations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  formula: { type: Type.STRING },
                  variables: { type: Type.STRING },
                  domain: { type: Type.STRING },
                },
              },
            },
            contributors: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  era: { type: Type.STRING },
                  contribution: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}') as Record<string, unknown>;
    const slug = topic
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const now = new Date().toISOString().slice(0, 10);

    return {
      id: `art-gen-${slug}-${Date.now()}`,
      slug,
      title: topic,
      disciplineId,
      disciplineName,
      subdisciplineName,
      topicPath: [disciplineName, subdisciplineName, topic],
      epistemicStatus:
        parsed.epistemicStatus === 'Scientific consensus' ||
        parsed.epistemicStatus === 'Established framework' ||
        parsed.epistemicStatus === 'Active hypothesis'
          ? (parsed.epistemicStatus as KnowledgeArticle['epistemicStatus'])
          : 'Established framework',
      sourceClassification: 'General educational resource',
      qualityScore: 84,
      outdatedNotice:
        'AI-Synthesized Draft (Pending Human Editorial Verification): Generated from verified academic principles. Always consult primary peer-reviewed citations before clinical or research reliance.',
      shortDefinition: String(parsed.shortDefinition || `${topic} within ${subdisciplineName}.`),
      detailedExplanation: String(parsed.detailedExplanation || ''),
      readingModes: {
        eli10: String(parsed.eli10 || ''),
        beginner: String(parsed.beginner || ''),
        intermediate: String(parsed.intermediate || ''),
        advanced: String(parsed.advanced || ''),
        university: String(parsed.university || ''),
        researcher: String(parsed.researcher || ''),
      },
      historicalDevelopment: String(parsed.historicalDevelopment || ''),
      fundamentalPrinciples: Array.isArray(parsed.fundamentalPrinciples) ? parsed.fundamentalPrinciples.map(String) : [],
      importantTheories: [],
      mathematicalEquations: Array.isArray(parsed.equations)
        ? (parsed.equations as KnowledgeArticle['mathematicalEquations'])
        : [],
      practicalApplications: Array.isArray(parsed.practicalApplications) ? parsed.practicalApplications.map(String) : [],
      realWorldExamples: Array.isArray(parsed.realWorldExamples) ? parsed.realWorldExamples.map(String) : [],
      importantContributors: Array.isArray(parsed.contributors)
        ? (parsed.contributors as KnowledgeArticle['importantContributors'])
        : [],
      scientificExperiments: [],
      supportingEvidence: Array.isArray(parsed.supportingEvidence) ? parsed.supportingEvidence.map(String) : [],
      opposingEvidence: [],
      relatedTopics: [],
      controversiesAndOpenQuestions: Array.isArray(parsed.controversiesAndOpenQuestions)
        ? parsed.controversiesAndOpenQuestions.map(String)
        : [],
      latestResearch: [],
      citations: [],
      furtherReading: [],
      versions: [
        {
          version: 1,
          updatedAt: now,
          editor: 'AI Synthesis Engine (Unverified Draft)',
          summary: `Initial structured draft synthesized for ${topic}.`,
        },
      ],
      updatedAt: now,
    };
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

export async function translateKnowledgeText(
  title: string,
  text: string,
  targetLanguage: SupportedLanguage
): Promise<{ translatedTitle: string; translatedText: string }> {
  if (targetLanguage === 'en') {
    return { translatedTitle: title, translatedText: text };
  }
  const ai = getClient();
  const langName = formatTargetLanguage(targetLanguage);
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Translate the following scientific/academic title and explanation accurately into ${langName}. Preserve technical accuracy and keep key original English/Latin scientific terminology in parentheses where helpful.\n\nTitle: ${title}\n\nText: ${text}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            translatedTitle: { type: Type.STRING },
            translatedText: { type: Type.STRING },
          },
        },
      },
    });
    const parsed = JSON.parse(response.text || '{}') as { translatedTitle?: string; translatedText?: string };
    return {
      translatedTitle: parsed.translatedTitle || title,
      translatedText: parsed.translatedText || text,
    };
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

export async function generateTopicQuiz(topic: string, contextText: string): Promise<QuizQuestion[]> {
  const ai = getClient();
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Generate 4 rigorous multiple-choice assessment questions testing conceptual mastery of "${topic}". Base questions on verified facts in this context:\n${contextText.slice(0, 5000)}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctIndex: { type: Type.INTEGER },
              explanation: { type: Type.STRING },
            },
          },
        },
      },
    });
    const arr = JSON.parse(response.text || '[]') as Omit<QuizQuestion, 'id'>[];
    return arr.map((q, idx) => ({
      id: `gen-q-${Date.now()}-${idx}`,
      question: q.question,
      options: (q.options || []).slice(0, 4),
      correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
      explanation: q.explanation,
    }));
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

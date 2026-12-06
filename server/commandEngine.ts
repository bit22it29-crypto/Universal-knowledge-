import crypto from 'crypto';
import {
  Behavior,
  FunctionDeclaration,
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  ThinkingLevel,
  Type,
} from '@google/genai';
import type { IncomingMessage } from 'http';
import type { Duplex } from 'stream';
import { WebSocket, WebSocketServer } from 'ws';
import { getLanguageOption, WORLD_LANGUAGES } from '../shared/languages.ts';
import { StudyFlashcard, StudyNote, SupportedLanguage, WorkspaceContextSnapshot } from '../shared/types.ts';
import { getDb, getWorkspace, saveDb, searchRepository } from './db.ts';
import { queryInternetAtlas } from './internetHub.ts';
import { answerWithOpenInternet, synthesizeArticleFromOpenInternet } from './openKnowledgeClient.ts';
import { gradeOralExamWithDecisions } from './oralGrader.ts';
import { queryAcademicLibrary } from './researchClient.ts';
import {
  applyStudyFlashcardUpsert,
  applyStudyNoteUpsert,
  broadcastStudyRoomEvent,
} from './studyRoomEngine.ts';
import { formatWorkspaceContextPrompt } from './synthesisEngine.ts';

export type AgentCommandAction =
  | { type: 'navigate'; view: string; disciplineFilter?: string }
  | { type: 'open_article'; articleId: string; title: string }
  | {
      type: 'synthesize_topic';
      topic: string;
      disciplineId: string;
      disciplineName: string;
      subdisciplineName: string;
    }
  | { type: 'compare_concepts'; conceptAId: string; conceptBId: string; titleA: string; titleB: string }
  | { type: 'open_lab'; tab: 'calculus' | 'quantum' | 'orbital' | 'chemistry' | 'biology' | 'python'; expression?: string }
  | { type: 'search_research'; query: string; provider?: string }
  | { type: 'search_internet_atlas'; query: string }
  | { type: 'find_graph_path'; fromId: string; toId: string; fromLabel: string; toLabel: string }
  | { type: 'change_language'; languageCode: string; languageName: string }
  | { type: 'set_theme'; theme: 'dark' | 'light' }
  | { type: 'bookmark_article'; articleId?: string }
  | { type: 'create_note'; title: string; content: string }
  | { type: 'study_note'; roomId: string; note: StudyNote }
  | { type: 'study_flashcard'; roomId: string; flashcard: StudyFlashcard }
  | { type: 'control_audio'; action: 'read_article' | 'stop_speaking' };

export interface CommandExecutionResult {
  reply: string;
  spokenSummary: string;
  engine: 'Gemini 4 Command Agent' | 'Open-Internet Command Engine';
  actions: AgentCommandAction[];
  citedArticles: Array<{ id: string; title: string; disciplineName: string; epistemicStatus: string }>;
  citedPapers: Array<{ id: string; title: string; doi?: string; sourceUrl: string }>;
  webSources: Array<{ title: string; url: string }>;
}

const liveAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const ttsAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

function getStandardAi(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function synthesizeSpeechTts(params: {
  text: string;
  voiceName?: string;
  style?: string;
}): Promise<{ audioBase64: string; mimeType: 'audio/wav'; model: string }> {
  if (!ttsAi) {
    throw new Error('GEMINI_API_KEY is not configured for server neural TTS.');
  }
  const cleanText = stripMarkdownForSpeech(params.text).slice(0, 900);
  if (!cleanText) {
    throw new Error('Spoken text is empty.');
  }
  const voiceName = ['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir'].includes(params.voiceName || '')
    ? params.voiceName!
    : 'Zephyr';

  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: cleanText,
            speechMetadata: {
              style: params.style || 'Warm, natural, articulate conversational voice assistant',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('TTS model returned no audio payload.');
  }
  return {
    audioBase64: base64Audio,
    mimeType: 'audio/wav',
    model: 'gemini-3.8-flash-lite-tts',
  };
}

export async function transcribeRecordedAudio(params: {
  audioBase64: string;
  mimeType?: string;
}): Promise<{ transcript: string }> {
  const ai = getStandardAi();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured for audio transcription.');
  }
  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType || 'audio/webm',
            data: params.audioBase64,
          },
        },
        { text: 'Transcribe this spoken user message accurately. Return only the spoken words.' },
      ],
    },
  });
  return { transcript: (response.text || '').trim() };
}

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/#{1,6}\s*/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^[-*]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function findBestArticle(query: string) {
  const db = getDb();
  const clean = query.toLowerCase().trim();
  if (!clean) return undefined;

  const exact = db.articles.find(
    (a) => a.title.toLowerCase() === clean || a.slug === clean.replace(/[^a-z0-9]+/g, '-')
  );
  if (exact) return exact;

  const includes = db.articles.find(
    (a) => a.title.toLowerCase().includes(clean) || clean.includes(a.title.toLowerCase())
  );
  if (includes) return includes;

  const tokens = clean.split(/[^a-z0-9]+/).filter((t) => t.length > 2);
  let bestScore = 0;
  let bestArt: (typeof db.articles)[number] | undefined;
  for (const a of db.articles) {
    const hay = `${a.title} ${a.disciplineName} ${a.subdisciplineName} ${a.shortDefinition}`.toLowerCase();
    let score = 0;
    for (const t of tokens) {
      if (a.title.toLowerCase().includes(t)) score += 3;
      else if (hay.includes(t)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestArt = a;
    }
  }
  return bestScore >= 2 ? bestArt : undefined;
}

function findBestGraphNode(query: string) {
  const db = getDb();
  const clean = query.toLowerCase().trim();
  return (
    db.graphNodes.find((n) => n.label.toLowerCase() === clean) ||
    db.graphNodes.find((n) => n.label.toLowerCase().includes(clean) || clean.includes(n.label.toLowerCase())) ||
    db.graphNodes.find((n) => n.disciplineName.toLowerCase().includes(clean))
  );
}

function findLanguageMatch(query: string) {
  const clean = query
    .toLowerCase()
    .replace(/\b(the|this|article|monograph|interface|language|lang|voice|output|please|now|into|to|in|mode)\b/gi, ' ')
    .replace(/[.,!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return undefined;

  if (clean === 'chinese' || clean === 'mandarin' || clean === '中文') {
    return WORLD_LANGUAGES.find((l) => l.code === 'zh-CN');
  }
  if (clean.includes('traditional chinese') || clean.includes('繁體')) {
    return WORLD_LANGUAGES.find((l) => l.code === 'zh-TW');
  }

  return (
    WORLD_LANGUAGES.find(
      (l) =>
        l.code.toLowerCase() === clean ||
        l.name.toLowerCase() === clean ||
        l.nativeName.toLowerCase() === clean
    ) ||
    WORLD_LANGUAGES.find((l) => {
      const baseName = l.name.toLowerCase().split(/[(\/]/)[0].trim();
      return (
        (baseName.length > 2 && clean.includes(baseName)) ||
        (l.nativeName.length > 1 && (clean.includes(l.nativeName.toLowerCase()) || l.nativeName.toLowerCase().includes(clean)))
      );
    })
  );
}

async function resolveOrSynthesizeArticle(concept: string) {
  const clean = concept.trim();
  const direct = findBestArticle(clean);
  if (direct) return direct;

  const searched = searchRepository(clean).articles[0];
  if (searched && searched.title.toLowerCase().includes(clean.toLowerCase())) {
    return searched;
  }

  const db = getDb();
  const disc = db.disciplines[0];
  const synthesized = await synthesizeArticleFromOpenInternet(
    clean,
    disc.name,
    disc.subdisciplines[0]?.name || 'General Inquiry',
    disc.id
  );
  if (!db.articles.some((a) => a.slug === synthesized.slug)) {
    db.articles.push(synthesized);
    const nodeId = `n-${synthesized.slug}`;
    if (!db.graphNodes.some((n) => n.id === nodeId)) {
      db.graphNodes.push({
        id: nodeId,
        label: synthesized.title,
        disciplineId: disc.id,
        disciplineName: disc.name,
        articleId: synthesized.id,
        kind: 'article',
        summary: synthesized.shortDefinition.slice(0, 140),
      });
    }
    saveDb();
  }
  return db.articles.find((a) => a.slug === synthesized.slug) || synthesized;
}

function buildToolDeclarations(nonBlocking: boolean): FunctionDeclaration[] {
  const behaviorProp = nonBlocking ? { behavior: Behavior.NON_BLOCKING } : {};
  return [
    {
      name: 'navigateView',
      description:
        'Navigate the Universal Knowledge workstation to a specific module view: explore, galaxy, disciplines, graph, research, learning, labs, compare, internet, study, timeline, workspace, community, admin, ai.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          view: {
            type: Type.STRING,
            description:
              'Target view id: explore | galaxy | disciplines | graph | research | learning | labs | compare | internet | study | timeline | workspace | community | admin | ai',
          },
          disciplineFilter: {
            type: Type.STRING,
            description: 'Optional discipline name or id when navigating to disciplines.',
          },
        },
        required: ['view'],
      },
    },
    {
      name: 'openConceptMonograph',
      description: 'Open an encyclopedic monograph or synthesize a topic across the internet.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING, description: 'Concept or monograph title to open.' },
        },
        required: ['topic'],
      },
    },
    {
      name: 'compareTwoConcepts',
      description: 'Launch the side-by-side Concept Comparator for two topics or disciplines.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          conceptA: { type: Type.STRING, description: 'First concept name.' },
          conceptB: { type: Type.STRING, description: 'Second concept name.' },
        },
        required: ['conceptA', 'conceptB'],
      },
    },
    {
      name: 'launchSimulationLab',
      description: 'Open the Computational Simulation Lab (calculus plotter, quantum well, Kepler orbital mechanics, 3D chemistry, 3D biology, or Python WebAssembly sandbox).',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          tab: { type: Type.STRING, description: 'calculus | quantum | orbital | chemistry | biology | python' },
          expression: { type: Type.STRING, description: 'Optional mathematical formula in x for calculus plotter, e.g. sin(x)*cos(2*x)' },
        },
        required: ['tab'],
      },
    },
    {
      name: 'searchGlobalInternetAtlas',
      description:
        'Search across the live internet (Wikipedia, Wikidata, Wikimedia Commons, NASA Media, GitHub repos, OpenAlex, arXiv, PubMed, RestCountries, Open-Meteo) and display results in the Global Internet Atlas.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING, description: 'Subject, phenomenon, city, repository, or concept to query across the internet.' },
        },
        required: ['query'],
      },
    },
    {
      name: 'searchAcademicPapers',
      description: 'Open Research Library and query live scholarly archives (OpenAlex, arXiv, PubMed, Europe PMC, Crossref, DOAJ, Open Library, Internet Archive).',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING },
          provider: { type: Type.STRING, description: 'Optional provider: all | OpenAlex | arXiv | PubMed | Europe PMC | Crossref | DOAJ | Open Library | Internet Archive' },
        },
        required: ['query'],
      },
    },
    {
      name: 'traceGraphPath',
      description: 'Open Knowledge Graph and find the shortest interdisciplinary path connecting two concepts.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          fromTopic: { type: Type.STRING },
          toTopic: { type: Type.STRING },
        },
        required: ['fromTopic', 'toTopic'],
      },
    },
    {
      name: 'changeInterfaceLanguage',
      description: 'Switch the reading and spoken voice language to one of the supported world languages.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          languageQuery: { type: Type.STRING, description: 'Language name or ISO code, e.g. Spanish, Hindi, ja, ar.' },
        },
        required: ['languageQuery'],
      },
    },
    {
      name: 'setThemeAppearance',
      description: 'Set interface appearance to dark or light theme.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          theme: { type: Type.STRING, description: 'dark or light' },
        },
        required: ['theme'],
      },
    },
    {
      name: 'saveWorkspaceNote',
      description: 'Save a research note directly into the user Workspace.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          content: { type: Type.STRING },
        },
        required: ['title', 'content'],
      },
    },
    {
      name: 'controlAudioPlayback',
      description: 'Start reading the active monograph aloud or stop active voice narration.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, description: 'read_article or stop_speaking' },
        },
        required: ['action'],
      },
    },
    {
      name: 'bookmarkActiveMonograph',
      description: 'Bookmark the currently active monograph into the user Workspace.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          articleId: { type: Type.STRING, description: 'Optional monograph id to bookmark.' },
        },
      },
    },
    {
      name: 'addStudyRoomFlashcard',
      description: 'Create a shared collaborative flashcard inside a Study Room deck and synchronize it across participants.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          front: { type: Type.STRING, description: 'Question or prompt on the front of the flashcard.' },
          back: { type: Type.STRING, description: 'Answer or explanation on the back of the flashcard.' },
          conceptTag: { type: Type.STRING, description: 'Topic tag such as Quantum Mechanics or Relativity.' },
          roomId: { type: Type.STRING, description: 'Optional room id, defaults to quantum-foundations.' },
        },
        required: ['front', 'back'],
      },
    },
    {
      name: 'evaluateOralExamTurn',
      description: 'Submit a student oral exam answer for calibrated rubric grading and SM-2 mastery evaluation.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING, description: 'Concept or monograph topic being tested.' },
          question: { type: Type.STRING, description: 'The oral exam question asked.' },
          studentAnswer: { type: Type.STRING, description: 'Verbatim summary of the student spoken explanation.' },
        },
        required: ['topic', 'question', 'studentAnswer'],
      },
    },
    {
      name: 'triggerAutonomousWorkflow',
      description:
        'Delegate a compound multi-step Command OS task (opening split windows, adjusting 3D lab sliders, writing & running Python Wasm scripts, and drafting LaTeX/BibTeX sections) to the autonomous OS task queue.',
      ...behaviorProp,
      parameters: {
        type: Type.OBJECT,
        properties: {
          goal: { type: Type.STRING, description: 'Full compound multi-step objective to execute across the desktop.' },
        },
        required: ['goal'],
      },
    },
  ];
}

async function resolveToolCallToAction(
  name: string,
  args: Record<string, unknown>,
  userId: string,
  activeArticleId?: string
): Promise<{
  action?: AgentCommandAction;
  toolOutputSummary: string;
  citedArticles?: CommandExecutionResult['citedArticles'];
  citedPapers?: CommandExecutionResult['citedPapers'];
  webSources?: CommandExecutionResult['webSources'];
}> {
  const db = getDb();
  switch (name) {
    case 'navigateView': {
      const view = String(args.view || 'explore').toLowerCase();
      const valid = [
        'explore',
        'galaxy',
        'disciplines',
        'graph',
        'research',
        'learning',
        'labs',
        'compare',
        'internet',
        'study',
        'timeline',
        'workspace',
        'community',
        'admin',
        'ai',
      ];
      const safeView = valid.includes(view) ? view : 'explore';
      const discFilter = typeof args.disciplineFilter === 'string' ? args.disciplineFilter : undefined;
      return {
        action: { type: 'navigate', view: safeView, disciplineFilter: discFilter },
        toolOutputSummary: `Navigated interface to ${safeView}.`,
      };
    }
    case 'openConceptMonograph': {
      const topic = String(args.topic || '').trim();
      const found = findBestArticle(topic);
      if (found) {
        return {
          action: { type: 'open_article', articleId: found.id, title: found.title },
          toolOutputSummary: `Opened repository monograph "${found.title}" (${found.disciplineName}): ${found.shortDefinition}`,
          citedArticles: [
            {
              id: found.id,
              title: found.title,
              disciplineName: found.disciplineName,
              epistemicStatus: found.epistemicStatus,
            },
          ],
        };
      }
      const fallbackDisc = db.disciplines[0];
      return {
        action: {
          type: 'synthesize_topic',
          topic,
          disciplineId: fallbackDisc.id,
          disciplineName: fallbackDisc.name,
          subdisciplineName: fallbackDisc.subdisciplines[0]?.name || 'General Inquiry',
        },
        toolOutputSummary: `Synthesizing and opening live internet monograph for "${topic}".`,
      };
    }
    case 'compareTwoConcepts': {
      const topicA = String(args.conceptA || '').trim();
      const topicB = String(args.conceptB || '').trim();
      const [a, b] = await Promise.all([
        topicA ? resolveOrSynthesizeArticle(topicA) : Promise.resolve(db.articles[0]),
        topicB ? resolveOrSynthesizeArticle(topicB) : Promise.resolve(db.articles[1]),
      ]);
      return {
        action: {
          type: 'compare_concepts',
          conceptAId: a.id,
          conceptBId: b.id,
          titleA: a.title,
          titleB: b.title,
        },
        toolOutputSummary: `Opened Concept Comparator comparing "${a.title}" and "${b.title}".`,
        citedArticles: [
          { id: a.id, title: a.title, disciplineName: a.disciplineName, epistemicStatus: a.epistemicStatus },
          { id: b.id, title: b.title, disciplineName: b.disciplineName, epistemicStatus: b.epistemicStatus },
        ],
      };
    }
    case 'launchSimulationLab': {
      const rawTab = String(args.tab || 'calculus').toLowerCase();
      const tab: 'calculus' | 'quantum' | 'orbital' | 'chemistry' | 'biology' | 'python' =
        rawTab.includes('chem') || rawTab.includes('mol')
          ? 'chemistry'
          : rawTab.includes('bio') || rawTab.includes('dna') || rawTab.includes('hemo')
            ? 'biology'
            : rawTab.includes('py') || rawTab.includes('code') || rawTab.includes('wasm')
              ? 'python'
              : rawTab.includes('quant')
                ? 'quantum'
                : rawTab.includes('orb') || rawTab.includes('kepler')
                  ? 'orbital'
                  : 'calculus';
      const expression = typeof args.expression === 'string' && args.expression.trim() ? args.expression.trim() : undefined;
      return {
        action: { type: 'open_lab', tab, expression },
        toolOutputSummary: `Launched Computational Simulation Lab (${tab}${expression ? ` with f(x) = ${expression}` : ''}).`,
      };
    }
    case 'searchGlobalInternetAtlas': {
      const query = String(args.query || '').trim();
      const atlas = await queryInternetAtlas(query);
      const webSources: Array<{ title: string; url: string }> = [];
      if (atlas.encyclopedia) webSources.push({ title: `Wikipedia: ${atlas.encyclopedia.title}`, url: atlas.encyclopedia.url });
      if (atlas.wikidata) webSources.push({ title: `Wikidata: ${atlas.wikidata.id}`, url: atlas.wikidata.url });
      for (const r of atlas.githubRepos.slice(0, 2)) webSources.push({ title: `GitHub: ${r.fullName}`, url: r.url });
      return {
        action: { type: 'search_internet_atlas', query },
        toolOutputSummary:
          atlas.encyclopedia?.extract ||
          `Queried global open internet feeds for "${query}" (${atlas.papers.length} papers, ${atlas.githubRepos.length} repositories, ${atlas.nasaMedia.length} NASA visuals).`,
        citedPapers: atlas.papers.slice(0, 4).map((p) => ({
          id: p.id,
          title: p.title,
          doi: p.doi,
          sourceUrl: p.sourceUrl,
        })),
        webSources,
      };
    }
    case 'searchAcademicPapers': {
      const query = String(args.query || '').trim();
      const provider = typeof args.provider === 'string' ? args.provider : 'all';
      const papers = await queryAcademicLibrary(query, provider).catch(() => []);
      return {
        action: { type: 'search_research', query, provider },
        toolOutputSummary: `Opened Research Library for "${query}" and retrieved ${papers.length} live scholarly records.`,
        citedPapers: papers.slice(0, 4).map((p) => ({
          id: p.id,
          title: p.title,
          doi: p.doi,
          sourceUrl: p.sourceUrl,
        })),
      };
    }
    case 'traceGraphPath': {
      const n1 = findBestGraphNode(String(args.fromTopic || '')) || db.graphNodes[0];
      const n2 = findBestGraphNode(String(args.toTopic || '')) || db.graphNodes[1];
      return {
        action: {
          type: 'find_graph_path',
          fromId: n1.id,
          toId: n2.id,
          fromLabel: n1.label,
          toLabel: n2.label,
        },
        toolOutputSummary: `Opened Knowledge Graph tracing shortest path from "${n1.label}" to "${n2.label}".`,
      };
    }
    case 'changeInterfaceLanguage': {
      const lang = findLanguageMatch(String(args.languageQuery || 'en')) || getLanguageOption('en');
      return {
        action: {
          type: 'change_language',
          languageCode: lang.code,
          languageName: `${lang.nativeName} (${lang.name})`,
        },
        toolOutputSummary: `Switched repository and voice output language to ${lang.name} (${lang.nativeName}).`,
      };
    }
    case 'setThemeAppearance': {
      const theme = String(args.theme || '').toLowerCase().includes('light') ? 'light' : 'dark';
      return {
        action: { type: 'set_theme', theme },
        toolOutputSummary: `Switched visual theme to ${theme} mode.`,
      };
    }
    case 'saveWorkspaceNote': {
      const title = String(args.title || 'Voice Research Note').trim().slice(0, 120);
      const content = String(args.content || '').trim();
      if (content) {
        const ws = getWorkspace(userId);
        ws.notes.unshift({
          id: `note-${crypto.randomUUID().slice(0, 8)}`,
          title,
          content,
          updatedAt: new Date().toISOString().slice(0, 10),
        });
        saveDb();
      }
      return {
        action: { type: 'create_note', title, content },
        toolOutputSummary: `Saved note "${title}" into your Workspace.`,
      };
    }
    case 'controlAudioPlayback': {
      const act = String(args.action || '').includes('stop') ? 'stop_speaking' : 'read_article';
      return {
        action: { type: 'control_audio', action: act },
        toolOutputSummary: act === 'stop_speaking' ? 'Stopped active speech playback.' : 'Started audio reading of the active monograph.',
      };
    }
    case 'bookmarkActiveMonograph': {
      const targetId = (typeof args.articleId === 'string' && args.articleId.trim()) || activeArticleId;
      if (!targetId) {
        return { toolOutputSummary: 'Open a monograph first so I know which entry to bookmark.' };
      }
      const ws = getWorkspace(userId);
      if (!ws.bookmarks.includes(targetId)) {
        ws.bookmarks.push(targetId);
        saveDb();
      }
      return {
        action: { type: 'bookmark_article', articleId: targetId },
        toolOutputSummary: 'Bookmarked the active monograph in your Workspace.',
      };
    }
    case 'addStudyRoomFlashcard': {
      const roomId = typeof args.roomId === 'string' && args.roomId.trim() ? args.roomId.trim() : 'quantum-foundations';
      const front = String(args.front || '').trim();
      const back = String(args.back || '').trim();
      if (!front || !back) {
        return { toolOutputSummary: 'Both flashcard question (front) and answer (back) are required.' };
      }
      const card = applyStudyFlashcardUpsert(roomId, {
        front,
        back,
        conceptTag: typeof args.conceptTag === 'string' ? args.conceptTag : 'Voice Copilot',
        createdBy: 'Voice Copilot',
      });
      broadcastStudyRoomEvent(roomId, { type: 'flashcard:upsert', flashcard: card, actorId: 'voice-copilot' });
      return {
        action: { type: 'study_flashcard', roomId, flashcard: card },
        toolOutputSummary: `Added shared flashcard "${front}" to Study Room "${roomId}".`,
      };
    }
    default:
      return { toolOutputSummary: 'No matching UI tool.' };
  }
}

async function runDeterministicCommandRouter(
  commandText: string,
  language: SupportedLanguage,
  activeArticleId: string | undefined,
  userId: string,
  contextSnapshot?: WorkspaceContextSnapshot,
  history?: Array<{ role: 'user' | 'assistant'; text: string }>,
  personaMode?: 'command' | 'socratic' | 'oral_exam',
  oralQuestion?: string
): Promise<CommandExecutionResult> {
  const raw = commandText.trim();
  const lower = raw.toLowerCase();
  const db = getDb();

  const actions: AgentCommandAction[] = [];
  const citedArticles: CommandExecutionResult['citedArticles'] = [];
  const citedPapers: CommandExecutionResult['citedPapers'] = [];
  const webSources: CommandExecutionResult['webSources'] = [];

  const activeArt = activeArticleId
    ? db.articles.find((a) => a.id === activeArticleId)
    : contextSnapshot?.activeArticle
      ? db.articles.find((a) => a.id === contextSnapshot.activeArticle?.id)
      : undefined;

  const lastAssistantText =
    [...(history || [])].reverse().find((h) => h.role === 'assistant')?.text || '';

  // 0. Natural Conversational Voice Dialogue, Follow-Ups & Student Answer Handling
  if (/^(?:yes|yeah|yep|yup|sure|ok|okay|please|go\s+ahead|do\s+it|sounds\s+good|let'?s\s+do\s+it|open\s+it)[!.\s]*$/i.test(lower)) {
    if (/open\s+its\s+monograph|open\s+it|compare\s+it|quiz\s+you/i.test(lastAssistantText)) {
      const mentioned = db.articles.find((a) => lastAssistantText.toLowerCase().includes(a.title.toLowerCase()));
      if (mentioned && /open/i.test(lastAssistantText)) {
        actions.push({ type: 'open_article', articleId: mentioned.id, title: mentioned.title });
        citedArticles.push({
          id: mentioned.id,
          title: mentioned.title,
          disciplineName: mentioned.disciplineName,
          epistemicStatus: mentioned.epistemicStatus,
        });
        const msg = `Opening the monograph on ${mentioned.title} right now! ${mentioned.shortDefinition} Ask me any question about it whenever you're ready.`;
        return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
      }
      const topic = mentioned?.title || activeArt?.title || contextSnapshot?.activeLab?.presetName || 'Quantum Superposition';
      const msg = `Awesome! Here's a quick question on ${topic}: What core mechanism drives it, and what happens if we push its boundary conditions?`;
      return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
    }
    if (/simulation|3d\s+physics|biology\s+demo|lab/i.test(lastAssistantText)) {
      actions.push({ type: 'open_lab', tab: 'quantum' });
      const msg = 'Launching the interactive simulation lab for you now! Tell me which parameter you want to experiment with.';
      return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
    }
    const msg = "Great! Tell me any topic, question, or command you'd like to dive into, and I'm right with you.";
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }

  if (/^(?:no|nope|nah|not\s+really|something\s+else|another\s+topic|skip)[!.\s]*$/i.test(lower)) {
    const msg = "No problem at all! What would you rather talk about or explore instead?";
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }

  if (/^(?:thank\s*you|thanks|cheers|appreciate\s+it|got\s+it|awesome|great|nice|cool)[!.\s]*$/i.test(lower)) {
    const msg = "You're very welcome! I'm right here listening whenever you want to explore a concept, run a simulation, or just chat through an idea.";
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }

  if (
    personaMode === 'socratic' ||
    personaMode === 'oral_exam' ||
    /^(?:because|i\s+think|my\s+answer\s+is|i\s+believe|maybe\s+because|in\s+my\s+opinion|it\s+is\s+because)\b/i.test(lower)
  ) {
    const topicSeed = [activeArt?.title, contextSnapshot?.activeLab?.presetName, oralQuestion].filter(Boolean).join(' ').trim();
    const matched =
      activeArt ||
      (topicSeed ? searchRepository(topicSeed).articles[0] : undefined) ||
      searchRepository(raw).articles[0];
    const topicTitle = matched?.title || contextSnapshot?.activeLab?.presetName || 'this concept';
    if (matched) {
      citedArticles.push({
        id: matched.id,
        title: matched.title,
        disciplineName: matched.disciplineName,
        epistemicStatus: matched.epistemicStatus,
      });
    }
    const cleanPrinciple = matched?.fundamentalPrinciples?.find((p) => !/^related\s+domain\s+pillar/i.test(p));
    const principle =
      cleanPrinciple ||
      matched?.shortDefinition ||
      'connecting the underlying causal mechanism with its limiting boundary conditions';
    const wordCount = raw.split(/\s+/).length;
    const msg =
      personaMode === 'oral_exam'
        ? `Thanks for your explanation! ${
            wordCount >= 8
              ? `You articulated an active mechanism in ${topicTitle}. To sharpen your defense further, make sure you explicitly connect it to this core principle: ${principle}`
              : `That is a helpful start on ${topicTitle}, though a strong oral defense needs more mechanistic detail around this key principle: ${principle}`
          } How would your conclusion change in an extreme or limiting regime?`
        : wordCount < 5
          ? `Interesting intuition about "${raw}"! In ${topicTitle}, think about what drives the behavior underneath: ${principle} What do you think happens next when one of those variables changes?`
          : `Good reasoning—you're zeroing in on a key piece of ${topicTitle}! Keep in mind this central principle: ${principle} Based on that, what boundary condition or edge case would break that behavior?`;
    return {
      reply: msg,
      spokenSummary: msg,
      engine: 'Open-Internet Command Engine',
      actions,
      citedArticles,
      citedPapers,
      webSources,
    };
  }

  if (
    /\b(talk\s+to\s+me|let'?s\s+talk|speak\s+to\s+me|chat\s+with\s+me|can\s+you\s+hear\s+me|are\s+you\s+there|say\s+hello|introduce\s+yourself|who\s+are\s+you|how\s+are\s+you|what\s+can\s+you\s+do)\b/i.test(
      lower
    ) ||
    /^(?:hi|hello|hey|hiya|yo|greetings|good\s+(?:morning|afternoon|evening))[\s!.,?]*$/i.test(lower)
  ) {
    const contextHook = contextSnapshot?.activeLab
      ? `Right now I see you're in the ${contextSnapshot.activeLab.presetName} lab.`
      : activeArt
        ? `Right now you have "${activeArt.title}" open.`
        : 'Your multi-window desktop workspace is ready.';

    const msg = /how\s+are\s+you/i.test(lower)
      ? `I'm doing great and ready to talk! ${contextHook} What's on your mind today—would you like to brainstorm a topic, run a 3D physics or biology demo, or practice an oral quiz together?`
      : /who\s+are\s+you|what\s+can\s+you\s+do|introduce/i.test(lower)
        ? `I'm your Command OS Voice Agent. I can talk through any idea with you, control your desktop windows and 3D science labs, run live Python calculations, search scholarly papers, or quiz you Socratic-style. ${contextHook} What would you like to try first?`
        : `Hi there! I hear you loud and clear, and I'm ready to talk. ${contextHook} Ask me anything, tell me a topic you're curious about, or say "surprise me" and we'll dive right in!`;

    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }

  if (
    /\b(tell\s+me\s+something\s+interesting|surprise\s+me|fun\s+fact|what\s+should\s+we\s+talk\s+about|pick\s+a\s+topic|fascinating\s+idea|interesting\s+idea|explore\s+right\s+now|teach\s+me\s+something)\b/i.test(
      lower
    )
  ) {
    const pool = db.articles.length > 0 ? db.articles : [];
    const pick =
      activeArt && Math.random() < 0.35
        ? activeArt
        : pool[Math.floor(Date.now() / 1000) % Math.max(1, pool.length)];
    if (pick) {
      citedArticles.push({
        id: pick.id,
        title: pick.title,
        disciplineName: pick.disciplineName,
        epistemicStatus: pick.epistemicStatus,
      });
      const msg = `Here is a fascinating direction we can explore right now: ${pick.title} in ${pick.disciplineName}. ${pick.shortDefinition} Would you like me to open its monograph, compare it with another concept, or quiz you on how it works?`;
      return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
    }
  }

  if (/\b(what(?:'s|\s+is)\s+on\s+my\s+screen|what\s+am\s+i\s+looking\s+at|where\s+am\s+i|what(?:'s|\s+is)\s+open)\b/i.test(lower)) {
    const parts: string[] = [];
    if (activeArt) parts.push(`you have the monograph "${activeArt.title}" open`);
    if (contextSnapshot?.activeLab) parts.push(`you're viewing the ${contextSnapshot.activeLab.presetName} simulation lab`);
    if (contextSnapshot?.activeStudyRoom) parts.push(`you're inside study room ${contextSnapshot.activeStudyRoom.id}`);
    const summary =
      parts.length > 0
        ? `Looking at your desktop right now, ${parts.join(' and ')}. Want me to explain any part of it or run an experiment together?`
        : 'Right now you are in the Command OS workspace. You can ask me to open any science topic, launch a 3D lab, run Python, or just brainstorm out loud with you.';
    return { reply: summary, spokenSummary: summary, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }

  if (/^(?:tell\s+me\s+more|elaborate|go\s+on|continue|keep\s+talking|what\s+else)[!.\s?]*$/i.test(lower)) {
    if (activeArt) {
      citedArticles.push({
        id: activeArt.id,
        title: activeArt.title,
        disciplineName: activeArt.disciplineName,
        epistemicStatus: activeArt.epistemicStatus,
      });
      const detail = stripMarkdownForSpeech(activeArt.detailedExplanation || activeArt.shortDefinition).slice(0, 260);
      const msg = `Continuing on ${activeArt.title}: ${detail}. Should we dive deeper into its open problems or switch to a live simulation?`;
      return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
    }
    const msg = "I'd love to keep talking! Pick any subject—from black holes and neural networks to molecular biology or history—or tell me what problem you're thinking through today.";
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }

  if (/\b(quiz\s+me|test\s+me|ask\s+me\s+a\s+question)\b/i.test(lower)) {
    const topic = activeArt?.title || contextSnapshot?.activeLab?.presetName || 'Quantum Superposition';
    const msg = `Let's do a quick spoken Socratic check on ${topic}: In your own words, what physical mechanism or core assumption makes ${topic} behave the way it does, and when does that assumption break down?`;
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }

  // 1. Theme control
  if (/\b(light\s*mode|light\s*theme|day\s*mode|bright\s*mode)\b/i.test(lower)) {
    actions.push({ type: 'set_theme', theme: 'light' });
    const msg = 'Switched interface appearance to light archival paper mode.';
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }
  if (/\b(dark\s*mode|dark\s*theme|night\s*mode|observatory\s*mode)\b/i.test(lower)) {
    actions.push({ type: 'set_theme', theme: 'dark' });
    const msg = 'Switched interface appearance to dark observatory mode.';
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }

  // 2. Stop / Read aloud
  if (/\b(stop\s*(speaking|talking|reading|audio|voice)|mute|be\s*quiet|silence)\b/i.test(lower)) {
    actions.push({ type: 'control_audio', action: 'stop_speaking' });
    const msg = 'Voice narration stopped.';
    return { reply: msg, spokenSummary: '', engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }
  if (/\b(read\s*(this|article|monograph|page)?\s*aloud|narrate\s*(this|article))\b/i.test(lower)) {
    actions.push({ type: 'control_audio', action: 'read_article' });
    const msg = 'Starting spoken narration of the active monograph.';
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }

  // 3. Language switching
  if (/^(?:switch|change|set|translate|speak)\b/i.test(lower) || /\b(?:language|translate)\b/i.test(lower)) {
    const langCandidate = raw.replace(/^(?:please\s+)?(?:switch|change|set|translate|speak)\b/i, '').trim();
    const matchedLang = findLanguageMatch(langCandidate);
    if (matchedLang) {
      actions.push({
        type: 'change_language',
        languageCode: matchedLang.code,
        languageName: `${matchedLang.nativeName} (${matchedLang.name})`,
      });
      const msg = `Language switched to ${matchedLang.name} (${matchedLang.nativeName}).`;
      return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
    }
  }

  // 4. Bookmark
  if (/\b(bookmark\s*(this|article|monograph|entry)?|save\s*bookmark)\b/i.test(lower)) {
    if (activeArticleId) {
      const ws = getWorkspace(userId);
      if (!ws.bookmarks.includes(activeArticleId)) {
        ws.bookmarks.push(activeArticleId);
        saveDb();
      }
      actions.push({ type: 'bookmark_article', articleId: activeArticleId });
      const msg = 'Bookmarked the active monograph in your Workspace.';
      return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
    }
    const msg = 'Open a monograph first, then ask me to bookmark it to your Workspace.';
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }

  // 5. Save Workspace Note or Study Room Flashcard
  const cardMatch = raw.match(/^(?:add|create)\s+(?:a\s+)?flashcard\s+(?:on|for|about)?\s*(.+?)\s*(?::|-|with\s+answer)\s*(.+)$/i);
  if (cardMatch) {
    const resolved = await resolveToolCallToAction(
      'addStudyRoomFlashcard',
      { front: cardMatch[1].trim(), back: cardMatch[2].trim(), conceptTag: 'Collaborative Study' },
      userId
    );
    if (resolved.action) actions.push(resolved.action);
    actions.push({ type: 'navigate', view: 'study' });
    return {
      reply: resolved.toolOutputSummary,
      spokenSummary: resolved.toolOutputSummary,
      engine: 'Open-Internet Command Engine',
      actions,
      citedArticles,
      citedPapers,
      webSources,
    };
  }

  const noteMatch = raw.match(/^(?:save\s+a?\s*note(?:\s+about|\s+that|:)?|take\s+a?\s*note(?:\s+about|\s+that|:)?|add\s+(?:a\s+)?study\s+note\s+(.+?))\s+(.+)$/i);
  if (noteMatch) {
    const content = (noteMatch[2] || noteMatch[1]).trim();
    const title = content.split(/[.!?]/)[0].slice(0, 64) || 'Voice Research Note';
    const resolved = await resolveToolCallToAction('saveWorkspaceNote', { title, content }, userId);
    if (resolved.action) actions.push(resolved.action);
    const sNote = applyStudyNoteUpsert('quantum-foundations', {
      title,
      content,
      linkedArticleId: activeArticleId,
      authorName: 'Voice Copilot',
    });
    broadcastStudyRoomEvent('quantum-foundations', { type: 'note:upsert', note: sNote, actorId: 'voice-copilot' });
    actions.push({ type: 'study_note', roomId: 'quantum-foundations', note: sNote });
    return {
      reply: `Saved note **"${title}"** in your Workspace and synced to the active Study Room.\n\n> ${content}`,
      spokenSummary: `Saved your research note titled ${title}.`,
      engine: 'Open-Internet Command Engine',
      actions,
      citedArticles,
      citedPapers,
      webSources,
    };
  }

  // 6. Plot / Simulate in Computational Lab
  const plotMatch = raw.match(/^(?:plot|graph|chart|visualize\s+function|calculate\s+integral\s+of)\s+(.+)$/i);
  if (plotMatch) {
    const formula = plotMatch[1].trim().replace(/^f\(x\)\s*=\s*/i, '').replace(/\btimes\b/gi, '*');
    actions.push({ type: 'open_lab', tab: 'calculus', expression: formula });
    const msg = `Opened the Computational Simulation Lab plotting f(x) = ${formula}, along with its numerical derivative and definite integral.`;
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }
  if (/\b(python|pyodide|wasm|sandbox|code\s*lab)\b/i.test(lower) && /\b(open|launch|show|run|go\s+to)\b/i.test(lower)) {
    actions.push({ type: 'open_lab', tab: 'python' });
    const msg = 'Launched the interactive Python & Math WebAssembly Sandbox in Labs.';
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }
  if (/\b(chemistry|benzene|molecule|vsepr|molecular)\b/i.test(lower) && /\b(open|launch|show|simulate|run|go\s+to)\b/i.test(lower)) {
    actions.push({ type: 'open_lab', tab: 'chemistry' });
    const msg = 'Launched the 3D Molecular & Chemistry Simulation Stage.';
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }
  if (/\b(biology|dna|helix|hemoglobin|bohr)\b/i.test(lower) && /\b(open|launch|show|simulate|run|go\s+to)\b/i.test(lower)) {
    actions.push({ type: 'open_lab', tab: 'biology' });
    const msg = 'Launched the 3D Biology Simulation Stage (DNA Helix & Hemoglobin Bohr Shift).';
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }
  if (/\b(quantum\s*well|wavefunction|schrodinger|particle\s+in\s+a?\s*box)\b/i.test(lower) && /\b(open|launch|show|simulate|run|go\s+to)\b/i.test(lower)) {
    actions.push({ type: 'open_lab', tab: 'quantum' });
    const msg = 'Launched the interactive 1D Quantum Infinite Square Well simulator.';
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }
  if (/\b(orbit|orbital|kepler|planetary\s+motion)\b/i.test(lower) && /\b(open|launch|show|simulate|run|go\s+to)\b/i.test(lower)) {
    actions.push({ type: 'open_lab', tab: 'orbital' });
    const msg = 'Launched the animated Two-Body Keplerian Orbital Mechanics simulator.';
    return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
  }

  // 7. Compare Two Concepts
  const compareMatch = raw.match(/^(?:compare|contrast|difference\s+between)\s+(.+?)\s+(?:and|vs\.?|versus|with)\s+(.+)$/i);
  if (compareMatch) {
    const resolved = await resolveToolCallToAction(
      'compareTwoConcepts',
      { conceptA: compareMatch[1].trim(), conceptB: compareMatch[2].trim() },
      userId
    );
    if (resolved.action) actions.push(resolved.action);
    if (resolved.citedArticles) citedArticles.push(...resolved.citedArticles);
    return {
      reply: resolved.toolOutputSummary,
      spokenSummary: resolved.toolOutputSummary,
      engine: 'Open-Internet Command Engine',
      actions,
      citedArticles,
      citedPapers,
      webSources,
    };
  }

  // 8. Knowledge Graph Path
  const pathMatch = raw.match(/(?:path|bridge|connection|connect|route)\s+(?:from|between)\s+(.+?)\s+(?:to|and)\s+(.+)$/i);
  if (pathMatch) {
    const resolved = await resolveToolCallToAction(
      'traceGraphPath',
      { fromTopic: pathMatch[1].trim(), toTopic: pathMatch[2].trim() },
      userId
    );
    if (resolved.action) actions.push(resolved.action);
    return {
      reply: resolved.toolOutputSummary,
      spokenSummary: resolved.toolOutputSummary,
      engine: 'Open-Internet Command Engine',
      actions,
      citedArticles,
      citedPapers,
      webSources,
    };
  }

  // 9. Explicit Internet Atlas / Open Web Query
  const internetMatch = raw.match(
    /^(?:search\s+(?:the\s+)?(?:internet|web|atlas)|internet\s+atlas|global\s+atlas|nasa\s+images?\s+(?:of|for)|github\s+repos?\s+(?:for|on)|weather\s+in|climate\s+in|look\s+up\s+online)\s+(.+)$/i
  );
  if (internetMatch) {
    const q = internetMatch[1].trim();
    const resolved = await resolveToolCallToAction('searchGlobalInternetAtlas', { query: q }, userId);
    if (resolved.action) actions.push(resolved.action);
    if (resolved.citedPapers) citedPapers.push(...resolved.citedPapers);
    if (resolved.webSources) webSources.push(...resolved.webSources);
    const spoken = stripMarkdownForSpeech(resolved.toolOutputSummary).slice(0, 320);
    return {
      reply: resolved.toolOutputSummary,
      spokenSummary: spoken,
      engine: 'Open-Internet Command Engine',
      actions,
      citedArticles,
      citedPapers,
      webSources,
    };
  }

  // 10. Explicit Academic Research Search
  const researchMatch = raw.match(
    /^(?:search\s+(?:research|papers?|literature|arxiv|openalex|pubmed|crossref|doaj|internet\s+archive)|find\s+papers?\s+(?:on|about))\s+(?:on|about|for\s+)?(.+)$/i
  );
  if (researchMatch) {
    const q = researchMatch[1].trim();
    const provider = lower.includes('arxiv')
      ? 'arXiv'
      : lower.includes('pubmed')
        ? 'PubMed'
        : lower.includes('openalex')
          ? 'OpenAlex'
          : 'all';
    const resolved = await resolveToolCallToAction('searchAcademicPapers', { query: q, provider }, userId);
    if (resolved.action) actions.push(resolved.action);
    if (resolved.citedPapers) citedPapers.push(...resolved.citedPapers);
    return {
      reply: resolved.toolOutputSummary,
      spokenSummary: resolved.toolOutputSummary,
      engine: 'Open-Internet Command Engine',
      actions,
      citedArticles,
      citedPapers,
      webSources,
    };
  }

  // 11. View Navigation Commands
  const navRules: Array<{ regex: RegExp; view: string; label: string }> = [
    { regex: /\b(3d\s*galaxy|knowledge\s*galaxy|open\s*galaxy|galaxy)\b/i, view: 'galaxy', label: '3D Knowledge Galaxy' },
    { regex: /\b(paper\s*composer|latex|bibtex|research\s*paper)\b/i, view: 'study:composer', label: 'LaTeX & BibTeX Paper Composer' },
    { regex: /\b(study\s*room|collaborative\s*study|flashcard\s*deck|study\s*notes)\b/i, view: 'study', label: 'Collaborative Study Rooms' },
    { regex: /\b(internet\s*atlas|global\s*pulse|world\s*pulse)\b/i, view: 'internet', label: 'Global Internet Atlas' },
    { regex: /\b(simulation\s*lab|computational\s*lab|math\s*lab|open\s*labs?)\b/i, view: 'labs', label: 'Computational Lab' },
    { regex: /\b(concept\s*comparator|open\s*compare)\b/i, view: 'compare', label: 'Concept Comparator' },
    { regex: /\b(knowledge\s*graph|open\s*graph|concept\s*map)\b/i, view: 'graph', label: 'Knowledge Graph' },
    { regex: /\b(research\s*library|academic\s*papers|open\s*research)\b/i, view: 'research', label: 'Research Library' },
    { regex: /\b(learning\s*center|quizzes|flashcards|roadmap)\b/i, view: 'learning', label: 'Learning Center' },
    { regex: /\b(timeline|history\s*of\s*science|historical\s*chronicle)\b/i, view: 'timeline', label: 'Chronological Timeline' },
    { regex: /\b(workspace|my\s*notes|bookmarks|collections)\b/i, view: 'workspace', label: 'Personal Workspace' },
    { regex: /\b(disciplines|taxonomy|all\s*subjects|domains)\b/i, view: 'disciplines', label: 'Taxonomy & Disciplines' },
    { regex: /\b(community|contributions|editorial)\b/i, view: 'community', label: 'Community Editorial' },
    { regex: /\b(admin|governance|editorial\s*console)\b/i, view: 'admin', label: 'Admin & Governance Console' },
    { regex: /\b(ai\s*assistant|ask\s*ai|knowledge\s*assistant|synthesis\s*studio)\b/i, view: 'ai', label: 'AI Synthesis Studio' },
    { regex: /\b(home|discovery|explore\s*page)\b/i, view: 'explore', label: 'Discovery Home' },
  ];

  if (/^(?:open|go\s+to|show|navigate\s+to|launch|switch\s+to)\b/i.test(lower)) {
    for (const rule of navRules) {
      if (rule.regex.test(lower)) {
        actions.push({ type: 'navigate', view: rule.view });
        const msg = `Navigated to ${rule.label}.`;
        return { reply: msg, spokenSummary: msg, engine: 'Open-Internet Command Engine', actions, citedArticles, citedPapers, webSources };
      }
    }

    // Try opening a specific monograph or synthesizing a topic
    const topicExtract = raw.replace(/^(?:open|go\s+to|show|navigate\s+to|launch|read)\s+(?:article\s+(?:on|about)|monograph\s+(?:on|about)|the\s+)?/i, '').trim();
    if (topicExtract.length > 1) {
      const resolved = await resolveToolCallToAction('openConceptMonograph', { topic: topicExtract }, userId, activeArticleId);
      if (resolved.action) actions.push(resolved.action);
      if (resolved.citedArticles) citedArticles.push(...resolved.citedArticles);
      return {
        reply: resolved.toolOutputSummary,
        spokenSummary: stripMarkdownForSpeech(resolved.toolOutputSummary).slice(0, 320),
        engine: 'Open-Internet Command Engine',
        actions,
        citedArticles,
        citedPapers,
        webSources,
      };
    }
  }

  // 12. General Question -> Conversational Open-Internet + Repository Synthesis
  const cleanQuery = raw
    .replace(
      /^(?:can\s+you\s+|could\s+you\s+|please\s+)?(?:tell\s+me\s+about|explain\s+to\s+me|explain|i\s+want\s+to\s+(?:learn|know|talk)\s+about|let'?s\s+talk\s+about|talk\s+to\s+me\s+about|what\s+do\s+you\s+know\s+about|what\s+is|what\s+are|who\s+is)\s+/i,
      ''
    )
    .replace(/[?.!]+$/, '')
    .trim() || raw;

  const openAnswer = await answerWithOpenInternet({ question: cleanQuery, language, mode: 'standard' });
  const localTop = searchRepository(cleanQuery).articles[0];

  const cleanSpokenParagraph = stripMarkdownForSpeech(
    openAnswer.answer
      .replace(/###\s*Repository Verified Knowledge/gi, '')
      .replace(/###\s*Open Encyclopedia Synthesis:[^\n]*/gi, '')
      .replace(/###\s*Live Academic Literature[\s\S]*/gi, '')
      .replace(/\*Synthesized from live open internet archives[\s\S]*/gi, '')
  )
    .replace(/\s+/g, ' ')
    .trim();

  const conversationalLead = localTop?.shortDefinition
    ? `${localTop.title}: ${localTop.shortDefinition}`
    : cleanSpokenParagraph;

  const spokenSummary =
    conversationalLead.length > 20 && !/^no direct encyclopedia/i.test(conversationalLead)
      ? `${conversationalLead.slice(0, 320).trim()} Want me to go deeper or open an interactive view on it?`
      : `I heard you say "${raw}". Let's talk about it—would you like me to explain a specific angle, search recent papers, or quiz you on it?`;

  const conversationalReply =
    !conversationalLead || /^no direct encyclopedia/i.test(conversationalLead)
      ? spokenSummary
      : openAnswer.answer;

  return {
    reply: conversationalReply,
    spokenSummary,
    engine: 'Open-Internet Command Engine',
    actions,
    citedArticles: openAnswer.citedArticles,
    citedPapers: openAnswer.citedPapers,
    webSources: openAnswer.webSources.slice(0, 8),
  };
}

export async function executeVoiceOrTextCommand(params: {
  command: string;
  language?: SupportedLanguage;
  activeArticleId?: string;
  userId?: string;
  contextSnapshot?: WorkspaceContextSnapshot;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  personaMode?: 'command' | 'socratic' | 'oral_exam';
  oralQuestion?: string;
}): Promise<CommandExecutionResult> {
  const command = params.command.trim();
  const language = params.language || 'en';
  const userId = params.userId || 'default';

  const ai = getStandardAi();
  if (ai) {
    try {
      const langOpt = getLanguageOption(language);
      const db = getDb();
      const activeArt = params.activeArticleId ? db.articles.find((a) => a.id === params.activeArticleId) : undefined;
      const decls = buildToolDeclarations(false);
      const ctxInfo = formatWorkspaceContextPrompt(params.contextSnapshot);

      const historyContents = (params.history || [])
        .slice(-8)
        .filter((h) => h.text && h.text.trim())
        .map((h) => ({
          role: h.role === 'assistant' ? ('model' as const) : ('user' as const),
          parts: [{ text: h.text.slice(0, 600) }],
        }));
      historyContents.push({ role: 'user' as const, parts: [{ text: command }] });

      const personaInstruction =
        params.personaMode === 'socratic'
          ? 'You are acting in Socratic Tutor mode: acknowledge the student answer warmly, gently refine or probe one key concept without giving away the whole solution upfront, and end with 1 crisp follow-up question.'
          : params.personaMode === 'oral_exam'
            ? `You are acting in Oral Examiner mode${params.oralQuestion ? ` for question "${params.oralQuestion}"` : ''}: evaluate the student's spoken answer concisely (2–4 spoken sentences), highlight what was accurate vs missing, and ask 1 follow-up probe.`
            : 'Only call UI/search tools when the user asks to navigate, open a topic, compare concepts, launch a simulation lab, search the internet/papers, trace a graph bridge, switch languages, change theme, bookmark, read aloud, or save a note/flashcard. For greetings, casual chat, brainstorming, or follow-up questions, just talk naturally and keep the conversation flowing!';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: historyContents,
        config: {
          systemInstruction: `You are the live conversational voice companion and Command OS agent for Universal Knowledge. Speak naturally, warmly, and clearly in ${langOpt.name} (${langOpt.nativeName})—like a sharp, friendly human collaborator talking out loud. Keep replies concise (2 to 4 crisp spoken sentences) with NO markdown headings or bullet walls unless reading technical citations. ${personaInstruction}${
            activeArt ? ` Currently open monograph: "${activeArt.title}" (${activeArt.disciplineName}).` : ''
          }${ctxInfo.text ? `\n\nACTIVE WORKSPACE CONTEXT:\n${ctxInfo.text}` : ''}`,
          tools: [{ functionDeclarations: decls }],
        },
      });

      const functionCalls = response.functionCalls || [];
      if (functionCalls.length > 0) {
        const actions: AgentCommandAction[] = [];
        const citedArticles: CommandExecutionResult['citedArticles'] = [];
        const citedPapers: CommandExecutionResult['citedPapers'] = [];
        const webSources: CommandExecutionResult['webSources'] = [];
        const toolNotes: string[] = [];

        for (const fc of functionCalls) {
          const resolved = await resolveToolCallToAction(
            fc.name || '',
            (fc.args || {}) as Record<string, unknown>,
            userId,
            params.activeArticleId
          );
          if (resolved.action) actions.push(resolved.action);
          if (resolved.citedArticles) citedArticles.push(...resolved.citedArticles);
          if (resolved.citedPapers) citedPapers.push(...resolved.citedPapers);
          if (resolved.webSources) webSources.push(...resolved.webSources);
          toolNotes.push(resolved.toolOutputSummary);
        }

        const replyText = (response.text || toolNotes.join(' ')).trim();
        return {
          reply: replyText,
          spokenSummary: stripMarkdownForSpeech(replyText).slice(0, 420),
          engine: 'Gemini 4 Command Agent',
          actions,
          citedArticles,
          citedPapers,
          webSources,
        };
      }

      const directReply = response.text?.trim();
      if (directReply) {
        return {
          reply: directReply,
          spokenSummary: stripMarkdownForSpeech(directReply).slice(0, 420),
          engine: 'Gemini 4 Command Agent',
          actions: [],
          citedArticles: [],
          citedPapers: [],
          webSources: [],
        };
      }
    } catch {
      // Fallback cleanly to deterministic Open-Internet Command Engine if key quota/auth fails
    }
  }

  return runDeterministicCommandRouter(
    command,
    language,
    params.activeArticleId,
    userId,
    params.contextSnapshot,
    params.history,
    params.personaMode,
    params.oralQuestion
  );
}

let liveVoiceWss: WebSocketServer | null = null;

function buildLiveSystemInstruction(mode: string, contextText?: string): string {
  const baseCtx = contextText ? `\n\nActive Workstation Context:\n${contextText}` : '';
  if (mode === 'socratic') {
    return `You are a Socratic Scientific Tutor for Universal Knowledge. Never blurt out full answers upfront: guide the scholar step-by-step using targeted diagnostic questions, probing assumptions and boundary conditions. Keep turns concise and conversational.${baseCtx}`;
  }
  if (mode === 'oral_exam') {
    return `You are a rigorous Oral Examiner for Universal Knowledge. Ask one focused, university-level conceptual or mechanistic question about the active topic at a time. Wait for the candidate's spoken explanation, then call evaluateOralExamTurn with the topic, question, and their answer summary to score it with the calibrated rubric before asking a follow-up.${baseCtx}`;
  }
  return `You are the Live Voice Research Copilot for Universal Knowledge. Answer concisely and naturally for spoken conversation, and proactively call your UI tools whenever the user commands navigation, simulations, comparisons, live internet searches, graph path tracing, language switching, theme changes, or workspace notes.${baseCtx}`;
}

export function createLiveVoiceWss(): WebSocketServer {
  if (liveVoiceWss) return liveVoiceWss;
  liveVoiceWss = new WebSocketServer({ noServer: true });

  liveVoiceWss.on('connection', async (clientWs: WebSocket, req) => {
    const reqUrl = new URL(req.url || '/ws/live-voice', 'http://localhost');
    const voiceName = reqUrl.searchParams.get('voice') || 'Zephyr';
    const initialMode = reqUrl.searchParams.get('mode') || 'command';

    if (!liveAi) {
      clientWs.send(
        JSON.stringify({
          type: 'engine_unavailable',
          reason:
            'GEMINI_API_KEY is not configured for server-side Gemini Live PCM audio. Browser Speech + Open-Internet Command Engine remains fully active at zero API cost.',
        })
      );
      clientWs.close();
      return;
    }

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    try {
      session = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
          },
          tools: [{ functionDeclarations: buildToolDeclarations(true) }],
          systemInstruction: buildLiveSystemInstruction(initialMode),
        },
        callbacks: {
          onmessage: async (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;

            const sc = message.serverContent;
            if (sc?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ type: 'input_transcript', text: sc.inputTranscription.text }));
            }
            if (sc?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({ type: 'output_transcript', text: sc.outputTranscription.text }));
            }
            for (const part of sc?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ type: 'audio', data: part.inlineData.data }));
              }
            }
            if (sc?.interrupted) {
              clientWs.send(JSON.stringify({ type: 'interrupted' }));
            }
            if (sc?.interactionStatus) {
              clientWs.send(JSON.stringify({ type: 'status', interactionStatus: sc.interactionStatus }));
            }

            const calls = message.toolCall?.functionCalls ?? [];
            if (calls.length > 0 && session) {
              const responses = [];
              const dispatchedActions: AgentCommandAction[] = [];
              for (const call of calls) {
                if (call.name === 'evaluateOralExamTurn') {
                  try {
                    const args = (call.args || {}) as { topic?: string; question?: string; studentAnswer?: string };
                    const graded = await gradeOralExamWithDecisions({
                      topic: String(args.topic || 'Active Monograph'),
                      question: String(args.question || 'Oral Defense'),
                      studentAnswer: String(args.studentAnswer || ''),
                    });
                    clientWs.send(
                      JSON.stringify({
                        type: 'oral_grade',
                        session: graded.session,
                        sm2Quality: graded.sm2Quality,
                      })
                    );
                    responses.push({
                      id: call.id,
                      name: call.name,
                      response: {
                        result: `Graded: overall ${(graded.session.overallScore * 100).toFixed(0)}%, mastered=${graded.session.mastered}, pattern=${graded.session.misconceptionCategory}.`,
                      },
                    });
                  } catch (err) {
                    responses.push({
                      id: call.id,
                      name: call.name,
                      response: {
                        error: err instanceof Error ? err.message : 'Unable to grade oral response.',
                      },
                    });
                  }
                  continue;
                }

                if (call.name === 'triggerAutonomousWorkflow') {
                  const goal = String((call.args as { goal?: string })?.goal || '').trim();
                  if (goal) {
                    clientWs.send(JSON.stringify({ type: 'autonomous_goal', goal }));
                  }
                  responses.push({
                    id: call.id,
                    name: call.name,
                    response: { result: `Queued autonomous OS workflow: "${goal}"` },
                  });
                  continue;
                }

                const resolved = await resolveToolCallToAction(
                  call.name || '',
                  (call.args || {}) as Record<string, unknown>,
                  'default'
                );
                if (resolved.action) dispatchedActions.push(resolved.action);
                responses.push({
                  id: call.id,
                  name: call.name,
                  response: { result: resolved.toolOutputSummary },
                });
              }
              if (dispatchedActions.length > 0) {
                clientWs.send(JSON.stringify({ type: 'command', actions: dispatchedActions }));
              }
              session.sendToolResponse({ functionResponses: responses });
            }
          },
          onerror: (err: unknown) => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  type: 'error',
                  message: err instanceof Error ? err.message : 'Gemini Live stream error.',
                })
              );
            }
          },
        },
      });

      clientWs.send(JSON.stringify({ type: 'ready', voiceName, mode: initialMode }));

      clientWs.on('message', (raw) => {
        if (!session) return;
        try {
          const payload = JSON.parse(raw.toString()) as {
            type?: string;
            data?: string;
            text?: string;
            mode?: string;
            contextSummary?: string;
          };
          if (payload.type === 'audio' && payload.data) {
            session.sendRealtimeInput({
              audio: { data: payload.data, mimeType: 'audio/pcm;rate=16000' },
            });
          } else if (payload.type === 'video' && payload.data) {
            session.sendRealtimeInput({
              video: { data: payload.data, mimeType: 'image/jpeg' },
            });
          } else if (payload.type === 'text' && payload.text) {
            session.sendRealtimeInput({ text: payload.text });
          } else if (payload.type === 'barge_in') {
            clientWs.send(JSON.stringify({ type: 'interrupted' }));
          } else if (payload.type === 'context_update') {
            const nextInst = buildLiveSystemInstruction(payload.mode || 'command', payload.contextSummary);
            session.sendContextUpdate({ systemInstruction: nextInst });
          }
        } catch {
          // ignore malformed frames
        }
      });

      clientWs.on('close', () => {
        try {
          session?.close();
        } catch {
          // ignore
        }
      });
    } catch (err) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: 'engine_unavailable',
            reason: err instanceof Error ? err.message : 'Unable to initialize Gemini Live session.',
          })
        );
      }
      clientWs.close();
    }
  });

  return liveVoiceWss;
}

export function handleLiveVoiceUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
  const wss = createLiveVoiceWss();
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
}

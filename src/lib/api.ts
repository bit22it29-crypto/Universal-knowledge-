import {
  AgentMacroStepTemplate,
  AgentTaskRun,
  AuditLogEntry,
  ClientRpcCommand,
  ClientRpcReceipt,
  ContributionItem,
  DesktopTelemetrySnapshot,
  Discipline,
  DiscussionComment,
  GraphEdge,
  GraphNode,
  KnowledgeArticle,
  LearningPath,
  QuizQuestion,
  ReadingMode,
  ResearchPaper,
  StudyFlashcard,
  StudyNote,
  StudyParticipant,
  StudyRoomState,
  SupportedLanguage,
  SynthesisBrief,
  TimelineEvent,
  UserSession,
  WorkspaceCollection,
  WorkspaceContextSnapshot,
  WorkspaceDocument,
  WorkspaceNote,
  OralExamSession,
} from '../../shared/types.ts';

const AUTH_STORAGE_KEY = 'uk_auth_token';

function readStoredToken(): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(AUTH_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

let memoryAuthToken: string | null = readStoredToken();

export function setAuthToken(token: string | null) {
  memoryAuthToken = token;
  try {
    if (typeof window !== 'undefined') {
      if (token) window.localStorage.setItem(AUTH_STORAGE_KEY, token);
      else window.localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export class ApiError extends Error {
  data?: Record<string, unknown>;
  constructor(message: string, data?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.data = data;
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (memoryAuthToken) {
    headers['Authorization'] = `Bearer ${memoryAuthToken}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : `Request failed (${res.status})`,
      data
    );
  }
  return data as T;
}

export interface BootstrapPayload {
  disciplines: Discipline[];
  articles: Array<{
    id: string;
    slug: string;
    title: string;
    disciplineId: string;
    disciplineName: string;
    subdisciplineName: string;
    epistemicStatus: KnowledgeArticle['epistemicStatus'];
    sourceClassification: KnowledgeArticle['sourceClassification'];
    shortDefinition: string;
    qualityScore: number;
    updatedAt: string;
    coverImage?: string;
  }>;
  conceptOfTheDay: KnowledgeArticle;
  discoveryOfTheDay: TimelineEvent;
  featuredPapers: ResearchPaper[];
  stats: {
    divisionsCount: number;
    subdisciplinesCount: number;
    topicsCount: number;
    articlesCount: number;
    graphConnectionsCount: number;
  };
  adminClaimed: boolean;
}

export interface SearchPayload {
  articles: KnowledgeArticle[];
  papers: ResearchPaper[];
  timeline: TimelineEvent[];
  topics: { disciplineId: string; disciplineName: string; subdisciplineName: string; topic: string }[];
}

export interface WorkspacePayload {
  bookmarks: string[];
  notes: WorkspaceNote[];
  collections: WorkspaceCollection[];
  documents: WorkspaceDocument[];
  completedLessons: string[];
  quizScores: Record<string, { score: number; total: number; completedAt: string }>;
  streakDays: number;
}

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

export interface CommandResult {
  reply: string;
  spokenSummary: string;
  engine: 'Gemini 4 Command Agent' | 'Open-Internet Command Engine';
  actions: AgentCommandAction[];
  citedArticles: Array<{ id: string; title: string; disciplineName: string; epistemicStatus: string }>;
  citedPapers: Array<{ id: string; title: string; doi?: string; sourceUrl: string }>;
  webSources: Array<{ title: string; url: string }>;
}

export interface InternetPulseData {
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

export interface InternetAtlasData {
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
  commonsMedia: Array<{ title: string; imageUrl: string; pageUrl: string }>;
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

export const api = {
  bootstrap: () => request<BootstrapPayload>('/api/bootstrap'),
  search: (q: string, discipline = 'all') =>
    request<SearchPayload>(`/api/search?q=${encodeURIComponent(q)}&discipline=${encodeURIComponent(discipline)}`),
  getArticle: (id: string) =>
    request<{ article: KnowledgeArticle; discussions: DiscussionComment[] }>(`/api/articles/${encodeURIComponent(id)}`),
  enrichArticle: (id: string) =>
    request<{ article: KnowledgeArticle; discussions: DiscussionComment[] }>(
      `/api/articles/${encodeURIComponent(id)}/enrich`,
      { method: 'POST' }
    ),
  synthesizeTopic: (payload: {
    topic: string;
    disciplineName: string;
    subdisciplineName: string;
    disciplineId: string;
    saveToRepository?: boolean;
  }) =>
    request<{ article: KnowledgeArticle; synthesized: boolean }>('/api/articles/synthesize', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  populateDiscipline: (disciplineId: string, subdisciplineName?: string) =>
    request<{ added: number; remaining: number }>(
      `/api/disciplines/${encodeURIComponent(disciplineId)}/populate`,
      { method: 'POST', body: JSON.stringify({ subdisciplineName }) }
    ),
  translateText: (id: string, payload: { language: SupportedLanguage; title: string; text: string }) =>
    request<{ translatedTitle: string; translatedText: string }>(`/api/articles/${encodeURIComponent(id)}/translate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  translateFullArticle: (id: string, language: SupportedLanguage, readingMode: ReadingMode) =>
    request<{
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
    }>(`/api/articles/${encodeURIComponent(id)}/translate`, {
      method: 'POST',
      body: JSON.stringify({ language, readingMode, full: true }),
    }),
  getGraph: (disciplineId = 'all') =>
    request<{ nodes: GraphNode[]; edges: GraphEdge[] }>(`/api/graph?disciplineId=${encodeURIComponent(disciplineId)}`),
  addGraphEdge: (payload: { source: string; target: string; type: string; description: string }) =>
    request<GraphEdge>('/api/graph/edges', { method: 'POST', body: JSON.stringify(payload) }),
  searchResearch: (q: string, provider = 'all') =>
    request<{ items: ResearchPaper[] }>(
      `/api/research?q=${encodeURIComponent(q)}&provider=${encodeURIComponent(provider)}`
    ),
  getLearning: () =>
    request<{
      paths: LearningPath[];
      progress: {
        completedLessons: string[];
        quizScores: Record<string, { score: number; total: number; completedAt: string }>;
        streakDays: number;
      };
    }>('/api/learning'),
  generateQuiz: (payload: { topic?: string; articleId?: string }) =>
    request<{ questions: QuizQuestion[] }>('/api/learning/quiz-generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getTimeline: () => request<{ events: TimelineEvent[] }>('/api/timeline'),
  getWorkspace: () => request<WorkspacePayload>('/api/workspace'),
  toggleBookmark: (articleId: string) =>
    request<{ bookmarks: string[] }>('/api/workspace/bookmark', {
      method: 'POST',
      body: JSON.stringify({ articleId }),
    }),
  createNote: (payload: { title: string; content: string; linkedArticleId?: string; collectionId?: string }) =>
    request<WorkspaceNote>('/api/workspace/notes', { method: 'POST', body: JSON.stringify(payload) }),
  deleteNote: (id: string) => request<{ ok: boolean }>(`/api/workspace/notes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  createCollection: (payload: { name: string; description?: string }) =>
    request<WorkspaceCollection>('/api/workspace/collections', { method: 'POST', body: JSON.stringify(payload) }),
  addArticleToCollection: (collectionId: string, articleId: string) =>
    request<WorkspaceCollection>(`/api/workspace/collections/${encodeURIComponent(collectionId)}/articles`, {
      method: 'POST',
      body: JSON.stringify({ articleId }),
    }),
  removeArticleFromCollection: (collectionId: string, articleId: string) =>
    request<WorkspaceCollection>(
      `/api/workspace/collections/${encodeURIComponent(collectionId)}/articles/${encodeURIComponent(articleId)}`,
      { method: 'DELETE' }
    ),
  uploadDocument: (payload: { title: string; content: string; mimeType?: string }) =>
    request<WorkspaceDocument>('/api/workspace/documents', { method: 'POST', body: JSON.stringify(payload) }),
  saveProgress: (payload: { lessonId?: string; pathId?: string; score?: number; total?: number }) =>
    request<{
      completedLessons: string[];
      quizScores: Record<string, { score: number; total: number; completedAt: string }>;
      streakDays: number;
    }>('/api/workspace/progress', { method: 'POST', body: JSON.stringify(payload) }),
  askAi: (payload: {
    question: string;
    history?: { role: 'user' | 'assistant'; text: string }[];
    language?: SupportedLanguage;
    mode?: 'standard' | 'compare' | 'learning_path' | 'research_synthesis' | 'explain_equation';
    useWebGrounding?: boolean;
    documentId?: string;
    contextSnapshot?: WorkspaceContextSnapshot;
  }) =>
    request<{
      answer: string;
      citedArticles: Array<{ id: string; title: string; disciplineName: string; epistemicStatus: string }>;
      citedPapers: Array<{ id: string; title: string; doi?: string; sourceUrl: string }>;
      webSources: Array<{ title: string; url: string }>;
      relatedConnections: GraphEdge[];
    }>('/api/ai/ask', { method: 'POST', body: JSON.stringify(payload) }),
  synthesizeBrief: (payload: {
    query: string;
    language?: SupportedLanguage;
    contextSnapshot?: WorkspaceContextSnapshot;
    includeWeb?: boolean;
    urls?: string[];
  }) =>
    request<{
      brief: SynthesisBrief;
      engine: string;
    }>('/api/ai/synthesize', { method: 'POST', body: JSON.stringify(payload) }),
  synthesizeBriefStream: async (
    payload: {
      query: string;
      language?: SupportedLanguage;
      contextSnapshot?: WorkspaceContextSnapshot;
      includeWeb?: boolean;
      urls?: string[];
    },
    onPhase: (phase: 'retrieving' | 'synthesizing' | 'verifying', message: string) => void
  ): Promise<{ brief: SynthesisBrief; engine: string }> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (memoryAuthToken) headers['Authorization'] = `Bearer ${memoryAuthToken}`;
    const res = await fetch('/api/ai/synthesize', {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...payload, stream: true }),
    });
    if (!res.ok || !res.body) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new ApiError(errData.error || `Synthesis failed (${res.status})`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalResult: { brief: SynthesisBrief; engine: string } | null = null;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const jsonStr = line.slice(6).trim();
        if (!jsonStr) continue;
        const evt = JSON.parse(jsonStr) as {
          type: string;
          phase?: 'retrieving' | 'synthesizing' | 'verifying';
          message?: string;
          brief?: SynthesisBrief;
          engine?: string;
          error?: string;
        };
        if (evt.type === 'progress' && evt.phase && evt.message) {
          onPhase(evt.phase, evt.message);
        } else if (evt.type === 'complete' && evt.brief) {
          finalResult = { brief: evt.brief, engine: evt.engine || 'Research Synthesis' };
        } else if (evt.type === 'error') {
          throw new ApiError(evt.error || 'Synthesis stream failed.');
        }
      }
    }
    if (!finalResult) {
      throw new ApiError('Synthesis stream ended without a completed brief.');
    }
    return finalResult;
  },
  startDeepResearch: (payload: { query: string; contextSnapshot?: WorkspaceContextSnapshot }) =>
    request<{ interactionId: string; status: string }>('/api/ai/deep-research', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  pollDeepResearch: (interactionId: string) =>
    request<{ id: string; status: string; reportText: string }>(
      `/api/ai/deep-research/${encodeURIComponent(interactionId)}`
    ),
  gradeOralAnswer: (payload: {
    topic: string;
    question: string;
    studentAnswer: string;
    groundTruthContext?: string;
    contextSnapshot?: WorkspaceContextSnapshot;
  }) =>
    request<{
      session: OralExamSession;
      sm2Quality: 'again' | 'good' | 'easy';
    }>('/api/ai/oral-grade', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getInternetPulse: () => request<InternetPulseData>('/api/internet/pulse'),
  queryInternetAtlas: (q: string) =>
    request<InternetAtlasData>(`/api/internet/atlas?q=${encodeURIComponent(q)}`),
  executeCommand: (payload: {
    command: string;
    language?: SupportedLanguage;
    activeArticleId?: string;
    contextSnapshot?: WorkspaceContextSnapshot;
    history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    personaMode?: 'command' | 'socratic' | 'oral_exam';
    oralQuestion?: string;
  }) => request<CommandResult>('/api/ai/command', { method: 'POST', body: JSON.stringify(payload) }),
  synthesizeSpeech: (payload: { text: string; voiceName?: string; style?: string }) =>
    request<{ audioBase64: string; mimeType: string; model: string }>('/api/voice/tts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  transcribeAudio: (payload: { audioBase64: string; mimeType?: string }) =>
    request<{ transcript: string }>('/api/voice/transcribe', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  startAgentRunStream: async (
    payload: {
      goal: string;
      language?: SupportedLanguage;
      telemetry: DesktopTelemetrySnapshot;
      macroSteps?: AgentMacroStepTemplate[];
    },
    handlers: {
      onInit?: (run: AgentTaskRun) => void;
      onUpdate?: (run: AgentTaskRun) => void;
      onRpc?: (cmd: ClientRpcCommand) => void;
      onComplete?: (run: AgentTaskRun) => void;
      onError?: (errMsg: string, run?: AgentTaskRun) => void;
    },
    signal?: AbortSignal
  ): Promise<void> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (memoryAuthToken) headers['Authorization'] = `Bearer ${memoryAuthToken}`;
    const res = await fetch('/api/agent/runs', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal,
    });
    if (!res.ok || !res.body) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new ApiError(errData.error || `Autonomous agent request failed (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() || '';
      for (const block of blocks) {
        const lines = block.split('\n');
        let evtName = 'message';
        let dataStr = '';
        for (const line of lines) {
          if (line.startsWith('event: ')) evtName = line.slice(7).trim();
          else if (line.startsWith('data: ')) dataStr += line.slice(6).trim();
        }
        if (!dataStr) continue;
        const parsed = JSON.parse(dataStr) as unknown;
        if (evtName === 'run:init') handlers.onInit?.(parsed as AgentTaskRun);
        else if (evtName === 'run:update') handlers.onUpdate?.(parsed as AgentTaskRun);
        else if (evtName === 'client:rpc') handlers.onRpc?.(parsed as ClientRpcCommand);
        else if (evtName === 'run:complete') handlers.onComplete?.(parsed as AgentTaskRun);
        else if (evtName === 'run:error') {
          const eObj = parsed as { error?: string; run?: AgentTaskRun };
          handlers.onError?.(eObj.error || 'Agent execution error', eObj.run);
        }
      }
    }
  },
  submitAgentRpcReceipt: (runId: string, receipt: ClientRpcReceipt) =>
    request<{ accepted: boolean }>(`/api/agent/runs/${encodeURIComponent(runId)}/rpc-receipt`, {
      method: 'POST',
      body: JSON.stringify(receipt),
    }),
  controlAgentRun: (runId: string, action: 'pause' | 'resume' | 'cancel' | 'approve' | 'skip') =>
    request<{ ok: boolean }>(`/api/agent/runs/${encodeURIComponent(runId)}/control`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),
  updateAgentTelemetry: (runId: string, telemetry: DesktopTelemetrySnapshot) =>
    request<{ ok: boolean }>(`/api/agent/runs/${encodeURIComponent(runId)}/telemetry`, {
      method: 'POST',
      body: JSON.stringify(telemetry),
    }),
  getCommunity: () => request<{ contributions: ContributionItem[]; discussions: DiscussionComment[] }>('/api/community'),
  submitContribution: (payload: {
    type: 'new_article' | 'correction' | 'citation_addition' | 'outdated_flag';
    articleId?: string;
    targetTitle: string;
    disciplineName: string;
    submittedBy?: string;
    summary: string;
    proposedText: string;
    sourceReference?: string;
  }) => request<ContributionItem>('/api/community/contributions', { method: 'POST', body: JSON.stringify(payload) }),
  postDiscussion: (payload: { articleId: string; body: string; authorName?: string }) =>
    request<DiscussionComment>('/api/community/discussions', { method: 'POST', body: JSON.stringify(payload) }),
  authStatus: () => request<{ adminClaimed: boolean; user: UserSession | null }>('/api/auth/status'),
  claimAdmin: (payload: { email: string; displayName: string; password: string }) =>
    request<{ user: UserSession; token: string }>('/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  register: (payload: { email: string; displayName: string; password: string; role: UserSession['role'] }) =>
    request<{ user: UserSession; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<{ user: UserSession; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminCreateDiscipline: (payload: {
    mode: 'discipline' | 'subdiscipline';
    disciplineId?: string;
    code?: string;
    name?: string;
    summary?: string;
    subName?: string;
    subDescription?: string;
    topics?: string[];
  }) => request<Discipline>('/api/admin/disciplines', { method: 'POST', body: JSON.stringify(payload) }),
  adminSaveArticle: (payload: Partial<KnowledgeArticle>) =>
    request<KnowledgeArticle>('/api/admin/articles', { method: 'POST', body: JSON.stringify(payload) }),
  adminReviewContribution: (id: string, payload: { status: 'approved' | 'revision_requested' | 'rejected'; reviewNote?: string }) =>
    request<ContributionItem>(`/api/admin/contributions/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminAuditLogs: () => request<{ logs: AuditLogEntry[]; usersCount: number }>('/api/admin/audit-logs'),
  adminGetArticles: () => request<{ articles: KnowledgeArticle[] }>('/api/admin/articles'),
  listStudyRooms: () =>
    request<{
      rooms: Array<{
        id: string;
        name: string;
        topicFocus: string;
        notesCount: number;
        flashcardsCount: number;
        activeParticipants: number;
        updatedAt: number;
      }>;
    }>('/api/study-rooms'),
  createStudyRoom: (payload: { id?: string; name?: string; topicFocus?: string }) =>
    request<{ room: StudyRoomState; participants: StudyParticipant[] }>('/api/study-rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getStudyRoom: (roomId: string) =>
    request<{ room: StudyRoomState; participants: StudyParticipant[] }>(`/api/study-rooms/${encodeURIComponent(roomId)}`),
  addStudyNote: (roomId: string, payload: { title: string; content: string; linkedArticleId?: string }) =>
    request<StudyNote>(`/api/study-rooms/${encodeURIComponent(roomId)}/notes`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  addStudyFlashcard: (roomId: string, payload: { front: string; back: string; conceptTag?: string }) =>
    request<StudyFlashcard>(`/api/study-rooms/${encodeURIComponent(roomId)}/flashcards`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

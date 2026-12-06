export type UserRole =
  | 'visitor'
  | 'registered'
  | 'contributor'
  | 'researcher'
  | 'editor'
  | 'administrator';

export type SupportedLanguage = string;

export type ReadingMode =
  | 'eli10'
  | 'beginner'
  | 'intermediate'
  | 'advanced'
  | 'university'
  | 'researcher';

export type SourceClassification =
  | 'Primary research'
  | 'Peer-reviewed research'
  | 'Academic textbook'
  | 'Government or institutional source'
  | 'Expert-reviewed reference'
  | 'General educational resource'
  | 'Opinion or commentary'
  | 'Unverified claim';

export type EpistemicStatus =
  | 'Scientific consensus'
  | 'Established framework'
  | 'Active hypothesis'
  | 'Disputed / evolving'
  | 'Philosophical argument'
  | 'Historical / superseded';

export type RelationshipType =
  | 'related_to'
  | 'depends_on'
  | 'contradicts'
  | 'explains'
  | 'extends'
  | 'historically_influenced'
  | 'application_of'
  | 'part_of';

export interface Discipline {
  id: string;
  code: string; // A..L or custom
  name: string;
  slug: string;
  summary: string;
  accentColor: string;
  heroImage?: string;
  subdisciplines: Subdiscipline[];
}

export interface Subdiscipline {
  id: string;
  disciplineId: string;
  name: string;
  slug: string;
  description: string;
  topics: string[];
}

export interface EquationEntry {
  label: string;
  formula: string;
  variables: string;
  domain: string;
}

export interface ExperimentEntry {
  name: string;
  year: string;
  researchers: string;
  summary: string;
  outcome: string;
}

export interface CitationEntry {
  id: string;
  title: string;
  authors: string;
  year: string;
  venue: string;
  doi?: string;
  url?: string;
  classification: SourceClassification;
}

export interface ArticleVersion {
  version: number;
  updatedAt: string;
  editor: string;
  summary: string;
}

export interface KnowledgeArticle {
  id: string;
  slug: string;
  title: string;
  disciplineId: string;
  disciplineName: string;
  subdisciplineName: string;
  topicPath: string[];
  epistemicStatus: EpistemicStatus;
  sourceClassification: SourceClassification;
  qualityScore: number;
  clinicalDisclaimer?: string;
  outdatedNotice?: string;
  shortDefinition: string;
  detailedExplanation: string;
  readingModes: Record<ReadingMode, string>;
  historicalDevelopment: string;
  fundamentalPrinciples: string[];
  importantTheories: { name: string; status: EpistemicStatus; summary: string }[];
  mathematicalEquations: EquationEntry[];
  practicalApplications: string[];
  realWorldExamples: string[];
  importantContributors: { name: string; era: string; contribution: string }[];
  scientificExperiments: ExperimentEntry[];
  supportingEvidence: string[];
  opposingEvidence: string[];
  relatedTopics: { id: string; title: string; relationship: string }[];
  controversiesAndOpenQuestions: string[];
  latestResearch: string[];
  citations: CitationEntry[];
  furtherReading: { title: string; author: string; type: string; url?: string }[];
  versions: ArticleVersion[];
  updatedAt: string;
  coverImage?: string;
}

export interface GraphNode {
  id: string;
  label: string;
  disciplineId: string;
  disciplineName: string;
  articleId?: string;
  kind: 'discipline' | 'concept' | 'article';
  summary: string;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: RelationshipType;
  description: string;
  strength: number;
}

export interface ResearchPaper {
  id: string;
  title: string;
  authors: string[];
  publicationDate: string;
  abstract: string;
  journalOrPublisher: string;
  doi?: string;
  sourceUrl: string;
  discipline: string;
  keywords: string[];
  referencesCount: number;
  openAccess: boolean;
  provider:
    | 'OpenAlex'
    | 'arXiv'
    | 'Crossref'
    | 'PubMed'
    | 'Europe PMC'
    | 'DOAJ'
    | 'Open Library'
    | 'Internet Archive'
    | 'Curated Archive';
  classification: SourceClassification;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  conceptTag: string;
}

export interface LearningLesson {
  id: string;
  title: string;
  durationMinutes: number;
  articleId?: string;
  summary: string;
  keyTakeaways: string[];
  practiceProblem?: { prompt: string; solution: string };
}

export interface LearningPath {
  id: string;
  title: string;
  disciplineId: string;
  disciplineName: string;
  level: 'Foundational' | 'Intermediate' | 'Advanced';
  description: string;
  prerequisites: string[];
  lessons: LearningLesson[];
  quiz: QuizQuestion[];
  flashcards: FlashcardItem[];
}

export interface TimelineEvent {
  id: string;
  year: number;
  yearDisplay: string;
  era: 'Antiquity' | 'Medieval & Islamic Golden Age' | 'Scientific Revolution' | 'Industrial & Modern' | 'Information & Quantum Age';
  civilization: string;
  region: string;
  disciplineId: string;
  disciplineName: string;
  discoveryType: 'Theoretical' | 'Experimental' | 'Technological' | 'Philosophical' | 'Medical' | 'Institutional';
  title: string;
  personOrGroup: string;
  description: string;
  influencedIds: string[];
  relatedArticleId?: string;
}

export interface WorkspaceNote {
  id: string;
  title: string;
  content: string;
  linkedArticleId?: string;
  collectionId?: string;
  updatedAt: string;
}

export interface WorkspaceCollection {
  id: string;
  name: string;
  description: string;
  articleIds: string[];
  createdAt: string;
}

export interface WorkspaceDocument {
  id: string;
  title: string;
  mimeType: string;
  content: string;
  summary?: string;
  uploadedAt: string;
}

export interface ContributionItem {
  id: string;
  type: 'new_article' | 'correction' | 'citation_addition' | 'outdated_flag';
  articleId?: string;
  targetTitle: string;
  disciplineName: string;
  submittedBy: string;
  submitterRole: UserRole;
  summary: string;
  proposedText: string;
  sourceReference: string;
  status: 'pending' | 'approved' | 'revision_requested' | 'rejected';
  createdAt: string;
  reviewedBy?: string;
  reviewNote?: string;
}

export interface DiscussionComment {
  id: string;
  articleId: string;
  authorName: string;
  authorRole: UserRole;
  body: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actor: string;
  target: string;
  details: string;
  timestamp: string;
}

export interface UserSession {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
}

export interface StudyNote {
  id: string;
  title: string;
  content: string;
  linkedArticleId?: string;
  authorName: string;
  updatedAt: number;
}

export interface StudyFlashcard {
  id: string;
  front: string;
  back: string;
  conceptTag: string;
  easeFactor: number;
  repetitions: number;
  nextReviewAt: number;
  createdBy: string;
  updatedAt: number;
  masteredBy: string[];
}

export interface StudyParticipant {
  clientId: string;
  displayName: string;
  role: string;
  color: string;
  activeModule: string;
  joinedAt: number;
  lastActive: number;
}

export interface StudyRoomState {
  id: string;
  name: string;
  topicFocus: string;
  notes: StudyNote[];
  flashcards: StudyFlashcard[];
  updatedAt: number;
}

export interface WorkspaceContextSnapshot {
  activeView: string;
  language: SupportedLanguage;
  activeArticle?: {
    id: string;
    title: string;
    disciplineName: string;
    subdisciplineName: string;
    shortDefinition: string;
    epistemicStatus: string;
  };
  activeLab?: {
    domain: 'calculus' | 'quantum' | 'orbital' | 'chemistry' | 'biology' | 'python';
    presetName: string;
    parametersSummary: string;
  };
  activeStudyRoom?: {
    id: string;
    name: string;
    topicFocus: string;
  };
  activePaperTitle?: string;
}

export interface SynthesisCitation {
  index: number;
  title: string;
  sourceType: 'monograph' | 'paper' | 'web' | 'atlas';
  url?: string;
  articleId?: string;
  doi?: string;
  venue?: string;
  snippet?: string;
}

export interface SynthesisBrief {
  id: string;
  title: string;
  query: string;
  summaryMarkdown: string;
  epistemicVerdict: string;
  contextLabel?: string;
  citations: SynthesisCitation[];
  createdAt: number;
  updatedAt: number;
  syncStatus?: 'synced' | 'queued' | 'local';
}

export interface BibTeXEntry {
  key: string;
  entryType: 'article' | 'misc' | 'book' | 'inproceedings';
  title: string;
  author: string;
  year: string;
  journal?: string;
  doi?: string;
  url?: string;
}

export interface PaperDraft {
  id: string;
  title: string;
  authors: string;
  abstract: string;
  latexBody: string;
  bibtexEntries: BibTeXEntry[];
  createdAt: number;
  updatedAt: number;
  syncStatus?: 'synced' | 'queued' | 'local';
}

export interface OralExamRubricCriterion {
  name: string;
  score: number;
  maxScore: number;
  normalized: number;
  topLabel: string;
  confidence: number;
}

export interface OralExamSession {
  id: string;
  topic: string;
  question: string;
  studentAnswer: string;
  overallScore: number;
  mastered: boolean;
  masteryConfidence: number;
  misconceptionCategory: string;
  misconceptionConfidence: number;
  rubric: {
    conceptual_accuracy: OralExamRubricCriterion;
    mechanism_depth: OralExamRubricCriterion;
    edge_cases: OralExamRubricCriterion;
    clarity: OralExamRubricCriterion;
  };
  nextReviewSummary?: string;
  createdAt: number;
  updatedAt: number;
  syncStatus?: 'synced' | 'queued' | 'local';
}

export interface LabNotebookPreset {
  id: string;
  title: string;
  domain: 'python' | 'physics' | 'chemistry' | 'biology' | 'calculus';
  code: string;
  params: Record<string, string | number | boolean>;
  createdAt: number;
  updatedAt: number;
  syncStatus?: 'synced' | 'queued' | 'local';
}

export type DesktopAppId =
  | 'explore'
  | 'galaxy'
  | 'labs'
  | 'python'
  | 'internet'
  | 'study'
  | 'composer'
  | 'disciplines'
  | 'graph'
  | 'research'
  | 'learning'
  | 'compare'
  | 'ai'
  | 'timeline'
  | 'workspace'
  | 'community'
  | 'admin'
  | 'article'
  | 'task_monitor';

export type WindowSnapZone =
  | 'free'
  | 'left'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'maximized';

export type WorkspaceLayoutPreset = 'focus' | 'split_lab_paper' | 'quad_observatory' | 'freeform';

export interface OSWindowBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OSWindowPayload {
  articleId?: string;
  disciplineFilter?: string;
  labTab?: 'calculus' | 'quantum' | 'orbital' | 'chemistry' | 'biology' | 'python';
  labExpression?: string;
  roomId?: string;
  paperId?: string;
  query?: string;
  provider?: string;
  compareLeftId?: string;
  compareRightId?: string;
  graphFromId?: string;
  graphToId?: string;
  aiPrompt?: string;
  aiDocumentId?: string;
}

export interface OSWindowState {
  windowId: string;
  appId: DesktopAppId;
  title: string;
  subtitle?: string;
  bounds: OSWindowBounds;
  snapZone: WindowSnapZone;
  zIndex: number;
  minimized: boolean;
  appPayload?: OSWindowPayload;
}

export interface DesktopTelemetrySnapshot {
  timestamp: number;
  layoutPreset: WorkspaceLayoutPreset;
  focusedWindowId: string | null;
  openWindows: Array<{
    windowId: string;
    appId: DesktopAppId;
    title: string;
    snapZone: WindowSnapZone;
    minimized: boolean;
    isFocused: boolean;
  }>;
  activeMonograph?: {
    id: string;
    title: string;
    disciplineName: string;
    selectedText?: string;
  };
  activeLabParams?: {
    domain: 'calculus' | 'quantum' | 'orbital' | 'chemistry' | 'biology' | 'python';
    presetName: string;
    sliders: Record<string, string | number | boolean>;
    metricsSummary?: string;
  };
  pythonWorkspace?: {
    title: string;
    lineCount: number;
    codePreview: string;
    lastStdout: string;
    lastError: string | null;
    generatedPlotTitle?: string;
    plotPointCount?: number;
  };
  paperComposerState?: {
    paperId: string;
    title: string;
    authors: string;
    abstract: string;
    sectionCount: number;
    bibCount: number;
    bibKeys: string[];
    bodyPreview: string;
  };
}

export type AgentTaskStepStatus =
  | 'pending'
  | 'running'
  | 'awaiting_receipt'
  | 'awaiting_confirm'
  | 'done'
  | 'failed'
  | 'skipped';

export interface AgentTaskStep {
  stepId: string;
  index: number;
  label: string;
  toolName: string;
  targetSubsystem: 'server' | 'window_os' | 'lab' | 'python' | 'composer' | 'voice';
  args: Record<string, unknown>;
  status: AgentTaskStepStatus;
  outputSummary?: string;
  errorMessage?: string;
  durationMs?: number;
}

export interface AgentTaskRun {
  runId: string;
  goal: string;
  status: 'planning' | 'running' | 'paused' | 'awaiting_confirm' | 'completed' | 'failed' | 'cancelled';
  engine: string;
  steps: AgentTaskStep[];
  finalSummary?: string;
  spokenSummary?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AgentMacroStepTemplate {
  label: string;
  toolName: string;
  args: Record<string, unknown>;
}

export interface AgentMacro {
  id: string;
  name: string;
  triggerPhrase: string;
  description: string;
  recordedSteps: AgentMacroStepTemplate[];
  createdAt: number;
  lastRunAt?: number;
}

export interface ClientRpcCommand {
  rpcId: string;
  runId: string;
  stepId: string;
  toolName: string;
  args: Record<string, unknown>;
  label: string;
  requiresConfirm?: boolean;
}

export interface ClientRpcReceipt {
  rpcId: string;
  runId: string;
  stepId: string;
  ok: boolean;
  outputSummary: string;
  data?: Record<string, unknown>;
  error?: string;
}


import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  AuditLogEntry,
  ContributionItem,
  Discipline,
  DiscussionComment,
  GraphEdge,
  GraphNode,
  KnowledgeArticle,
  LearningPath,
  ResearchPaper,
  StudyRoomState,
  TimelineEvent,
  UserRole,
  UserSession,
  WorkspaceCollection,
  WorkspaceDocument,
  WorkspaceNote,
} from '../shared/types.ts';
import { SEED_ARTICLES } from './seedArticles.ts';
import {
  SEED_CONTRIBUTIONS,
  SEED_DISCUSSIONS,
  SEED_GRAPH_EDGES,
  SEED_GRAPH_NODES,
  SEED_LEARNING_PATHS,
  SEED_RESEARCH_PAPERS,
  SEED_TIMELINE_EVENTS,
} from './seedEcosystem.ts';
import { SEED_DISCIPLINES } from './seedTaxonomy.ts';

interface StoredUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  passwordHash: string;
  createdAt: string;
}

interface WorkspaceState {
  bookmarks: string[];
  notes: WorkspaceNote[];
  collections: WorkspaceCollection[];
  documents: WorkspaceDocument[];
  completedLessons: string[];
  quizScores: Record<string, { score: number; total: number; completedAt: string }>;
  streakDays: number;
}

export interface KnowledgeDatabase {
  disciplines: Discipline[];
  articles: KnowledgeArticle[];
  graphNodes: GraphNode[];
  graphEdges: GraphEdge[];
  researchPapers: ResearchPaper[];
  learningPaths: LearningPath[];
  timelineEvents: TimelineEvent[];
  contributions: ContributionItem[];
  discussions: DiscussionComment[];
  auditLogs: AuditLogEntry[];
  users: StoredUser[];
  workspaces: Record<string, WorkspaceState>;
  studyRooms: Record<string, StudyRoomState>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'knowledge_db.json');

const TOKEN_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hashHex] = storedHash.split(':');
  if (!salt || !hashHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function loadInternetSeedArticles(): KnowledgeArticle[] {
  try {
    const seedPath = path.resolve(process.cwd(), 'server/seedInternetArticles.json');
    if (fs.existsSync(seedPath)) {
      const raw = fs.readFileSync(seedPath, 'utf-8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as KnowledgeArticle[]) : [];
    }
  } catch {
    // Ignore optional internet seed load issues
  }
  return [];
}

function mergeInternetKnowledge(db: KnowledgeDatabase): boolean {
  let changed = false;

  // 1. Merge any newly added flagship seed articles, learning paths, timeline events, graph nodes/edges
  const existingArticleIds = new Set(db.articles.map((a) => a.id));
  for (const seedArt of SEED_ARTICLES) {
    if (!existingArticleIds.has(seedArt.id)) {
      db.articles.push(structuredClone(seedArt));
      existingArticleIds.add(seedArt.id);
      changed = true;
    }
  }

  const existingPathIds = new Set(db.learningPaths.map((p) => p.id));
  for (const pathItem of SEED_LEARNING_PATHS) {
    if (!existingPathIds.has(pathItem.id)) {
      db.learningPaths.push(structuredClone(pathItem));
      existingPathIds.add(pathItem.id);
      changed = true;
    }
  }

  const existingTimelineIds = new Set(db.timelineEvents.map((t) => t.id));
  for (const ev of SEED_TIMELINE_EVENTS) {
    if (!existingTimelineIds.has(ev.id)) {
      db.timelineEvents.push(structuredClone(ev));
      existingTimelineIds.add(ev.id);
      changed = true;
    }
  }

  const existingNodeIds = new Set(db.graphNodes.map((n) => n.id));
  for (const node of SEED_GRAPH_NODES) {
    if (!existingNodeIds.has(node.id)) {
      db.graphNodes.push(structuredClone(node));
      existingNodeIds.add(node.id);
      changed = true;
    }
  }

  const existingEdgeIds = new Set(db.graphEdges.map((e) => e.id));
  for (const edge of SEED_GRAPH_EDGES) {
    if (!existingEdgeIds.has(edge.id)) {
      db.graphEdges.push(structuredClone(edge));
      existingEdgeIds.add(edge.id);
      changed = true;
    }
  }

  // 2. Merge or upgrade Open-Internet synthesized monographs (preserving manually edited ones)
  const internetArticles = loadInternetSeedArticles();
  if (internetArticles.length === 0) return changed;

  const existingSlugs = new Map<string, number>();
  const existingTitles = new Set<string>();
  db.articles.forEach((a, idx) => {
    existingSlugs.set(a.slug.toLowerCase(), idx);
    existingTitles.add(a.title.toLowerCase());
  });

  for (const art of internetArticles) {
    const slugKey = art.slug.toLowerCase();
    const titleKey = art.title.toLowerCase();
    const existingIdx = existingSlugs.get(slugKey);

    if (existingIdx !== undefined) {
      const current = db.articles[existingIdx];
      const isUneditedAggregator =
        current.id.startsWith('art-net-') &&
        current.versions.length === 1 &&
        current.versions[0]?.editor?.includes('Open-Internet');
      const isRicher =
        art.detailedExplanation.length > current.detailedExplanation.length + 120 ||
        art.importantContributors.length > current.importantContributors.length ||
        art.mathematicalEquations.length > current.mathematicalEquations.length ||
        art.scientificExperiments.length > current.scientificExperiments.length ||
        art.citations.length > current.citations.length ||
        art.furtherReading.length > current.furtherReading.length ||
        (!current.coverImage && Boolean(art.coverImage));

      if (isUneditedAggregator && isRicher) {
        db.articles[existingIdx] = art;
        changed = true;
      }
    } else if (!existingTitles.has(titleKey)) {
      db.articles.push(art);
      existingSlugs.set(slugKey, db.articles.length - 1);
      existingTitles.add(titleKey);
      changed = true;
    }
  }

  // 3. Ensure every division has rich coverage in graphNodes (up to 4 per division) and featured papers
  for (const disc of db.disciplines) {
    const discNodes = db.graphNodes.filter((n) => n.disciplineId === disc.id);
    if (discNodes.length < 3) {
      const candidates = db.articles.filter(
        (a) => a.disciplineId === disc.id && !db.graphNodes.some((n) => n.articleId === a.id)
      );
      for (const art of candidates.slice(0, 3 - discNodes.length)) {
        const nodeId = `n-${art.slug}`;
        if (!db.graphNodes.some((n) => n.id === nodeId)) {
          db.graphNodes.push({
            id: nodeId,
            label: art.title,
            disciplineId: disc.id,
            disciplineName: disc.name,
            articleId: art.id,
            kind: 'article',
            summary: art.shortDefinition.slice(0, 140),
          });
          const anchor = db.graphNodes.find((n) => n.disciplineId === disc.id && n.id !== nodeId);
          if (anchor) {
            db.graphEdges.push({
              id: `e-seed-${art.slug}`,
              source: nodeId,
              target: anchor.id,
              type: 'related_to',
              description: `${art.title} connects directly to ${anchor.label} within ${disc.name}.`,
              strength: 0.78,
            });
          }
          changed = true;
        }
      }
    }
  }

  // 4. Add top cited papers from internet articles into researchPapers up to 28 featured works
  if (db.researchPapers.length < 24) {
    const seenPaperTitles = new Set(db.researchPapers.map((p) => p.title.toLowerCase()));
    for (const art of internetArticles) {
      if (db.researchPapers.length >= 28) break;
      const doiCit = art.citations.find((c) => c.doi || (c.url && !c.url.includes('wikipedia.org')));
      if (doiCit && !seenPaperTitles.has(doiCit.title.toLowerCase())) {
        seenPaperTitles.add(doiCit.title.toLowerCase());
        db.researchPapers.push({
          id: `res-net-${art.slug}`,
          title: doiCit.title,
          authors: doiCit.authors.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4),
          publicationDate: doiCit.year,
          abstract: art.supportingEvidence[0] || art.shortDefinition,
          journalOrPublisher: doiCit.venue,
          doi: doiCit.doi,
          sourceUrl: doiCit.url || (doiCit.doi ? `https://doi.org/${doiCit.doi}` : 'https://openalex.org'),
          discipline: art.disciplineName,
          keywords: [art.subdisciplineName, art.title],
          referencesCount: 0,
          openAccess: Boolean(doiCit.url && !doiCit.doi),
          provider: doiCit.doi ? 'Crossref' : 'OpenAlex',
          classification: doiCit.classification,
        });
        changed = true;
      }
    }
  }

  return changed;
}

function sanitizeDatabase(db: KnowledgeDatabase): boolean {
  let changed = false;

  // Deduplicate article IDs and citation IDs within articles
  const seenArtIds = new Set<string>();
  const cleanArticles: KnowledgeArticle[] = [];
  for (const art of db.articles) {
    if (seenArtIds.has(art.id)) {
      changed = true;
      continue;
    }
    seenArtIds.add(art.id);
    if (Array.isArray(art.citations)) {
      const seenCitIds = new Set<string>();
      const cleanCits = [];
      for (const cit of art.citations) {
        if (seenCitIds.has(cit.id)) {
          changed = true;
          continue;
        }
        seenCitIds.add(cit.id);
        cleanCits.push(cit);
      }
      art.citations = cleanCits;
    }
    cleanArticles.push(art);
  }
  db.articles = cleanArticles;

  // Deduplicate graph nodes & edges and prune orphan edges
  const nodeIds = new Set<string>();
  const cleanNodes: GraphNode[] = [];
  for (const node of db.graphNodes) {
    if (nodeIds.has(node.id)) {
      changed = true;
      continue;
    }
    nodeIds.add(node.id);
    cleanNodes.push(node);
  }
  db.graphNodes = cleanNodes;

  const edgeIds = new Set<string>();
  const cleanEdges: GraphEdge[] = [];
  for (const edge of db.graphEdges) {
    if (edgeIds.has(edge.id) || !nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      changed = true;
      continue;
    }
    edgeIds.add(edge.id);
    cleanEdges.push(edge);
  }
  db.graphEdges = cleanEdges;

  // Deduplicate workspace bookmarks and completedLessons
  for (const ws of Object.values(db.workspaces || {})) {
    const uniqBookmarks = Array.from(new Set(ws.bookmarks || []));
    if (uniqBookmarks.length !== (ws.bookmarks || []).length) {
      ws.bookmarks = uniqBookmarks;
      changed = true;
    }
    const uniqLessons = Array.from(new Set(ws.completedLessons || []));
    if (uniqLessons.length !== (ws.completedLessons || []).length) {
      ws.completedLessons = uniqLessons;
      changed = true;
    }
  }

  // Ensure seeded collaborative studyRooms exist & deduplicate note/card IDs
  if (!db.studyRooms || typeof db.studyRooms !== 'object' || Object.keys(db.studyRooms).length === 0) {
    db.studyRooms = createSeedStudyRooms();
    changed = true;
  } else {
    for (const room of Object.values(db.studyRooms)) {
      const seenNotes = new Set<string>();
      const uniqNotes = [];
      for (const n of room.notes || []) {
        if (!seenNotes.has(n.id)) {
          seenNotes.add(n.id);
          uniqNotes.push(n);
        } else {
          changed = true;
        }
      }
      room.notes = uniqNotes;

      const seenCards = new Set<string>();
      const uniqCards = [];
      for (const c of room.flashcards || []) {
        if (!seenCards.has(c.id)) {
          seenCards.add(c.id);
          uniqCards.push(c);
        } else {
          changed = true;
        }
      }
      room.flashcards = uniqCards;
    }
  }

  return changed;
}

function createSeedStudyRooms(): Record<string, StudyRoomState> {
  const now = Date.now();
  return {
    'quantum-foundations': {
      id: 'quantum-foundations',
      name: 'Quantum Mechanics & Information Lab',
      topicFocus: 'Wave-particle duality, Landauer limit, and Shannon entropy',
      updatedAt: now,
      notes: [
        {
          id: 'snote-q1',
          title: 'Infinite Square Well Eigenstate Superposition',
          content:
            'For mixed states |c1|phi_1 + |c2|phi_2 * e^(-i*DeltaE*t/hbar), the interference cross-term oscillates at Bohr frequency (E_2 - E_1)/hbar, driving time-dependent probability density shifts inside the 1D well.',
          linkedArticleId: 'art-quantum-mechanics',
          authorName: 'Physics Seminar',
          updatedAt: now - 3600_000,
        },
        {
          id: 'snote-q2',
          title: 'Thermodynamic Cost of Bit Erasure',
          content:
            'Erasing one classical bit dissipates at least k_B * T * ln(2) joules as heat into the environment—bridging Shannon information entropy directly to Boltzmann statistical mechanics.',
          linkedArticleId: 'art-information-theory',
          authorName: 'Information Working Group',
          updatedAt: now - 1800_000,
        },
      ],
      flashcards: [
        {
          id: 'scard-q1',
          front: 'What is the energy scaling with principal quantum number n for a 1D infinite square well?',
          back: 'E_n = (n^2 * h^2) / (8 * m * L^2), so energy grows quadratically with n^2 and decreases inversely with L^2.',
          conceptTag: 'Quantum Mechanics',
          easeFactor: 2.5,
          repetitions: 1,
          nextReviewAt: now,
          createdBy: 'Physics Seminar',
          updatedAt: now - 3600_000,
          masteredBy: [],
        },
        {
          id: 'scard-q2',
          front: 'State the Heisenberg Position-Momentum Uncertainty Inequality.',
          back: 'sigma_x * sigma_p >= hbar / 2. It arises fundamentally from Fourier conjugate wave-packet widths, not mere measurement disturbance.',
          conceptTag: 'Quantum Mechanics',
          easeFactor: 2.5,
          repetitions: 0,
          nextReviewAt: now,
          createdBy: 'Physics Seminar',
          updatedAt: now - 3000_000,
          masteredBy: [],
        },
        {
          id: 'scard-q3',
          front: 'How is Shannon Entropy H(X) defined for discrete source symbols?',
          back: 'H(X) = -Sum_i p(x_i) log_2 p(x_i), measuring the irreducible lower bound in bits per symbol for lossless compression.',
          conceptTag: 'Information Theory',
          easeFactor: 2.5,
          repetitions: 0,
          nextReviewAt: now,
          createdBy: 'Information Working Group',
          updatedAt: now - 2400_000,
          masteredBy: [],
        },
      ],
    },
    'cosmos-relativity': {
      id: 'cosmos-relativity',
      name: 'Cosmology & Keplerian Dynamics',
      topicFocus: 'Two-body vis-viva mechanics, spacetime curvature, and cosmic distance ladder',
      updatedAt: now,
      notes: [
        {
          id: 'snote-c1',
          title: 'Vis-Viva Orbital Speed Check',
          content:
            'v^2 = G*M*(2/r - 1/a). As orbital eccentricity e rises while semi-major axis a stays constant, perihelion r_p = a*(1-e) produces peak kinetic velocity at closest approach.',
          linkedArticleId: 'art-general-relativity',
          authorName: 'Astrophysics Group',
          updatedAt: now - 4000_000,
        },
      ],
      flashcards: [
        {
          id: 'scard-c1',
          front: 'What does Kepler’s Third Law relate?',
          back: 'T^2 = (4*pi^2 / G*M) * a^3 — the square of orbital period is proportional to the cube of the semi-major axis.',
          conceptTag: 'Orbital Mechanics',
          easeFactor: 2.5,
          repetitions: 0,
          nextReviewAt: now,
          createdBy: 'Astrophysics Group',
          updatedAt: now - 3200_000,
          masteredBy: [],
        },
        {
          id: 'scard-c2',
          front: 'How do the Einstein Field Equations link matter to geometry?',
          back: 'G_mu_nu + Lambda * g_mu_nu = (8*pi*G / c^4) * T_mu_nu: stress-energy distribution dictates local Ricci spacetime curvature.',
          conceptTag: 'General Relativity',
          easeFactor: 2.5,
          repetitions: 0,
          nextReviewAt: now,
          createdBy: 'Astrophysics Group',
          updatedAt: now - 2800_000,
          masteredBy: [],
        },
      ],
    },
    'bio-computation': {
      id: 'bio-computation',
      name: 'Neuroscience, CRISPR & AI',
      topicFocus: 'Synaptic plasticity, Cas9 genome editing, and attention transformers',
      updatedAt: now,
      notes: [
        {
          id: 'snote-b1',
          title: 'Natural vs. Artificial Neural Representations',
          content:
            'Biological cortical circuits operate with sparse, asynchronous spike-timing-dependent plasticity at ~20W total power, whereas artificial transformers compute dense parallel scaled dot-product attention.',
          linkedArticleId: 'art-neuroscience-consciousness',
          authorName: 'Neuro-AI Colloquium',
          updatedAt: now - 2500_000,
        },
      ],
      flashcards: [
        {
          id: 'scard-b1',
          front: 'What guides Streptococcus pyogenes Cas9 to cleave a specific genomic locus?',
          back: 'A complementary 20-nucleotide guide RNA sequence adjacent to a required 5\'-NGG-3\' Protospacer Adjacent Motif (PAM).',
          conceptTag: 'Synthetic Biology',
          easeFactor: 2.5,
          repetitions: 0,
          nextReviewAt: now,
          createdBy: 'Bio Lab',
          updatedAt: now - 2000_000,
          masteredBy: [],
        },
        {
          id: 'scard-b2',
          front: 'What is the Scaled Dot-Product Attention formula?',
          back: 'Attention(Q, K, V) = softmax((Q * K^T) / sqrt(d_k)) * V, preventing large dot-products from saturating softmax gradients.',
          conceptTag: 'Computer Science',
          easeFactor: 2.5,
          repetitions: 0,
          nextReviewAt: now,
          createdBy: 'Neuro-AI Colloquium',
          updatedAt: now - 1500_000,
          masteredBy: [],
        },
      ],
    },
  };
}

function createInitialDb(): KnowledgeDatabase {
  const initial: KnowledgeDatabase = {
    disciplines: structuredClone(SEED_DISCIPLINES),
    articles: structuredClone(SEED_ARTICLES),
    graphNodes: structuredClone(SEED_GRAPH_NODES),
    graphEdges: structuredClone(SEED_GRAPH_EDGES),
    researchPapers: structuredClone(SEED_RESEARCH_PAPERS),
    learningPaths: structuredClone(SEED_LEARNING_PATHS),
    timelineEvents: structuredClone(SEED_TIMELINE_EVENTS),
    contributions: structuredClone(SEED_CONTRIBUTIONS),
    discussions: structuredClone(SEED_DISCUSSIONS),
    auditLogs: [
      {
        id: 'audit-init-1',
        action: 'SYSTEM_SEED_INITIALIZED',
        actor: 'System Architecture',
        target: 'Universal Knowledge Repository',
        details: 'Initialized 12 academic divisions (A–L), internet-sourced articles, knowledge graph, and learning paths.',
        timestamp: new Date().toISOString(),
      },
    ],
    users: [],
    workspaces: {
      default: {
        bookmarks: ['art-quantum-mechanics', 'art-neuroscience-consciousness'],
        notes: [
          {
            id: 'note-1',
            title: 'Quantum Information & Thermodynamics Synthesis',
            content:
              'Landauer’s principle (k_B T ln 2) links logical irreversibility in Shannon/quantum circuits directly to physical entropy production.',
            linkedArticleId: 'art-information-theory',
            collectionId: 'col-1',
            updatedAt: '2026-11-28',
          },
        ],
        collections: [
          {
            id: 'col-1',
            name: 'Foundations of Computation & Physics',
            description: 'Cross-disciplinary readings uniting quantum mechanics, Shannon entropy, and neural computation.',
            articleIds: ['art-quantum-mechanics', 'art-information-theory', 'art-quantum-computing'],
            createdAt: '2026-11-20',
          },
        ],
        documents: [],
        completedLessons: ['les-m1'],
        quizScores: {},
        streakDays: 3,
      },
    },
    studyRooms: createSeedStudyRooms(),
  };
  mergeInternetKnowledge(initial);
  return initial;
}

let dbCache: KnowledgeDatabase | null = null;

export function getDb(): KnowledgeDatabase {
  if (dbCache) return dbCache;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      dbCache = JSON.parse(raw) as KnowledgeDatabase;
      const merged = mergeInternetKnowledge(dbCache);
      const sanitized = sanitizeDatabase(dbCache);
      if (merged || sanitized) {
        saveDb();
      }
      return dbCache;
    }
  } catch {
    // Fall back to fresh seed if file is unreadable
  }
  dbCache = createInitialDb();
  saveDb();
  return dbCache;
}

export function saveDb(): void {
  if (!dbCache) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(dbCache, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function recordAudit(action: string, actor: string, target: string, details: string): void {
  const db = getDb();
  db.auditLogs.unshift({
    id: `audit-${crypto.randomUUID()}`,
    action,
    actor,
    target,
    details,
    timestamp: new Date().toISOString(),
  });
  if (db.auditLogs.length > 250) {
    db.auditLogs = db.auditLogs.slice(0, 250);
  }
  saveDb();
}

// Token signing & verification (Bearer in memory)
export function signSessionToken(session: UserSession): string {
  const payload = Buffer.from(
    JSON.stringify({ ...session, exp: Date.now() + 1000 * 60 * 60 * 24 }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(authHeader?: string): UserSession | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as UserSession & { exp: number };
    if (Date.now() > parsed.exp) return null;
    return {
      id: parsed.id,
      email: parsed.email,
      displayName: parsed.displayName,
      role: parsed.role,
    };
  } catch {
    return null;
  }
}

export function hasAdminClaimed(): boolean {
  if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
    return true;
  }
  const db = getDb();
  return db.users.some((u) => u.role === 'administrator');
}

export function claimInitialAdmin(email: string, displayName: string, password: string): UserSession {
  const db = getDb();
  if (hasAdminClaimed()) {
    throw new Error('Administrator account has already been configured.');
  }
  const cleanEmail = email.trim().toLowerCase();
  const user: StoredUser = {
    id: `usr-${crypto.randomUUID()}`,
    email: cleanEmail,
    displayName: displayName.trim() || 'Lead Administrator',
    role: 'administrator',
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  recordAudit('ADMIN_CLAIMED', user.displayName, user.email, 'Initial repository administrator account claimed.');
  saveDb();
  return { id: user.id, email: user.email, displayName: user.displayName, role: user.role };
}

export function registerAccount(email: string, displayName: string, password: string, role: UserRole): UserSession {
  const db = getDb();
  const cleanEmail = email.trim().toLowerCase();
  if (db.users.some((u) => u.email === cleanEmail)) {
    throw new Error('An account with this email already exists.');
  }
  // Never allow self-registering as administrator directly
  const safeRole: UserRole =
    role === 'researcher' || role === 'contributor' || role === 'registered' ? role : 'registered';
  const user: StoredUser = {
    id: `usr-${crypto.randomUUID()}`,
    email: cleanEmail,
    displayName: displayName.trim() || cleanEmail.split('@')[0],
    role: safeRole,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  saveDb();
  return { id: user.id, email: user.email, displayName: user.displayName, role: user.role };
}

export function authenticateUser(email: string, password: string): UserSession | null {
  const db = getDb();
  const cleanEmail = email.trim().toLowerCase();

  // Optional env passcode override for administrator access
  if (
    process.env.ADMIN_PASSCODE &&
    process.env.ADMIN_PASSCODE.trim().length > 0 &&
    password === process.env.ADMIN_PASSCODE
  ) {
    return {
      id: 'usr-env-admin',
      email: cleanEmail || 'admin@universalknowledge.org',
      displayName: 'Environment Administrator',
      role: 'administrator',
    };
  }

  const found = db.users.find((u) => u.email === cleanEmail);
  if (!found) return null;
  if (!verifyPassword(password, found.passwordHash)) return null;
  return {
    id: found.id,
    email: found.email,
    displayName: found.displayName,
    role: found.role,
  };
}

export function getWorkspace(userId: string): WorkspaceState {
  const db = getDb();
  const key = userId || 'default';
  if (!db.workspaces[key]) {
    db.workspaces[key] = structuredClone(db.workspaces['default']);
    saveDb();
  }
  return db.workspaces[key];
}

export function ensureStudyRoom(roomId: string, name?: string, topicFocus?: string): StudyRoomState {
  const db = getDb();
  if (!db.studyRooms || typeof db.studyRooms !== 'object') {
    db.studyRooms = createSeedStudyRooms();
  }
  const cleanId =
    roomId
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 48) || 'quantum-foundations';

  if (!db.studyRooms[cleanId]) {
    const label =
      name?.trim() ||
      cleanId
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
    db.studyRooms[cleanId] = {
      id: cleanId,
      name: label,
      topicFocus: topicFocus?.trim() || 'Interdisciplinary shared research notes & spaced-repetition deck',
      notes: [],
      flashcards: [],
      updatedAt: Date.now(),
    };
    saveDb();
  }
  return db.studyRooms[cleanId];
}

// Semantic-style weighted search across repository entities (handles typos via fuzzy bigram similarity)
function bigrams(str: string): Set<string> {
  const s = str.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  const set = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) {
    set.add(s.slice(i, i + 2));
  }
  return set;
}

function similarity(a: string, b: string): number {
  const bgA = bigrams(a);
  const bgB = bigrams(b);
  if (bgA.size === 0 || bgB.size === 0) return 0;
  let overlap = 0;
  for (const g of bgA) {
    if (bgB.has(g)) overlap++;
  }
  return (2 * overlap) / (bgA.size + bgB.size);
}

const SYNONYMS: Record<string, string[]> = {
  ai: ['artificial intelligence', 'machine learning', 'deep learning', 'neural', 'agi'],
  brain: ['neuroscience', 'neurons', 'consciousness', 'cortical', 'synapses'],
  dna: ['genetics', 'evolution', 'crispr', 'synthetic biology', 'genome'],
  space: ['cosmology', 'black holes', 'relativity', 'universe', 'astrophysics'],
  math: ['mathematics', 'information theory', 'game theory', 'entropy', 'probability'],
  quantum: ['quantum mechanics', 'quantum computing', 'qubits', 'schrodinger', 'entanglement'],
  law: ['constitutional', 'governance', 'rights', 'policy'],
  economy: ['macroeconomics', 'monetary', 'inflation', 'markets', 'game theory'],
};

export function searchRepository(query: string, disciplineFilter?: string) {
  const db = getDb();
  const q = query.trim().toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  const expandedTokens = new Set<string>(tokens);
  for (const t of tokens) {
    if (SYNONYMS[t]) {
      for (const syn of SYNONYMS[t]) expandedTokens.add(syn);
    }
  }

  const scoreText = (haystack: string, weight = 1): number => {
    const lower = haystack.toLowerCase();
    let score = 0;
    if (q && lower.includes(q)) score += 12 * weight;
    for (const tok of expandedTokens) {
      if (lower.includes(tok)) score += 5 * weight;
    }
    if (score === 0 && q.length >= 4) {
      const sim = similarity(q, lower.slice(0, 120));
      if (sim > 0.35) score += sim * 6 * weight;
    }
    return score;
  };

  const articles = db.articles
    .filter((a) => !disciplineFilter || disciplineFilter === 'all' || a.disciplineId === disciplineFilter)
    .map((a) => {
      const s =
        scoreText(a.title, 3) +
        scoreText(a.shortDefinition, 2) +
        scoreText(a.detailedExplanation, 1) +
        scoreText(a.topicPath.join(' '), 2) +
        scoreText(a.importantContributors.map((c) => c.name).join(' '), 1.5);
      return { item: a, score: s };
    })
    .filter((x) => !q || x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.item);

  const papers = db.researchPapers
    .filter((p) => !disciplineFilter || disciplineFilter === 'all' || p.discipline.toLowerCase().includes(disciplineFilter.replace('disc-', '').replace('-', ' ')))
    .map((p) => ({
      item: p,
      score: scoreText(p.title, 3) + scoreText(p.abstract, 1.5) + scoreText(p.keywords.join(' '), 2),
    }))
    .filter((x) => !q || x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.item);

  const timeline = db.timelineEvents
    .filter((t) => !disciplineFilter || disciplineFilter === 'all' || t.disciplineId === disciplineFilter)
    .map((t) => ({
      item: t,
      score: scoreText(t.title, 3) + scoreText(t.description, 1.5) + scoreText(t.personOrGroup, 2),
    }))
    .filter((x) => !q || x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.item);

  const topics: { disciplineId: string; disciplineName: string; subdisciplineName: string; topic: string }[] = [];
  for (const d of db.disciplines) {
    if (disciplineFilter && disciplineFilter !== 'all' && d.id !== disciplineFilter) continue;
    for (const sub of d.subdisciplines) {
      for (const topic of sub.topics) {
        if (!q || scoreText(`${topic} ${sub.name} ${d.name}`, 1) > 0) {
          topics.push({
            disciplineId: d.id,
            disciplineName: d.name,
            subdisciplineName: sub.name,
            topic,
          });
        }
      }
    }
  }

  return {
    articles,
    papers,
    timeline,
    topics: topics.slice(0, 24),
  };
}

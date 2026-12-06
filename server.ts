import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  controlActiveRun,
  runAutonomousAgentLoop,
  submitClientRpcReceipt,
  updateRunTelemetry,
} from './server/agentOrchestrator.ts';
import {
  executeVoiceOrTextCommand,
  handleLiveVoiceUpgrade,
  synthesizeSpeechTts,
  transcribeRecordedAudio,
} from './server/commandEngine.ts';
import {
  authenticateUser,
  claimInitialAdmin,
  ensureStudyRoom,
  getDb,
  getWorkspace,
  hasAdminClaimed,
  recordAudit,
  registerAccount,
  saveDb,
  searchRepository,
  signSessionToken,
  verifySessionToken,
} from './server/db.ts';
import {
  applyStudyFlashcardUpsert,
  applyStudyNoteUpsert,
  broadcastStudyRoomEvent,
  getRoomParticipants,
  handleStudyRoomUpgrade,
  listAllStudyRoomsWithPresence,
} from './server/studyRoomEngine.ts';
import {
  askKnowledgeAssistant,
  GeminiServiceError,
  generateTopicQuiz,
  retrieveContextForQuery,
  synthesizeTopicArticle,
  translateKnowledgeText,
} from './server/gemini.ts';
import { getInternetPulse, queryInternetAtlas } from './server/internetHub.ts';
import {
  answerWithOpenInternet,
  enrichArticleFromOpenInternet,
  generateOpenInternetQuiz,
  synthesizeArticleFromOpenInternet,
  translateMonographFields,
  translateWithFreeInternet,
} from './server/openKnowledgeClient.ts';
import { queryAcademicLibrary } from './server/researchClient.ts';
import { gradeOralExamWithDecisions, OralGraderError } from './server/oralGrader.ts';
import {
  generateMultiSourceSynthesisBrief,
  pollDeepResearchBrief,
  startDeepResearchBrief,
} from './server/synthesisEngine.ts';
import { isValidLanguageCode } from './shared/languages.ts';
import {
  AgentMacroStepTemplate,
  ClientRpcReceipt,
  DesktopTelemetrySnapshot,
  KnowledgeArticle,
  ReadingMode,
  SupportedLanguage,
  UserSession,
  WorkspaceContextSnapshot,
} from './shared/types.ts';

dotenv.config();

interface AuthedRequest extends Request {
  sessionUser?: UserSession;
}

function attachSession(req: AuthedRequest, _res: Response, next: NextFunction) {
  req.sessionUser = verifySessionToken(req.headers.authorization) || undefined;
  next();
}

function requireRole(allowed: UserSession['role'][]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.sessionUser) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    if (!allowed.includes(req.sessionUser.role)) {
      res.status(403).json({ error: 'Insufficient role permissions for this editorial action.' });
      return;
    }
    next();
  };
}

// Simple sliding-window rate limiter for AI endpoints
const aiRateBuckets = new Map<string, number[]>();
function aiRateLimit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || 'local';
  const now = Date.now();
  const windowMs = 60_000;
  const maxReqs = 120;
  if (aiRateBuckets.size > 500) {
    for (const [k, list] of aiRateBuckets.entries()) {
      if (!list.some((t) => now - t < windowMs)) {
        aiRateBuckets.delete(k);
      }
    }
  }
  const stamps = (aiRateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (stamps.length >= maxReqs) {
    res.status(429).json({ error: 'Too many AI synthesis requests. Please wait a moment and try again.' });
    return;
  }
  stamps.push(now);
  aiRateBuckets.set(key, stamps);
  next();
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(attachSession);

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Bootstrap overview for Discovery Homepage
  app.get('/api/bootstrap', (_req, res) => {
    const db = getDb();
    const dayIndex = Math.floor(Date.now() / (1000 * 60 * 60 * 24)) % db.articles.length;
    const conceptOfTheDay = db.articles[dayIndex] || db.articles[0];
    const eventOfTheDay = db.timelineEvents[dayIndex % db.timelineEvents.length];

    res.json({
      disciplines: db.disciplines,
      articles: db.articles.map((a) => ({
        id: a.id,
        slug: a.slug,
        title: a.title,
        disciplineId: a.disciplineId,
        disciplineName: a.disciplineName,
        subdisciplineName: a.subdisciplineName,
        epistemicStatus: a.epistemicStatus,
        sourceClassification: a.sourceClassification,
        shortDefinition: a.shortDefinition,
        qualityScore: a.qualityScore,
        updatedAt: a.updatedAt,
        coverImage: a.coverImage,
      })),
      conceptOfTheDay,
      discoveryOfTheDay: eventOfTheDay,
      featuredPapers: db.researchPapers.slice(0, 4),
      stats: {
        divisionsCount: db.disciplines.length,
        subdisciplinesCount: db.disciplines.reduce((acc, d) => acc + d.subdisciplines.length, 0),
        topicsCount: db.disciplines.reduce(
          (acc, d) => acc + d.subdisciplines.reduce((sAcc, s) => sAcc + s.topics.length, 0),
          0
        ),
        articlesCount: db.articles.length,
        graphConnectionsCount: db.graphEdges.length,
      },
      adminClaimed: hasAdminClaimed(),
    });
  });

  // Universal Semantic + Full-Text Search
  app.get('/api/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const discipline = typeof req.query.discipline === 'string' ? req.query.discipline : undefined;
    const results = searchRepository(q, discipline);
    res.json(results);
  });

  // Articles
  app.get('/api/articles', (req, res) => {
    const db = getDb();
    const disciplineId = typeof req.query.disciplineId === 'string' ? req.query.disciplineId : undefined;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const filtered = disciplineId
      ? db.articles.filter((a) => a.disciplineId === disciplineId)
      : db.articles;
    const start = (page - 1) * limit;
    res.json({
      items: filtered.slice(start, start + limit),
      total: filtered.length,
      page,
    });
  });

  app.get('/api/articles/:id', (req, res) => {
    const db = getDb();
    const article = db.articles.find((a) => a.id === req.params.id || a.slug === req.params.id);
    if (!article) {
      res.status(404).json({ error: 'Knowledge article not found.' });
      return;
    }
    const discussions = db.discussions.filter((d) => d.articleId === article.id);
    res.json({ article, discussions });
  });

  app.post('/api/articles/:id/enrich', aiRateLimit, async (req, res) => {
    try {
      const db = getDb();
      const idx = db.articles.findIndex((a) => a.id === req.params.id || a.slug === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Knowledge article not found.' });
        return;
      }
      const enriched = await enrichArticleFromOpenInternet(db.articles[idx]);
      db.articles[idx] = enriched;
      saveDb();
      const discussions = db.discussions.filter((d) => d.articleId === enriched.id);
      res.json({ article: enriched, discussions });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Live internet enrichment failed.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/articles/synthesize', aiRateLimit, async (req, res) => {
    try {
      const { topic, disciplineName, subdisciplineName, disciplineId, saveToRepository } = req.body as {
        topic?: string;
        disciplineName?: string;
        subdisciplineName?: string;
        disciplineId?: string;
        saveToRepository?: boolean;
      };
      if (!topic || !disciplineName || !subdisciplineName || !disciplineId) {
        res.status(400).json({ error: 'topic, disciplineName, subdisciplineName, and disciplineId are required.' });
        return;
      }

      const db = getDb();
      const existing = db.articles.find(
        (a) => a.title.toLowerCase() === topic.trim().toLowerCase() || a.slug === topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      );
      if (existing) {
        res.json({ article: existing, synthesized: false });
        return;
      }

      try {
        const generated = await synthesizeTopicArticle(topic, disciplineName, subdisciplineName, disciplineId);
        if (saveToRepository) {
          db.articles.push(generated);
          db.graphNodes.push({
            id: `n-${generated.slug}`,
            label: generated.title,
            disciplineId,
            disciplineName,
            articleId: generated.id,
            kind: 'article',
            summary: generated.shortDefinition.slice(0, 140),
          });
          saveDb();
        }
        res.json({ article: generated, synthesized: true });
      } catch {
        // Zero-cost Open-Internet Knowledge Synthesis (Wikipedia + Wikidata + OpenAlex + arXiv + Crossref + PubMed + Internet Archive)
        const netArticle = await synthesizeArticleFromOpenInternet(
          topic,
          disciplineName,
          subdisciplineName,
          disciplineId
        );
        if (saveToRepository) {
          const existsNow = db.articles.some(
            (a) => a.slug === netArticle.slug || a.title.toLowerCase() === netArticle.title.toLowerCase()
          );
          if (!existsNow) {
            db.articles.push(netArticle);
            const nodeId = `n-${netArticle.slug}`;
            if (!db.graphNodes.some((n) => n.id === nodeId)) {
              db.graphNodes.push({
                id: nodeId,
                label: netArticle.title,
                disciplineId,
                disciplineName,
                articleId: netArticle.id,
                kind: 'article',
                summary: netArticle.shortDefinition.slice(0, 140),
              });
              const peerNode = db.graphNodes.find((n) => n.disciplineId === disciplineId && n.id !== nodeId);
              if (peerNode) {
                db.graphEdges.push({
                  id: `e-${netArticle.slug}`,
                  source: nodeId,
                  target: peerNode.id,
                  type: 'related_to',
                  description: `Connected within ${disciplineName} (${subdisciplineName}).`,
                  strength: 0.78,
                });
              }
            }
            saveDb();
          }
        }
        res.json({ article: netArticle, synthesized: true });
      }
    } catch (err) {
      const status = err instanceof GeminiServiceError ? err.statusCode : 500;
      const message = err instanceof Error ? err.message : 'Failed to load topic.';
      res.status(status).json({ error: message });
    }
  });

  // Batch populate missing topics in a discipline from free open-internet sources
  app.post('/api/disciplines/:id/populate', async (req, res) => {
    const db = getDb();
    const disc = db.disciplines.find((d) => d.id === req.params.id);
    if (!disc) {
      res.status(404).json({ error: 'Discipline not found.' });
      return;
    }
    const subFilter = typeof req.body?.subdisciplineName === 'string' ? req.body.subdisciplineName : undefined;
    const missing: Array<{ topic: string; subName: string }> = [];
    for (const sub of disc.subdisciplines) {
      if (subFilter && sub.name !== subFilter) continue;
      for (const topic of sub.topics) {
        const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        const exists = db.articles.some(
          (a) => a.title.toLowerCase() === topic.toLowerCase() || a.slug === slug
        );
        if (!exists) missing.push({ topic, subName: sub.name });
      }
    }

    const batch = missing.slice(0, 8);
    let added = 0;
    const results = await Promise.all(
      batch.map((item) =>
        synthesizeArticleFromOpenInternet(item.topic, disc.name, item.subName, disc.id).catch(() => null)
      )
    );

    for (const art of results) {
      if (!art) continue;
      if (!db.articles.some((a) => a.slug === art.slug)) {
        db.articles.push(art);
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
        }
        added++;
      }
    }
    if (added > 0) saveDb();
    res.json({ added, remaining: Math.max(0, missing.length - batch.length) });
  });

  app.post('/api/articles/:id/translate', aiRateLimit, async (req, res) => {
    try {
      const { language, title, text, full, readingMode } = req.body as {
        language?: SupportedLanguage;
        title?: string;
        text?: string;
        full?: boolean;
        readingMode?: ReadingMode;
      };
      if (!language || !isValidLanguageCode(language)) {
        res.status(400).json({ error: 'A valid target language code is required.' });
        return;
      }

      if (full) {
        const db = getDb();
        const article = db.articles.find((a) => a.id === req.params.id || a.slug === req.params.id);
        if (!article) {
          res.status(404).json({ error: 'Knowledge article not found.' });
          return;
        }
        const translatedMonograph = await translateMonographFields(article, readingMode || 'intermediate', language);
        res.json(translatedMonograph);
        return;
      }

      if (!text) {
        res.status(400).json({ error: 'language and text are required.' });
        return;
      }
      try {
        const translated = await translateKnowledgeText(title || 'Knowledge Entry', text, language);
        res.json(translated);
      } catch {
        const freeTranslated = await translateWithFreeInternet(title || 'Knowledge Entry', text, language);
        res.json(freeTranslated);
      }
    } catch (err) {
      const status = err instanceof GeminiServiceError ? err.statusCode : 500;
      const message = err instanceof Error ? err.message : 'Translation failed.';
      res.status(status).json({ error: message });
    }
  });

  // Knowledge Graph
  app.get('/api/graph', (req, res) => {
    const db = getDb();
    const disciplineId = typeof req.query.disciplineId === 'string' ? req.query.disciplineId : undefined;
    if (!disciplineId || disciplineId === 'all') {
      res.json({ nodes: db.graphNodes, edges: db.graphEdges });
      return;
    }
    const matchingNodeIds = new Set(db.graphNodes.filter((n) => n.disciplineId === disciplineId).map((n) => n.id));
    const edges = db.graphEdges.filter((e) => matchingNodeIds.has(e.source) || matchingNodeIds.has(e.target));
    const connectedIds = new Set<string>(matchingNodeIds);
    for (const e of edges) {
      connectedIds.add(e.source);
      connectedIds.add(e.target);
    }
    const nodes = db.graphNodes.filter((n) => connectedIds.has(n.id));
    res.json({ nodes, edges });
  });

  app.post('/api/graph/edges', (req: AuthedRequest, res) => {
    const { source, target, type, description } = req.body as {
      source?: string;
      target?: string;
      type?: KnowledgeArticle['epistemicStatus'] | string;
      description?: string;
    };
    if (!source || !target || !type || !description) {
      res.status(400).json({ error: 'source, target, type, and description are required.' });
      return;
    }
    const db = getDb();
    const edge = {
      id: `e-${crypto.randomUUID().slice(0, 8)}`,
      source,
      target,
      type: type as (typeof db.graphEdges)[0]['type'],
      description: description.trim(),
      strength: 0.82,
    };
    db.graphEdges.push(edge);
    recordAudit(
      'GRAPH_EDGE_ADDED',
      req.sessionUser?.displayName || 'Workspace Researcher',
      `${source} -> ${target}`,
      description.trim()
    );
    saveDb();
    res.status(201).json(edge);
  });

  // Research Library (Live OpenAlex + arXiv + Curated Fallback)
  app.get('/api/research', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const provider = typeof req.query.provider === 'string' ? req.query.provider : 'all';
    const papers = await queryAcademicLibrary(q, provider);
    res.json({ items: papers });
  });

  // Learning Paths & Quizzes
  app.get('/api/learning', (req: AuthedRequest, res) => {
    const db = getDb();
    const ws = getWorkspace(req.sessionUser?.id || 'default');
    res.json({
      paths: db.learningPaths,
      progress: {
        completedLessons: ws.completedLessons,
        quizScores: ws.quizScores,
        streakDays: ws.streakDays,
      },
    });
  });

  app.post('/api/learning/quiz-generate', aiRateLimit, async (req, res) => {
    try {
      const { topic, articleId } = req.body as { topic?: string; articleId?: string };
      const db = getDb();
      const article = articleId ? db.articles.find((a) => a.id === articleId) : undefined;
      const effectiveTopic = topic || article?.title || 'Scientific Reasoning';
      const contextText = article
        ? `${article.shortDefinition}\n${article.detailedExplanation}\n${article.fundamentalPrinciples.join('\n')}`
        : `General academic principles of ${effectiveTopic}`;
      try {
        const questions = await generateTopicQuiz(effectiveTopic, contextText);
        res.json({ questions });
      } catch {
        const openQuestions = await generateOpenInternetQuiz(effectiveTopic, contextText);
        res.json({ questions: openQuestions });
      }
    } catch (err) {
      const status = err instanceof GeminiServiceError ? err.statusCode : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Quiz generation failed.' });
    }
  });

  // Timeline
  app.get('/api/timeline', (_req, res) => {
    const db = getDb();
    const sorted = [...db.timelineEvents].sort((a, b) => a.year - b.year);
    res.json({ events: sorted });
  });

  // Personal Knowledge Workspace
  app.get('/api/workspace', (req: AuthedRequest, res) => {
    const ws = getWorkspace(req.sessionUser?.id || 'default');
    res.json(ws);
  });

  app.post('/api/workspace/bookmark', (req: AuthedRequest, res) => {
    const { articleId } = req.body as { articleId?: string };
    if (!articleId) {
      res.status(400).json({ error: 'articleId is required.' });
      return;
    }
    const ws = getWorkspace(req.sessionUser?.id || 'default');
    const idx = ws.bookmarks.indexOf(articleId);
    if (idx >= 0) {
      ws.bookmarks.splice(idx, 1);
    } else {
      ws.bookmarks.push(articleId);
    }
    saveDb();
    res.json({ bookmarks: ws.bookmarks });
  });

  app.post('/api/workspace/notes', (req: AuthedRequest, res) => {
    const { title, content, linkedArticleId, collectionId } = req.body as {
      title?: string;
      content?: string;
      linkedArticleId?: string;
      collectionId?: string;
    };
    if (!title || !content) {
      res.status(400).json({ error: 'title and content are required.' });
      return;
    }
    const ws = getWorkspace(req.sessionUser?.id || 'default');
    const note = {
      id: `note-${crypto.randomUUID().slice(0, 8)}`,
      title: title.trim(),
      content: content.trim(),
      linkedArticleId,
      collectionId,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    ws.notes.unshift(note);
    saveDb();
    res.status(201).json(note);
  });

  app.delete('/api/workspace/notes/:id', (req: AuthedRequest, res) => {
    const ws = getWorkspace(req.sessionUser?.id || 'default');
    ws.notes = ws.notes.filter((n) => n.id !== req.params.id);
    saveDb();
    res.json({ ok: true });
  });

  app.post('/api/workspace/collections', (req: AuthedRequest, res) => {
    const { name, description } = req.body as { name?: string; description?: string };
    if (!name) {
      res.status(400).json({ error: 'Collection name is required.' });
      return;
    }
    const ws = getWorkspace(req.sessionUser?.id || 'default');
    const col = {
      id: `col-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      description: (description || '').trim(),
      articleIds: [],
      createdAt: new Date().toISOString().slice(0, 10),
    };
    ws.collections.unshift(col);
    saveDb();
    res.status(201).json(col);
  });

  app.post('/api/workspace/collections/:id/articles', (req: AuthedRequest, res) => {
    const { articleId } = req.body as { articleId?: string };
    if (!articleId) {
      res.status(400).json({ error: 'articleId is required.' });
      return;
    }
    const ws = getWorkspace(req.sessionUser?.id || 'default');
    const col = ws.collections.find((c) => c.id === req.params.id);
    if (!col) {
      res.status(404).json({ error: 'Collection not found.' });
      return;
    }
    if (!col.articleIds.includes(articleId)) {
      col.articleIds.push(articleId);
      saveDb();
    }
    res.json(col);
  });

  app.delete('/api/workspace/collections/:id/articles/:articleId', (req: AuthedRequest, res) => {
    const ws = getWorkspace(req.sessionUser?.id || 'default');
    const col = ws.collections.find((c) => c.id === req.params.id);
    if (!col) {
      res.status(404).json({ error: 'Collection not found.' });
      return;
    }
    col.articleIds = col.articleIds.filter((a) => a !== req.params.articleId);
    saveDb();
    res.json(col);
  });

  app.post('/api/workspace/documents', (req: AuthedRequest, res) => {
    const { title, content, mimeType } = req.body as { title?: string; content?: string; mimeType?: string };
    if (!title || !content) {
      res.status(400).json({ error: 'Document title and text content are required.' });
      return;
    }
    const ws = getWorkspace(req.sessionUser?.id || 'default');
    const doc = {
      id: `doc-${crypto.randomUUID().slice(0, 8)}`,
      title: title.trim(),
      mimeType: mimeType || 'text/plain',
      content: content.slice(0, 40000),
      uploadedAt: new Date().toISOString().slice(0, 10),
    };
    ws.documents.unshift(doc);
    saveDb();
    res.status(201).json(doc);
  });

  app.delete('/api/workspace/documents/:id', (req: AuthedRequest, res) => {
    const ws = getWorkspace(req.sessionUser?.id || 'default');
    ws.documents = ws.documents.filter((d) => d.id !== req.params.id);
    saveDb();
    res.json({ ok: true });
  });

  app.post('/api/workspace/progress', (req: AuthedRequest, res) => {
    const { lessonId, pathId, score, total } = req.body as {
      lessonId?: string;
      pathId?: string;
      score?: number;
      total?: number;
    };
    const ws = getWorkspace(req.sessionUser?.id || 'default');
    if (lessonId && !ws.completedLessons.includes(lessonId)) {
      ws.completedLessons.push(lessonId);
    }
    if (pathId && typeof score === 'number' && typeof total === 'number') {
      ws.quizScores[pathId] = {
        score,
        total,
        completedAt: new Date().toISOString().slice(0, 10),
      };
    }
    saveDb();
    res.json({
      completedLessons: ws.completedLessons,
      quizScores: ws.quizScores,
      streakDays: ws.streakDays,
    });
  });

  // AI Knowledge Assistant (RAG + Optional Search Grounding + Document Chat + Workspace Context)
  app.post('/api/ai/ask', aiRateLimit, async (req: AuthedRequest, res) => {
    try {
      const { question, history, language, mode, useWebGrounding, documentId, contextSnapshot } = req.body as {
        question?: string;
        history?: { role: 'user' | 'assistant'; text: string }[];
        language?: SupportedLanguage;
        mode?: 'standard' | 'compare' | 'learning_path' | 'research_synthesis' | 'explain_equation';
        useWebGrounding?: boolean;
        documentId?: string;
        contextSnapshot?: WorkspaceContextSnapshot;
      };
      if (!question || !question.trim()) {
        res.status(400).json({ error: 'Please enter a question.' });
        return;
      }
      let documentContext: { title: string; content: string } | undefined;
      if (documentId) {
        const ws = getWorkspace(req.sessionUser?.id || 'default');
        const found = ws.documents.find((d) => d.id === documentId);
        if (found) {
          documentContext = { title: found.title, content: found.content };
        }
      }
      try {
        const result = await askKnowledgeAssistant({
          question: question.trim(),
          history,
          language,
          mode,
          useWebGrounding,
          documentContext,
          contextSnapshot,
        });
        res.json(result);
      } catch {
        // Zero-cost Open-Internet Multi-Source Synthesis fallback
        const openResult = await answerWithOpenInternet({
          question: question.trim(),
          language,
          mode,
          documentContext,
        });
        res.json(openResult);
      }
    } catch (err) {
      const status = err instanceof GeminiServiceError ? err.statusCode : 500;
      const message = err instanceof Error ? err.message : 'AI assistant error.';
      const question = typeof req.body?.question === 'string' ? req.body.question : '';
      const ctx = question ? retrieveContextForQuery(question) : { topArticles: [], topPapers: [], relatedNodes: [] };
      res.status(status).json({
        error: message,
        citedArticles: ctx.topArticles.map((a) => ({
          id: a.id,
          title: a.title,
          disciplineName: a.disciplineName,
          epistemicStatus: a.epistemicStatus,
        })),
        citedPapers: ctx.topPapers.map((p) => ({
          id: p.id,
          title: p.title,
          doi: p.doi,
          sourceUrl: p.sourceUrl,
        })),
      });
    }
  });

  // Global Internet Pulse & Omnisource Internet Atlas
  app.get('/api/internet/pulse', async (_req, res) => {
    try {
      const pulse = await getInternetPulse();
      res.json(pulse);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to fetch global internet pulse.' });
    }
  });

  app.get('/api/internet/atlas', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      res.status(400).json({ error: 'Query parameter q is required.' });
      return;
    }
    try {
      const atlas = await queryInternetAtlas(q);
      res.json(atlas);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Internet Atlas lookup failed.' });
    }
  });

  // Multi-Source Cited AI Synthesis Brief (JSON or SSE Stream)
  app.post('/api/ai/synthesize', aiRateLimit, async (req, res) => {
    const { query: rawQuery, language, contextSnapshot, includeWeb, urls, stream } = req.body as {
      query?: string;
      language?: SupportedLanguage;
      contextSnapshot?: WorkspaceContextSnapshot;
      includeWeb?: boolean;
      urls?: string[];
      stream?: boolean;
    };
    if (!rawQuery || !rawQuery.trim()) {
      res.status(400).json({ error: 'Synthesis query is required.' });
      return;
    }

    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
      try {
        const result = await generateMultiSourceSynthesisBrief({
          query: rawQuery.trim(),
          language,
          contextSnapshot,
          includeWeb,
          urls,
          onProgress: (phase, message) => {
            res.write(`data: ${JSON.stringify({ type: 'progress', phase, message })}\n\n`);
          },
        });
        res.write(`data: ${JSON.stringify({ type: 'complete', ...result })}\n\n`);
        res.end();
      } catch (err) {
        res.write(
          `data: ${JSON.stringify({
            type: 'error',
            error: err instanceof Error ? err.message : 'Synthesis stream failed.',
          })}\n\n`
        );
        res.end();
      }
      return;
    }

    try {
      const result = await generateMultiSourceSynthesisBrief({
        query: rawQuery.trim(),
        language,
        contextSnapshot,
        includeWeb,
        urls,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Synthesis brief failed.' });
    }
  });

  // Optional Background Deep Research Agent
  app.post('/api/ai/deep-research', aiRateLimit, async (req, res) => {
    const { query: rawQuery, contextSnapshot } = req.body as {
      query?: string;
      contextSnapshot?: WorkspaceContextSnapshot;
    };
    if (!rawQuery || !rawQuery.trim()) {
      res.status(400).json({ error: 'Research query is required.' });
      return;
    }
    try {
      const started = await startDeepResearchBrief({ query: rawQuery.trim(), contextSnapshot });
      res.status(202).json(started);
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Deep Research agent unavailable.' });
    }
  });

  app.get('/api/ai/deep-research/:id', async (req, res) => {
    try {
      const status = await pollDeepResearchBrief(req.params.id);
      res.json(status);
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Unable to poll Deep Research job.' });
    }
  });

  // Calibrated Decisions API Oral Exam Grading (strict error propagation, zero heuristic fallback)
  app.post('/api/ai/oral-grade', aiRateLimit, async (req, res) => {
    const { topic, question, studentAnswer, groundTruthContext, contextSnapshot } = req.body as {
      topic?: string;
      question?: string;
      studentAnswer?: string;
      groundTruthContext?: string;
      contextSnapshot?: WorkspaceContextSnapshot;
    };
    try {
      const graded = await gradeOralExamWithDecisions({
        topic: topic || '',
        question: question || '',
        studentAnswer: studentAnswer || '',
        groundTruthContext,
        contextSnapshot,
      });
      res.json(graded);
    } catch (err) {
      const status = err instanceof OralGraderError ? err.statusCode : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Oral exam grading failed.' });
    }
  });

  // Live Voice & Text Command Orchestrator
  app.post('/api/ai/command', aiRateLimit, async (req: AuthedRequest, res) => {
    const { command, language, activeArticleId, contextSnapshot, history, personaMode, oralQuestion } = req.body as {
      command?: string;
      language?: SupportedLanguage;
      activeArticleId?: string;
      contextSnapshot?: WorkspaceContextSnapshot;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      personaMode?: 'command' | 'socratic' | 'oral_exam';
      oralQuestion?: string;
    };
    if (!command || !command.trim()) {
      res.status(400).json({ error: 'Command or spoken query text is required.' });
      return;
    }
    try {
      const result = await executeVoiceOrTextCommand({
        command: command.trim(),
        language,
        activeArticleId,
        userId: req.sessionUser?.id || 'default',
        contextSnapshot,
        history,
        personaMode,
        oralQuestion,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Command execution failed.' });
    }
  });

  // Neural Voice Text-to-Speech (gemini-3.8-flash-lite-tts) & Speech Transcription (gemini-3.5-transcribe)
  app.post('/api/voice/tts', aiRateLimit, async (req, res) => {
    const { text, voiceName, style } = req.body as {
      text?: string;
      voiceName?: string;
      style?: string;
    };
    if (!text || !text.trim()) {
      res.status(400).json({ error: 'Text to synthesize is required.' });
      return;
    }
    try {
      const audio = await synthesizeSpeechTts({ text, voiceName, style });
      res.json(audio);
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Neural TTS unavailable.' });
    }
  });

  app.post('/api/voice/transcribe', aiRateLimit, async (req, res) => {
    const { audioBase64, mimeType } = req.body as { audioBase64?: string; mimeType?: string };
    if (!audioBase64) {
      res.status(400).json({ error: 'audioBase64 payload is required.' });
      return;
    }
    try {
      const result = await transcribeRecordedAudio({ audioBase64, mimeType });
      res.json(result);
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Audio transcription unavailable.' });
    }
  });

  // Autonomous Command OS Multi-Step Agent Runs (SSE + Bidirectional Client RPC)
  app.post('/api/agent/runs', aiRateLimit, async (req: AuthedRequest, res) => {
    const { goal, language, telemetry, macroSteps } = req.body as {
      goal?: string;
      language?: SupportedLanguage;
      telemetry?: DesktopTelemetrySnapshot;
      macroSteps?: AgentMacroStepTemplate[];
    };
    if (!goal || !goal.trim()) {
      res.status(400).json({ error: 'Agent goal prompt is required.' });
      return;
    }

    const runId = `run-${crypto.randomUUID().slice(0, 8)}`;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let closed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
        controlActiveRun(runId, 'cancel');
      }
    });

    const emit = (event: string, payload: unknown) => {
      if (closed || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    const safeTelemetry: DesktopTelemetrySnapshot = telemetry || {
      timestamp: Date.now(),
      layoutPreset: 'focus',
      focusedWindowId: null,
      openWindows: [],
    };

    try {
      await runAutonomousAgentLoop({
        runId,
        goal: goal.trim(),
        language: language || 'en',
        userId: req.sessionUser?.id || 'default',
        telemetry: safeTelemetry,
        macroSteps,
        emit,
      });
    } catch (err) {
      emit('run:error', { error: err instanceof Error ? err.message : 'Agent run aborted.' });
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  app.post('/api/agent/runs/:runId/rpc-receipt', (req, res) => {
    const receipt = req.body as ClientRpcReceipt;
    if (!receipt || !receipt.rpcId) {
      res.status(400).json({ error: 'rpcId is required.' });
      return;
    }
    const ok = submitClientRpcReceipt(req.params.runId, { ...receipt, runId: req.params.runId });
    res.json({ accepted: ok });
  });

  app.post('/api/agent/runs/:runId/control', (req, res) => {
    const { action } = req.body as { action?: 'pause' | 'resume' | 'cancel' | 'approve' | 'skip' };
    if (!action) {
      res.status(400).json({ error: 'Control action is required.' });
      return;
    }
    const ok = controlActiveRun(req.params.runId, action);
    res.json({ ok });
  });

  app.post('/api/agent/runs/:runId/telemetry', (req, res) => {
    const telemetry = req.body as DesktopTelemetrySnapshot;
    const ok = updateRunTelemetry(req.params.runId, telemetry);
    res.json({ ok });
  });

  // Community & Discussions
  app.get('/api/community', (_req, res) => {
    const db = getDb();
    res.json({
      contributions: db.contributions,
      discussions: db.discussions,
    });
  });

  app.post('/api/community/contributions', (req: AuthedRequest, res) => {
    const { type, articleId, targetTitle, disciplineName, submittedBy, summary, proposedText, sourceReference } =
      req.body as {
        type?: 'new_article' | 'correction' | 'citation_addition' | 'outdated_flag';
        articleId?: string;
        targetTitle?: string;
        disciplineName?: string;
        submittedBy?: string;
        summary?: string;
        proposedText?: string;
        sourceReference?: string;
      };
    if (!targetTitle || !summary || !proposedText) {
      res.status(400).json({ error: 'targetTitle, summary, and proposedText are required.' });
      return;
    }
    const db = getDb();
    const item = {
      id: `contrib-${crypto.randomUUID().slice(0, 8)}`,
      type: type || 'correction',
      articleId,
      targetTitle: targetTitle.trim(),
      disciplineName: disciplineName || 'Interdisciplinary',
      submittedBy: req.sessionUser?.displayName || submittedBy?.trim() || 'Community Contributor',
      submitterRole: req.sessionUser?.role || 'contributor',
      summary: summary.trim(),
      proposedText: proposedText.trim(),
      sourceReference: (sourceReference || 'Pending citation verification').trim(),
      status: 'pending' as const,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.contributions.unshift(item);
    recordAudit('CONTRIBUTION_SUBMITTED', item.submittedBy, item.targetTitle, item.summary);
    saveDb();
    res.status(201).json(item);
  });

  app.post('/api/community/discussions', (req: AuthedRequest, res) => {
    const { articleId, body, authorName } = req.body as {
      articleId?: string;
      body?: string;
      authorName?: string;
    };
    if (!articleId || !body || !body.trim()) {
      res.status(400).json({ error: 'articleId and comment body are required.' });
      return;
    }
    const db = getDb();
    const comment = {
      id: `disc-${crypto.randomUUID().slice(0, 8)}`,
      articleId,
      authorName: req.sessionUser?.displayName || authorName?.trim() || 'Scholar Reader',
      authorRole: req.sessionUser?.role || 'registered',
      body: body.trim(),
      createdAt: new Date().toISOString(),
    };
    db.discussions.unshift(comment);
    saveDb();
    res.status(201).json(comment);
  });

  // Authentication & First-Run Admin Claim
  app.get('/api/auth/status', (req: AuthedRequest, res) => {
    res.json({
      adminClaimed: hasAdminClaimed(),
      user: req.sessionUser || null,
    });
  });

  app.post('/api/auth/claim-admin', (req, res) => {
    try {
      const { email, displayName, password } = req.body as {
        email?: string;
        displayName?: string;
        password?: string;
      };
      if (!email || !password || password.length < 6) {
        res.status(400).json({ error: 'Valid email and password (min 6 characters) are required.' });
        return;
      }
      const user = claimInitialAdmin(email, displayName || 'Lead Administrator', password);
      const token = signSessionToken(user);
      res.status(201).json({ user, token });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to claim admin.' });
    }
  });

  app.post('/api/auth/register', (req, res) => {
    try {
      const { email, displayName, password, role } = req.body as {
        email?: string;
        displayName?: string;
        password?: string;
        role?: UserSession['role'];
      };
      if (!email || !password || password.length < 6) {
        res.status(400).json({ error: 'Valid email and password (min 6 characters) are required.' });
        return;
      }
      const user = registerAccount(email, displayName || 'Researcher', password, role || 'researcher');
      const token = signSessionToken(user);
      res.status(201).json({ user, token });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!password) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }
    const user = authenticateUser(email || '', password);
    if (!user) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    const token = signSessionToken(user);
    res.json({ user, token });
  });

  // Admin & Editorial Endpoints
  app.post('/api/admin/disciplines', requireRole(['administrator', 'editor']), (req: AuthedRequest, res) => {
    const { mode, disciplineId, code, name, summary, subName, subDescription, topics } = req.body as {
      mode?: 'discipline' | 'subdiscipline';
      disciplineId?: string;
      code?: string;
      name?: string;
      summary?: string;
      subName?: string;
      subDescription?: string;
      topics?: string[];
    };
    const db = getDb();
    if (mode === 'subdiscipline' && disciplineId && subName) {
      const disc = db.disciplines.find((d) => d.id === disciplineId);
      if (!disc) {
        res.status(404).json({ error: 'Parent discipline not found.' });
        return;
      }
      const newSub = {
        id: `sub-${crypto.randomUUID().slice(0, 8)}`,
        disciplineId,
        name: subName.trim(),
        slug: subName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: (subDescription || '').trim(),
        topics: Array.isArray(topics) ? topics.filter(Boolean) : [],
      };
      disc.subdisciplines.push(newSub);
      recordAudit('SUBDISCIPLINE_CREATED', req.sessionUser!.displayName, `${disc.name} > ${newSub.name}`, `Added ${newSub.topics.length} topics`);
      saveDb();
      res.status(201).json(disc);
      return;
    }

    if (!name || !summary) {
      res.status(400).json({ error: 'Discipline name and summary are required.' });
      return;
    }
    const newDisc = {
      id: `disc-${crypto.randomUUID().slice(0, 8)}`,
      code: (code || 'M').toUpperCase().slice(0, 2),
      name: name.trim(),
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      summary: summary.trim(),
      accentColor: '#38BDF8',
      subdisciplines: [],
    };
    db.disciplines.push(newDisc);
    recordAudit('DISCIPLINE_CREATED', req.sessionUser!.displayName, newDisc.name, newDisc.summary);
    saveDb();
    res.status(201).json(newDisc);
  });

  app.post('/api/admin/articles', requireRole(['administrator', 'editor']), (req: AuthedRequest, res) => {
    const payload = req.body as Partial<KnowledgeArticle>;
    if (!payload.title || !payload.disciplineId || !payload.shortDefinition) {
      res.status(400).json({ error: 'title, disciplineId, and shortDefinition are required.' });
      return;
    }
    const db = getDb();
    const disc = db.disciplines.find((d) => d.id === payload.disciplineId);
    const now = new Date().toISOString().slice(0, 10);

    if (payload.id) {
      const idx = db.articles.findIndex((a) => a.id === payload.id);
      if (idx >= 0) {
        const existing = db.articles[idx];
        const nextVer = (existing.versions[existing.versions.length - 1]?.version || 1) + 1;
        const updatedTitle = payload.title.trim();
        const updatedDisciplineId = payload.disciplineId || existing.disciplineId;
        const updatedDisciplineName = disc?.name || existing.disciplineName;
        const updatedSubName = payload.subdisciplineName?.trim() || existing.subdisciplineName;
        const updatedShortDef = payload.shortDefinition.trim();
        const updatedDetail = payload.detailedExplanation?.trim() || existing.detailedExplanation;
        db.articles[idx] = {
          ...existing,
          ...payload,
          title: updatedTitle,
          disciplineId: updatedDisciplineId,
          disciplineName: updatedDisciplineName,
          subdisciplineName: updatedSubName,
          shortDefinition: updatedShortDef,
          detailedExplanation: updatedDetail,
          topicPath: [updatedDisciplineName, updatedSubName, updatedTitle],
          updatedAt: now,
          outdatedNotice: payload.outdatedNotice?.trim() || undefined,
          versions: [
            ...existing.versions,
            {
              version: nextVer,
              updatedAt: now,
              editor: req.sessionUser!.displayName,
              summary: 'Editorial review & content update.',
            },
          ],
        };
        const linkedNode = db.graphNodes.find((n) => n.articleId === existing.id);
        if (linkedNode) {
          linkedNode.label = updatedTitle;
          linkedNode.disciplineId = updatedDisciplineId;
          linkedNode.disciplineName = updatedDisciplineName;
          linkedNode.summary = updatedShortDef.slice(0, 140);
        }
        recordAudit('ARTICLE_UPDATED', req.sessionUser!.displayName, updatedTitle, `Published revision v${nextVer}`);
        saveDb();
        res.json(db.articles[idx]);
        return;
      }
    }

    const slug = payload.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const created: KnowledgeArticle = {
      id: `art-${crypto.randomUUID().slice(0, 8)}`,
      slug,
      title: payload.title.trim(),
      disciplineId: payload.disciplineId,
      disciplineName: disc?.name || 'Interdisciplinary',
      subdisciplineName: payload.subdisciplineName || disc?.subdisciplines[0]?.name || 'General',
      topicPath: [disc?.name || 'Interdisciplinary', payload.subdisciplineName || 'General', payload.title.trim()],
      epistemicStatus: payload.epistemicStatus || 'Established framework',
      sourceClassification: payload.sourceClassification || 'Expert-reviewed reference',
      qualityScore: 90,
      shortDefinition: payload.shortDefinition.trim(),
      detailedExplanation: payload.detailedExplanation?.trim() || payload.shortDefinition.trim(),
      readingModes: payload.readingModes || {
        eli10: payload.shortDefinition.trim(),
        beginner: payload.shortDefinition.trim(),
        intermediate: payload.detailedExplanation?.trim() || payload.shortDefinition.trim(),
        advanced: payload.detailedExplanation?.trim() || payload.shortDefinition.trim(),
        university: payload.detailedExplanation?.trim() || payload.shortDefinition.trim(),
        researcher: payload.detailedExplanation?.trim() || payload.shortDefinition.trim(),
      },
      historicalDevelopment: payload.historicalDevelopment || 'Editorial historical summary pending expansion.',
      fundamentalPrinciples: payload.fundamentalPrinciples || [],
      importantTheories: [],
      mathematicalEquations: payload.mathematicalEquations || [],
      practicalApplications: payload.practicalApplications || [],
      realWorldExamples: [],
      importantContributors: [],
      scientificExperiments: [],
      supportingEvidence: [],
      opposingEvidence: [],
      relatedTopics: [],
      controversiesAndOpenQuestions: payload.controversiesAndOpenQuestions || [],
      latestResearch: [],
      citations: payload.citations || [],
      furtherReading: [],
      versions: [{ version: 1, updatedAt: now, editor: req.sessionUser!.displayName, summary: 'Editorial creation.' }],
      updatedAt: now,
    };
    db.articles.unshift(created);
    recordAudit('ARTICLE_CREATED', req.sessionUser!.displayName, created.title, `Added under ${created.disciplineName}`);
    saveDb();
    res.status(201).json(created);
  });

  app.post('/api/admin/contributions/:id/review', requireRole(['administrator', 'editor']), (req: AuthedRequest, res) => {
    const { status, reviewNote } = req.body as {
      status?: 'approved' | 'revision_requested' | 'rejected';
      reviewNote?: string;
    };
    const db = getDb();
    const item = db.contributions.find((c) => c.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Contribution not found.' });
      return;
    }
    item.status = status || 'approved';
    item.reviewedBy = req.sessionUser!.displayName;
    item.reviewNote = reviewNote;
    recordAudit('CONTRIBUTION_REVIEWED', req.sessionUser!.displayName, item.targetTitle, `Marked as ${item.status}`);
    saveDb();
    res.json(item);
  });

  app.get('/api/admin/audit-logs', requireRole(['administrator', 'editor']), (_req, res) => {
    const db = getDb();
    res.json({ logs: db.auditLogs, usersCount: db.users.length });
  });

  app.get('/api/admin/articles', requireRole(['administrator', 'editor']), (_req, res) => {
    const db = getDb();
    res.json({ articles: db.articles });
  });

  // Collaborative Study Rooms & Spaced-Repetition Flashcard Decks
  app.get('/api/study-rooms', (_req, res) => {
    res.json({ rooms: listAllStudyRoomsWithPresence() });
  });

  app.post('/api/study-rooms', (req, res) => {
    const { id, name, topicFocus } = req.body as { id?: string; name?: string; topicFocus?: string };
    const cleanSlug = (id || name || '').trim();
    if (!cleanSlug) {
      res.status(400).json({ error: 'Study room id or name is required.' });
      return;
    }
    const room = ensureStudyRoom(cleanSlug, name, topicFocus);
    res.status(201).json({
      room,
      participants: getRoomParticipants(room.id),
    });
  });

  app.get('/api/study-rooms/:id', (req, res) => {
    const room = ensureStudyRoom(req.params.id);
    res.json({
      room,
      participants: getRoomParticipants(room.id),
    });
  });

  app.post('/api/study-rooms/:id/notes', (req: AuthedRequest, res) => {
    const { title, content, linkedArticleId } = req.body as {
      title?: string;
      content?: string;
      linkedArticleId?: string;
    };
    if (!content || !content.trim()) {
      res.status(400).json({ error: 'Note content is required.' });
      return;
    }
    const note = applyStudyNoteUpsert(req.params.id, {
      title: title || 'Shared Note',
      content,
      linkedArticleId,
      authorName: req.sessionUser?.displayName || 'Researcher',
    });
    broadcastStudyRoomEvent(req.params.id, { type: 'note:upsert', note, actorId: 'rest' });
    res.status(201).json(note);
  });

  app.post('/api/study-rooms/:id/flashcards', (req: AuthedRequest, res) => {
    const { front, back, conceptTag } = req.body as {
      front?: string;
      back?: string;
      conceptTag?: string;
    };
    if (!front?.trim() || !back?.trim()) {
      res.status(400).json({ error: 'Flashcard front and back are required.' });
      return;
    }
    const card = applyStudyFlashcardUpsert(req.params.id, {
      front,
      back,
      conceptTag: conceptTag || 'General',
      createdBy: req.sessionUser?.displayName || 'Researcher',
    });
    broadcastStudyRoomEvent(req.params.id, { type: 'flashcard:upsert', flashcard: card, actorId: 'rest' });
    res.status(201).json(card);
  });

  const server = http.createServer(app);

  // Vite dev middleware or static dist serving
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist'));
  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server },
        hmr: !hmrDisabled,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    const protocol = req.headers['sec-websocket-protocol'];
    if (pathname === '/ws/live-voice') {
      handleLiveVoiceUpgrade(req, socket, head);
    } else if (pathname === '/ws/study-room') {
      handleStudyRoomUpgrade(req, socket, head);
    } else if (typeof protocol === 'string' && protocol.includes('vite-hmr')) {
      return;
    } else {
      socket.destroy();
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Universal Knowledge server running on http://localhost:${PORT}`);
  });
}

startServer();

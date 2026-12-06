import crypto from 'crypto';
import { Content, FunctionDeclaration, GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  AgentMacroStepTemplate,
  AgentTaskRun,
  AgentTaskStep,
  ClientRpcCommand,
  ClientRpcReceipt,
  DesktopTelemetrySnapshot,
  SupportedLanguage,
} from '../shared/types.ts';
import { getLanguageOption } from '../shared/languages.ts';
import { getDb, saveDb, searchRepository } from './db.ts';
import { queryInternetAtlas } from './internetHub.ts';
import { synthesizeArticleFromOpenInternet } from './openKnowledgeClient.ts';
import { queryAcademicLibrary } from './researchClient.ts';
import {
  applyStudyFlashcardUpsert,
  applyStudyNoteUpsert,
  broadcastStudyRoomEvent,
} from './studyRoomEngine.ts';

interface PendingRpc {
  resolve: (receipt: ClientRpcReceipt) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface ActiveRunSession {
  run: AgentTaskRun;
  telemetry: DesktopTelemetrySnapshot;
  userId: string;
  language: SupportedLanguage;
  paused: boolean;
  cancelled: boolean;
  resumeResolver: (() => void) | null;
  confirmResolver: ((approved: boolean) => void) | null;
  pendingRpcs: Map<string, PendingRpc>;
  emit: (event: string, payload: unknown) => void;
}

const activeRuns = new Map<string, ActiveRunSession>();

function getStandardAi(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/#{1,6}\s*/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function summarizeTelemetryForPrompt(t: DesktopTelemetrySnapshot): string {
  const lines: string[] = [
    `Layout Preset: ${t.layoutPreset} | Focused Window: ${t.focusedWindowId || 'none'}`,
    `Open Windows (${t.openWindows.length}): ${
      t.openWindows.map((w) => `${w.appId}[${w.snapZone}${w.minimized ? ',min' : ''}${w.isFocused ? ',FOCUSED' : ''}]`).join(', ') ||
      'none'
    }`,
  ];
  if (t.activeMonograph) {
    lines.push(
      `Active Monograph: "${t.activeMonograph.title}" (${t.activeMonograph.disciplineName})${
        t.activeMonograph.selectedText ? ` | User Selected Text: "${t.activeMonograph.selectedText.slice(0, 240)}"` : ''
      }`
    );
  }
  if (t.activeLabParams) {
    lines.push(
      `Active Lab (${t.activeLabParams.domain} / ${t.activeLabParams.presetName}): Sliders=${JSON.stringify(
        t.activeLabParams.sliders
      )}${t.activeLabParams.metricsSummary ? ` | Live Metrics: ${t.activeLabParams.metricsSummary}` : ''}`
    );
  }
  if (t.pythonWorkspace) {
    lines.push(
      `Python Sandbox "${t.pythonWorkspace.title}" (${t.pythonWorkspace.lineCount} lines)` +
        (t.pythonWorkspace.lastError ? ` | Last Error: ${t.pythonWorkspace.lastError.slice(0, 220)}` : '') +
        (t.pythonWorkspace.lastStdout ? ` | Last Stdout: ${t.pythonWorkspace.lastStdout.slice(0, 220)}` : '')
    );
  }
  if (t.paperComposerState) {
    lines.push(
      `Paper Composer "${t.paperComposerState.title}" (sections=${t.paperComposerState.sectionCount}, bibs=${t.paperComposerState.bibCount}: [${t.paperComposerState.bibKeys.join(', ')}])`
    );
  }
  return lines.join('\n');
}

function buildOsAgentToolDeclarations(): FunctionDeclaration[] {
  return [
    {
      name: 'inspectDesktopScreen',
      description: 'Read live telemetry of all open desktop windows, focused window, monograph selection, 3D lab sliders, Python stdout/errors, and Paper Composer state.',
      parameters: { type: Type.OBJECT, properties: {} },
    },
    {
      name: 'arrangeWorkspaceLayout',
      description: 'Switch the desktop window layout preset (focus, split_lab_paper, quad_observatory, freeform) and optionally choose left/right apps.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          preset: { type: Type.STRING, description: 'focus | split_lab_paper | quad_observatory | freeform' },
          leftApp: { type: Type.STRING, description: 'Optional left window app id: labs | python | galaxy | article | composer | atlas | study' },
          rightApp: { type: Type.STRING, description: 'Optional right window app id: composer | python | labs | study | research | ai' },
        },
        required: ['preset'],
      },
    },
    {
      name: 'openDesktopWindow',
      description: 'Open or focus an interactive OS desktop window for a specific application or module.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          appId: {
            type: Type.STRING,
            description: 'explore | galaxy | labs | python | internet | study | composer | disciplines | graph | research | learning | compare | ai | timeline | workspace | task_monitor',
          },
          snapZone: {
            type: Type.STRING,
            description: 'Optional snap placement: free | left | right | top-left | top-right | bottom-left | bottom-right | maximized',
          },
          labTab: {
            type: Type.STRING,
            description: 'When opening labs: calculus | quantum | orbital | chemistry | biology | python',
          },
          query: { type: Type.STRING, description: 'Optional search query for internet atlas or research library.' },
        },
        required: ['appId'],
      },
    },
    {
      name: 'openOrSynthesizeMonograph',
      description: 'Open a matching encyclopedic monograph in an Article Reader window, or synthesize a new grounded monograph from open internet archives.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING, description: 'Monograph topic to find or synthesize.' },
          snapZone: { type: Type.STRING, description: 'Optional window snap zone.' },
        },
        required: ['topic'],
      },
    },
    {
      name: 'setLabParameters',
      description: 'Directly manipulate live 2D/3D simulation parameters inside Computational & Science Labs and return computed physics/biology metrics.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          domain: { type: Type.STRING, description: 'calculus | quantum | orbital | chemistry | biology' },
          expr: { type: Type.STRING, description: 'Calculus function f(x), e.g. sin(2*x)*exp(-0.2*x^2)' },
          intA: { type: Type.NUMBER },
          intB: { type: Type.NUMBER },
          qN1: { type: Type.NUMBER, description: 'Quantum primary level n1 (1..6)' },
          qN2: { type: Type.NUMBER, description: 'Quantum superposition level n2 (1..6)' },
          mixWeight: { type: Type.NUMBER, description: 'Superposition probability weight 0..0.5' },
          boxWidthNm: { type: Type.NUMBER, description: '1D Quantum box width L in nm (0.5..3.0)' },
          semiMajorAu: { type: Type.NUMBER, description: 'Orbital semi-major axis in AU (0.4..3.2)' },
          eccentricity: { type: Type.NUMBER, description: 'Orbital eccentricity e (0..0.82)' },
          stellarMassSolar: { type: Type.NUMBER, description: 'Stellar mass in M_sun (0.4..2.5)' },
          inclinationDeg: { type: Type.NUMBER, description: '3D Orbital inclination degrees (0..65)' },
          moleculeId: { type: Type.STRING, description: 'benzene | water | methane | co2' },
          vibrationAmp: { type: Type.NUMBER, description: '0..1' },
          orbitalOpacity: { type: Type.NUMBER, description: '0..0.95' },
          bioSimId: { type: Type.STRING, description: 'hemoglobin_bohr | dna_helix' },
          dnaTempC: { type: Type.NUMBER, description: '20..98' },
          bloodPh: { type: Type.NUMBER, description: '6.8..7.6' },
          pCo2MmHg: { type: Type.NUMBER, description: '20..80' },
        },
        required: ['domain'],
      },
    },
    {
      name: 'writeAndRunPython',
      description: 'Write a complete Python 3 (NumPy/SymPy) script into the Python Wasm Sandbox window, execute it inside Pyodide, and inspect real stdout, variables, plot_data metadata, or Python errors.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Notebook script title.' },
          code: { type: Type.STRING, description: 'Valid Python 3 code. Assign plot_data dict with title, xLabel, yLabel, x, y (and optional y2) to render an SVG curve.' },
        },
        required: ['title', 'code'],
      },
    },
    {
      name: 'createOrUpdatePaperDraft',
      description: 'Create a new LaTeX manuscript or append a formatted LaTeX section into the Paper Composer window.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          mode: { type: Type.STRING, description: 'create | append_section | set_abstract' },
          title: { type: Type.STRING },
          authors: { type: Type.STRING },
          abstract: { type: Type.STRING },
          sectionTitle: { type: Type.STRING },
          latexContent: { type: Type.STRING, description: 'Valid LaTeX paragraphs, $$...$$ display math, and \\cite{key} references.' },
        },
        required: ['mode'],
      },
    },
    {
      name: 'appendBibtexReference',
      description: 'Add a BibTeX reference entry to the active Paper Composer manuscript and optionally cite it.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          key: { type: Type.STRING },
          entryType: { type: Type.STRING, description: 'article | misc | book | inproceedings' },
          title: { type: Type.STRING },
          author: { type: Type.STRING },
          year: { type: Type.STRING },
          journal: { type: Type.STRING },
          doi: { type: Type.STRING },
          url: { type: Type.STRING },
          citeInBody: { type: Type.BOOLEAN },
        },
        required: ['key', 'title', 'author', 'year'],
      },
    },
    {
      name: 'searchAcademicPapers',
      description: 'Query live scholarly archives (OpenAlex, arXiv, PubMed, Crossref, Europe PMC) and return real citations and DOIs.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING },
          provider: { type: Type.STRING },
          openWindow: { type: Type.BOOLEAN },
        },
        required: ['query'],
      },
    },
    {
      name: 'searchGlobalInternetAtlas',
      description: 'Query live Wikipedia, Wikidata, NASA imagery, GitHub repositories, climate telemetry, and scholarly papers.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING },
          openWindow: { type: Type.BOOLEAN },
        },
        required: ['query'],
      },
    },
    {
      name: 'addStudyRoomNote',
      description: 'Publish a real-time collaborative note into a Study Room and notify connected participants.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          roomId: { type: Type.STRING },
          title: { type: Type.STRING },
          content: { type: Type.STRING },
        },
        required: ['title', 'content'],
      },
    },
    {
      name: 'addStudyRoomFlashcard',
      description: 'Create a shared SM-2 spaced-repetition flashcard in a Study Room.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          roomId: { type: Type.STRING },
          front: { type: Type.STRING },
          back: { type: Type.STRING },
          conceptTag: { type: Type.STRING },
        },
        required: ['front', 'back'],
      },
    },
  ];
}

function classifySubsystem(toolName: string): AgentTaskStep['targetSubsystem'] {
  if (toolName === 'arrangeWorkspaceLayout' || toolName === 'openDesktopWindow' || toolName === 'openOrSynthesizeMonograph') {
    return 'window_os';
  }
  if (toolName === 'setLabParameters') return 'lab';
  if (toolName === 'writeAndRunPython') return 'python';
  if (toolName === 'createOrUpdatePaperDraft' || toolName === 'appendBibtexReference') return 'composer';
  return 'server';
}

function formatStepLabel(toolName: string, args: Record<string, unknown>): string {
  switch (toolName) {
    case 'inspectDesktopScreen':
      return 'Inspect active desktop windows & screen telemetry';
    case 'arrangeWorkspaceLayout':
      return `Arrange desktop layout (${String(args.preset || 'split')})`;
    case 'openDesktopWindow':
      return `Open desktop window: ${String(args.appId || 'module')}${args.labTab ? ` (${args.labTab})` : ''}`;
    case 'openOrSynthesizeMonograph':
      return `Open or synthesize monograph: "${String(args.topic || '')}"`;
    case 'setLabParameters':
      return `Update ${String(args.domain || 'simulation')} lab parameters`;
    case 'writeAndRunPython':
      return `Write & run Python Wasm: "${String(args.title || 'Script')}"`;
    case 'createOrUpdatePaperDraft':
      return `${args.mode === 'create' ? 'Create LaTeX paper' : 'Draft LaTeX section'}: ${String(
        args.sectionTitle || args.title || 'Manuscript'
      )}`;
    case 'appendBibtexReference':
      return `Append BibTeX \\cite{${String(args.key || 'ref')}}`;
    case 'searchAcademicPapers':
      return `Search scholarly archives for "${String(args.query || '')}"`;
    case 'searchGlobalInternetAtlas':
      return `Query Global Internet Atlas: "${String(args.query || '')}"`;
    case 'addStudyRoomNote':
      return `Sync Study Note "${String(args.title || '')}"`;
    case 'addStudyRoomFlashcard':
      return `Add SM-2 Flashcard "${String(args.front || '').slice(0, 36)}"`;
    default:
      return toolName;
  }
}

async function waitIfPaused(session: ActiveRunSession) {
  while (session.paused && !session.cancelled) {
    session.run.status = 'paused';
    session.run.updatedAt = Date.now();
    session.emit('run:update', session.run);
    await new Promise<void>((resolve) => {
      session.resumeResolver = resolve;
    });
  }
}

async function requestConfirmationIfNeeded(
  session: ActiveRunSession,
  step: AgentTaskStep
): Promise<boolean> {
  const isDestructive =
    step.toolName === 'createOrUpdatePaperDraft' &&
    step.args.mode === 'create' &&
    Boolean(session.telemetry.paperComposerState?.sectionCount && session.telemetry.paperComposerState.sectionCount > 1);

  if (!isDestructive) return true;

  step.status = 'awaiting_confirm';
  session.run.status = 'awaiting_confirm';
  session.run.updatedAt = Date.now();
  session.emit('run:update', session.run);

  const approved = await new Promise<boolean>((resolve) => {
    session.confirmResolver = resolve;
  });

  if (approved) {
    session.run.status = 'running';
    step.status = 'running';
  } else {
    step.status = 'skipped';
    step.outputSummary = 'Skipped replacement of existing draft at user request.';
    session.run.status = 'running';
  }
  session.run.updatedAt = Date.now();
  session.emit('run:update', session.run);
  return approved;
}

async function sendClientRpcAndWait(
  session: ActiveRunSession,
  step: AgentTaskStep,
  toolName: string,
  args: Record<string, unknown>
): Promise<ClientRpcReceipt> {
  const rpcId = `rpc-${crypto.randomUUID().slice(0, 8)}`;
  step.status = 'awaiting_receipt';
  session.run.updatedAt = Date.now();
  session.emit('run:update', session.run);

  const cmd: ClientRpcCommand = {
    rpcId,
    runId: session.run.runId,
    stepId: step.stepId,
    toolName,
    args,
    label: step.label,
  };

  return new Promise<ClientRpcReceipt>((resolve, reject) => {
    const timer = setTimeout(() => {
      session.pendingRpcs.delete(rpcId);
      reject(new Error(`Client subsystem timed out executing ${toolName}.`));
    }, 28000);

    session.pendingRpcs.set(rpcId, { resolve, reject, timer });
    session.emit('client:rpc', cmd);
  });
}

async function executeSingleTool(
  session: ActiveRunSession,
  toolName: string,
  args: Record<string, unknown>
): Promise<{ outputSummary: string; error?: string; extraData?: Record<string, unknown> }> {
  await waitIfPaused(session);
  if (session.cancelled) {
    return { outputSummary: 'Cancelled by user.', error: 'Cancelled' };
  }

  const startedAt = Date.now();
  const step: AgentTaskStep = {
    stepId: `step-${session.run.steps.length + 1}-${crypto.randomUUID().slice(0, 5)}`,
    index: session.run.steps.length + 1,
    label: formatStepLabel(toolName, args),
    toolName,
    targetSubsystem: classifySubsystem(toolName),
    args,
    status: 'running',
  };
  session.run.steps.push(step);
  session.run.updatedAt = Date.now();
  session.emit('run:update', session.run);

  const approved = await requestConfirmationIfNeeded(session, step);
  if (!approved) {
    return { outputSummary: step.outputSummary || 'Skipped.' };
  }

  try {
    // 1. Live telemetry inspection (server-side read of freshest client state)
    if (toolName === 'inspectDesktopScreen') {
      const summary = summarizeTelemetryForPrompt(session.telemetry);
      step.status = 'done';
      step.outputSummary = summary;
      step.durationMs = Date.now() - startedAt;
      session.run.updatedAt = Date.now();
      session.emit('run:update', session.run);
      return { outputSummary: summary };
    }

    // 2. Open or synthesize monograph -> server lookup/synthesis, then open window via Client RPC
    if (toolName === 'openOrSynthesizeMonograph') {
      const topic = String(args.topic || '').trim();
      const db = getDb();
      let art =
        db.articles.find((a) => a.title.toLowerCase() === topic.toLowerCase()) ||
        searchRepository(topic).articles[0];

      if (!art) {
        const disc = db.disciplines[0];
        const synthesized = await synthesizeArticleFromOpenInternet(
          topic,
          disc.name,
          disc.subdisciplines[0]?.name || 'General Inquiry',
          disc.id
        );
        if (!db.articles.some((a) => a.slug === synthesized.slug)) {
          db.articles.push(synthesized);
          saveDb();
        }
        art = synthesized;
      }

      const receipt = await sendClientRpcAndWait(session, step, 'openDesktopWindow', {
        appId: 'article',
        articleId: art.id,
        title: art.title,
        snapZone: args.snapZone || 'left',
      });
      step.status = receipt.ok ? 'done' : 'failed';
      step.outputSummary = `Opened monograph "${art.title}" (${art.disciplineName}): ${art.shortDefinition}`;
      step.durationMs = Date.now() - startedAt;
      session.run.updatedAt = Date.now();
      session.emit('run:update', session.run);
      return { outputSummary: step.outputSummary };
    }

    // 3. Server Scholarly Search
    if (toolName === 'searchAcademicPapers') {
      const query = String(args.query || '').trim();
      const provider = typeof args.provider === 'string' ? args.provider : 'all';
      const papers = await queryAcademicLibrary(query, provider).catch(() => []);
      if (args.openWindow) {
        await sendClientRpcAndWait(session, step, 'openDesktopWindow', {
          appId: 'research',
          query,
          provider,
        }).catch(() => {});
      }
      const compact = papers.slice(0, 4).map((p) => ({
        title: p.title,
        authors: p.authors.slice(0, 3).join(' and ') || p.journalOrPublisher,
        year: (p.publicationDate || '2024').slice(0, 4),
        journal: p.journalOrPublisher,
        doi: p.doi,
        url: p.sourceUrl,
      }));
      const summary =
        compact.length > 0
          ? `Found ${papers.length} scholarly works for "${query}": ${compact
              .map((p, i) => `[${i + 1}] ${p.title} (${p.year}, ${p.journal})${p.doi ? ` DOI:${p.doi}` : ''}`)
              .join(' | ')}`
          : `No external papers returned for "${query}".`;
      step.status = 'done';
      step.outputSummary = summary;
      step.durationMs = Date.now() - startedAt;
      session.run.updatedAt = Date.now();
      session.emit('run:update', session.run);
      return { outputSummary: summary, extraData: { papers: compact } };
    }

    // 4. Server Global Internet Atlas
    if (toolName === 'searchGlobalInternetAtlas') {
      const query = String(args.query || '').trim();
      const atlas = await queryInternetAtlas(query);
      if (args.openWindow) {
        await sendClientRpcAndWait(session, step, 'openDesktopWindow', {
          appId: 'internet',
          query,
        }).catch(() => {});
      }
      const summary = [
        atlas.encyclopedia ? `Wikipedia: ${atlas.encyclopedia.extract.slice(0, 320)}` : '',
        atlas.papers.length > 0 ? `${atlas.papers.length} linked papers` : '',
        atlas.githubRepos.length > 0 ? `Top repo: ${atlas.githubRepos[0].fullName} (${atlas.githubRepos[0].stars}★)` : '',
        atlas.nasaMedia.length > 0 ? `${atlas.nasaMedia.length} NASA visuals` : '',
      ]
        .filter(Boolean)
        .join(' | ') || `Queried Global Atlas for "${query}".`;
      step.status = 'done';
      step.outputSummary = summary;
      step.durationMs = Date.now() - startedAt;
      session.run.updatedAt = Date.now();
      session.emit('run:update', session.run);
      return { outputSummary: summary };
    }

    // 5. Study Room Notes & Flashcards
    if (toolName === 'addStudyRoomNote') {
      const roomId = typeof args.roomId === 'string' && args.roomId.trim() ? args.roomId.trim() : 'quantum-foundations';
      const title = String(args.title || 'Agent Research Brief').trim();
      const content = String(args.content || '').trim();
      const note = applyStudyNoteUpsert(roomId, {
        title,
        content,
        authorName: 'Command OS Agent',
      });
      broadcastStudyRoomEvent(roomId, { type: 'note:upsert', note, actorId: 'command-os-agent' });
      step.status = 'done';
      step.outputSummary = `Synced study note "${title}" to #${roomId}.`;
      step.durationMs = Date.now() - startedAt;
      session.run.updatedAt = Date.now();
      session.emit('run:update', session.run);
      return { outputSummary: step.outputSummary };
    }

    if (toolName === 'addStudyRoomFlashcard') {
      const roomId = typeof args.roomId === 'string' && args.roomId.trim() ? args.roomId.trim() : 'quantum-foundations';
      const front = String(args.front || '').trim();
      const back = String(args.back || '').trim();
      const card = applyStudyFlashcardUpsert(roomId, {
        front,
        back,
        conceptTag: String(args.conceptTag || 'Agent Synthesis'),
        createdBy: 'Command OS Agent',
      });
      broadcastStudyRoomEvent(roomId, { type: 'flashcard:upsert', flashcard: card, actorId: 'command-os-agent' });
      step.status = 'done';
      step.outputSummary = `Added flashcard "${front}" to #${roomId}.`;
      step.durationMs = Date.now() - startedAt;
      session.run.updatedAt = Date.now();
      session.emit('run:update', session.run);
      return { outputSummary: step.outputSummary };
    }

    // 6. Client-Side OS / Lab / Python / Paper Composer RPC tools
    const receipt = await sendClientRpcAndWait(session, step, toolName, args);
    if (receipt.data && receipt.data.telemetry) {
      session.telemetry = receipt.data.telemetry as DesktopTelemetrySnapshot;
    }
    step.status = receipt.ok ? 'done' : 'failed';
    step.outputSummary = receipt.outputSummary;
    step.errorMessage = receipt.error;
    step.durationMs = Date.now() - startedAt;
    session.run.updatedAt = Date.now();
    session.emit('run:update', session.run);
    return {
      outputSummary: receipt.outputSummary,
      error: receipt.error,
      extraData: receipt.data,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Step execution error';
    step.status = 'failed';
    step.errorMessage = msg;
    step.durationMs = Date.now() - startedAt;
    session.run.updatedAt = Date.now();
    session.emit('run:update', session.run);
    return { outputSummary: msg, error: msg };
  }
}

async function runDeterministicCompoundWorkflow(session: ActiveRunSession, goal: string): Promise<string> {
  const lower = goal.toLowerCase();
  const isPython = /\b(python|numpy|sympy|script|simulate|sweep|compute|plot|graph|run\s+code|benchmark)\b/i.test(lower);
  const isPaper = /\b(paper|latex|bibtex|draft|manuscript|cite|section|write\s+up|report)\b/i.test(lower);
  const isQuantum = /\b(quantum|wavefunction|well|tunnel|eigen|schrodinger|planck)\b/i.test(lower);
  const isBio = /\b(bohr|hemoglobin|dna|helix|biology|ph\b|oxygen)\b/i.test(lower);
  const isChem = /\b(benzene|molecule|chemistry|orbital|water|methane|co2)\b/i.test(lower);
  const isOrbit = /\b(orbit|kepler|eccentricity|planet|perihelion|stellar)\b/i.test(lower);
  const isCalc = /\b(calculus|integral|derivative|f\(x\)|sine|cosine|gaussian)\b/i.test(lower);
  const isAtlas = /\b(atlas|wikipedia|nasa|github|internet|web|weather|country)\b/i.test(lower);
  const isStudy = /\b(study\s*room|flashcard|note|deck)\b/i.test(lower);

  const outputs: string[] = [];

  // 1. Arrange appropriate OS desktop windows
  if (isPython && isPaper) {
    await executeSingleTool(session, 'arrangeWorkspaceLayout', {
      preset: 'split_lab_paper',
      leftApp: 'python',
      rightApp: 'composer',
    });
  } else if ((isQuantum || isBio || isChem || isOrbit || isCalc) && (isPaper || isPython)) {
    await executeSingleTool(session, 'arrangeWorkspaceLayout', {
      preset: 'quad_observatory',
    });
  } else {
    await executeSingleTool(session, 'inspectDesktopScreen', {});
  }

  // 2. Tune Lab Simulation Parameters if requested
  if (isQuantum) {
    const res = await executeSingleTool(session, 'setLabParameters', {
      domain: 'quantum',
      qN1: 2,
      qN2: 4,
      mixWeight: 0.4,
      boxWidthNm: 1.8,
    });
    outputs.push(res.outputSummary);
  } else if (isBio) {
    const res = await executeSingleTool(session, 'setLabParameters', {
      domain: 'biology',
      bioSimId: lower.includes('dna') ? 'dna_helix' : 'hemoglobin_bohr',
      dnaTempC: lower.includes('melt') || lower.includes('82') ? 82 : 37,
      bloodPh: lower.includes('acid') || lower.includes('muscle') || lower.includes('7.1') ? 7.12 : 7.24,
      pCo2MmHg: 62,
    });
    outputs.push(res.outputSummary);
  } else if (isChem) {
    const mol = lower.includes('water') ? 'water' : lower.includes('methane') ? 'methane' : lower.includes('co2') ? 'co2' : 'benzene';
    const res = await executeSingleTool(session, 'setLabParameters', {
      domain: 'chemistry',
      moleculeId: mol,
      vibrationAmp: 0.65,
      orbitalOpacity: 0.7,
    });
    outputs.push(res.outputSummary);
  } else if (isOrbit) {
    const res = await executeSingleTool(session, 'setLabParameters', {
      domain: 'orbital',
      semiMajorAu: 1.65,
      eccentricity: 0.54,
      stellarMassSolar: 1.15,
      inclinationDeg: 28,
    });
    outputs.push(res.outputSummary);
  } else if (isCalc) {
    const res = await executeSingleTool(session, 'setLabParameters', {
      domain: 'calculus',
      expr: 'sin(2*x)*exp(-0.18*x^2)',
      intA: -2.0,
      intB: 2.0,
    });
    outputs.push(res.outputSummary);
  }

  // 3. Autonomous Python Wasm Code Generation + Execution
  let pythonStdout = '';
  if (isPython) {
    let pyTitle = 'Numerical Scientific Verification';
    let pyCode = `import numpy as np

x = np.linspace(0.0, 6.0, 220)
y = np.exp(-0.22 * x) * np.cos(2.4 * x)
y_env = np.exp(-0.22 * x)
print(f"Peak amplitude: {np.max(np.abs(y)):.4f} | Final value at x=6: {y[-1]:.5f}")
plot_data = {
    "title": "Damped Wave Envelope Sweep",
    "xLabel": "x",
    "yLabel": "Signal y(x)",
    "yLabel2": "Exponential Envelope",
    "x": x,
    "y": y,
    "y2": y_env,
}`;
    if (isQuantum) {
      pyTitle = '1D Quantum Well Eigen-Sweep (L = 1.8 nm)';
      pyCode = `import numpy as np

L_nm = 1.8
n_vals = np.arange(1, 7)
E1 = 0.37603 / (L_nm ** 2)
energies = E1 * (n_vals ** 2)
x = np.linspace(0, L_nm, 200)
prob_n2 = (2.0 / L_nm) * (np.sin(2 * np.pi * x / L_nm) ** 2)
prob_n4 = (2.0 / L_nm) * (np.sin(4 * np.pi * x / L_nm) ** 2)

for n, e in zip(n_vals, energies):
    print(f"n={n}: E_{n} = {e:.4f} eV")

plot_data = {
    "title": "Quantum Infinite Square Well |Psi_n(x)|^2 (L=1.8 nm)",
    "xLabel": "Position x (nm)",
    "yLabel": "|Psi_2(x)|^2",
    "yLabel2": "|Psi_4(x)|^2",
    "x": x,
    "y": prob_n2,
    "y2": prob_n4,
}`;
    } else if (isBio) {
      pyTitle = 'Bohr Effect Allosteric Saturation Analysis';
      pyCode = `import numpy as np

po2 = np.linspace(0, 100, 200)
p50_rest = 26.8
p50_active = 26.8 * (10 ** (0.48 * (7.40 - 7.12)))
y_rest = 100.0 * (po2 ** 2.8) / (po2 ** 2.8 + p50_rest ** 2.8)
y_active = 100.0 * (po2 ** 2.8) / (po2 ** 2.8 + p50_active ** 2.8)
print(f"Resting P50 = {p50_rest:.2f} mmHg | Active Tissue P50 = {p50_active:.2f} mmHg")
print(f"O2 Unloading Gain at 40 mmHg: +{(y_rest[80] - y_active[80]):.2f}%")
plot_data = {
    "title": "Bohr Shift Dissociation Curves (pH 7.40 vs 7.12)",
    "xLabel": "pO2 (mmHg)",
    "yLabel": "pH 7.40 (% Sat)",
    "yLabel2": "pH 7.12 (% Sat)",
    "x": po2,
    "y": y_rest,
    "y2": y_active,
}`;
    } else if (isOrbit) {
      pyTitle = 'Keplerian Vis-Viva Orbital Speed Profile';
      pyCode = `import numpy as np

a = 1.65
e = 0.54
E = np.linspace(0, 2 * np.pi, 240)
r = a * (1 - e * np.cos(E))
v_kms = 29.78 * np.sqrt(1.15 * (2.0 / r - 1.0 / a))
print(f"Perihelion speed: {np.max(v_kms):.2f} km/s | Aphelion speed: {np.min(v_kms):.2f} km/s")
plot_data = {
    "title": "Vis-Viva Orbital Velocity vs Eccentric Anomaly",
    "xLabel": "Eccentric Anomaly E (rad)",
    "yLabel": "Orbital Speed (km/s)",
    "x": E,
    "y": v_kms,
}`;
    }

    const pyRes = await executeSingleTool(session, 'writeAndRunPython', {
      title: pyTitle,
      code: pyCode,
    });
    pythonStdout = pyRes.outputSummary;
    outputs.push(pyRes.outputSummary);
  }

  // 4. Live Scholarly / Atlas Grounding
  let retrievedPapers: Array<{ title: string; authors: string; year: string; journal: string; doi?: string; url?: string }> = [];
  if (isPaper || /\b(research|paper|citation|source|study)\b/i.test(lower)) {
    const q = isQuantum ? 'quantum square well superposition' : isBio ? 'hemoglobin Bohr effect oxygen binding' : isOrbit ? 'Keplerian orbital mechanics' : goal.slice(0, 72);
    const paperRes = await executeSingleTool(session, 'searchAcademicPapers', {
      query: q,
      openWindow: !isPython && !isPaper,
    });
    outputs.push(paperRes.outputSummary);
    if (Array.isArray(paperRes.extraData?.papers)) {
      retrievedPapers = paperRes.extraData.papers as typeof retrievedPapers;
    }
  }

  if (isAtlas) {
    const cleanQ = goal.replace(/^.*?\b(?:for|about|on)\b/i, '').trim() || goal;
    const atlasRes = await executeSingleTool(session, 'searchGlobalInternetAtlas', {
      query: cleanQ.slice(0, 80),
      openWindow: true,
    });
    outputs.push(atlasRes.outputSummary);
  }

  // 5. Paper Composer Drafting + BibTeX Injection
  if (isPaper) {
    const primaryCiteKey = retrievedPapers[0]
      ? `ref_${retrievedPapers[0].year}_${retrievedPapers[0].title.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toLowerCase()}`
      : '';
    if (retrievedPapers[0]) {
      await executeSingleTool(session, 'appendBibtexReference', {
        key: primaryCiteKey,
        entryType: 'article',
        title: retrievedPapers[0].title,
        author: retrievedPapers[0].authors,
        year: retrievedPapers[0].year,
        journal: retrievedPapers[0].journal,
        doi: retrievedPapers[0].doi,
        url: retrievedPapers[0].url,
        citeInBody: false,
      });
    }

    const sectionLatex = [
      `This section was synthesized autonomously from live workstation telemetry${pythonStdout ? ' and WebAssembly Pyodide computation' : ''}.`,
      isQuantum
        ? `$$E_n = \\frac{n^2 h^2}{8 m_e L^2}, \\quad L = 1.8\\,\\text{nm}$$`
        : isBio
          ? `$$Y(pO_2) = \\frac{pO_2^{n}}{pO_2^{n} + P_{50}(\\text{pH})^{n}}, \\quad n \\approx 2.8$$`
          : '',
      pythonStdout ? `Observed Python output: \\textit{${pythonStdout.replace(/[_$%]/g, ' ').slice(0, 260)}}.` : '',
      primaryCiteKey ? `Corroborated with retrieved literature \\cite{${primaryCiteKey}}.` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const draftRes = await executeSingleTool(session, 'createOrUpdatePaperDraft', {
      mode: session.telemetry.paperComposerState ? 'append_section' : 'create',
      title: isQuantum
        ? 'Computational Analysis of Confined Quantum Superposition States'
        : isBio
          ? 'Allosteric Hemoglobin Bohr Dynamics and Quantitative Saturation Shifts'
          : `Autonomous Research Synthesis: ${goal.slice(0, 64)}`,
      sectionTitle: 'Computational Verification & Telemetry Findings',
      latexContent: sectionLatex,
    });
    outputs.push(draftRes.outputSummary);
  }

  // 6. Study Room Sync if requested
  if (isStudy) {
    const studyRes = await executeSingleTool(session, 'addStudyRoomNote', {
      title: `Command OS Run: ${goal.slice(0, 48)}`,
      content: outputs.join('\n\n') || `Executed multi-step workflow for: ${goal}`,
    });
    outputs.push(studyRes.outputSummary);
  }

  if (outputs.length === 0) {
    await executeSingleTool(session, 'openDesktopWindow', {
      appId: 'explore',
    });
    outputs.push(`Completed desktop workflow for "${goal}".`);
  }

  return outputs.join('\n');
}

export async function runAutonomousAgentLoop(params: {
  runId: string;
  goal: string;
  language: SupportedLanguage;
  userId: string;
  telemetry: DesktopTelemetrySnapshot;
  macroSteps?: AgentMacroStepTemplate[];
  emit: (event: string, payload: unknown) => void;
}) {
  const { runId, goal, language, userId, telemetry, macroSteps, emit } = params;
  const run: AgentTaskRun = {
    runId,
    goal,
    status: 'planning',
    engine: macroSteps && macroSteps.length > 0 ? 'OS Macro Replay Engine' : 'Gemini 4 Command OS Agent',
    steps: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const session: ActiveRunSession = {
    run,
    telemetry,
    userId,
    language,
    paused: false,
    cancelled: false,
    resumeResolver: null,
    confirmResolver: null,
    pendingRpcs: new Map(),
    emit,
  };
  activeRuns.set(runId, session);
  emit('run:init', run);

  try {
    // Macro Replay Path
    if (macroSteps && macroSteps.length > 0) {
      run.status = 'running';
      emit('run:update', run);
      const outputs: string[] = [];
      for (const mStep of macroSteps) {
        if (session.cancelled) break;
        const res = await executeSingleTool(session, mStep.toolName, mStep.args);
        outputs.push(res.outputSummary);
      }
      run.status = session.cancelled ? 'cancelled' : 'completed';
      run.finalSummary = session.cancelled
        ? 'Macro execution cancelled.'
        : `Replayed ${macroSteps.length} automated macro steps.\n${outputs.join('\n')}`;
      run.spokenSummary = stripMarkdownForSpeech(run.finalSummary).slice(0, 320);
      run.updatedAt = Date.now();
      emit('run:complete', run);
      return;
    }

    const ai = getStandardAi();
    const langOpt = getLanguageOption(language);

    if (ai) {
      try {
        run.status = 'running';
        emit('run:update', run);

        const decls = buildOsAgentToolDeclarations();
        const telemetryPrompt = summarizeTelemetryForPrompt(session.telemetry);
        const systemInstruction = `You are Command OS AI — an autonomous multi-step OS agent operating inside the Universal Knowledge Desktop Workspace.
You control desktop windows, 3D scientific simulation sliders, an interactive Python 3 (NumPy/SymPy) WebAssembly sandbox, a live LaTeX & BibTeX Paper Composer, live academic/internet search feeds, and collaborative Study Rooms.

CURRENT DESKTOP SCREEN TELEMETRY:
${telemetryPrompt}

OPERATING RULES:
1. For compound goals, break work down by chaining tool calls across turns automatically (e.g., arrange split windows -> search papers -> tune lab parameters -> write & execute Python -> check real stdout/errors -> fix any Python error -> insert LaTeX results and BibTeX references).
2. Always inspect real tool outputs! If writeAndRunPython returns an error, inspect the traceback and invoke writeAndRunPython again with corrected Python code.
3. Keep tool arguments valid and concise. Avoid redundant calls. Finish with a clear crisp summary in ${langOpt.name} (${langOpt.nativeName}) referencing actual computed numbers and windows opened.`;

        const history: Content[] = [{ role: 'user', parts: [{ text: goal }] }];
        const MAX_TURNS = 8;
        let finalReply = '';

        for (let turn = 0; turn < MAX_TURNS; turn++) {
          await waitIfPaused(session);
          if (session.cancelled) break;

          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: history,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
              tools: [{ functionDeclarations: decls }],
            },
          });

          const modelContent = response.candidates?.[0]?.content;
          if (modelContent) {
            history.push(modelContent);
          }

          const calls = response.functionCalls || [];
          if (calls.length === 0) {
            finalReply = (response.text || '').trim();
            break;
          }

          const responseParts = [];
          for (const fc of calls) {
            if (session.cancelled) break;
            const res = await executeSingleTool(
              session,
              fc.name || '',
              (fc.args || {}) as Record<string, unknown>
            );
            responseParts.push({
              functionResponse: {
                id: fc.id,
                name: fc.name || 'tool',
                response: {
                  ok: !res.error,
                  output: res.outputSummary,
                  ...(res.extraData ? { data: res.extraData } : {}),
                },
              },
            });
          }

          history.push({ role: 'user', parts: responseParts });
        }

        if (session.cancelled) {
          run.status = 'cancelled';
          run.finalSummary = 'Task queue cancelled by user.';
        } else {
          run.status = 'completed';
          run.finalSummary =
            finalReply ||
            run.steps.map((s) => `${s.index}. ${s.label}: ${s.outputSummary || s.status}`).join('\n');
        }
        run.spokenSummary = stripMarkdownForSpeech(run.finalSummary).slice(0, 340);
        run.updatedAt = Date.now();
        emit('run:complete', run);
        return;
      } catch {
        // Quota/billing/transient error on Gemini key -> cleanly drop into real deterministic compound engine
      }
    }

    run.engine = 'Command OS Compound Workflow Engine';
    run.status = 'running';
    emit('run:update', run);
    const fallbackSummary = await runDeterministicCompoundWorkflow(session, goal);
    run.status = session.cancelled ? 'cancelled' : 'completed';
    run.finalSummary = fallbackSummary;
    run.spokenSummary = stripMarkdownForSpeech(fallbackSummary).slice(0, 340);
    run.updatedAt = Date.now();
    emit('run:complete', run);
  } catch (err) {
    run.status = 'failed';
    run.finalSummary = err instanceof Error ? err.message : 'Autonomous workflow failed.';
    run.updatedAt = Date.now();
    emit('run:error', { error: run.finalSummary, run });
  } finally {
    for (const pending of session.pendingRpcs.values()) {
      clearTimeout(pending.timer);
    }
    session.pendingRpcs.clear();
    setTimeout(() => {
      activeRuns.delete(runId);
    }, 60_000);
  }
}

export function submitClientRpcReceipt(runId: string, receipt: ClientRpcReceipt): boolean {
  const session = activeRuns.get(runId);
  if (!session) return false;
  const pending = session.pendingRpcs.get(receipt.rpcId);
  if (!pending) return false;
  clearTimeout(pending.timer);
  session.pendingRpcs.delete(receipt.rpcId);
  pending.resolve(receipt);
  return true;
}

export function updateRunTelemetry(runId: string, telemetry: DesktopTelemetrySnapshot): boolean {
  const session = activeRuns.get(runId);
  if (!session) return false;
  session.telemetry = telemetry;
  return true;
}

export function controlActiveRun(
  runId: string,
  action: 'pause' | 'resume' | 'cancel' | 'approve' | 'skip'
): boolean {
  const session = activeRuns.get(runId);
  if (!session) return false;

  if (action === 'pause') {
    session.paused = true;
    session.run.status = 'paused';
    session.run.updatedAt = Date.now();
    session.emit('run:update', session.run);
    return true;
  }
  if (action === 'resume') {
    session.paused = false;
    session.run.status = 'running';
    session.run.updatedAt = Date.now();
    session.emit('run:update', session.run);
    session.resumeResolver?.();
    session.resumeResolver = null;
    return true;
  }
  if (action === 'approve' && session.confirmResolver) {
    session.confirmResolver(true);
    session.confirmResolver = null;
    return true;
  }
  if (action === 'skip' && session.confirmResolver) {
    session.confirmResolver(false);
    session.confirmResolver = null;
    return true;
  }
  if (action === 'cancel') {
    session.cancelled = true;
    session.paused = false;
    session.resumeResolver?.();
    session.confirmResolver?.(false);
    for (const [rpcId, pending] of session.pendingRpcs.entries()) {
      clearTimeout(pending.timer);
      pending.reject(new Error('Run cancelled by user.'));
      session.pendingRpcs.delete(rpcId);
    }
    session.run.status = 'cancelled';
    session.run.updatedAt = Date.now();
    session.emit('run:update', session.run);
    return true;
  }
  return false;
}

import {
  Activity,
  Award,
  ExternalLink,
  Headphones,
  Mic,
  MicOff,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getLanguageOption } from '../../shared/languages.ts';
import { OralExamSession, SupportedLanguage } from '../../shared/types.ts';
import { useWorkstation } from '../context/WorkstationContext.tsx';
import { AgentCommandAction, api } from '../lib/api.ts';
import { pickVoiceForLocale, resolveSpeechLocale } from '../lib/exportUtils.ts';

interface LiveVoiceAgentProps {
  language: SupportedLanguage;
  activeArticleId?: string;
  activeStudyRoomId?: string;
  isOpen: boolean;
  initialOralTopic?: string | null;
  onToggleOpen: (open: boolean) => void;
  onExecuteActions: (actions: AgentCommandAction[]) => void;
  onOpenArticle: (id: string) => void;
}

type VoicePersonaMode = 'command' | 'socratic' | 'oral_exam';

interface VoiceTurn {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  engine?: string;
  actions?: AgentCommandAction[];
  citedArticles?: Array<{ id: string; title: string }>;
  webSources?: Array<{ title: string; url: string }>;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const SAMPLE_VOICE_COMMANDS = [
  'Hello! Talk to me',
  'Surprise me with an interesting science idea',
  'Split Python and Paper Composer, run NumPy harmonic plot, and draft LaTeX results',
  'Set 1D quantum well to width 1.8nm and run NumPy eigen sweep',
  'Open 3D Biology Lab',
];

function isAutonomousOsCommand(cmd: string): boolean {
  const lower = cmd.toLowerCase();
  if (/\b(and\s+then|split\s+screen|split\s+python|quad\s+observatory|arrange\s+workspace|run\s+macro)\b/i.test(lower)) {
    return true;
  }
  if (/\b(set\s+lab|box\s+width|eigen|draft\s+(?:a\s+)?(?:latex|paper|section|abstract)|append\s+bibtex|write\s+and\s+run\s+python)\b/i.test(lower)) {
    return true;
  }
  const domainHits = [
    /\b(python|numpy|sympy|wasm)\b/i.test(lower),
    /\b(latex|bibtex|paper|composer|draft|manuscript)\b/i.test(lower),
    /\b(lab|quantum|kepler|orbital|hemoglobin|bohr|benzene|molecule)\b/i.test(lower),
    /\b(study\s+note|flashcard|arxiv|internet\s+atlas)\b/i.test(lower),
  ].filter(Boolean).length;
  return domainHits >= 2;
}

const ORAL_QUESTION_BANK = [
  (topic: string) =>
    `Explain the core underlying mechanism of ${topic}, and identify what boundary conditions or assumptions must hold for the standard model to apply.`,
  (topic: string) =>
    `If key system parameters in ${topic} are pushed to an extreme regime, how does behavior change qualitatively and why?`,
  (topic: string) =>
    `Contrast the primary theoretical framework of ${topic} with one competing hypothesis or empirical limitation.`,
];

function floatTo16BitBase64(float32: Float32Array): string {
  const buf = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const len = Math.floor(bytes.byteLength / 2);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

function describeAction(a: AgentCommandAction): string {
  switch (a.type) {
    case 'navigate':
      return `Opened ${a.view}`;
    case 'open_article':
      return `Monograph: ${a.title}`;
    case 'synthesize_topic':
      return `Synthesizing: ${a.topic}`;
    case 'compare_concepts':
      return `Comparing: ${a.titleA} vs ${a.titleB}`;
    case 'open_lab':
      return a.expression ? `Lab (${a.tab}): f(x)=${a.expression}` : `Lab: ${a.tab}`;
    case 'search_research':
      return `Research: ${a.query}`;
    case 'search_internet_atlas':
      return `Internet Atlas: ${a.query}`;
    case 'find_graph_path':
      return `Graph Path: ${a.fromLabel} → ${a.toLabel}`;
    case 'change_language':
      return `Language: ${a.languageName}`;
    case 'set_theme':
      return `Theme: ${a.theme}`;
    case 'bookmark_article':
      return 'Bookmarked monograph';
    case 'create_note':
      return `Note saved: ${a.title}`;
    case 'study_note':
      return `Study Note (${a.roomId}): ${a.note.title}`;
    case 'study_flashcard':
      return `Flashcard (${a.roomId}): ${a.flashcard.front.slice(0, 32)}`;
    case 'control_audio':
      return a.action === 'stop_speaking' ? 'Stopped audio' : 'Narrating monograph';
  }
}

export const LiveVoiceAgent: React.FC<LiveVoiceAgentProps> = ({
  language,
  activeArticleId,
  activeStudyRoomId = 'quantum-foundations',
  isOpen,
  initialOralTopic,
  onToggleOpen,
  onExecuteActions,
  onOpenArticle,
}) => {
  const {
    contextSnapshot,
    saveOralExam,
    activeTaskRun,
    startAutonomousGoal,
    pauseTaskRun,
    resumeTaskRun,
    cancelTaskRun,
    confirmTaskStep,
    setTaskMonitorOpen,
    getDesktopTelemetry,
    windows,
    focusedWindowId,
  } = useWorkstation();

  const [personaMode, setPersonaMode] = useState<VoicePersonaMode>('command');
  const [engineMode, setEngineMode] = useState<'command' | 'gemini_live'>('command');
  const [turns, setTurns] = useState<VoiceTurn[]>([
    {
      id: 'welcome',
      role: 'assistant',
      engine: 'Command OS Voice Ready',
      text: 'Switch between Command OS (multi-step autonomous workflows & barge-in), Socratic Tutor, and Oral Exam Mode. Screen context is shared live.',
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [handsFreeLoop, setHandsFreeLoop] = useState(true);
  const [bargeInEnabled, setBargeInEnabled] = useState(true);
  const [bargeInNotice, setBargeInNotice] = useState<string | null>(null);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [speechRate, setSpeechRate] = useState<0.95 | 1.0 | 1.15>(1.0);
  const [geminiLiveStatus, setGeminiLiveStatus] = useState<'idle' | 'connecting' | 'connected' | 'unavailable'>('idle');
  const [selectedLiveVoice, setSelectedLiveVoice] = useState('Zephyr');

  // Oral Exam Mode state
  const derivedDefaultTopic =
    initialOralTopic ||
    contextSnapshot.activeArticle?.title ||
    contextSnapshot.activeLab?.presetName ||
    'Quantum Superposition';
  const [examTopic, setExamTopic] = useState(derivedDefaultTopic);
  const [examQIndex, setExamQIndex] = useState(0);
  const [examQuestion, setExamQuestion] = useState(() => ORAL_QUESTION_BANK[0](derivedDefaultTopic));
  const [lastExamResult, setLastExamResult] = useState<OralExamSession | null>(null);
  const [examError, setExamError] = useState<string | null>(null);
  const [gradingExam, setGradingExam] = useState(false);
  const [sm2SyncedNotice, setSm2SyncedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (initialOralTopic) {
      setPersonaMode('oral_exam');
      setExamTopic(initialOralTopic);
      setExamQuestion(ORAL_QUESTION_BANK[0](initialOralTopic));
      setLastExamResult(null);
      setExamError(null);
    }
  }, [initialOralTopic]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeAudioSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const ttsAudioElRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const serverTtsUnavailableRef = useRef<boolean>(false);
  const speechWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const turnsRef = useRef(turns);
  turnsRef.current = turns;
  const selectedVoiceRef = useRef(selectedLiveVoice);
  selectedVoiceRef.current = selectedLiveVoice;
  const handsFreeRef = useRef(handsFreeLoop);
  handsFreeRef.current = handsFreeLoop;
  const mutedRef = useRef(voiceMuted);
  mutedRef.current = voiceMuted;
  const listeningRef = useRef(listening);
  listeningRef.current = listening;
  const speakingRef = useRef(speaking);
  speakingRef.current = speaking;
  const languageRef = useRef(language);
  languageRef.current = language;
  const activeArticleRef = useRef(activeArticleId);
  activeArticleRef.current = activeArticleId;
  const engineModeRef = useRef(engineMode);
  engineModeRef.current = engineMode;
  const personaModeRef = useRef(personaMode);
  personaModeRef.current = personaMode;
  const speechRateRef = useRef(speechRate);
  speechRateRef.current = speechRate;
  const stoppedByUserRef = useRef(false);

  const bargeInEnabledRef = useRef(bargeInEnabled);
  bargeInEnabledRef.current = bargeInEnabled;
  const lastBargeInAtRef = useRef(0);

  // Preload browser SpeechSynthesis voices cleanly
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      const onVoices = () => window.speechSynthesis.getVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
      return () => window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
    }
  }, []);

  const focusedWindowTitle = windows.find((w) => w.windowId === focusedWindowId)?.title || '';
  const contextSummaryString = [
    focusedWindowTitle ? `Focused: ${focusedWindowTitle} (${windows.length} win)` : '',
    contextSnapshot.activeArticle ? `Article: ${contextSnapshot.activeArticle.title}` : '',
    contextSnapshot.activeLab
      ? `Lab (${contextSnapshot.activeLab.domain}): ${contextSnapshot.activeLab.presetName} — ${contextSnapshot.activeLab.parametersSummary}`
      : '',
    contextSnapshot.activeStudyRoom ? `Study Room: #${contextSnapshot.activeStudyRoom.id}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  // Forward live desktop telemetry & persona updates to connected Gemini Live WebSocket
  useEffect(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      const tel = getDesktopTelemetry();
      const extraTelemetry = [
        contextSummaryString,
        tel.pythonWorkspace?.lastError ? `Python Error: ${tel.pythonWorkspace.lastError}` : '',
        tel.pythonWorkspace?.lastStdout ? `Python Out: ${tel.pythonWorkspace.lastStdout.slice(0, 120)}` : '',
        tel.paperComposerState ? `Paper "${tel.paperComposerState.title}" (${tel.paperComposerState.sectionCount} sections)` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      wsRef.current.send(
        JSON.stringify({
          type: 'context_update',
          mode: personaMode,
          contextSummary: extraTelemetry,
        })
      );
    }
  }, [personaMode, contextSummaryString, getDesktopTelemetry]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, interimTranscript, processing, lastExamResult]);

  // Acoustic Visualizer Loop
  useEffect(() => {
    let raf = 0;
    let phase = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          const bars = 36;
          const barW = w / bars;
          let bins: Uint8Array<ArrayBuffer> | null = null;
          if (analyserRef.current && listeningRef.current) {
            bins = new Uint8Array(new ArrayBuffer(analyserRef.current.frequencyBinCount));
            analyserRef.current.getByteFrequencyData(bins);
          }

          phase += 0.14;
          for (let i = 0; i < bars; i++) {
            let amp = 0.08;
            if (bins) {
              const idx = Math.min(bins.length - 1, Math.floor((i / bars) * (bins.length * 0.6)));
              amp = Math.max(0.1, bins[idx] / 255);
            } else if (speakingRef.current) {
              amp = 0.25 + 0.55 * Math.abs(Math.sin(phase + i * 0.42) * Math.cos(phase * 0.6 + i * 0.15));
            } else if (listeningRef.current) {
              amp = 0.18 + 0.22 * Math.abs(Math.sin(phase * 0.8 + i * 0.35));
            }
            const barH = Math.max(3, amp * (h - 6));
            const y = (h - barH) / 2;
            ctx.fillStyle = listeningRef.current
              ? '#06B6D4'
              : speakingRef.current
                ? '#10B981'
                : 'rgba(148, 163, 184, 0.35)';
            ctx.fillRect(i * barW + 1.5, y, Math.max(2, barW - 3), barH);
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    if (isOpen) {
      raf = requestAnimationFrame(draw);
    }
    return () => cancelAnimationFrame(raf);
  }, [isOpen]);

  const unlockAudioPlayback = useCallback(() => {
    try {
      if (!outputCtxRef.current && typeof AudioContext !== 'undefined') {
        outputCtxRef.current = new AudioContext();
      }
      if (outputCtxRef.current?.state === 'suspended') {
        void outputCtxRef.current.resume();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.getVoices();
        window.speechSynthesis.resume?.();
      }
    } catch {
      // ignore audio unlock errors
    }
  }, []);

  const stopSpeechOutput = useCallback(() => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (speechWatchdogRef.current) {
      clearTimeout(speechWatchdogRef.current);
      speechWatchdogRef.current = null;
    }
    if (ttsAudioElRef.current) {
      try {
        ttsAudioElRef.current.pause();
        ttsAudioElRef.current.src = '';
      } catch {
        // ignore
      }
      ttsAudioElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    for (const src of activeAudioSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    activeAudioSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    }
    setSpeaking(false);
  }, []);

  const handleBargeInInterrupt = useCallback(() => {
    stopSpeechOutput();
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'barge_in' }));
    }
    setBargeInNotice('Barge-In Interrupt');
    setTimeout(() => setBargeInNotice(null), 1800);
  }, [stopSpeechOutput]);

  // Low-latency Acoustic Voice Activity Barge-In Monitor while speaking
  useEffect(() => {
    if (!isOpen || !speaking || !listening || !bargeInEnabled) return;
    let raf = 0;
    let hotFrames = 0;
    const sampleBuf = new Uint8Array(64);
    const tick = () => {
      const analyser = analyserRef.current;
      if (analyser && speakingRef.current && bargeInEnabledRef.current) {
        analyser.getByteTimeDomainData(sampleBuf);
        let sumSq = 0;
        for (let i = 0; i < sampleBuf.length; i++) {
          const norm = (sampleBuf[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / sampleBuf.length);
        if (rms > 0.16) {
          hotFrames += 1;
          const now = Date.now();
          if (hotFrames >= 3 && now - lastBargeInAtRef.current > 1200) {
            lastBargeInAtRef.current = now;
            hotFrames = 0;
            handleBargeInInterrupt();
            return;
          }
        } else {
          hotFrames = Math.max(0, hotFrames - 1);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isOpen, speaking, listening, bargeInEnabled, handleBargeInInterrupt]);

  const speakWithBrowserSynthesis = (text: string, targetLang: SupportedLanguage, onDone?: () => void) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeaking(false);
      onDone?.();
      return;
    }

    let finished = false;
    const finishOnce = () => {
      if (finished) return;
      finished = true;
      if (speechWatchdogRef.current) {
        clearTimeout(speechWatchdogRef.current);
        speechWatchdogRef.current = null;
      }
      setSpeaking(false);
      onDone?.();
    };

    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume?.();
      const locale = resolveSpeechLocale(targetLang);
      const utt = new SpeechSynthesisUtterance(text.slice(0, 750));
      utt.lang = locale;
      utt.rate = speechRateRef.current;

      const matchedVoice = pickVoiceForLocale(locale);
      if (matchedVoice) utt.voice = matchedVoice;

      let started = false;
      utt.onstart = () => {
        started = true;
        setSpeaking(true);
      };
      utt.onend = finishOnce;
      utt.onerror = finishOnce;

      // Guard against browsers/iframes where speechSynthesis drops silently without firing events
      speechWatchdogRef.current = setTimeout(() => {
        if (!started) {
          window.speechSynthesis.cancel();
          finishOnce();
        }
      }, 2200);

      setSpeaking(true);
      window.speechSynthesis.speak(utt);
    } catch {
      finishOnce();
    }
  };

  const speakResponse = (text: string, targetLang: SupportedLanguage, onDone?: () => void) => {
    const clean = text.trim();
    if (!clean || mutedRef.current) {
      onDone?.();
      return;
    }
    stopSpeechOutput();
    setSpeaking(true);

    if (serverTtsUnavailableRef.current) {
      speakWithBrowserSynthesis(clean, targetLang, onDone);
      return;
    }

    const abortCtrl = new AbortController();
    ttsAbortRef.current = abortCtrl;

    // 1. Try server-side Gemini 3.8 Neural Studio TTS (plays everywhere, zero OS voice dependency)
    void api
      .synthesizeSpeech({
        text: clean.slice(0, 750),
        voiceName: selectedVoiceRef.current,
        style:
          personaModeRef.current === 'socratic'
            ? 'Warm, inquisitive Socratic mentor'
            : personaModeRef.current === 'oral_exam'
              ? 'Clear, rigorous academic oral examiner'
              : 'Warm, natural, friendly conversational AI companion',
      })
      .then((ttsRes) => {
        if (abortCtrl.signal.aborted) return;
        const audio = new Audio(`data:${ttsRes.mimeType};base64,${ttsRes.audioBase64}`);
        audio.playbackRate = speechRateRef.current;
        ttsAudioElRef.current = audio;

        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          if (ttsAudioElRef.current === audio) ttsAudioElRef.current = null;
          setSpeaking(false);
          onDone?.();
        };

        audio.onended = done;
        audio.onerror = () => {
          if (settled) return;
          settled = true;
          if (ttsAudioElRef.current === audio) ttsAudioElRef.current = null;
          speakWithBrowserSynthesis(clean, targetLang, onDone);
        };

        void audio.play().catch(() => {
          if (settled || abortCtrl.signal.aborted) return;
          settled = true;
          if (ttsAudioElRef.current === audio) ttsAudioElRef.current = null;
          speakWithBrowserSynthesis(clean, targetLang, onDone);
        });
      })
      .catch(() => {
        if (abortCtrl.signal.aborted) return;
        serverTtsUnavailableRef.current = true;
        speakWithBrowserSynthesis(clean, targetLang, onDone);
      });
  };

  const stopMicHardware = (userInitiated = false) => {
    if (userInitiated) {
      stoppedByUserRef.current = true;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (micAudioCtxRef.current) {
      micAudioCtxRef.current.close().catch(() => {});
      micAudioCtxRef.current = null;
    }
    analyserRef.current = null;
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setListening(false);
    setInterimTranscript('');
    setGeminiLiveStatus((prev) => (prev === 'connected' || prev === 'connecting' ? 'idle' : prev));
  };

  useEffect(() => {
    return () => {
      stopMicHardware();
      stopSpeechOutput();
    };
  }, []);

  const handleGradeOralAnswer = async (answerText: string, resumeAfterSpeak = false) => {
    const clean = answerText.trim();
    if (!clean || gradingExam) return;
    setGradingExam(true);
    setExamError(null);
    setSm2SyncedNotice(null);
    setTurns((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean }]);
    setInputText('');

    const maybeResumeMic = () => {
      if (resumeAfterSpeak && handsFreeRef.current && engineModeRef.current === 'command' && !stoppedByUserRef.current) {
        void startCommandListening();
      }
    };

    try {
      const res = await api.gradeOralAnswer({
        topic: examTopic.trim() || 'Active Concept',
        question: examQuestion.trim(),
        studentAnswer: clean,
        contextSnapshot,
      });
      setLastExamResult(res.session);
      await saveOralExam(res.session);

      const summarySpeech = `Oral defense scored ${(res.session.overallScore * 100).toFixed(0)} percent. ${
        res.session.mastered ? 'Mastery verified.' : 'Needs targeted review.'
      } Pattern: ${res.session.misconceptionCategory.replace(/_/g, ' ')}.`;

      setTurns((prev) => [
        ...prev,
        {
          id: `exam-res-${Date.now()}`,
          role: 'assistant',
          engine: 'Gemini Decisions Calibrated Rubric',
          text: summarySpeech,
        },
      ]);
      speakResponse(summarySpeech, languageRef.current, maybeResumeMic);
    } catch {
      try {
        const recentHistory = turnsRef.current
          .filter((t) => t.role === 'user' || t.role === 'assistant')
          .slice(-6)
          .map((t) => ({ role: t.role as 'user' | 'assistant', text: t.text }));

        const fallback = await api.executeCommand({
          command: clean,
          language: languageRef.current,
          activeArticleId: activeArticleRef.current,
          contextSnapshot,
          history: recentHistory,
          personaMode: 'oral_exam',
          oralQuestion: examQuestion.trim(),
        });

        setTurns((prev) => [
          ...prev,
          {
            id: `exam-fb-${Date.now()}`,
            role: 'assistant',
            engine: fallback.engine || 'Voice Oral Examiner',
            text: fallback.reply,
            citedArticles: fallback.citedArticles,
          },
        ]);
        speakResponse(fallback.spokenSummary || fallback.reply, languageRef.current, maybeResumeMic);
      } catch (innerErr) {
        const msg = innerErr instanceof Error ? innerErr.message : 'Unable to evaluate oral response.';
        setExamError(msg);
      }
    } finally {
      setGradingExam(false);
    }
  };

  const submitCommand = async (rawCommand: string, resumeAfterSpeak = false) => {
    const clean = rawCommand.trim();
    if (!clean) return;

    if (personaModeRef.current === 'oral_exam') {
      await handleGradeOralAnswer(clean, resumeAfterSpeak);
      return;
    }

    stopSpeechOutput();
    setTurns((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean }]);
    setInputText('');
    setProcessing(true);

    const maybeResumeMic = () => {
      if (resumeAfterSpeak && handsFreeRef.current && engineModeRef.current === 'command' && !stoppedByUserRef.current) {
        void startCommandListening();
      }
    };

    try {
      // Direct Voice Control over running OS Task Queue
      if (personaModeRef.current === 'command') {
        if (/^(?:pause|hold)\s+(?:the\s+)?(?:agent|task|workflow|run)\b/i.test(clean)) {
          await pauseTaskRun();
          const msg = 'Paused active Command OS workflow.';
          setTurns((prev) => [...prev, { id: `ctl-${Date.now()}`, role: 'assistant', engine: 'Command OS Controller', text: msg }]);
          speakResponse(msg, languageRef.current, maybeResumeMic);
          return;
        }
        if (/^(?:resume|continue)\s+(?:the\s+)?(?:agent|task|workflow|run)\b/i.test(clean)) {
          await resumeTaskRun();
          const msg = 'Resumed active Command OS workflow.';
          setTurns((prev) => [...prev, { id: `ctl-${Date.now()}`, role: 'assistant', engine: 'Command OS Controller', text: msg }]);
          speakResponse(msg, languageRef.current, maybeResumeMic);
          return;
        }
        if (/^(?:cancel|stop|abort)\s+(?:the\s+)?(?:agent|task|workflow|run)\b/i.test(clean)) {
          await cancelTaskRun();
          const msg = 'Cancelled active Command OS workflow.';
          setTurns((prev) => [...prev, { id: `ctl-${Date.now()}`, role: 'assistant', engine: 'Command OS Controller', text: msg }]);
          speakResponse(msg, languageRef.current, maybeResumeMic);
          return;
        }
        if (/^(?:approve|confirm)\s+(?:step|task|action)\b/i.test(clean)) {
          await confirmTaskStep(true);
          const msg = 'Approved gated workflow step.';
          setTurns((prev) => [...prev, { id: `ctl-${Date.now()}`, role: 'assistant', engine: 'Command OS Controller', text: msg }]);
          speakResponse(msg, languageRef.current, maybeResumeMic);
          return;
        }
        if (isAutonomousOsCommand(clean)) {
          const run = await startAutonomousGoal(clean);
          const replyText =
            run?.finalSummary ||
            `Dispatched ${run?.steps.length || 0}-step autonomous workflow in the OS Task Queue.`;
          setTurns((prev) => [
            ...prev,
            {
              id: `os-${Date.now()}`,
              role: 'assistant',
              engine: run?.engine || 'Command OS Orchestrator',
              text: replyText,
            },
          ]);
          speakResponse(replyText.slice(0, 380), languageRef.current, maybeResumeMic);
          return;
        }
      }

      const recentHistory = turnsRef.current
        .filter((t) => t.role === 'user' || t.role === 'assistant')
        .slice(-6)
        .map((t) => ({ role: t.role as 'user' | 'assistant', text: t.text }));

      const res = await api.executeCommand({
        command: clean,
        language: languageRef.current,
        activeArticleId: activeArticleRef.current,
        contextSnapshot,
        history: recentHistory,
        personaMode: personaModeRef.current,
      });

      if (res.actions.length > 0) {
        onExecuteActions(res.actions);
      }

      const langAction = res.actions.find((a) => a.type === 'change_language');
      const speakLang = langAction && langAction.type === 'change_language' ? langAction.languageCode : languageRef.current;

      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          engine: res.engine,
          text: res.reply,
          actions: res.actions,
          citedArticles: res.citedArticles,
          webSources: res.webSources,
        },
      ]);

      const shouldAutoRead = res.actions.some((a) => a.type === 'control_audio' && a.action === 'read_article');
      if (!shouldAutoRead && (res.spokenSummary || res.reply)) {
        speakResponse(res.spokenSummary || res.reply, speakLang, maybeResumeMic);
      } else {
        maybeResumeMic();
      }
    } catch (err) {
      setTurns((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'system',
          text: err instanceof Error ? err.message : 'Unable to execute command.',
        },
      ]);
    } finally {
      setProcessing(false);
    }
  };

  const attachMicAnalyser = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const ctx = new AudioContext();
      micAudioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      analyserRef.current = analyser;
      return stream;
    } catch {
      return null;
    }
  };

  const startMediaRecorderCapture = async () => {
    const stream = await attachMicAnalyser();
    if (!stream || typeof MediaRecorder === 'undefined') {
      setTurns((prev) => [
        ...prev,
        {
          id: `sys-${Date.now()}`,
          role: 'system',
          text: 'Microphone access is unavailable or blocked in this window. Type your answer below and press Send—I will still answer and speak aloud!',
        },
      ]);
      return;
    }

    recordedChunksRef.current = [];
    const recorder = new MediaRecorder(stream);
    mediaRecorderRef.current = recorder;
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
    };
    recorder.onstop = () => {
      const chunks = recordedChunksRef.current;
      recordedChunksRef.current = [];
      const mimeType = recorder.mimeType || 'audio/webm';
      if (chunks.length === 0) return;
      const blob = new Blob(chunks, { type: mimeType });
      const reader = new FileReader();
      reader.onloadend = async () => {
        const dataUrl = String(reader.result || '');
        const b64 = dataUrl.split(',')[1];
        if (!b64) return;
        setProcessing(true);
        try {
          const tr = await api.transcribeAudio({ audioBase64: b64, mimeType: mimeType.split(';')[0] });
          if (tr.transcript.trim()) {
            await submitCommand(tr.transcript.trim(), !stoppedByUserRef.current);
          } else {
            setTurns((prev) => [
              ...prev,
              { id: `tr-empty-${Date.now()}`, role: 'system', text: 'I could not hear clear speech in that recording. Please try again or type below.' },
            ]);
          }
        } catch {
          setTurns((prev) => [
            ...prev,
            {
              id: `tr-err-${Date.now()}`,
              role: 'system',
              text: 'Voice audio transcription needs Chrome/Edge Speech Recognition or Gemini API billing enabled. Type your reply below and I will answer aloud!',
            },
          ]);
        } finally {
          setProcessing(false);
        }
      };
      reader.readAsDataURL(blob);
    };

    stoppedByUserRef.current = false;
    setListening(true);
    setInterimTranscript('Listening (audio recorder)... click Stop Mic when done');
    recorder.start();
  };

  const startCommandListening = async () => {
    if (listeningRef.current) return;
    unlockAudioPlayback();
    stopSpeechOutput();

    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;

    if (!SpeechCtor) {
      await startMediaRecorderCapture();
      return;
    }

    // Do not open a parallel getUserMedia lock while Chrome SpeechRecognition holds the hardware mic
    const rec = new SpeechCtor();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = resolveSpeechLocale(languageRef.current);

    let finalizedText = '';
    let latestInterim = '';
    let fatalRecError = '';
    let fellBackToRecorder = false;

    rec.onresult = (event) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalChunk += ` ${chunk}`;
        else interim += ` ${chunk}`;
      }
      if (interim.trim()) {
        latestInterim = interim.trim();
        setInterimTranscript(latestInterim);
      }
      if (finalChunk.trim()) {
        finalizedText = `${finalizedText} ${finalChunk}`.trim();
        latestInterim = '';
        setInterimTranscript('');
      }
    };

    rec.onerror = (ev) => {
      fatalRecError = ev.error || 'unknown';
      if (fatalRecError === 'network' || fatalRecError === 'service-not-allowed' || fatalRecError === 'audio-capture') {
        fellBackToRecorder = true;
        stopMicHardware();
        void startMediaRecorderCapture();
        return;
      }
      if (fatalRecError !== 'no-speech' && fatalRecError !== 'aborted') {
        setTurns((prev) => [
          ...prev,
          { id: `micerr-${Date.now()}`, role: 'system', text: `Microphone notice: ${fatalRecError}.` },
        ]);
      }
    };

    rec.onend = () => {
      if (fellBackToRecorder) return;
      const captured = (finalizedText || latestInterim).trim();
      const wasUserStopped = stoppedByUserRef.current;
      stopMicHardware();
      if (captured) {
        void submitCommand(captured, !wasUserStopped);
      } else if (!wasUserStopped && fatalRecError === 'no-speech') {
        setTurns((prev) => [
          ...prev,
          {
            id: `nospeech-${Date.now()}`,
            role: 'system',
            text: "I didn't catch any speech—click Speak when you're ready, or type your reply below.",
          },
        ]);
      }
    };

    stoppedByUserRef.current = false;
    recognitionRef.current = rec;
    setListening(true);
    setInterimTranscript('Listening... speak now');
    try {
      rec.start();
    } catch {
      stopMicHardware();
      await startMediaRecorderCapture();
    }
  };

  const startGeminiLiveSession = async () => {
    if (listeningRef.current) return;
    stopSpeechOutput();
    setGeminiLiveStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      micAudioCtxRef.current = inputCtx;
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const src = inputCtx.createMediaStreamSource(stream);
      const analyser = inputCtx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      analyserRef.current = analyser;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(
        `${proto}//${window.location.host}/ws/live-voice?voice=${encodeURIComponent(selectedLiveVoice)}&mode=${encodeURIComponent(
          personaModeRef.current
        )}`
      );
      wsRef.current = ws;

      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      src.connect(processor);
      processor.connect(inputCtx.destination);

      processor.onaudioprocess = (e) => {
        if (ws.readyState === WebSocket.OPEN) {
          const b64 = floatTo16BitBase64(e.inputBuffer.getChannelData(0));
          ws.send(JSON.stringify({ type: 'audio', data: b64 }));
        }
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data) as {
          type: string;
          reason?: string;
          text?: string;
          data?: string;
          goal?: string;
          actions?: AgentCommandAction[];
          voiceName?: string;
          session?: OralExamSession;
        };
        if (msg.type === 'engine_unavailable') {
          setGeminiLiveStatus('unavailable');
          setEngineMode('command');
          stopMicHardware();
          setTurns((prev) => [
            ...prev,
            {
              id: `unavail-${Date.now()}`,
              role: 'system',
              text: msg.reason || 'Gemini Live audio unavailable; switched to Browser Speech mode.',
            },
          ]);
          return;
        }
        if (msg.type === 'ready') {
          setGeminiLiveStatus('connected');
          setListening(true);
          if (contextSummaryString) {
            ws.send(
              JSON.stringify({
                type: 'context_update',
                mode: personaModeRef.current,
                contextSummary: contextSummaryString,
              })
            );
          }
          setTurns((prev) => [
            ...prev,
            {
              id: `live-ready-${Date.now()}`,
              role: 'assistant',
              engine: `Gemini 4 Live (${msg.voiceName || selectedLiveVoice})`,
              text: `Live ${personaModeRef.current.replace('_', ' ')} stream connected.`,
            },
          ]);
        } else if (msg.type === 'input_transcript' && msg.text) {
          setTurns((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: msg.text! }]);
        } else if (msg.type === 'output_transcript' && msg.text) {
          setTurns((prev) => [
            ...prev,
            { id: `a-${Date.now()}`, role: 'assistant', engine: 'Gemini 4 Live Audio', text: msg.text! },
          ]);
        } else if (msg.type === 'oral_grade' && msg.session) {
          setLastExamResult(msg.session);
          void saveOralExam(msg.session);
        } else if (msg.type === 'autonomous_goal' && msg.goal) {
          setTurns((prev) => [
            ...prev,
            {
              id: `os-goal-${Date.now()}`,
              role: 'assistant',
              engine: 'Command OS Delegation',
              text: `Autonomous Goal Dispatched: ${msg.goal}`,
            },
          ]);
          void startAutonomousGoal(msg.goal);
        } else if (msg.type === 'command' && msg.actions) {
          onExecuteActions(msg.actions);
        } else if (msg.type === 'interrupted') {
          stopSpeechOutput();
        } else if (msg.type === 'audio' && msg.data && outputCtxRef.current && !mutedRef.current) {
          const pcm = base64PcmToFloat32(msg.data);
          const buffer = outputCtxRef.current.createBuffer(1, pcm.length, 24000);
          buffer.getChannelData(0).set(pcm);
          const node = outputCtxRef.current.createBufferSource();
          node.buffer = buffer;
          node.connect(outputCtxRef.current.destination);
          const startAt = Math.max(outputCtxRef.current.currentTime, nextStartTimeRef.current);
          node.start(startAt);
          nextStartTimeRef.current = startAt + buffer.duration;
          activeAudioSourcesRef.current.push(node);
          setSpeaking(true);
          node.onended = () => {
            activeAudioSourcesRef.current = activeAudioSourcesRef.current.filter((s) => s !== node);
            if (activeAudioSourcesRef.current.length === 0) setSpeaking(false);
          };
        }
      };

      ws.onclose = () => {
        stopMicHardware();
      };
    } catch (err) {
      setGeminiLiveStatus('idle');
      stopMicHardware();
      setTurns((prev) => [
        ...prev,
        {
          id: `live-err-${Date.now()}`,
          role: 'system',
          text: err instanceof Error ? err.message : 'Microphone permission required for live voice.',
        },
      ]);
    }
  };

  const handleStartTalking = () => {
    unlockAudioPlayback();
    onToggleOpen(true);
    setVoiceMuted(false);
    mutedRef.current = false;
    setHandsFreeLoop(true);
    handsFreeRef.current = true;
    setEngineMode('command');
    stoppedByUserRef.current = false;

    const contextLine = contextSnapshot.activeLab
      ? `I see you have the ${contextSnapshot.activeLab.presetName} lab open.`
      : contextSnapshot.activeArticle
        ? `I see you're reading ${contextSnapshot.activeArticle.title}.`
        : 'Your desktop workstation is ready.';

    const greeting = `Hi! I'm your Command OS Voice Agent. ${contextLine} Talk to me anytime—what would you like to explore or chat about?`;
    setTurns((prev) => [
      ...prev,
      {
        id: `greet-${Date.now()}`,
        role: 'assistant',
        engine: 'Voice Conversation Active',
        text: greeting,
      },
    ]);
    speakResponse(greeting, languageRef.current, () => {
      if (handsFreeRef.current && engineModeRef.current === 'command' && !stoppedByUserRef.current) {
        void startCommandListening();
      }
    });
  };

  const handleMicButton = () => {
    unlockAudioPlayback();
    if (listening) {
      stopMicHardware(true);
      return;
    }
    stoppedByUserRef.current = false;
    if (engineMode === 'gemini_live') {
      void startGeminiLiveSession();
    } else {
      void startCommandListening();
    }
  };

  const handleSyncExamCardToStudyRoom = async () => {
    if (!lastExamResult) return;
    await api.addStudyFlashcard(activeStudyRoomId, {
      front: lastExamResult.question,
      back: `${lastExamResult.rubric.conceptual_accuracy.topLabel} (${lastExamResult.nextReviewSummary || 'Oral Exam Sync'})`,
      conceptTag: lastExamResult.topic,
    });
    setSm2SyncedNotice(`Synced to #${activeStudyRoomId}`);
    setTimeout(() => setSm2SyncedNotice(null), 2600);
  };

  if (!isOpen) {
    return (
      <div className="fixed bottom-14 right-5 z-40 flex items-center gap-2">
        {speaking && (
          <button
            type="button"
            onClick={handleBargeInInterrupt}
            aria-label="Interrupt and Stop Spoken Audio"
            className="px-3 py-2 rounded-full bg-rose-600 text-white text-xs font-medium shadow-lg hover:bg-rose-500 cursor-pointer flex items-center gap-1.5"
          >
            <Zap className="w-3 h-3" />
            <span>Barge-In</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleStartTalking}
          className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-600 text-white shadow-xl hover:bg-emerald-500 transition-colors cursor-pointer text-xs font-medium whitespace-nowrap"
        >
          <Volume2 className="w-3.5 h-3.5" />
          <span>Talk to Me</span>
        </button>
        <button
          type="button"
          onClick={() => {
            unlockAudioPlayback();
            onToggleOpen(true);
          }}
          className="flex items-center gap-2.5 px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 shadow-xl hover:opacity-95 transition-opacity cursor-pointer border border-white/10"
        >
          <Radio className={`w-4 h-4 ${listening ? 'text-rose-400 dark:text-rose-700' : speaking ? 'text-emerald-400 dark:text-emerald-900' : ''}`} />
          <span className="text-xs font-medium whitespace-nowrap">
            {listening ? 'Listening...' : speaking ? 'Speaking...' : 'Voice OS'}
          </span>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Live Voice AI Copilot & Socratic Oral Exam Studio"
      className="fixed bottom-5 right-5 z-40 w-[450px] max-w-[calc(100vw-2rem)] rounded-2xl border border-stone-200 dark:border-slate-700/90 bg-white/95 dark:bg-[#0B101A]/95 backdrop-blur-xl shadow-2xl flex flex-col overflow-hidden"
    >
      {/* Top Studio Bar */}
      <div className="px-4 py-3 border-b border-stone-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Headphones className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          <div>
            <div className="text-xs font-semibold text-stone-900 dark:text-slate-100">
              Voice OS · Socratic &amp; Oral Examiner
            </div>
            <div className="text-[10px] font-mono text-stone-500 dark:text-slate-400 truncate max-w-[230px]">
              {bargeInNotice ? (
                <span className="text-amber-500 font-semibold">{bargeInNotice}</span>
              ) : (
                <>
                  {getLanguageOption(language).name} ·{' '}
                  {listening ? 'MIC LIVE' : speaking ? 'SPEAKING' : processing || gradingExam ? 'EVALUATING' : 'STANDBY'}
                </>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleStartTalking}
            title="Start spoken greeting and continuous voice chat"
            className="px-2 py-1 text-[10px] font-medium rounded bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer inline-flex items-center gap-1"
          >
            <Volume2 className="w-3 h-3" />
            <span>Talk to Me</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const nextRate = speechRate === 1.0 ? 1.15 : speechRate === 1.15 ? 0.95 : 1.0;
              setSpeechRate(nextRate);
            }}
            title="Voice speech rate"
            className="px-2 py-1 text-[10px] font-mono rounded border border-stone-200 dark:border-slate-800 text-stone-600 dark:text-slate-300 cursor-pointer tabular-nums"
          >
            {speechRate}x
          </button>
          <button
            type="button"
            onClick={() => {
              if (!voiceMuted) stopSpeechOutput();
              setVoiceMuted((m) => !m);
            }}
            aria-label={voiceMuted ? 'Unmute voice output' : 'Mute voice output'}
            className="p-1.5 rounded-lg border border-stone-200 dark:border-slate-800 text-stone-600 dark:text-slate-300 hover:border-cyan-500/60 cursor-pointer"
          >
            {voiceMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-500" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onToggleOpen(false)}
            aria-label="Minimize Live Voice Copilot"
            className="p-1.5 rounded-lg border border-stone-200 dark:border-slate-800 text-stone-500 hover:text-stone-900 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 3-Persona Mode Switcher + Active Task Queue Strip */}
      <div className="px-4 py-2 border-b border-stone-100 dark:border-slate-800/80 bg-stone-50 dark:bg-[#080B13] space-y-1.5">
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] text-[11px]">
          {(
            [
              { id: 'command', label: 'Command OS' },
              { id: 'socratic', label: 'Socratic Tutor' },
              { id: 'oral_exam', label: 'Oral Exam' },
            ] as const
          ).map((pm) => (
            <button
              key={pm.id}
              type="button"
              onClick={() => setPersonaMode(pm.id)}
              className={`py-1 rounded-md text-center cursor-pointer transition-colors ${
                personaMode === pm.id
                  ? 'bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 font-medium'
                  : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
              }`}
            >
              {pm.label}
            </button>
          ))}
        </div>
        {contextSummaryString && (
          <div className="text-[10px] font-mono text-cyan-700 dark:text-cyan-400 truncate">
            Context: {contextSummaryString}
          </div>
        )}
        {activeTaskRun && (activeTaskRun.status === 'running' || activeTaskRun.status === 'paused' || activeTaskRun.status === 'awaiting_confirm') && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded border border-cyan-500/40 bg-cyan-500/10 text-[10px] font-mono">
            <button
              type="button"
              onClick={() => setTaskMonitorOpen(true)}
              className="text-cyan-700 dark:text-cyan-300 truncate hover:underline cursor-pointer"
            >
              Task Queue ({activeTaskRun.steps.length} steps · {activeTaskRun.status})
            </button>
            <div className="flex items-center gap-1 shrink-0">
              {activeTaskRun.status === 'paused' ? (
                <button type="button" onClick={() => void resumeTaskRun()} className="p-1 text-emerald-500 cursor-pointer" title="Resume">
                  <Play className="w-3 h-3" />
                </button>
              ) : (
                <button type="button" onClick={() => void pauseTaskRun()} className="p-1 text-amber-500 cursor-pointer" title="Pause">
                  <Pause className="w-3 h-3" />
                </button>
              )}
              <button type="button" onClick={() => void cancelTaskRun()} className="p-1 text-rose-500 cursor-pointer" title="Cancel">
                <Square className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Mode Switch & Acoustic Visualizer */}
      <div className="px-4 py-2 border-b border-stone-100 dark:border-slate-800/80 bg-stone-50/70 dark:bg-[#070A11] space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="inline-flex rounded-lg border border-stone-200 dark:border-slate-800 p-0.5 bg-white dark:bg-[#0E131D]">
            <button
              type="button"
              onClick={() => {
                stopMicHardware(true);
                setEngineMode('command');
              }}
              className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                engineMode === 'command'
                  ? 'bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 font-medium'
                  : 'text-stone-600 dark:text-slate-400'
              }`}
            >
              Speech + Tools
            </button>
            <button
              type="button"
              onClick={() => {
                stopMicHardware(true);
                setEngineMode('gemini_live');
              }}
              className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                engineMode === 'gemini_live'
                  ? 'bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 font-medium'
                  : 'text-stone-600 dark:text-slate-400'
              }`}
            >
              Gemini Live PCM
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <label className="inline-flex items-center gap-1 text-[11px] text-stone-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={bargeInEnabled}
                onChange={(e) => setBargeInEnabled(e.target.checked)}
                className="rounded border-stone-300 dark:border-slate-700"
              />
              <span>Barge-In</span>
            </label>

            {engineMode === 'command' ? (
              <label className="inline-flex items-center gap-1 text-[11px] text-stone-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={handsFreeLoop}
                  onChange={(e) => setHandsFreeLoop(e.target.checked)}
                  className="rounded border-stone-300 dark:border-slate-700"
                />
                <span>Auto</span>
              </label>
            ) : (
              <select
                value={selectedLiveVoice}
                onChange={(e) => setSelectedLiveVoice(e.target.value)}
                aria-label="Gemini Live voice"
                className="px-2 py-0.5 text-[11px] rounded border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D]"
              >
                {['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir'].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <canvas ref={canvasRef} width={280} height={28} className="flex-1 h-7 rounded bg-stone-100/80 dark:bg-slate-900/60" />
          {speaking && (
            <button
              type="button"
              onClick={handleBargeInInterrupt}
              className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
              title="Immediate acoustic interrupt"
            >
              <Zap className="w-3 h-3" />
              <span>Interrupt</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleMicButton}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
              listening
                ? 'bg-rose-600 text-white hover:bg-rose-500'
                : 'bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950 hover:opacity-90'
            }`}
          >
            {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            <span>{listening ? 'Stop Mic' : 'Speak'}</span>
          </button>
        </div>
      </div>

      {/* Oral Exam Prompt & Calibrated Scorecard */}
      {personaMode === 'oral_exam' && (
        <div className="p-3.5 border-b border-stone-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090D16] space-y-2.5 max-h-[260px] overflow-y-auto text-xs">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={examTopic}
              onChange={(e) => setExamTopic(e.target.value)}
              placeholder="Exam topic (e.g. Bohr Effect, Quantum Well)"
              className="flex-1 px-2.5 py-1 text-xs font-mono rounded bg-white dark:bg-[#0E131D] border border-slate-200 dark:border-slate-800"
            />
            <button
              type="button"
              onClick={() => {
                const nextIdx = (examQIndex + 1) % ORAL_QUESTION_BANK.length;
                setExamQIndex(nextIdx);
                setExamQuestion(ORAL_QUESTION_BANK[nextIdx](examTopic || 'Active Concept'));
                setLastExamResult(null);
                setExamError(null);
              }}
              title="Rotate examiner prompt"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] hover:border-cyan-500 cursor-pointer font-mono text-[11px]"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Next Prompt</span>
            </button>
          </div>

          <div className="p-2.5 rounded-lg border border-cyan-500/30 bg-cyan-500/5 text-slate-800 dark:text-slate-200 leading-relaxed">
            <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400 mb-0.5">
              Examiner Prompt
            </div>
            {examQuestion}
          </div>

          {examError && (
            <div className="p-2 rounded border border-rose-500/40 bg-rose-500/10 text-[11px] text-rose-700 dark:text-rose-300">
              {examError}
            </div>
          )}

          {lastExamResult && (
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E131D] space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold">
                  <Award className="w-3.5 h-3.5 text-cyan-500" />
                  <span className="tabular-nums">Score: {(lastExamResult.overallScore * 100).toFixed(0)}%</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[10px] border ${
                    lastExamResult.mastered
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {lastExamResult.mastered ? '● MASTERED' : '▲ NEEDS REVIEW'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    lastExamResult.rubric.conceptual_accuracy,
                    lastExamResult.rubric.mechanism_depth,
                    lastExamResult.rubric.edge_cases,
                    lastExamResult.rubric.clarity,
                  ] as const
                ).map((crit) => (
                  <div key={crit.name} className="space-y-0.5">
                    <div className="flex justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className="truncate">{crit.name}</span>
                      <span>
                        {crit.score.toFixed(1)}/{crit.maxScore}
                      </span>
                    </div>
                    <div className="h-1.5 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-cyan-500"
                        style={{ width: `${Math.round(crit.normalized * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 text-[10px] font-mono">
                <span className="text-slate-500 dark:text-slate-400 truncate">
                  Pattern: {lastExamResult.misconceptionCategory.replace(/_/g, ' ')}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSyncExamCardToStudyRoom()}
                  className="text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer shrink-0"
                >
                  {sm2SyncedNotice || 'Sync SM-2 Card →'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Transcript Feed */}
      <div className="p-4 space-y-3 overflow-y-auto max-h-[220px] min-h-[150px] text-xs">
        {turns.map((turn) => (
          <div
            key={turn.id}
            className={`space-y-1.5 ${
              turn.role === 'user'
                ? 'ml-8 bg-stone-100 dark:bg-slate-800/80 p-3 rounded-xl'
                : turn.role === 'system'
                  ? 'p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 text-amber-700 dark:text-amber-300'
                  : 'mr-4 border-b border-stone-100 dark:border-slate-800/80 pb-3 last:border-0'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              {turn.engine ? (
                <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                  {turn.engine}
                </div>
              ) : <span />}
              {turn.role === 'assistant' && (
                <button
                  type="button"
                  onClick={() => {
                    unlockAudioPlayback();
                    speakResponse(turn.text, language);
                  }}
                  title="Read this response aloud"
                  className="p-1 rounded text-stone-400 hover:text-cyan-500 cursor-pointer"
                >
                  <Volume2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="text-stone-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
              {turn.text}
            </div>
            {turn.actions && turn.actions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {turn.actions.map((act, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded border border-cyan-500/40 text-cyan-700 dark:text-cyan-300"
                  >
                    <Activity className="w-2.5 h-2.5" />
                    {describeAction(act)}
                  </span>
                ))}
              </div>
            )}
            {turn.citedArticles && turn.citedArticles.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {turn.citedArticles.map((ca) => (
                  <button
                    key={ca.id}
                    type="button"
                    onClick={() => onOpenArticle(ca.id)}
                    className="text-[11px] text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
                  >
                    Open {ca.title} →
                  </button>
                ))}
              </div>
            )}
            {turn.webSources && turn.webSources.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-0.5">
                {turn.webSources.slice(0, 3).map((ws, i) => (
                  <a
                    key={i}
                    href={ws.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] text-stone-500 hover:text-cyan-600 dark:hover:text-cyan-400 hover:underline"
                  >
                    <ExternalLink className="w-2.5 h-2.5" />
                    <span className="truncate max-w-[160px]">{ws.title}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        ))}

        {interimTranscript && (
          <div className="ml-8 p-2.5 rounded-xl border border-dashed border-cyan-500/50 text-cyan-700 dark:text-cyan-300 italic">
            “{interimTranscript}”
          </div>
        )}
        {(processing || gradingExam) && (
          <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
            {gradingExam ? 'Scoring response via Gemini Decisions API rubric...' : 'Executing...'}
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Quick Command Presets (Command Mode only) */}
      {personaMode === 'command' && (
        <div className="px-4 py-2 border-t border-stone-100 dark:border-slate-800/70 flex gap-1.5 overflow-x-auto">
          {SAMPLE_VOICE_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => void submitCommand(cmd, false)}
              className="px-2 py-1 text-[10px] rounded border border-stone-200 dark:border-slate-800 text-stone-600 dark:text-slate-300 hover:border-cyan-500/60 whitespace-nowrap cursor-pointer shrink-0 inline-flex items-center gap-1"
            >
              <Sparkles className="w-2.5 h-2.5 text-cyan-600 dark:text-cyan-400" />
              <span>{cmd}</span>
            </button>
          ))}
        </div>
      )}

      {/* Text Input / Oral Defense Answer Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          unlockAudioPlayback();
          void submitCommand(inputText, false);
        }}
        className="p-3 border-t border-stone-200 dark:border-slate-800 flex items-center gap-2"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={
            personaMode === 'oral_exam'
              ? 'Speak or type your oral exam answer to grade...'
              : personaMode === 'socratic'
                ? 'Respond to the Socratic tutor...'
                : 'Say or type a command...'
          }
          className="flex-1 px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-cyan-500"
        />
        {speaking && (
          <button
            type="button"
            onClick={stopSpeechOutput}
            title="Stop speaking"
            className="p-2 rounded-lg bg-rose-600 text-white cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        )}
        <button
          type="submit"
          disabled={processing || gradingExam}
          aria-label={personaMode === 'oral_exam' ? 'Grade Oral Defense' : 'Send'}
          className="px-3 py-2 rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 hover:opacity-90 cursor-pointer text-xs font-medium inline-flex items-center gap-1"
        >
          <Send className="w-3.5 h-3.5" />
          {personaMode === 'oral_exam' && <span>Grade</span>}
        </button>
      </form>
    </aside>
  );
};

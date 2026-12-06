import {
  Archive,
  Award,
  BookOpen,
  Check,
  Copy,
  FileText,
  Layers,
  Plus,
  RefreshCw,
  RotateCw,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  StudyFlashcard,
  StudyNote,
  StudyParticipant,
  StudyRoomState,
  UserSession,
} from '../../shared/types.ts';
import { useWorkstation } from '../context/WorkstationContext.tsx';
import { api, BootstrapPayload } from '../lib/api.ts';
import { PaperComposerView } from './PaperComposerView.tsx';

export type StudySubTab = 'rooms' | 'composer' | 'archive';

interface CollaborativeStudyViewProps {
  articles: BootstrapPayload['articles'];
  user: UserSession | null;
  roomId: string;
  initialSubTab?: StudySubTab;
  onChangeRoomId: (roomId: string) => void;
  onOpenArticle: (articleId: string) => void;
  onStartOralExam?: (topic: string) => void;
  externalSyncNonce?: number;
}

export const CollaborativeStudyView: React.FC<CollaborativeStudyViewProps> = ({
  articles,
  user,
  roomId,
  initialSubTab = 'rooms',
  onChangeRoomId,
  onOpenArticle,
  onStartOralExam,
  externalSyncNonce = 0,
}) => {
  const {
    briefs,
    oralExams,
    labPresets,
    deleteBrief,
    deleteLabPreset,
    insertBriefIntoComposer,
    setActiveStudyRoomContext,
  } = useWorkstation();
  const [subTab, setSubTab] = useState<StudySubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const [roomsList, setRoomsList] = useState<
    Array<{ id: string; name: string; topicFocus: string; notesCount: number; flashcardsCount: number; activeParticipants: number }>
  >([]);
  const [room, setRoom] = useState<StudyRoomState | null>(null);
  const [participants, setParticipants] = useState<StudyParticipant[]>([]);
  const [myClientId, setMyClientId] = useState<string>('');
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'reconnecting'>('connecting');

  const [displayName, setDisplayName] = useState<string>(() => {
    try {
      return user?.displayName || localStorage.getItem('uk_study_alias') || `Scholar-${Math.floor(100 + Math.random() * 899)}`;
    } catch {
      return 'Scholar';
    }
  });

  useEffect(() => {
    if (user?.displayName) setDisplayName(user.displayName);
  }, [user?.displayName]);

  useEffect(() => {
    try {
      localStorage.setItem('uk_study_alias', displayName);
    } catch {
      // ignore storage errors
    }
  }, [displayName]);

  // Create room form
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomFocus, setNewRoomFocus] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  // Notes editor state
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteArticleId, setNoteArticleId] = useState('');

  // Flashcards deck state
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [tagFilter, setTagFilter] = useState('all');
  const [showNewCardForm, setShowNewCardForm] = useState(false);
  const [cardFront, setCardFront] = useState('');
  const [cardBack, setCardBack] = useState('');
  const [cardTag, setCardTag] = useState('Physics & Computation');

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const isUnmountedRef = useRef(false);
  const myClientIdRef = useRef('');
  myClientIdRef.current = myClientId;

  const refreshRoomsIndex = () => {
    api
      .listStudyRooms()
      .then((res) => setRoomsList(res.rooms))
      .catch(() => {});
  };

  useEffect(() => {
    refreshRoomsIndex();
  }, [roomId, externalSyncNonce]);

  useEffect(() => {
    isUnmountedRef.current = false;
    let attempt = 0;

    const connect = () => {
      if (isUnmountedRef.current) return;
      setWsStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws/study-room?room=${encodeURIComponent(roomId)}&name=${encodeURIComponent(
        displayName
      )}&role=${encodeURIComponent(user?.role || 'researcher')}`;

      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setWsStatus('connected');
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as {
            type: string;
            clientId?: string;
            actorId?: string;
            room?: StudyRoomState;
            participants?: StudyParticipant[];
            note?: StudyNote;
            noteId?: string;
            flashcard?: StudyFlashcard;
            cardId?: string;
          };

          if (msg.type === 'room:sync' && msg.room) {
            if (msg.clientId) setMyClientId(msg.clientId);
            setRoom(msg.room);
            if (msg.participants) setParticipants(msg.participants);
            return;
          }

          if (msg.type === 'presence:sync' && msg.participants) {
            setParticipants(msg.participants);
            refreshRoomsIndex();
            return;
          }

          if (msg.type === 'note:upsert' && msg.note) {
            setRoom((prev) => {
              if (!prev) return prev;
              const idx = prev.notes.findIndex((n) => n.id === msg.note!.id);
              if (idx >= 0) {
                if (msg.note!.updatedAt < prev.notes[idx].updatedAt) return prev;
                const copy = [...prev.notes];
                copy[idx] = msg.note!;
                return { ...prev, notes: copy };
              }
              return { ...prev, notes: [msg.note!, ...prev.notes] };
            });
            return;
          }

          if (msg.type === 'note:delete' && msg.noteId) {
            setRoom((prev) => (prev ? { ...prev, notes: prev.notes.filter((n) => n.id !== msg.noteId) } : prev));
            return;
          }

          if (msg.type === 'flashcard:upsert' && msg.flashcard) {
            setRoom((prev) => {
              if (!prev) return prev;
              const idx = prev.flashcards.findIndex((c) => c.id === msg.flashcard!.id);
              if (idx >= 0) {
                if (msg.flashcard!.updatedAt < prev.flashcards[idx].updatedAt) return prev;
                const copy = [...prev.flashcards];
                copy[idx] = msg.flashcard!;
                return { ...prev, flashcards: copy };
              }
              return { ...prev, flashcards: [msg.flashcard!, ...prev.flashcards] };
            });
            return;
          }

          if (msg.type === 'flashcard:delete' && msg.cardId) {
            setRoom((prev) =>
              prev ? { ...prev, flashcards: prev.flashcards.filter((c) => c.id !== msg.cardId) } : prev
            );
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (isUnmountedRef.current) return;
        attempt += 1;
        setWsStatus('reconnecting');
        const delay = Math.min(6000, 700 * Math.pow(1.6, attempt));
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      isUnmountedRef.current = true;
      if (reconnectTimerRef.current !== null) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
    };
  }, [roomId, user?.role]);

  // Trigger full snapshot resync if external Voice AI or tray updated the active room
  useEffect(() => {
    if (externalSyncNonce > 0 && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'room:request_sync' }));
    }
  }, [externalSyncNonce]);

  useEffect(() => {
    if (room) {
      setActiveStudyRoomContext({
        id: room.id,
        name: room.name,
        topicFocus: room.topicFocus,
      });
    }
    return () => {
      setActiveStudyRoomContext(undefined);
    };
  }, [room, setActiveStudyRoomContext]);

  const handleAliasBlur = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'presence:update', displayName }));
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    try {
      const created = await api.createStudyRoom({ name: newRoomName.trim(), topicFocus: newRoomFocus.trim() });
      setNewRoomName('');
      setNewRoomFocus('');
      onChangeRoomId(created.room.id);
      refreshRoomsIndex();
    } catch {
      // ignore
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    const payload = {
      id: editingNoteId || undefined,
      title: noteTitle.trim() || 'Shared Research Note',
      content: noteContent.trim(),
      linkedArticleId: noteArticleId || undefined,
      updatedAt: Date.now(),
    };
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'note:upsert', note: payload }));
    } else {
      await api.addStudyNote(roomId, payload);
      const snap = await api.getStudyRoom(roomId);
      setRoom(snap.room);
    }
    setEditingNoteId(null);
    setNoteTitle('');
    setNoteContent('');
    setNoteArticleId('');
  };

  const handleDeleteNote = (noteId: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'note:delete', noteId }));
    }
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardFront.trim() || !cardBack.trim()) return;
    const payload = {
      front: cardFront.trim(),
      back: cardBack.trim(),
      conceptTag: cardTag.trim() || 'General',
      updatedAt: Date.now(),
    };
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'flashcard:upsert', flashcard: payload }));
    } else {
      await api.addStudyFlashcard(roomId, payload);
      const snap = await api.getStudyRoom(roomId);
      setRoom(snap.room);
    }
    setCardFront('');
    setCardBack('');
    setShowNewCardForm(false);
    setCardIndex(0);
    setCardFlipped(false);
  };

  const handleReviewCard = (cardId: string, quality: 'again' | 'good' | 'easy') => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'flashcard:review', cardId, quality }));
    }
    setCardFlipped(false);
    setCardIndex((i) => (filteredCards.length > 0 ? (i + 1) % filteredCards.length : 0));
  };

  const handleDeleteCard = (cardId: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'flashcard:delete', cardId }));
    }
    setCardFlipped(false);
    setCardIndex(0);
  };

  const availableTags = useMemo(() => {
    const tags = new Set<string>();
    for (const c of room?.flashcards || []) tags.add(c.conceptTag || 'General');
    return Array.from(tags);
  }, [room?.flashcards]);

  const filteredCards = useMemo(() => {
    const all = room?.flashcards || [];
    return tagFilter === 'all' ? all : all.filter((c) => c.conceptTag === tagFilter);
  }, [room?.flashcards, tagFilter]);

  const safeCardIndex = filteredCards.length > 0 ? Math.min(cardIndex, filteredCards.length - 1) : 0;
  const activeCard = filteredCards[safeCardIndex] || null;

  return (
    <div className="space-y-6 pb-12">
      {/* Study Hub Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-[#0E131D] border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'rooms', label: 'Seminar Rooms & Flashcards', icon: Users },
              { id: 'composer', label: 'Paper Composer (LaTeX/BibTeX)', icon: FileText },
              { id: 'archive', label: `Saved Briefs & Exams (${briefs.length + oralExams.length})`, icon: Archive },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  subTab === t.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-cyan-300'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          Room #{roomId} · Offline-Ready + Cloud Sync
        </div>
      </div>

      {subTab === 'composer' && <PaperComposerView articles={articles} />}

      {subTab === 'archive' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Saved AI Synthesis Briefs */}
          <section className="lg:col-span-6 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                  Saved AI Synthesis Briefs
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Cited research briefs persisted offline &amp; synced to cloud
                </p>
              </div>
              <span className="font-mono text-xs text-slate-400 tabular-nums">{briefs.length}</span>
            </div>

            {briefs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
                No saved briefs yet. Generate and save one from Cited Synthesis inside Ask AI.
              </div>
            ) : (
              <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                {briefs.map((b) => (
                  <article
                    key={b.id}
                    className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#07090E] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{b.title}</h3>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {b.citations.length} citations · {b.epistemicVerdict}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteBrief(b.id)}
                        aria-label="Delete synthesis brief"
                        className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3">{b.summaryMarkdown}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          insertBriefIntoComposer(b);
                          setSubTab('composer');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 cursor-pointer"
                      >
                        <FileText className="w-3 h-3" />
                        <span>Open in Paper Composer</span>
                      </button>
                      {onStartOralExam && (
                        <button
                          type="button"
                          onClick={() => onStartOralExam(b.title)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Oral Exam</span>
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Calibrated Oral Exam History & Python Notebooks */}
          <section className="lg:col-span-6 space-y-6">
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                    Calibrated Oral Exam Assessments
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Multi-criterion Decisions API mastery transcripts
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-400 tabular-nums">{oralExams.length}</span>
              </div>

              {oralExams.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
                  No oral exam scores saved yet. Open Voice OS and switch to Oral Exam mode.
                </div>
              ) : (
                <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                  {oralExams.map((ex) => (
                    <div
                      key={ex.id}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#07090E] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{ex.topic}</span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono rounded tabular-nums ${
                            ex.mastered
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          <Award className="w-3 h-3" />
                          <span>
                            {ex.overallScore}% · {ex.mastered ? 'Mastered' : 'Review'}
                          </span>
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 italic">“{ex.question}”</p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>Acc: {ex.rubric.conceptual_accuracy.score}/4</span>
                        <span>Mech: {ex.rubric.mechanism_depth.score}/4</span>
                        <span>Edge: {ex.rubric.edge_cases.score}/4</span>
                        <span>Clar: {ex.rubric.clarity.score}/4</span>
                      </div>
                      <div className="text-[11px] font-mono text-cyan-700 dark:text-cyan-400">
                        Diagnostic: {ex.misconceptionCategory}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {labPresets.length > 0 && (
              <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] space-y-3">
                <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <span>Saved Lab &amp; Python Notebooks</span>
                  <span className="tabular-nums">{labPresets.length}</span>
                </div>
                <div className="space-y-2">
                  {labPresets.map((lp) => (
                    <div
                      key={lp.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#07090E] text-xs"
                    >
                      <div className="truncate">
                        <span className="font-medium text-slate-900 dark:text-slate-100">{lp.title}</span>
                        <span className="ml-2 font-mono text-[10px] text-cyan-600 dark:text-cyan-400">{lp.domain}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteLabPreset(lp.id)}
                        aria-label="Delete lab preset"
                        className="text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'rooms' && (
        <>
          {/* Studio Header */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-widest text-cyan-600 dark:text-cyan-400">
                WebSocket Real-Time Study Workstation · Last-Write-Wins Sync
              </p>
              <h1 className="text-2xl sm:text-3xl font-display font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {room?.name || 'Collaborative Study Room'}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                {room?.topicFocus || 'Synchronize research notes and spaced-repetition flashcard decks across participants.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] font-mono tabular-nums">
                <span
                  className={`w-2 h-2 rounded-full ${
                    wsStatus === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                <span>{wsStatus === 'connected' ? 'Live Sync' : 'Reconnecting'}</span>
                <span className="text-slate-400">·</span>
                <span>{participants.length} Active</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(roomId).catch(() => {});
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 1600);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] hover:border-cyan-500/60 cursor-pointer font-mono"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>#{roomId}</span>
              </button>

              <button
                type="button"
                onClick={() => wsRef.current?.readyState === WebSocket.OPEN && wsRef.current.send(JSON.stringify({ type: 'room:request_sync' }))}
                aria-label="Force room sync"
                className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] hover:border-cyan-500/60 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Room Switcher + Collaborator Presence Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Seminar Rooms
            </span>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">Your alias:</span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                onBlur={handleAliasBlur}
                className="px-2 py-1 text-xs font-mono rounded bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800 w-36 focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {roomsList.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setCardIndex(0);
                  setCardFlipped(false);
                  onChangeRoomId(r.id);
                }}
                className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                  r.id === roomId
                    ? 'border-cyan-500 bg-cyan-500/10 text-cyan-800 dark:text-cyan-200'
                    : 'border-slate-200 dark:border-slate-800 hover:border-cyan-500/50 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="font-medium">{r.name}</div>
                <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  {r.notesCount} notes · {r.flashcardsCount} cards · {r.activeParticipants} live
                </div>
              </button>
            ))}
          </div>

          <form onSubmit={handleCreateRoom} className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
            <input
              type="text"
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              placeholder="New seminar room name..."
              className="flex-1 min-w-[160px] px-3 py-1.5 text-xs rounded bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-cyan-500"
            />
            <input
              type="text"
              value={newRoomFocus}
              onChange={(e) => setNewRoomFocus(e.target.value)}
              placeholder="Focus topic (optional)"
              className="flex-1 min-w-[160px] px-3 py-1.5 text-xs rounded bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create / Join</span>
            </button>
          </form>
        </div>

        {/* Connected Collaborators List */}
        <div className="lg:col-span-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] space-y-2.5">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-cyan-500" />
              <span>Connected Participants</span>
            </span>
            <span className="tabular-nums">{participants.length}</span>
          </div>
          <div className="space-y-1.5 max-h-36 overflow-y-auto">
            {participants.map((p) => (
              <div
                key={p.clientId}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800 text-xs"
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                    {p.displayName} {p.clientId === myClientId ? '(you)' : ''}
                  </span>
                </span>
                <span className="font-mono text-[10px] text-slate-400 shrink-0">{p.role}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main Split: Collaborative Shared Notes (Left 6) + Shared Spaced-Repetition Deck (Right 6) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Shared Notes Column */}
        <section className="xl:col-span-6 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                Shared Study Notes
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Co-authored insights broadcast live to all room members ({room?.notes.length || 0})
              </p>
            </div>
            {editingNoteId && (
              <button
                type="button"
                onClick={() => {
                  setEditingNoteId(null);
                  setNoteTitle('');
                  setNoteContent('');
                  setNoteArticleId('');
                }}
                className="text-xs text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
              >
                New note
              </button>
            )}
          </div>

          <form onSubmit={handleSaveNote} className="space-y-2.5 p-3.5 rounded-lg bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800">
            <input
              type="text"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Note heading..."
              className="w-full px-3 py-1.5 text-xs font-medium rounded bg-white dark:bg-[#0E131D] border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-cyan-500"
            />
            <textarea
              rows={3}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Write derivations, hypotheses, or study summaries to share with the room..."
              className="w-full px-3 py-2 text-xs rounded bg-white dark:bg-[#0E131D] border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-cyan-500"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={noteArticleId}
                onChange={(e) => setNoteArticleId(e.target.value)}
                aria-label="Link note to monograph"
                className="px-2.5 py-1.5 text-xs rounded bg-white dark:bg-[#0E131D] border border-slate-200 dark:border-slate-800 max-w-[230px]"
              >
                <option value="">Optional: Link monograph...</option>
                {articles.slice(0, 40).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-medium rounded bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
              >
                {editingNoteId ? 'Publish Update' : 'Broadcast Note'}
              </button>
            </div>
          </form>

          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {(room?.notes || []).length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
                No notes in this study room yet. Broadcast the first synthesis above.
              </div>
            ) : (
              room!.notes.map((n) => {
                const linkedArt = n.linkedArticleId ? articles.find((a) => a.id === n.linkedArticleId) : undefined;
                return (
                  <article
                    key={n.id}
                    className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#07090E] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{n.title}</h3>
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {n.authorName} · {new Date(n.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(n.id);
                            setNoteTitle(n.title);
                            setNoteContent(n.content);
                            setNoteArticleId(n.linkedArticleId || '');
                          }}
                          className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(n.id)}
                          aria-label="Delete shared note"
                          className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {n.content}
                    </p>
                    {linkedArt && (
                      <button
                        type="button"
                        onClick={() => onOpenArticle(linkedArt.id)}
                        className="inline-flex items-center gap-1.5 text-[11px] font-mono text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>Monograph: {linkedArt.title}</span>
                      </button>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </section>

        {/* Shared Spaced-Repetition Flashcard Deck Column */}
        <section className="xl:col-span-6 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                Collaborative Flashcard Deck
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {filteredCards.length} active cards · SM-2 Ease &amp; Mastery Synced
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={tagFilter}
                onChange={(e) => {
                  setTagFilter(e.target.value);
                  setCardIndex(0);
                  setCardFlipped(false);
                }}
                aria-label="Filter flashcards by concept tag"
                className="px-2.5 py-1.5 text-xs rounded bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800"
              >
                <option value="all">All Tags</option>
                {availableTags.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowNewCardForm((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Card</span>
              </button>
            </div>
          </div>

          {showNewCardForm && (
            <form onSubmit={handleSaveCard} className="space-y-2.5 p-3.5 rounded-lg bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800">
              <input
                type="text"
                value={cardTag}
                onChange={(e) => setCardTag(e.target.value)}
                placeholder="Concept tag (e.g. Quantum Mechanics)"
                className="w-full px-3 py-1.5 text-xs font-mono rounded bg-white dark:bg-[#0E131D] border border-slate-200 dark:border-slate-800"
              />
              <input
                type="text"
                value={cardFront}
                onChange={(e) => setCardFront(e.target.value)}
                placeholder="Prompt / Question (front)..."
                className="w-full px-3 py-1.5 text-xs rounded bg-white dark:bg-[#0E131D] border border-slate-200 dark:border-slate-800"
              />
              <textarea
                rows={2}
                value={cardBack}
                onChange={(e) => setCardBack(e.target.value)}
                placeholder="Answer / Derivation (back)..."
                className="w-full px-3 py-1.5 text-xs rounded bg-white dark:bg-[#0E131D] border border-slate-200 dark:border-slate-800"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewCardForm(false)}
                  className="px-3 py-1.5 text-xs text-slate-500 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-medium rounded bg-cyan-600 text-white cursor-pointer"
                >
                  Sync Card to Deck
                </button>
              </div>
            </form>
          )}

          {activeCard ? (
            <div className="space-y-4">
              <div
                onClick={() => setCardFlipped((f) => !f)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    setCardFlipped((f) => !f);
                  }
                }}
                className="min-h-[220px] p-6 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#07090E] flex flex-col justify-between cursor-pointer hover:border-cyan-500/70 transition-colors"
              >
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  <span>
                    {activeCard.conceptTag} · {cardFlipped ? 'ANSWER' : 'PROMPT'}
                  </span>
                  <span className="tabular-nums">
                    Card {safeCardIndex + 1} / {filteredCards.length} · Ease {activeCard.easeFactor.toFixed(2)}
                  </span>
                </div>

                <div className="py-6 text-center text-base sm:text-lg font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                  {cardFlipped ? activeCard.back : activeCard.front}
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  <span>By {activeCard.createdBy}</span>
                  <span className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400">
                    <RotateCw className="w-3 h-3" />
                    <span>Click or Space to flip</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleReviewCard(activeCard.id, 'again')}
                    className="px-3 py-1.5 text-xs font-medium rounded border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 cursor-pointer"
                  >
                    Again (5m)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewCard(activeCard.id, 'good')}
                    className="px-3 py-1.5 text-xs font-medium rounded border border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 cursor-pointer"
                  >
                    Good (SM-2)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewCard(activeCard.id, 'easy')}
                    className="px-3 py-1.5 text-xs font-medium rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                  >
                    Easy (Master)
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCardFlipped(false);
                      setCardIndex((i) => (i - 1 + filteredCards.length) % filteredCards.length);
                    }}
                    className="px-2.5 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-800 cursor-pointer"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCardFlipped(false);
                      setCardIndex((i) => (i + 1) % filteredCards.length);
                    }}
                    className="px-2.5 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-800 cursor-pointer"
                  >
                    Next
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCard(activeCard.id)}
                    aria-label="Delete flashcard"
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {activeCard.masteredBy.length > 0 && (
                <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                  Mastered by: {activeCard.masteredBy.join(' · ')}
                </div>
              )}
            </div>
          ) : (
            <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl space-y-2">
              <Layers className="w-6 h-6 mx-auto text-slate-400" />
              <p>No flashcards in this study room yet. Add a prompt/answer card or command Voice AI to create one.</p>
            </div>
          )}
        </section>
      </div>
        </>
      )}
    </div>
  );
};

import { Award, CheckCircle2, ChevronLeft, ChevronRight, Layers, RotateCw, Sparkles } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { LearningPath, QuizQuestion } from '../../shared/types.ts';
import { api } from '../lib/api.ts';

interface LearningCenterViewProps {
  onOpenArticle: (id: string) => void;
}

export const LearningCenterView: React.FC<LearningCenterViewProps> = ({ onOpenArticle }) => {
  const [paths, setPaths] = useState<LearningPath[]>([]);
  const [completedLessons, setCompletedLessons] = useState<string[]>([]);
  const [quizScores, setQuizScores] = useState<Record<string, { score: number; total: number; completedAt: string }>>({});
  const [streakDays, setStreakDays] = useState(1);
  const [activePathId, setActivePathId] = useState<string>('');
  const [tab, setTab] = useState<'lessons' | 'quiz' | 'flashcards' | 'certificate'>('lessons');
  const [revealedSolutions, setRevealedSolutions] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [savingLessonId, setSavingLessonId] = useState<string | null>(null);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  // Quiz state
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [customTopic, setCustomTopic] = useState('');
  const [customQuiz, setCustomQuiz] = useState<QuizQuestion[] | null>(null);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);

  // Flashcard state
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [masteredCards, setMasteredCards] = useState<Record<string, boolean>>(() => {
    try {
      const saved = window.localStorage.getItem('uk_mastered_flashcards');
      return saved ? (JSON.parse(saved) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('uk_mastered_flashcards', JSON.stringify(masteredCards));
    } catch {
      // ignore storage errors
    }
  }, [masteredCards]);

  useEffect(() => {
    setLoading(true);
    api
      .getLearning()
      .then((res) => {
        setPaths(res.paths);
        setCompletedLessons(res.progress.completedLessons);
        setQuizScores(res.progress.quizScores);
        setStreakDays(res.progress.streakDays);
        if (res.paths[0]) setActivePathId(res.paths[0].id);
        setLoadError(null);
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'Unable to load structured learning tracks.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const activePath = paths.find((p) => p.id === activePathId) || paths[0];

  useEffect(() => {
    if (tab !== 'flashcards' || !activePath || activePath.flashcards.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setFlipped(false);
        setCardIndex((i) => (i + 1) % activePath.flashcards.length);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFlipped(false);
        setCardIndex((i) => (i - 1 + activePath.flashcards.length) % activePath.flashcards.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, activePath]);

  const handleMarkLessonDone = async (lessonId: string) => {
    if (completedLessons.includes(lessonId)) return;
    setActionError(null);
    setSavingLessonId(lessonId);
    try {
      const res = await api.saveProgress({ lessonId });
      setCompletedLessons(res.completedLessons);
      setStreakDays(res.streakDays);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save lesson progress.');
    } finally {
      setSavingLessonId(null);
    }
  };

  const activeQuestions = customQuiz || activePath?.quiz || [];

  const handleSubmitQuiz = async () => {
    if (!activePath || activeQuestions.length === 0) return;
    setActionError(null);
    const unanswered = activeQuestions.filter((q) => typeof answers[q.id] !== 'number');
    if (unanswered.length > 0) {
      setActionError(`Please answer all ${activeQuestions.length} questions before grading (${unanswered.length} remaining).`);
      return;
    }
    let score = 0;
    for (const q of activeQuestions) {
      if (answers[q.id] === q.correctIndex) score++;
    }
    setQuizSubmitted(true);
    if (!customQuiz) {
      setSubmittingQuiz(true);
      try {
        const res = await api.saveProgress({
          pathId: activePath.id,
          score,
          total: activeQuestions.length,
        });
        setQuizScores(res.quizScores);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Quiz graded locally, but score could not be saved.');
      } finally {
        setSubmittingQuiz(false);
      }
    }
  };

  const handleRetakeQuiz = () => {
    setAnswers({});
    setQuizSubmitted(false);
    setActionError(null);
  };

  const handleGenerateCustomQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTopic.trim()) {
      setActionError('Enter a topic name to generate a custom quiz.');
      return;
    }
    setActionError(null);
    setGeneratingQuiz(true);
    setQuizSubmitted(false);
    setAnswers({});
    try {
      const res = await api.generateQuiz({ topic: customTopic.trim() });
      setCustomQuiz(res.questions);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to generate custom quiz.');
    } finally {
      setGeneratingQuiz(false);
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-stone-500">Loading structured learning tracks...</div>;
  }

  if (loadError || !activePath) {
    return (
      <div className="p-6 rounded-xl border border-rose-500/30 bg-rose-500/5 text-sm text-rose-600 dark:text-rose-300">
        {loadError || 'No learning paths available.'}
      </div>
    );
  }

  const completedInPath = activePath.lessons.filter((l) => completedLessons.includes(l.id)).length;
  const pathScore = quizScores[activePath.id];
  const isCertified = completedInPath === activePath.lessons.length && Boolean(pathScore);
  const currentCard = activePath.flashcards[cardIndex];
  const masteredInPath = activePath.flashcards.filter((fc) => masteredCards[fc.id]).length;

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-3xl font-display font-medium text-stone-900 dark:text-slate-100">
            Structured Learning &amp; Mastery System
          </h1>
          <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
            Sequential roadmaps, worked practice problems, adaptive assessments, spaced flashcards, and completion certificates.
          </p>
        </div>
        <div className="text-xs font-mono text-stone-600 dark:text-slate-300 tabular-nums">
          Completed Lessons: {completedLessons.length} · Active Streak: {streakDays} days
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-xs underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Path Sidebar */}
        <aside className="lg:col-span-4 space-y-3">
          <div className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
            Available Roadmaps
          </div>
          {paths.map((p) => {
            const active = p.id === activePath.id;
            const doneCount = p.lessons.filter((l) => completedLessons.includes(l.id)).length;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setActivePathId(p.id);
                  setCustomQuiz(null);
                  setQuizSubmitted(false);
                  setAnswers({});
                  setCardIndex(0);
                  setFlipped(false);
                  setActionError(null);
                }}
                className={`w-full text-left p-4 rounded-xl border transition-colors space-y-2 cursor-pointer ${
                  active
                    ? 'border-cyan-500 bg-white dark:bg-[#0E131D]'
                    : 'border-stone-200 dark:border-slate-800 bg-white/60 dark:bg-[#0E131D]/50 hover:border-stone-400 dark:hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-mono text-stone-500 dark:text-slate-400">
                  {p.disciplineName} · {p.level}
                </div>
                <div className="font-display text-base font-medium text-stone-900 dark:text-slate-100">{p.title}</div>
                <div className="text-xs font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
                  {doneCount}/{p.lessons.length} chapters completed
                </div>
              </button>
            );
          })}
        </aside>

        {/* Active Learning Stage */}
        <div className="lg:col-span-8 space-y-6">
          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-4">
            <div className="text-xs font-mono text-stone-500 dark:text-slate-400">
              Prerequisites: {activePath.prerequisites.join(' · ')}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-display font-medium text-stone-900 dark:text-slate-100">{activePath.title}</h2>
              <span className="text-xs font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
                {Math.round((completedInPath / Math.max(1, activePath.lessons.length)) * 100)}% complete
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-cyan-500 transition-[width] duration-200"
                style={{ width: `${Math.round((completedInPath / Math.max(1, activePath.lessons.length)) * 100)}%` }}
              />
            </div>
            <p className="text-sm text-stone-600 dark:text-slate-300">{activePath.description}</p>

            <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-stone-100 dark:bg-[#07090E] w-fit">
              {(
                [
                  { id: 'lessons', label: 'Chapters & Practice' },
                  { id: 'quiz', label: 'Assessment Quiz' },
                  { id: 'flashcards', label: 'Flashcards' },
                  { id: 'certificate', label: 'Certificate' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setActionError(null);
                  }}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    tab === t.id
                      ? 'bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-cyan-300'
                      : 'text-stone-600 dark:text-slate-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {tab === 'lessons' && (
            <div className="space-y-4">
              {activePath.lessons.map((les) => {
                const done = completedLessons.includes(les.id);
                const showSol = Boolean(revealedSolutions[les.id]);
                const isSaving = savingLessonId === les.id;
                return (
                  <div
                    key={les.id}
                    className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-mono text-stone-500 dark:text-slate-400">
                          {les.durationMinutes} min · {done ? '● Completed' : '○ In Progress'}
                        </div>
                        <h3 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100 mt-0.5">
                          {les.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        {les.articleId && (
                          <button
                            type="button"
                            onClick={() => onOpenArticle(les.articleId!)}
                            className="px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer whitespace-nowrap"
                          >
                            Read Reference
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={done || isSaving}
                          onClick={() => handleMarkLessonDone(les.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap ${
                            done
                              ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 border border-emerald-600/30 cursor-default'
                              : 'bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer disabled:opacity-50'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isSaving ? 'Saving...' : done ? 'Completed' : 'Mark Complete'}</span>
                        </button>
                      </div>
                    </div>

                    <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed">{les.summary}</p>
                    <ul className="text-xs sm:text-sm text-stone-600 dark:text-slate-400 list-disc pl-5 space-y-1">
                      {les.keyTakeaways.map((kt, idx) => (
                        <li key={idx}>{kt}</li>
                      ))}
                    </ul>

                    {les.practiceProblem && (
                      <div className="p-4 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 space-y-2">
                        <div className="text-xs font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                          Practice Problem
                        </div>
                        <p className="text-sm text-stone-800 dark:text-slate-200">{les.practiceProblem.prompt}</p>
                        <button
                          type="button"
                          onClick={() => setRevealedSolutions((prev) => ({ ...prev, [les.id]: !showSol }))}
                          className="text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
                        >
                          {showSol ? 'Hide worked solution' : 'Reveal worked solution'}
                        </button>
                        {showSol && (
                          <p className="text-xs font-mono text-emerald-700 dark:text-emerald-400 pt-1">
                            {les.practiceProblem.solution}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'quiz' && (
            <div className="space-y-5">
              <form
                onSubmit={handleGenerateCustomQuiz}
                className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center"
              >
                <div className="flex-1">
                  <input
                    type="text"
                    value={customTopic}
                    onChange={(e) => setCustomTopic(e.target.value)}
                    placeholder="Generate an AI assessment quiz on any topic (e.g. Bayes theorem, CRISPR, Thermodynamics)..."
                    className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  />
                </div>
                <button
                  type="submit"
                  disabled={generatingQuiz}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                  <span>{generatingQuiz ? 'Generating...' : 'Generate Custom Quiz'}</span>
                </button>
                {customQuiz && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomQuiz(null);
                      setQuizSubmitted(false);
                      setAnswers({});
                      setActionError(null);
                    }}
                    className="px-3 py-2 text-xs text-stone-500 hover:text-stone-900 dark:hover:text-slate-200 cursor-pointer"
                  >
                    Use Path Quiz
                  </button>
                )}
              </form>

              {activeQuestions.map((q, qIdx) => (
                <div
                  key={q.id}
                  className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-3"
                >
                  <div className="text-sm font-medium text-stone-900 dark:text-slate-100">
                    {qIdx + 1}. {q.question}
                  </div>
                  <div className="space-y-2">
                    {q.options.map((opt, optIdx) => {
                      const picked = answers[q.id] === optIdx;
                      const isCorrect = q.correctIndex === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={quizSubmitted}
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                          className={`w-full text-left px-4 py-2.5 text-sm rounded-lg border transition-colors cursor-pointer disabled:cursor-default ${
                            quizSubmitted
                              ? isCorrect
                                ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : picked
                                  ? 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                  : 'border-stone-200 dark:border-slate-800'
                              : picked
                                ? 'border-cyan-500 bg-cyan-500/10 text-stone-900 dark:text-slate-100'
                                : 'border-stone-200 dark:border-slate-800 hover:border-stone-400'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {quizSubmitted && (
                    <p className="text-xs text-stone-600 dark:text-slate-400 pt-1">{q.explanation}</p>
                  )}
                </div>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {!quizSubmitted ? (
                    <button
                      type="button"
                      disabled={submittingQuiz}
                      onClick={handleSubmitQuiz}
                      className="px-5 py-2.5 text-sm font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer disabled:opacity-50"
                    >
                      {submittingQuiz ? 'Saving Score...' : 'Grade Assessment'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRetakeQuiz}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Retake Quiz</span>
                    </button>
                  )}
                </div>
                {quizSubmitted && (
                  <div className="text-sm font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
                    Score:{' '}
                    {activeQuestions.filter((q) => answers[q.id] === q.correctIndex).length}/{activeQuestions.length}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'flashcards' && activePath.flashcards.length > 0 && currentCard && (
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-8 space-y-6 text-center">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-stone-500 dark:text-slate-400">
                <span>
                  Card {cardIndex + 1} of {activePath.flashcards.length} · {currentCard.conceptTag}
                </span>
                <span className="tabular-nums text-cyan-600 dark:text-cyan-400">
                  {masteredInPath}/{activePath.flashcards.length} mastered
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="w-full min-h-[180px] p-6 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-[#07090E] flex flex-col items-center justify-center gap-3 cursor-pointer"
              >
                <span className="text-xs font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                  {flipped ? 'Answer / Formalism' : 'Concept Prompt (Click to flip)'}
                </span>
                <span className="text-lg sm:text-xl font-display text-stone-900 dark:text-slate-100">
                  {flipped ? currentCard.back : currentCard.front}
                </span>
              </button>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setFlipped(false);
                    setCardIndex((i) => (i - 1 + activePath.flashcards.length) % activePath.flashcards.length);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Flip</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setMasteredCards((prev) => ({ ...prev, [currentCard.id]: !prev[currentCard.id] }))
                  }
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                    masteredCards[currentCard.id]
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-stone-200 dark:border-slate-700 text-stone-600 dark:text-slate-300'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{masteredCards[currentCard.id] ? 'Mastered' : 'Mark Mastered'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFlipped(false);
                    setCardIndex((i) => (i + 1) % activePath.flashcards.length);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Next Card</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {tab === 'certificate' && (
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-8 space-y-5 text-center">
              <Award className="w-10 h-10 mx-auto text-amber-500" />
              <div className="text-xs font-mono uppercase tracking-widest text-stone-500 dark:text-slate-400">
                Universal Knowledge · Record of Mastery
              </div>
              <h3 className="text-2xl font-display font-medium text-stone-900 dark:text-slate-100">{activePath.title}</h3>
              {isCertified ? (
                <div className="space-y-2">
                  <p className="text-sm text-emerald-700 dark:text-emerald-400">
                    Verified Completion — All {activePath.lessons.length} chapters finished · Assessment Score:{' '}
                    {pathScore.score}/{pathScore.total} ({pathScore.completedAt})
                  </p>
                  <p className="text-xs text-stone-500 dark:text-slate-400">
                    Division: {activePath.disciplineName} · Level: {activePath.level}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-stone-600 dark:text-slate-400">
                  Complete all {activePath.lessons.length} chapters ({completedInPath}/{activePath.lessons.length} done) and submit the path assessment quiz to unlock your completion record.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

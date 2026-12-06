import {
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  XCircle,
} from 'lucide-react';
import React, { useState } from 'react';
import { AgentTaskRun, AgentTaskStepStatus } from '../../shared/types.ts';
import { useWorkstation } from '../context/WorkstationContext.tsx';

function renderStepGlyph(status: AgentTaskStepStatus) {
  switch (status) {
    case 'done':
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />;
    case 'failed':
      return <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />;
    case 'awaiting_confirm':
      return <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
    case 'running':
    case 'awaiting_receipt':
      return <span className="inline-block w-2 h-2 rounded-full bg-cyan-500 shrink-0 ml-0.5 mr-1" />;
    case 'skipped':
      return <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
    default:
      return <Circle className="w-3.5 h-3.5 text-slate-400/60 shrink-0" />;
  }
}

export const AgentTaskMonitorPanel: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const {
    activeTaskRun,
    taskHistory,
    macros,
    startAutonomousGoal,
    pauseTaskRun,
    resumeTaskRun,
    cancelTaskRun,
    confirmTaskStep,
    saveMacroFromRun,
    deleteMacro,
    getDesktopTelemetry,
  } = useWorkstation();

  const [goalInput, setGoalInput] = useState('');
  const [expandedStepId, setExpandedStepId] = useState<string | null>(null);
  const [macroSavedNotice, setMacroSavedNotice] = useState(false);
  const [showTelemetry, setShowTelemetry] = useState(false);

  const displayedRun: AgentTaskRun | null = activeTaskRun || taskHistory[0] || null;
  const isRunning =
    displayedRun &&
    (displayedRun.status === 'planning' ||
      displayedRun.status === 'running' ||
      displayedRun.status === 'paused' ||
      displayedRun.status === 'awaiting_confirm');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalInput.trim()) return;
    const g = goalInput.trim();
    setGoalInput('');
    void startAutonomousGoal(g);
  };

  const handleSaveAsMacro = async () => {
    if (!displayedRun) return;
    const saved = await saveMacroFromRun(displayedRun);
    if (saved) {
      setMacroSavedNotice(true);
      setTimeout(() => setMacroSavedNotice(false), 2000);
    }
  };

  const liveTelemetry = showTelemetry ? getDesktopTelemetry() : null;

  return (
    <div className="space-y-4 text-xs">
      {/* Direct Autonomous Goal Dispatcher */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={goalInput}
          onChange={(e) => setGoalInput(e.target.value)}
          placeholder="Dispatch multi-step OS goal (e.g. Simulate quantum well, sweep in Python, draft LaTeX paper)..."
          className="flex-1 px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-cyan-500"
        />
        <button
          type="submit"
          className="px-3.5 py-2 rounded-lg bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 hover:opacity-90"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Run Agent</span>
        </button>
      </form>

      {/* Active / Latest Task Run Timeline */}
      {displayedRun ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080B13] flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-medium text-slate-900 dark:text-slate-100 truncate">{displayedRun.goal}</div>
              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-0.5 tabular-nums">
                {displayedRun.engine} · Status: {displayedRun.status.toUpperCase()} · {displayedRun.steps.length} steps
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {displayedRun.status === 'running' && (
                <button
                  type="button"
                  onClick={() => void pauseTaskRun()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-amber-500 cursor-pointer font-mono text-[11px]"
                >
                  <Pause className="w-3 h-3" />
                  <span>Pause</span>
                </button>
              )}
              {displayedRun.status === 'paused' && (
                <button
                  type="button"
                  onClick={() => void resumeTaskRun()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 cursor-pointer font-mono text-[11px]"
                >
                  <Play className="w-3 h-3" />
                  <span>Resume</span>
                </button>
              )}
              {isRunning && (
                <button
                  type="button"
                  onClick={() => void cancelTaskRun()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300 cursor-pointer font-mono text-[11px]"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Cancel</span>
                </button>
              )}
              {displayedRun.status === 'completed' && displayedRun.steps.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleSaveAsMacro()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer font-mono text-[11px]"
                >
                  {macroSavedNotice ? <Check className="w-3 h-3 text-emerald-500" /> : <BookmarkPlus className="w-3 h-3" />}
                  <span>{macroSavedNotice ? 'Macro Saved' : 'Save Macro'}</span>
                </button>
              )}
            </div>
          </div>

          {displayedRun.status === 'awaiting_confirm' && (
            <div className="px-3.5 py-2.5 bg-amber-500/10 border-b border-amber-500/30 flex flex-wrap items-center justify-between gap-2">
              <span className="text-amber-800 dark:text-amber-300 font-medium">
                Confirmation required before replacing existing paper draft sections.
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void confirmTaskStep(true)}
                  className="px-2.5 py-1 rounded bg-amber-600 text-white font-medium cursor-pointer"
                >
                  Approve Step
                </button>
                <button
                  type="button"
                  onClick={() => void confirmTaskStep(false)}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  Skip
                </button>
              </div>
            </div>
          )}

          {/* Step List */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[260px] overflow-y-auto">
            {displayedRun.steps.length === 0 ? (
              <div className="p-3.5 font-mono text-[11px] text-cyan-600 dark:text-cyan-400">
                Decomposing workflow graph across open desktop subsystems...
              </div>
            ) : (
              displayedRun.steps.map((step) => {
                const isExp = expandedStepId === step.stepId;
                return (
                  <div key={step.stepId} className="px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <button
                      type="button"
                      onClick={() => setExpandedStepId(isExp ? null : step.stepId)}
                      className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {renderStepGlyph(step.status)}
                        <span className="font-mono text-[10px] text-slate-400 tabular-nums">#{step.index}</span>
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{step.label}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[10px] uppercase text-slate-400">{step.targetSubsystem}</span>
                        {typeof step.durationMs === 'number' && (
                          <span className="font-mono text-[10px] text-slate-400 tabular-nums">{step.durationMs}ms</span>
                        )}
                        {isExp ? <ChevronDown className="w-3 h-3 text-slate-400" /> : <ChevronRight className="w-3 h-3 text-slate-400" />}
                      </div>
                    </button>
                    {(isExp || step.status === 'failed') && (step.outputSummary || step.errorMessage) && (
                      <div className="mt-1.5 ml-5 p-2 rounded bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-wrap break-words">
                        {step.errorMessage ? `Error: ${step.errorMessage}` : step.outputSummary}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {displayedRun.finalSummary && (
            <div className="px-3.5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#080B13] text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {displayedRun.finalSummary}
            </div>
          )}
        </div>
      ) : (
        <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-center">
          No autonomous runs executed in this session yet. Launch a workflow above or replay a saved macro below.
        </div>
      )}

      {/* Saved Autonomous Macros */}
      {!compact && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              Saved Command OS Macros ({macros.length})
            </span>
            <button
              type="button"
              onClick={() => setShowTelemetry((v) => !v)}
              className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
            >
              {showTelemetry ? 'Hide Screen Telemetry' : 'Inspect Live Screen State'}
            </button>
          </div>

          {showTelemetry && liveTelemetry && (
            <pre className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#07090E] font-mono text-[10px] text-slate-600 dark:text-slate-300 max-h-40 overflow-y-auto whitespace-pre-wrap">
              {JSON.stringify(liveTelemetry, null, 2)}
            </pre>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {macros.map((m) => (
              <div
                key={m.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] flex items-start justify-between gap-2"
              >
                <div className="min-w-0 space-y-1">
                  <div className="font-medium text-slate-900 dark:text-slate-100 truncate">{m.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">{m.description}</div>
                  <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {m.recordedSteps.length} chained steps
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void startAutonomousGoal(m.name, m.recordedSteps)}
                    title="Replay Macro"
                    className="p-1.5 rounded bg-cyan-500/10 border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  {!m.id.startsWith('macro-quantum') && !m.id.startsWith('macro-bohr') && (
                    <button
                      type="button"
                      onClick={() => void deleteMacro(m.id)}
                      aria-label="Delete macro"
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

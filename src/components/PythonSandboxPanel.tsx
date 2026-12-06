import {
  BookmarkPlus,
  Check,
  Code2,
  FolderOpen,
  Play,
  RotateCcw,
  Terminal,
  Trash2,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useWorkstation } from '../context/WorkstationContext.tsx';
import type { PythonPlotPayload, PythonRunResult, PythonVariableSummary } from '../workers/pyodideWorker.ts';

interface PythonPreset {
  id: string;
  title: string;
  subtitle: string;
  code: string;
}

const STARTER_PRESETS: PythonPreset[] = [
  {
    id: 'rk4-oscillator',
    title: 'Damped Oscillator (NumPy RK4)',
    subtitle: 'Underdamped vs critically damped phase curves',
    code: `import numpy as np

# Solve x'' + 2*zeta*omega*x' + omega^2*x = 0 via RK4
omega = 3.2
t = np.linspace(0.0, 8.0, 260)

def integrate_oscillator(zeta: float):
    dt = t[1] - t[0]
    x, v = 1.0, 0.0
    xs = []
    for _ in t:
        xs.append(x)
        k1x, k1v = v, -2*zeta*omega*v - (omega**2)*x
        k2x, k2v = v + 0.5*dt*k1v, -2*zeta*omega*(v + 0.5*dt*k1v) - (omega**2)*(x + 0.5*dt*k1x)
        k3x, k3v = v + 0.5*dt*k2v, -2*zeta*omega*(v + 0.5*dt*k2v) - (omega**2)*(x + 0.5*dt*k2x)
        k4x, k4v = v + dt*k3v, -2*zeta*omega*(v + dt*k3v) - (omega**2)*(x + dt*k3x)
        x += (dt/6.0)*(k1x + 2*k2x + 2*k3x + k4x)
        v += (dt/6.0)*(k1v + 2*k2v + 2*k3v + k4v)
    return np.array(xs)

y_underdamped = integrate_oscillator(0.14)
y_critical = integrate_oscillator(1.0)
quality_factor = 1.0 / (2.0 * 0.14)

print(f"Natural angular frequency omega = {omega:.2f} rad/s")
print(f"Underdamped Q-factor = {quality_factor:.3f}")
print(f"Residual amplitude at t=8s: {abs(y_underdamped[-1]):.5f}")

plot_data = {
    "title": "Damped Harmonic Oscillator Envelope (RK4)",
    "xLabel": "Time t (s)",
    "yLabel": "Underdamped (zeta=0.14)",
    "yLabel2": "Critical (zeta=1.0)",
    "x": t,
    "y": y_underdamped,
    "y2": y_critical,
}`,
  },
  {
    id: 'quantum-eigenstates',
    title: 'Quantum Well Eigenvalues (NumPy)',
    subtitle: 'Finite-difference Hamiltonian diagonalization',
    code: `import numpy as np

# 1D Quantum Harmonic Oscillator Hamiltonian H = -0.5 d2/dx2 + 0.5*x^2
N = 120
x = np.linspace(-4.5, 4.5, N)
dx = x[1] - x[0]

diag = (1.0 / dx**2) + 0.5 * x**2
off_diag = np.full(N - 1, -0.5 / dx**2)
H = np.diag(diag) + np.diag(off_diag, 1) + np.diag(off_diag, -1)

evals, evecs = np.linalg.eigh(H)
psi0_prob = (evecs[:, 0] ** 2) / dx
psi2_prob = (evecs[:, 2] ** 2) / dx

print("Lowest 5 Quantum Harmonic Oscillator Energy Eigenvalues:")
for n in range(5):
    print(f"  n={n}: E_num = {evals[n]:.5f} (exact = {n + 0.5:.1f})")

plot_data = {
    "title": "Harmonic Oscillator Probability Densities |psi_n(x)|^2",
    "xLabel": "Position x",
    "yLabel": "Ground State |psi_0|^2",
    "yLabel2": "Second Excited |psi_2|^2",
    "x": x,
    "y": psi0_prob,
    "y2": psi2_prob,
}`,
  },
  {
    id: 'sympy-calculus',
    title: 'SymPy Symbolic Calculus',
    subtitle: 'Exact derivatives, integrals & Taylor polynomial',
    code: `import sympy as sp
import numpy as np

x = sp.Symbol('x', real=True)
f = sp.exp(-0.25 * x**2) * sp.sin(2 * x)
df = sp.simplify(sp.diff(f, x))
taylor = sp.series(f, x, 0, 7).removeO()
integral_exact = sp.integrate(sp.sin(x)**2, (x, 0, sp.pi))

print("Symbolic function f(x):", f)
print("Exact derivative f'(x):", df)
print("Maclaurin series O(x^7):", taylor)
print("Definite integral of sin^2(x) over [0, pi]:", integral_exact)

f_num = sp.lambdify(x, f, "numpy")
df_num = sp.lambdify(x, df, "numpy")
xs = np.linspace(-3.5, 3.5, 200)

plot_data = {
    "title": "SymPy Symbolic Function vs Exact Derivative",
    "xLabel": "x",
    "yLabel": "f(x)",
    "yLabel2": "f'(x)",
    "x": xs,
    "y": f_num(xs),
    "y2": df_num(xs),
}`,
  },
  {
    id: 'bohr-hill-kinetics',
    title: 'Bohr Hemoglobin Binding (NumPy)',
    subtitle: 'Allosteric Hill saturation across pH shifts',
    code: `import numpy as np

# Cooperative oxygen binding: Y = pO2^n / (pO2^n + P50^n), n = 2.8
pO2 = np.linspace(0.0, 100.0, 220)
hill_n = 2.8

def saturation(p50):
    return 100.0 * (pO2 ** hill_n) / (pO2 ** hill_n + p50 ** hill_n)

y_lungs = saturation(26.8)   # pH 7.40 resting arterial
y_muscle = saturation(37.5)  # pH 7.15 active tissue (Bohr shift)
delta_unload = float(y_lungs[88] - y_muscle[88])  # at ~40 mmHg

print(f"Normal P50 (pH 7.40): 26.8 mmHg | Tissue O2 unloading boost: +{delta_unload:.1f}%")
print("Arterial saturation at 95 mmHg:", f"{saturation(26.8)[-12]:.2f}%")

plot_data = {
    "title": "Bohr Effect Hemoglobin O2 Dissociation Curve",
    "xLabel": "Partial Pressure pO2 (mmHg)",
    "yLabel": "pH 7.40 (% Saturation)",
    "yLabel2": "pH 7.15 Active Muscle (%)",
    "x": pO2,
    "y": y_lungs,
    "y2": y_muscle,
}`,
  },
];

export const PythonSandboxPanel: React.FC<{
  onCodeSummaryChange?: (summary: string) => void;
}> = ({ onCodeSummaryChange }) => {
  const { labPresets, saveLabPreset, deleteLabPreset, registerPythonController, updatePythonTelemetry } = useWorkstation();

  const [selectedPresetId, setSelectedPresetId] = useState(STARTER_PRESETS[0].id);
  const [presetTitle, setPresetTitle] = useState(STARTER_PRESETS[0].title);
  const [code, setCode] = useState(STARTER_PRESETS[0].code);
  const [running, setRunning] = useState(false);
  const [runtimeState, setRuntimeState] = useState<'idle' | 'booting' | 'ready' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState('Pyodide WebAssembly kernel loads on first run (~2–4s, cached offline afterward).');
  const [result, setResult] = useState<PythonRunResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);
  const pendingRef = useRef<Map<number, { resolve: (r: PythonRunResult) => void; reject: (e: Error) => void }>>(new Map());

  const spawnWorker = () => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    const worker = new Worker(new URL('../workers/pyodideWorker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (ev: MessageEvent<{
      id: number;
      status: 'progress' | 'ready' | 'success' | 'error';
      message?: string;
      result?: PythonRunResult;
      error?: string;
      stdout?: string;
      stderr?: string;
    }>) => {
      const msg = ev.data;
      if (msg.status === 'progress') {
        setRuntimeState('booting');
        if (msg.message) setStatusMessage(msg.message);
        return;
      }
      if (msg.status === 'ready') {
        setRuntimeState('ready');
        setStatusMessage('Python 3.12 + NumPy/SymPy WebAssembly kernel ready');
        return;
      }
      const entry = pendingRef.current.get(msg.id);
      if (!entry) return;
      pendingRef.current.delete(msg.id);
      if (msg.status === 'success' && msg.result) {
        setRuntimeState('ready');
        setStatusMessage(`Executed in ${msg.result.elapsedMs} ms`);
        entry.resolve(msg.result);
      } else {
        setRuntimeState('error');
        setStatusMessage('Execution halted with traceback');
        if (msg.stdout || msg.stderr) {
          setResult((prev) => ({
            stdout: msg.stdout || '',
            stderr: msg.stderr || msg.error || '',
            variables: prev?.variables || [],
            plotData: prev?.plotData || null,
            elapsedMs: 0,
          }));
        }
        entry.reject(new Error(msg.error || 'Python execution failed'));
      }
    };
    workerRef.current = worker;
    return worker;
  };

  useEffect(() => {
    spawnWorker();
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
      pendingRef.current.clear();
    };
  }, []);

  useEffect(() => {
    onCodeSummaryChange?.(`${presetTitle} (${code.split('\n').length} lines)`);
    updatePythonTelemetry({
      title: presetTitle,
      lineCount: code.split('\n').length,
      codePreview: code.slice(0, 600),
      lastStdout: result?.stdout || '',
      lastError: runError || result?.stderr || null,
      generatedPlotTitle: result?.plotData?.title,
      plotPointCount: result?.plotData?.x?.length,
    });
  }, [presetTitle, code, result, runError, onCodeSummaryChange, updatePythonTelemetry]);

  const executePythonSource = async (sourceCode: string): Promise<PythonRunResult> => {
    setRunning(true);
    setRunError(null);
    const worker = workerRef.current || spawnWorker();
    const reqId = ++reqIdRef.current;
    try {
      const out = await new Promise<PythonRunResult>((resolve, reject) => {
        pendingRef.current.set(reqId, { resolve, reject });
        worker.postMessage({ id: reqId, type: 'run', code: sourceCode });
      });
      setResult(out);
      return out;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setRunError(msg);
      throw err;
    } finally {
      setRunning(false);
    }
  };

  const handleRunPython = async () => {
    if (!code.trim()) return;
    try {
      await executePythonSource(code);
    } catch {
      // error already stored in runError state
    }
  };

  useEffect(() => {
    registerPythonController({
      writeAndRun: async (title, nextCode) => {
        setSelectedPresetId(`agent-${Date.now()}`);
        setPresetTitle(title);
        setCode(nextCode);
        try {
          const out = await executePythonSource(nextCode);
          return {
            ok: true,
            stdout: out.stdout,
            stderr: out.stderr,
            plotTitle: out.plotData?.title,
            plotPointCount: out.plotData?.x?.length,
            variablesCount: out.variables.length,
          };
        } catch (err) {
          return {
            ok: false,
            stdout: '',
            stderr: err instanceof Error ? err.message : String(err),
            variablesCount: 0,
          };
        }
      },
    });
    return () => registerPythonController(null);
  }, [registerPythonController]);

  const handleRestartKernel = () => {
    pendingRef.current.forEach((p) => p.reject(new Error('Kernel interrupted and restarted')));
    pendingRef.current.clear();
    spawnWorker();
    setRunning(false);
    setRunError(null);
    setRuntimeState('idle');
    setStatusMessage('Python kernel restarted cleanly');
  };

  const handleSavePreset = async () => {
    const now = Date.now();
    const isExisting = selectedPresetId.startsWith('user-');
    const id = isExisting ? selectedPresetId : `user-${now}`;
    await saveLabPreset({
      id,
      title: presetTitle.trim() || 'Custom Python Notebook',
      domain: 'python',
      code,
      params: { lineCount: code.split('\n').length },
      createdAt: now,
      updatedAt: now,
    });
    setSelectedPresetId(id);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  // Compute SVG chart coordinates cleanly if plotData exists
  const plotGeometry = useMemo(() => {
    const p: PythonPlotPayload | null = result?.plotData || null;
    if (!p || !Array.isArray(p.x) || !Array.isArray(p.y) || p.x.length < 2 || p.y.length < 2) {
      return null;
    }
    const len = Math.min(p.x.length, p.y.length);
    const xs = p.x.slice(0, len);
    const ys = p.y.slice(0, len);
    const y2 = Array.isArray(p.y2) && p.y2.length >= len ? p.y2.slice(0, len) : null;

    let minX = Math.min(...xs);
    let maxX = Math.max(...xs);
    if (Math.abs(maxX - minX) < 1e-6) {
      minX -= 1;
      maxX += 1;
    }

    const allY = y2 ? [...ys, ...y2] : ys;
    const finiteY = allY.filter(Number.isFinite);
    let minY = finiteY.length > 0 ? Math.min(...finiteY) : -1;
    let maxY = finiteY.length > 0 ? Math.max(...finiteY) : 1;
    if (Math.abs(maxY - minY) < 1e-6) {
      minY -= 1;
      maxY += 1;
    }
    const padY = (maxY - minY) * 0.12;
    minY -= padY;
    maxY += padY;

    const W = 680;
    const H = 260;
    const PAD = 38;
    const mapX = (vx: number) => PAD + ((vx - minX) / (maxX - minX)) * (W - PAD * 2);
    const mapY = (vy: number) => H - PAD - ((vy - minY) / (maxY - minY)) * (H - PAD * 2);

    const path1 = xs
      .map((vx, i) => (Number.isFinite(ys[i]) ? `${i === 0 ? 'M' : 'L'} ${mapX(vx).toFixed(2)} ${mapY(ys[i]).toFixed(2)}` : ''))
      .filter(Boolean)
      .join(' ');
    const path2 = y2
      ? xs
          .map((vx, i) =>
            Number.isFinite(y2[i]) ? `${i === 0 ? 'M' : 'L'} ${mapX(vx).toFixed(2)} ${mapY(y2[i]).toFixed(2)}` : ''
          )
          .filter(Boolean)
          .join(' ')
      : '';

    return { W, H, PAD, minX, maxX, minY, maxY, path1, path2, payload: p, zeroY: minY <= 0 && maxY >= 0 ? mapY(0) : null };
  }, [result?.plotData]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 Cols: Python Code Editor & Presets */}
      <div className="lg:col-span-7 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <input
              type="text"
              value={presetTitle}
              onChange={(e) => setPresetTitle(e.target.value)}
              aria-label="Python notebook title"
              className="text-sm font-medium bg-transparent border-b border-transparent focus:border-cyan-500 focus:outline-none text-stone-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSavePreset}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
            >
              {savedNotice ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
              <span>{savedNotice ? 'Saved' : 'Save Preset'}</span>
            </button>
            <button
              type="button"
              onClick={handleRestartKernel}
              title="Interrupt & Restart Wasm Kernel"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded border border-stone-200 dark:border-slate-700 hover:border-amber-500 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={handleRunPython}
              disabled={running}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{running ? 'Running...' : 'Run (⌘↵)'}</span>
            </button>
          </div>
        </div>

        {/* Curated Scientific Presets */}
        <div className="flex flex-wrap gap-1.5">
          {STARTER_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSelectedPresetId(p.id);
                setPresetTitle(p.title);
                setCode(p.code);
              }}
              className={`px-2.5 py-1 text-[11px] rounded border transition-colors cursor-pointer ${
                selectedPresetId === p.id
                  ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 font-medium'
                  : 'border-stone-200 dark:border-slate-800 text-stone-600 dark:text-slate-400 hover:border-cyan-500/50'
              }`}
            >
              {p.title}
            </button>
          ))}
        </div>

        {/* User Saved Presets */}
        {labPresets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-stone-100 dark:border-slate-800">
            <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-stone-400 mr-1">
              <FolderOpen className="w-3 h-3" />
              Saved:
            </span>
            {labPresets.map((sp) => (
              <div
                key={sp.id}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-[#07090E]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPresetId(sp.id);
                    setPresetTitle(sp.title);
                    setCode(sp.code);
                  }}
                  className="hover:text-cyan-500 cursor-pointer"
                >
                  {sp.title}
                </button>
                <button
                  type="button"
                  onClick={() => deleteLabPreset(sp.id)}
                  aria-label="Delete saved preset"
                  className="text-stone-400 hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              handleRunPython();
            }
          }}
          rows={17}
          spellCheck={false}
          aria-label="Python computational editor"
          className="w-full p-4 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 font-mono text-xs leading-relaxed text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/40 resize-y"
        />

        <div className="flex items-center justify-between text-[11px] font-mono text-stone-500 dark:text-slate-400">
          <span>
            {runtimeState === 'ready' ? '● ' : runtimeState === 'booting' ? '↻ ' : runtimeState === 'error' ? '▲ ' : '○ '}
            {statusMessage}
          </span>
          <span>Assign `plot_data` dict for instant graphing</span>
        </div>
      </div>

      {/* Right 5 Cols: Plotter + Terminal Output + Variable Inspector */}
      <div className="lg:col-span-5 space-y-5">
        {/* SVG Plotter Bridge */}
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs font-mono text-stone-500 dark:text-slate-400">
            <span className="truncate">{plotGeometry?.payload.title || 'Matplotlib-Style Vector Plotter'}</span>
            {plotGeometry && (
              <span className="tabular-nums shrink-0">{plotGeometry.payload.x.length} pts</span>
            )}
          </div>

          {plotGeometry ? (
            <div className="space-y-2">
              <svg
                viewBox={`0 0 ${plotGeometry.W} ${plotGeometry.H}`}
                className="w-full h-auto rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
              >
                {plotGeometry.zeroY !== null && (
                  <line
                    x1={plotGeometry.PAD}
                    y1={plotGeometry.zeroY}
                    x2={plotGeometry.W - plotGeometry.PAD}
                    y2={plotGeometry.zeroY}
                    stroke="#475569"
                    strokeDasharray="3 3"
                    strokeWidth={1}
                  />
                )}
                <path d={plotGeometry.path1} fill="none" stroke="#06B6D4" strokeWidth={2.25} strokeLinecap="round" />
                {plotGeometry.path2 && (
                  <path
                    d={plotGeometry.path2}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth={1.75}
                    strokeDasharray="5 3"
                    strokeLinecap="round"
                  />
                )}
                <text x={plotGeometry.PAD} y={plotGeometry.H - 12} fontSize={10} className="fill-slate-400 font-mono">
                  {plotGeometry.payload.xLabel} [{plotGeometry.minX.toFixed(1)} .. {plotGeometry.maxX.toFixed(1)}]
                </text>
              </svg>
              <div className="flex flex-wrap gap-4 text-[11px] font-mono">
                <span className="text-cyan-600 dark:text-cyan-400">― {plotGeometry.payload.yLabel}</span>
                {plotGeometry.path2 && (
                  <span className="text-amber-600 dark:text-amber-400">--- {plotGeometry.payload.yLabel2}</span>
                )}
              </div>
            </div>
          ) : (
            <div className="h-[190px] flex items-center justify-center rounded-lg border border-dashed border-stone-200 dark:border-slate-800 text-xs text-stone-500 dark:text-slate-400 p-4 text-center">
              Run a notebook to render interactive NumPy / SymPy curves directly in-browser via WebAssembly.
            </div>
          )}
        </div>

        {/* Stdout / Stderr Terminal */}
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-4 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
            <Terminal className="w-3.5 h-3.5 text-cyan-500" />
            <span>Console Output</span>
          </div>

          {runError && (
            <pre className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] font-mono text-rose-600 dark:text-rose-300 overflow-x-auto whitespace-pre-wrap">
              {runError}
            </pre>
          )}

          <pre className="min-h-[92px] max-h-48 overflow-y-auto p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 text-[11px] font-mono text-stone-800 dark:text-slate-200 whitespace-pre-wrap">
            {result?.stdout || result?.stderr || 'Ready. Click Run (or press Cmd/Ctrl + Enter) to execute.'}
          </pre>
        </div>

        {/* Variable Inspector */}
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
            <span>Variable Inspector</span>
            <span className="tabular-nums">{result?.variables.length || 0}</span>
          </div>
          {!result || result.variables.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-slate-400">No active Python globals captured yet.</p>
          ) : (
            <div className="max-h-48 overflow-y-auto divide-y divide-stone-100 dark:divide-slate-800 text-xs font-mono">
              {result.variables.map((v: PythonVariableSummary) => (
                <div key={v.name} className="py-1.5 flex items-start justify-between gap-2">
                  <div className="shrink-0">
                    <span className="text-cyan-600 dark:text-cyan-400 font-medium">{v.name}</span>{' '}
                    <span className="text-[10px] text-stone-400">({v.type})</span>
                  </div>
                  <div className="text-[11px] text-stone-600 dark:text-slate-300 truncate max-w-[230px] tabular-nums">
                    {v.preview}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

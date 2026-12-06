/// <reference lib="webworker" />

interface PyodideInterface {
  loadPackagesFromImports: (code: string) => Promise<void>;
  runPythonAsync: (code: string) => Promise<unknown>;
  setStdout: (opts: { batched: (line: string) => void }) => void;
  setStderr: (opts: { batched: (line: string) => void }) => void;
}

interface WorkerRequest {
  id: number;
  type: 'init' | 'run';
  code?: string;
}

export interface PythonVariableSummary {
  name: string;
  type: string;
  preview: string;
}

export interface PythonPlotPayload {
  title?: string;
  xLabel?: string;
  yLabel?: string;
  yLabel2?: string;
  x: number[];
  y: number[];
  y2?: number[];
}

export interface PythonRunResult {
  stdout: string;
  stderr: string;
  variables: PythonVariableSummary[];
  plotData: PythonPlotPayload | null;
  elapsedMs: number;
}

const PYODIDE_BASE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/';

let pyodideInstance: PyodideInterface | null = null;
let initPromise: Promise<PyodideInterface> | null = null;
let activeStdout: string[] = [];
let activeStderr: string[] = [];

async function ensurePyodide(): Promise<PyodideInterface> {
  if (pyodideInstance) return pyodideInstance;
  if (!initPromise) {
    initPromise = (async () => {
      const mod = (await import(/* @vite-ignore */ `${PYODIDE_BASE_URL}pyodide.mjs`)) as {
        loadPyodide: (config: { indexURL: string }) => Promise<PyodideInterface>;
      };
      const py = await mod.loadPyodide({ indexURL: PYODIDE_BASE_URL });
      py.setStdout({
        batched: (line: string) => {
          activeStdout.push(line);
        },
      });
      py.setStderr({
        batched: (line: string) => {
          activeStderr.push(line);
        },
      });
      pyodideInstance = py;
      return py;
    })();
  }
  return initPromise;
}

const INSPECT_SCRIPT = `
import json as _uk_json

def _uk_serialize_plot(val):
    if not isinstance(val, dict):
        return None
    x = val.get("x")
    y = val.get("y")
    if x is None or y is None:
        return None
    def _to_list(arr):
        if hasattr(arr, "tolist"):
            arr = arr.tolist()
        return [float(v) for v in list(arr)[:600]]
    out = {
        "title": str(val.get("title", "Python Computational Output")),
        "xLabel": str(val.get("xLabel", "x")),
        "yLabel": str(val.get("yLabel", "y")),
        "x": _to_list(x),
        "y": _to_list(y),
    }
    if val.get("y2") is not None:
        out["y2"] = _to_list(val.get("y2"))
        out["yLabel2"] = str(val.get("yLabel2", "y2"))
    return out

def _uk_inspect_workspace():
    skip = {"In", "Out", "get_ipython", "exit", "quit", "_uk_json", "_uk_serialize_plot", "_uk_inspect_workspace", "__name__", "__doc__", "__package__", "__loader__", "__spec__", "__annotations__", "__builtins__"}
    vars_out = []
    for k, v in list(globals().items()):
        if k.startswith("_") or k in skip or k == "plot_data":
            continue
        tname = type(v).__name__
        if tname in ("module", "function", "type", "builtin_function_or_method"):
            continue
        try:
            if hasattr(v, "shape"):
                preview = f"shape={getattr(v, 'shape')}, dtype={getattr(v, 'dtype', '?')}"
            else:
                r = repr(v)
                preview = r if len(r) <= 120 else r[:117] + "..."
        except Exception:
            preview = "<unprintable>"
        vars_out.append({"name": k, "type": tname, "preview": preview})
    plot_obj = None
    if "plot_data" in globals():
        try:
            plot_obj = _uk_serialize_plot(globals()["plot_data"])
        except Exception:
            plot_obj = None
    return _uk_json.dumps({"variables": vars_out[:24], "plotData": plot_obj})

_uk_inspect_workspace()
`;

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, type, code } = event.data;

  if (type === 'init') {
    try {
      self.postMessage({ id, status: 'progress', message: 'Loading Pyodide WebAssembly runtime...' });
      await ensurePyodide();
      self.postMessage({ id, status: 'ready' });
    } catch (err) {
      self.postMessage({
        id,
        status: 'error',
        error: err instanceof Error ? err.message : 'Unable to initialize Pyodide Wasm runtime.',
      });
    }
    return;
  }

  if (type === 'run') {
    const start = performance.now();
    activeStdout = [];
    activeStderr = [];
    try {
      self.postMessage({ id, status: 'progress', message: 'Initializing Python runtime & packages...' });
      const py = await ensurePyodide();
      const source = code || '';
      await py.loadPackagesFromImports(source);
      self.postMessage({ id, status: 'progress', message: 'Executing Python script...' });
      await py.runPythonAsync(source);
      const inspectRaw = await py.runPythonAsync(INSPECT_SCRIPT);
      const parsed = typeof inspectRaw === 'string' ? JSON.parse(inspectRaw) : { variables: [], plotData: null };
      const result: PythonRunResult = {
        stdout: activeStdout.join('\n'),
        stderr: activeStderr.join('\n'),
        variables: Array.isArray(parsed.variables) ? parsed.variables : [],
        plotData: parsed.plotData || null,
        elapsedMs: Math.round(performance.now() - start),
      };
      self.postMessage({ id, status: 'success', result });
    } catch (err) {
      self.postMessage({
        id,
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
        stdout: activeStdout.join('\n'),
        stderr: activeStderr.join('\n'),
      });
    }
  }
};

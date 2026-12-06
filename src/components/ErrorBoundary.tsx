import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected workstation error.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed.error) {
          friendly = `Cloud Sync Notice (${parsed.operationType || 'operation'} on ${parsed.path || 'workspace'}): ${parsed.error}`;
        }
      } catch {
        // raw message
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#07090E] text-slate-100 p-6">
          <div className="max-w-lg w-full rounded-xl border border-rose-500/40 bg-[#0E131D] p-6 space-y-4">
            <div className="text-xs font-mono uppercase tracking-wider text-rose-400">
              Workstation Recovery Boundary
            </div>
            <h1 className="text-lg font-display font-semibold">
              A component encountered an unexpected state.
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed font-mono break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-cyan-500 text-slate-950 hover:opacity-90 cursor-pointer"
            >
              Reload Workstation
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

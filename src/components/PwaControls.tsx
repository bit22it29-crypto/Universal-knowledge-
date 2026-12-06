import { Cloud, CloudOff, Download, LogIn, LogOut, RefreshCw } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useWorkstation } from '../context/WorkstationContext.tsx';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const PwaAndSyncControls: React.FC = () => {
  const {
    firebaseUser,
    authReady,
    isOnline,
    pendingSyncCount,
    syncError,
    clearSyncError,
    signInGoogle,
    signOutGoogle,
    flushSyncQueue,
  } = useWorkstation();

  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches
  );

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const res = await installEvent.userChoice;
    if (res.outcome === 'accepted') setInstallEvent(null);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {/* Non-hue-only Offline & Sync Indicator */}
      <span
        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border font-mono text-[11px] tabular-nums ${
          !isOnline
            ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            : pendingSyncCount > 0
              ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
              : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
        }`}
        title={isOnline ? 'Online & offline cache ready' : 'Offline mode active — edits queued in IndexedDB'}
      >
        {!isOnline ? (
          <>
            <CloudOff className="w-3 h-3" />
            <span>▲ Offline{pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}</span>
          </>
        ) : pendingSyncCount > 0 ? (
          <>
            <RefreshCw className="w-3 h-3" />
            <button
              type="button"
              onClick={() => void flushSyncQueue()}
              className="hover:underline cursor-pointer"
            >
              ↻ Syncing ({pendingSyncCount})
            </button>
          </>
        ) : (
          <>
            <Cloud className="w-3 h-3 text-emerald-500" />
            <span>{firebaseUser ? '● Cloud Synced' : '● Offline Ready'}</span>
          </>
        )}
      </span>

      {/* PWA Update Ready */}
      {needRefresh && (
        <button
          type="button"
          onClick={() => void updateServiceWorker(true)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Update App</span>
        </button>
      )}

      {/* PWA Install CTA */}
      {installEvent && !installed && (
        <button
          type="button"
          onClick={() => void handleInstall()}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-cyan-500/50 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 hover:opacity-90 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3 h-3" />
          <span>Install App</span>
        </button>
      )}

      {/* Google Cloud Sync Account */}
      {authReady && (
        firebaseUser ? (
          <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D]">
            <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300 max-w-[110px] truncate">
              {firebaseUser.displayName || firebaseUser.email}
            </span>
            <button
              type="button"
              onClick={() => void signOutGoogle()}
              aria-label="Sign out Google Cloud Sync"
              title="Sign out Cloud Sync"
              className="text-slate-400 hover:text-rose-500 cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void signInGoogle()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-cyan-500/60 cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-3 h-3 text-cyan-500" />
            <span>Cloud Sync</span>
          </button>
        )
      )}

      {syncError && (
        <button
          type="button"
          onClick={clearSyncError}
          title={syncError}
          className="px-2 py-1 rounded border border-rose-500/40 bg-rose-500/10 text-[10px] font-mono text-rose-600 dark:text-rose-300 cursor-pointer max-w-[160px] truncate"
        >
          Sync Notice ✕
        </button>
      )}
    </div>
  );
};

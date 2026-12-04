'use client';

import { RefreshCw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const UPDATE_CHECK_THROTTLE_MS = 60_000;

export default function PwaRegister() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const reloadRequestedRef = useRef(false);
  const lastUpdateCheckRef = useRef(0);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) {
      return;
    }

    let disposed = false;
    let currentRegistration: ServiceWorkerRegistration | null = null;
    let trackedInstalling: ServiceWorker | null = null;

    const showUpdatePrompt = (worker: ServiceWorker | null) => {
      if (disposed || !worker || !navigator.serviceWorker.controller) {
        return;
      }
      setDismissed(false);
      setWaitingWorker(worker);
    };

    const handleStateChange = () => {
      if (
        trackedInstalling &&
        trackedInstalling.state === 'installed' &&
        navigator.serviceWorker.controller
      ) {
        showUpdatePrompt(trackedInstalling);
      }
    };

    const handleUpdateFound = () => {
      if (!currentRegistration) {
        return;
      }
      if (trackedInstalling) {
        trackedInstalling.removeEventListener('statechange', handleStateChange);
      }
      trackedInstalling = currentRegistration.installing;
      if (trackedInstalling) {
        trackedInstalling.addEventListener('statechange', handleStateChange);
      }
    };

    const checkForUpdate = () => {
      if (!currentRegistration) {
        return;
      }
      const now = Date.now();
      if (now - lastUpdateCheckRef.current < UPDATE_CHECK_THROTTLE_MS) {
        return;
      }
      lastUpdateCheckRef.current = now;
      currentRegistration.update().catch(() => {});
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate();
      }
    };

    const handleControllerChange = () => {
      if (reloadRequestedRef.current) {
        reloadRequestedRef.current = false;
        window.location.reload();
      }
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', checkForUpdate);

    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        if (disposed) {
          return;
        }
        currentRegistration = registration;
        lastUpdateCheckRef.current = Date.now();

        if (registration.waiting && navigator.serviceWorker.controller) {
          showUpdatePrompt(registration.waiting);
        }

        registration.addEventListener('updatefound', handleUpdateFound);
      })
      .catch(() => {
        // Ignore registration errors on unsupported or restricted contexts
      });

    return () => {
      disposed = true;
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', checkForUpdate);
      if (currentRegistration) {
        currentRegistration.removeEventListener('updatefound', handleUpdateFound);
      }
      if (trackedInstalling) {
        trackedInstalling.removeEventListener('statechange', handleStateChange);
      }
    };
  }, []);

  if (!waitingWorker || dismissed) {
    return null;
  }

  const handleApplyUpdate = () => {
    reloadRequestedRef.current = true;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-3"
      style={{
        bottom: 'calc(1rem + max(var(--safe-bottom), var(--safe-top)))',
        paddingLeft: 'calc(0.75rem + var(--safe-left))',
        paddingRight: 'calc(0.75rem + var(--safe-right))',
      }}
    >
      <div className="pointer-events-auto flex max-w-full items-center gap-2.5 rounded-2xl border border-zinc-700/80 bg-zinc-950/95 px-3.5 py-2.5 text-xs text-zinc-100 shadow-2xl backdrop-blur-md">
        <RefreshCw className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
        <span className="font-medium text-zinc-100">新しいバージョンがあります</span>
        <button
          type="button"
          onClick={handleApplyUpdate}
          className="shrink-0 rounded-lg bg-sky-500 px-2.5 py-1 text-xs font-semibold text-zinc-950 transition hover:bg-sky-400 active:scale-95"
        >
          更新
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="更新通知を閉じる"
          className="shrink-0 rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

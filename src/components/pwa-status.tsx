import React from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { useServiceWorker } from '@/hooks/use-service-worker';

/** Registers the service worker and surfaces offline and update states. */
export function PwaStatus() {
  const { isOffline, isUpdateAvailable, applyUpdate } = useServiceWorker();
  if (!isOffline && !isUpdateAvailable) return null;

  return (
    <div
      className="fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-1 px-3 pt-[max(0.5rem,env(safe-area-inset-top))]"
      role="status"
    >
      {isOffline && (
        <p className="inline-flex items-center gap-2 rounded-full bg-foreground px-4 min-h-9 text-sm text-background shadow-dock">
          <WifiOff className="h-4 w-4" aria-hidden="true" />
          You are offline. Changes will not save until you reconnect.
        </p>
      )}
      {isUpdateAvailable && (
        <button
          type="button"
          onClick={applyUpdate}
          className="inline-flex items-center gap-2 rounded-full bg-primary-600 px-4 min-h-11 text-sm font-semibold text-white shadow-dock"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          A new version is ready. Tap to update.
        </button>
      )}
    </div>
  );
}

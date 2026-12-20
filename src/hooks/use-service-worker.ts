import { useEffect, useState, useCallback } from 'react';

export function useServiceWorker() {
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [isUpdateAvailable, setIsUpdateAvailable] = useState(false);

  useEffect(() => {
    // Development builds are served unhashed, so a cache-first worker would hide edits.
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((registration) => {
          if (registration.waiting && navigator.serviceWorker.controller) {
            setIsUpdateAvailable(true);
          }
          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            newWorker?.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                setIsUpdateAvailable(true);
              }
            });
          });
        })
        .catch((error) => {
          console.error('Service worker registration failed:', error);
        });
    }

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistration().then((registration) => {
      if (!registration?.waiting) {
        window.location.reload();
        return;
      }
      // Reload only once the new worker controls the page, otherwise the old one answers again.
      navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), {
        once: true,
      });
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    });
  }, []);

  return { isOffline, isUpdateAvailable, applyUpdate };
}

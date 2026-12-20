/**
 * Empties every Cache Storage entry, then asks the service worker to restore the
 * public app shell. Called on sign-out so nothing saved while signed in survives
 * for the next person on the device.
 */
export async function clearClientCaches(): Promise<void> {
  try {
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map((name) => caches.delete(name)));
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.controller?.postMessage({ type: 'PRECACHE_SHELL' });
    }
  } catch (error) {
    console.error('Could not clear cached data:', error);
  }
}

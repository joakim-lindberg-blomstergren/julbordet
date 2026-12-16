import { useEffect, useState } from 'preact/hooks';
import type { Store } from '../store';

/**
 * How long the data may come from the phone's own copy before the banner
 * says so. Every start reads the cache first and hears from the server a
 * moment later, so without a grace period the banner would flash each launch.
 */
const GRACE_MS = 3000;

/**
 * "You are offline" as a strip above the page's header. Two signals, because
 * neither is enough alone: the browser's online flag is instant when it is
 * false, but a phone in airplane mode has been seen reporting itself online
 * (2026-09-26), so the other is Firestore not having heard from the server.
 */
export function OfflineBanner({ store }: { store: Store }) {
  const [browserOffline, setBrowserOffline] = useState(() => navigator.onLine === false);
  const [synced, setSynced] = useState(true);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const update = () => setBrowserOffline(navigator.onLine === false);
    addEventListener('online', update);
    addEventListener('offline', update);
    return () => {
      removeEventListener('online', update);
      removeEventListener('offline', update);
    };
  }, []);

  useEffect(() => store.subscribeSynced(setSynced), [store]);

  useEffect(() => {
    if (synced) {
      setStale(false);
      return;
    }
    const timer = setTimeout(() => setStale(true), GRACE_MS);
    return () => clearTimeout(timer);
  }, [synced]);

  const show = browserOffline || stale;
  // The page headers stick below the banner while it shows (styles.css).
  useEffect(() => {
    document.documentElement.classList.toggle('offline', show);
    return () => document.documentElement.classList.remove('offline');
  }, [show]);

  if (!show) return null;
  return (
    <div class="offline-banner" role="status">
      Offline – ändringarna synkas när du är online igen
    </div>
  );
}

import { useEffect, useState } from 'preact/hooks';
import { DialogHost } from './components/DialogHost';
import { OfflineBanner } from './components/OfflineBanner';
import { StartPage } from './components/StartPage';
import { TablePage } from './components/TablePage';
import { lastTable } from './me';
import { createBackend, type Backend } from './store';
import { isTableId } from './store/types';

function useHash(): string {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onChange = () => setHash(location.hash);
    addEventListener('hashchange', onChange);
    return () => removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}

export function Routes({ backend }: { backend: Backend }) {
  const hash = useHash();
  // #/t/<secret id> is a table; the id is the whole of the access control.
  const match = /^#\/t\/([^/?]+)/.exec(hash);
  const tableId = match && isTableId(match[1]) ? match[1] : '';
  // The bare address (the installed app's start) reopens the last table;
  // #/ny asks for the start page on purpose.
  const resume = !tableId && hash !== '#/ny' ? lastTable() : '';
  useEffect(() => {
    if (resume) location.replace(`#/t/${resume}`);
  }, [resume]);

  // Keyed, so one table's state (draft, Undo, "no such table") never reaches the next.
  if (tableId) {
    return <TablePage key={tableId} store={backend.store} tableId={tableId} demo={backend.demo} />;
  }
  if (resume) return null;
  return <StartPage store={backend.store} />;
}

export function App() {
  const [backend, setBackend] = useState<Backend | null>(null);

  useEffect(() => {
    let cancelled = false;
    void createBackend().then((b) => {
      if (!cancelled) setBackend(b);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!backend) {
    return (
      <main class="center">
        <p class="muted">Laddar…</p>
      </main>
    );
  }
  return (
    <>
      <OfflineBanner store={backend.store} />
      <Routes backend={backend} />
      <DialogHost />
    </>
  );
}

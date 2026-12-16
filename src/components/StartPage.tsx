import { useState } from 'preact/hooks';
import type { Store } from '../store';
import { MAX_TABLE_NAME, normalizeName } from '../store/types';

/** The bare address: nothing to show without a link, so offer to start a table. */
export function StartPage({ store }: { store: Store }) {
  const [name, setName] = useState(`Julafton ${new Date().getFullYear()}`);
  const create = (e: Event) => {
    e.preventDefault();
    const clean = normalizeName(name);
    if (!clean) return;
    location.hash = `#/t/${store.createTable(clean)}`;
  };
  return (
    <main class="center">
      <img src="./icon.svg" alt="" width="96" height="96" />
      <h1>Julbordet</h1>
      <p class="muted">Vem tar med vad? En lista som alla gäster fyller i tillsammans.</p>
      <form class="start-form" onSubmit={create}>
        <input
          class="field"
          type="text"
          value={name}
          maxLength={MAX_TABLE_NAME}
          onInput={(e) => setName((e.target as HTMLInputElement).value)}
          aria-label="Julbordets namn"
          autocomplete="off"
        />
        <button class="primary" type="submit" disabled={!normalizeName(name)}>
          Skapa julbord
        </button>
      </form>
      <p class="muted small">Har du fått en länk? Öppna den, så hamnar du på rätt julbord.</p>
    </main>
  );
}

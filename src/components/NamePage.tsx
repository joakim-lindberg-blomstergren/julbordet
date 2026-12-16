import { useState } from 'preact/hooks';
import { setMyName } from '../me';
import { MAX_PERSON_NAME, normalizeName } from '../store/types';

/**
 * Asked once per phone, before the list. People already named on the table
 * are offered as chips: whoever was pencilled in by someone else taps their
 * own name and finds their items waiting.
 */
export function NamePage({ title, known }: { title: string; known: string[] }) {
  const [draft, setDraft] = useState('');
  const submit = (e: Event) => {
    e.preventDefault();
    if (normalizeName(draft)) setMyName(draft);
  };
  return (
    <main class="center">
      <img src="./icon.svg" alt="" width="72" height="72" />
      <h1>{title}</h1>
      <p class="muted">Vad heter du? Namnet visas vid det du tar med.</p>
      <form class="start-form" onSubmit={submit}>
        <input
          class="field"
          type="text"
          value={draft}
          maxLength={MAX_PERSON_NAME}
          placeholder="Ditt namn"
          onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
          aria-label="Ditt namn"
          autocomplete="given-name"
          autocapitalize="words"
          enterkeyhint="done"
        />
        <button class="primary" type="submit" disabled={!normalizeName(draft)}>
          Fortsätt
        </button>
      </form>
      {known.length > 0 && (
        <>
          <p class="muted small">Eller tryck på ditt namn:</p>
          <div class="chips wrap">
            {known.map((n) => (
              <button class="chip" key={n} onClick={() => setMyName(n)}>
                {n}
              </button>
            ))}
          </div>
        </>
      )}
    </main>
  );
}

import { useEffect, useRef, useState } from 'preact/hooks';
import { usePendingDialog, type TextRequest } from '../dialogs';
import { normalizeName } from '../store/types';

function TextDialog({ req }: { req: TextRequest }) {
  const [draft, setDraft] = useState(req.value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const submit = (e: Event) => {
    e.preventDefault();
    if (normalizeName(draft)) req.resolve(normalizeName(draft));
  };

  return (
    <>
      <div class="scrim" onClick={() => req.resolve(null)} />
      <form class="dialog" role="dialog" aria-label={req.title} onSubmit={submit}>
        <h2>{req.title}</h2>
        <input
          ref={inputRef}
          class="field"
          type="text"
          value={draft}
          placeholder={req.placeholder}
          maxLength={req.maxLength}
          onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
          enterkeyhint="done"
          autocomplete="off"
          autocapitalize="sentences"
          aria-label={req.title}
        />
        {req.suggestions.length > 0 && (
          <div class="chips wrap">
            {req.suggestions.map((s) => (
              <button type="button" class="chip" key={s} onClick={() => req.resolve(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        <div class="dialog-actions">
          <button type="button" class="ghost" onClick={() => req.resolve(null)}>
            Avbryt
          </button>
          <button type="submit" class="primary" disabled={!normalizeName(draft)}>
            {req.submitLabel}
          </button>
        </div>
      </form>
    </>
  );
}

/** Renders whatever askText is currently waiting on. */
export function DialogHost() {
  const req = usePendingDialog();
  if (!req) return null;
  // Key on the request so a new one always starts with fresh state.
  return <TextDialog key={`${req.title}:${req.value}`} req={req} />;
}

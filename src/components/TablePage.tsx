import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { askText } from '../dialogs';
import { dismissInstall, installDismissed, needsIosInstallHint, useInstallPrompt } from '../install';
import { forgetOpened, openedTables, recordOpened, renameOpened } from '../history';
import { forgetTable, rememberTable, useMyName, setMyName } from '../me';
import type { Item, Store, StoreError, Table } from '../store';
import {
  groupItems,
  knownNames,
  MAX_ITEM_NAME,
  MAX_PERSON_NAME,
  MAX_TABLE_NAME,
  nameKey,
  normalizeName,
} from '../store/types';
import { NamePage } from './NamePage';
import { Toast, type ToastMessage } from './Toast';

/** What the compose bar adds: something I bring, or something still needed. */
type Mode = 'mine' | 'open';
const MODE_KEY = 'julbordet:mode';

function savedMode(): Mode {
  try {
    return localStorage.getItem(MODE_KEY) === 'open' ? 'open' : 'mine';
  } catch {
    return 'mine';
  }
}

interface Props {
  store: Store;
  tableId: string;
  demo: boolean;
}

export function TablePage({ store, tableId, demo }: Props) {
  const me = useMyName();
  // undefined: not heard yet. null: the server says there is no such table.
  const [table, setTable] = useState<Table | null | undefined>(undefined);
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<StoreError | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const [mode, setModeState] = useState<Mode>(savedMode);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { canInstall, install } = useInstallPrompt();
  const [installHidden, setInstallHidden] = useState(installDismissed);
  const [iosHint] = useState(needsIosInstallHint);

  useEffect(() => {
    setTable(undefined);
    setItems(null);
    setError(null);
    const stopTable = store.subscribeTable(tableId, setTable, setError);
    const stopItems = store.subscribeItems(tableId, setItems, setError);
    return () => {
      stopTable();
      stopItems();
    };
  }, [store, tableId]);

  // Only a table that exists is worth coming back to. It counts as opened
  // once: later snapshots also reach background tabs, and must not move it
  // ahead of a table opened since.
  const recorded = useRef(false);
  useEffect(() => {
    if (table && !recorded.current) {
      recorded.current = true;
      rememberTable(tableId);
      recordOpened(table, demo);
    } else if (table) {
      renameOpened(table, demo);
    } else if (table === null) {
      forgetOpened(tableId, demo);
    }
  }, [table, tableId, demo]);

  useEffect(() => {
    document.title = table ? `${table.name} – Julbordet` : 'Julbordet';
  }, [table]);

  const dismissToast = useCallback(() => setToast(null), []);
  const grouped = useMemo(() => groupItems(items ?? [], me), [items, me]);
  const names = useMemo(() => knownNames(items ?? []), [items]);

  if (error) {
    return (
      <main class="center">
        <h1>Det gick inte att öppna julbordet</h1>
        <p class="muted">{error.message}</p>
      </main>
    );
  }
  if (table === null) {
    return (
      <main class="center">
        <h1>Inget julbord här</h1>
        <p class="muted">Länken verkar inte stämma. Be om den igen, eller skapa ett nytt julbord.</p>
        <a
          class="button"
          href="#/"
          onClick={() => {
            forgetTable();
          }}
        >
          Till startsidan
        </a>
      </main>
    );
  }
  if (table === undefined || items === null) {
    return (
      <main class="center">
        <p class="muted">Laddar…</p>
      </main>
    );
  }
  if (!me) return <NamePage title={table.name} known={names} />;

  const setMode = (next: Mode) => {
    setModeState(next);
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {
      // Not remembered; the bar still works.
    }
    inputRef.current?.focus();
  };

  const add = (e: Event) => {
    e.preventDefault();
    const name = normalizeName(draft);
    if (!name) return;
    store.addItem(tableId, name, mode === 'mine' ? me : '');
    setDraft('');
    inputRef.current?.focus();
    // The new row lands last in its section, possibly under the compose bar.
    if (mode === 'open') return;
    requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: 'end' }));
  };

  const assign = (item: Item, by: string, text: string) => {
    const before = item.by;
    store.setBy(tableId, item.id, by);
    setToast({
      text,
      actionLabel: 'Ångra',
      onAction: () => store.setBy(tableId, item.id, before),
    });
  };
  const take = (item: Item) => assign(item, me, `Du tar med ${item.name}`);
  const release = (item: Item) => assign(item, '', `${item.name} är ledig igen`);

  const giveTo = async (item: Item) => {
    const who = await askText(`Vem tar med ${item.name}?`, '', {
      placeholder: 'Namn',
      maxLength: MAX_PERSON_NAME,
      suggestions: names.filter((n) => nameKey(n) !== nameKey(item.by)),
    });
    if (who) assign(item, who, `${who} tar med ${item.name}`);
  };

  const rename = async (item: Item) => {
    const name = await askText('Byt namn', item.name, { maxLength: MAX_ITEM_NAME, submitLabel: 'Spara' });
    if (name && name !== item.name) store.renameItem(tableId, item.id, name);
  };

  const remove = (item: Item) => {
    store.removeItem(tableId, item.id);
    setToast({
      text: `${item.name} togs bort`,
      actionLabel: 'Ångra',
      onAction: () => store.restoreItem(tableId, item),
    });
  };

  const share = async () => {
    const url = location.href.split('?')[0];
    const data = { title: table.name, text: `${table.name}: skriv upp vad du tar med`, url };
    try {
      if (navigator.share) {
        await navigator.share(data);
        return;
      }
      await navigator.clipboard.writeText(url);
      setToast({ text: 'Länken är kopierad' });
    } catch (err) {
      // Closing the share sheet is not a failure worth a message.
      if ((err as Error).name !== 'AbortError') setToast({ text: 'Det gick inte att dela länken' });
    }
  };

  const changeMyName = async () => {
    const next = await askText('Vad heter du?', me, {
      maxLength: MAX_PERSON_NAME,
      submitLabel: 'Spara',
      suggestions: names.filter((n) => nameKey(n) !== nameKey(me)),
    });
    if (next) setMyName(next);
  };

  const renameTable = async () => {
    const next = await askText('Julbordets namn', table.name, { maxLength: MAX_TABLE_NAME, submitLabel: 'Spara' });
    if (next && next !== table.name) store.renameTable(tableId, next);
  };

  const sheetItem = sheetFor ? items.find((i) => i.id === sheetFor) : undefined;
  const pick = (fn: () => void) => () => {
    setSheetFor(null);
    setMenuOpen(false);
    fn();
  };
  const earlier = menuOpen ? openedTables(demo).filter((t) => t.id !== tableId) : [];
  const total = items.length;
  const taken = total - grouped.open.length;

  return (
    <>
      <header class="bar">
        <span class="spacer" />
        <h1 class="grow center-title">{table.name}</h1>
        <button
          class="icon"
          aria-label="Meny"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          ⋯
        </button>
        {menuOpen && (
          <>
            <div class="menu-scrim" onClick={() => setMenuOpen(false)} />
            <div class="menu" role="menu">
              <button role="menuitem" onClick={pick(() => void share())}>
                Dela länken
              </button>
              <button role="menuitem" onClick={pick(() => void changeMyName())}>
                Jag heter {me} – ändra
              </button>
              <button role="menuitem" onClick={pick(() => void renameTable())}>
                Byt namn på julbordet
              </button>
              <a role="menuitem" href="#/ny" onClick={() => setMenuOpen(false)}>
                Nytt julbord
              </a>
              {earlier.length > 0 && (
                <div class="menu-group" role="group" aria-labelledby="earlier-tables">
                  <div class="menu-label" id="earlier-tables">
                    Tidigare julbord
                  </div>
                  {earlier.map((t) => (
                    <a role="menuitem" key={t.id} href={`#/t/${t.id}`} onClick={() => setMenuOpen(false)}>
                      {t.name}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </header>

      <main class="table">
        {demo && (
          <p class="demo-note muted small">
            Demoläge: listan sparas bara i den här webbläsaren och delas inte med någon.
          </p>
        )}
        {(canInstall || iosHint) && !installHidden && (
          <div class="callout">
            <div class="grow">
              <strong>Lägg Julbordet på hemskärmen</strong>
              {canInstall ? (
                <p class="muted">Öppnas som en app, direkt på det här julbordet.</p>
              ) : (
                <p class="muted">
                  Tryck på <ShareIcon /> <strong>Dela</strong> i webbläsaren och välj{' '}
                  <strong>Lägg till på hemskärmen</strong>.
                </p>
              )}
            </div>
            {canInstall && (
              <button class="primary" onClick={() => void install()}>
                Installera
              </button>
            )}
            <button
              class="icon"
              aria-label="Inte nu"
              onClick={() => {
                dismissInstall();
                setInstallHidden(true);
              }}
            >
              ✕
            </button>
          </div>
        )}

        {total === 0 ? (
          <p class="muted empty">
            Inget på bordet än. Skriv vad du tar med, eller välj <strong>Behövs</strong> och skriv upp det som
            någon borde ta med.
          </p>
        ) : (
          <p class="muted summary">
            {grouped.open.length === 0
              ? `Allt är taget: ${total} av ${total}`
              : `${taken} av ${total} tagna, ${grouped.open.length} saknar någon`}
          </p>
        )}

        {grouped.open.length > 0 && (
          <section aria-label="Behövs">
            <h2 class="section-title">Behövs – vem tar den?</h2>
            <ul class="rows">
              {grouped.open.map((item) => (
                <li class="row" key={item.id}>
                  <span class="row-main">{item.name}</span>
                  <button class="take" onClick={() => take(item)} aria-label={`Jag tar ${item.name}`}>
                    Jag tar den
                  </button>
                  <button class="icon" aria-label={`Mer om ${item.name}`} onClick={() => setSheetFor(item.id)}>
                    ⋮
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {grouped.people.map((person) => (
          <section key={nameKey(person.name)} aria-label={person.name}>
            <h2 class="section-title">
              {person.name}
              {person.mine && <span class="you">du</span>}
              <span class="tally">{person.items.length}</span>
            </h2>
            <ul class="rows">
              {person.items.map((item) => (
                <li class={person.mine ? 'row mine' : 'row'} key={item.id}>
                  <span class="row-main">{item.name}</span>
                  <button class="icon" aria-label={`Mer om ${item.name}`} onClick={() => setSheetFor(item.id)}>
                    ⋮
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <div ref={endRef} />
      </main>

      <form class="compose column" onSubmit={add}>
        <div class="modes" role="radiogroup" aria-label="Vad lägger du till?">
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'mine'}
            class={mode === 'mine' ? 'chip active' : 'chip'}
            onClick={() => setMode('mine')}
          >
            Jag tar med
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'open'}
            class={mode === 'open' ? 'chip active' : 'chip'}
            onClick={() => setMode('open')}
          >
            Behövs
          </button>
        </div>
        <div class="compose-row">
          <input
            ref={inputRef}
            class="field"
            type="text"
            value={draft}
            maxLength={MAX_ITEM_NAME}
            placeholder={mode === 'mine' ? 'Vad tar du med?' : 'Vad behövs?'}
            onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
            aria-label={mode === 'mine' ? 'Vad tar du med?' : 'Vad behövs?'}
            autocomplete="off"
            autocapitalize="sentences"
            enterkeyhint="done"
          />
          <button class="primary" type="submit" disabled={!normalizeName(draft)}>
            Lägg till
          </button>
        </div>
      </form>

      {sheetItem && (
        <>
          <div class="scrim" onClick={() => setSheetFor(null)} />
          <div class="sheet" role="dialog" aria-label={sheetItem.name}>
            <h2>{sheetItem.name}</h2>
            <div class="sheet-actions">
              {nameKey(sheetItem.by) === nameKey(me) ? (
                <button onClick={pick(() => release(sheetItem))}>Jag tar inte med den</button>
              ) : (
                <button onClick={pick(() => take(sheetItem))}>Jag tar den</button>
              )}
              <button onClick={pick(() => void giveTo(sheetItem))}>Någon annan tar den…</button>
              {sheetItem.by && nameKey(sheetItem.by) !== nameKey(me) && (
                <button onClick={pick(() => release(sheetItem))}>Ingen tar den längre</button>
              )}
              <button onClick={pick(() => void rename(sheetItem))}>Byt namn</button>
              <button class="danger" onClick={pick(() => remove(sheetItem))}>
                Ta bort
              </button>
            </div>
          </div>
        </>
      )}

      <Toast toast={toast} onDismiss={dismissToast} />
    </>
  );
}

/** The iOS share glyph, so the hint points at the button people actually see. */
function ShareIcon() {
  return (
    <svg class="share-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path
        d="M12 15V3m0 0L8 7m4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

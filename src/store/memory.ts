import {
  byCreated,
  newTableId,
  type Item,
  type Store,
  type Table,
  type Unsubscribe,
} from './types';

export interface Persistence {
  load(): string | null;
  save(state: string): void;
}

interface State {
  tables: Record<string, { name: string; items: Item[] }>;
}

/**
 * The whole data layer in memory, optionally saved to browser storage. Runs
 * demo mode (no Firebase project configured, or ?demo), the unit tests and
 * the smoke run.
 */
export class MemoryStore implements Store {
  private state: State = { tables: {} };
  private listeners = new Set<() => void>();
  private seq = 0;

  constructor(
    private persistence?: Persistence,
    private now: () => number = Date.now,
  ) {
    try {
      const raw = persistence?.load();
      if (raw) {
        const parsed = JSON.parse(raw) as State;
        if (parsed && typeof parsed.tables === 'object') this.state = parsed;
      }
    } catch {
      // Unreadable saved state: start empty rather than not start.
    }
  }

  private changed() {
    try {
      this.persistence?.save(JSON.stringify(this.state));
    } catch {
      // Storage full or blocked: the session still works from memory.
    }
    for (const cb of [...this.listeners]) cb();
  }

  private watch(emit: () => void): Unsubscribe {
    this.listeners.add(emit);
    emit();
    return () => {
      this.listeners.delete(emit);
    };
  }

  private newId(): string {
    this.seq += 1;
    return `${this.now().toString(36)}-${this.seq}-${Math.random().toString(36).slice(2, 8)}`;
  }

  private item(tableId: string, itemId: string): Item | undefined {
    return this.state.tables[tableId]?.items.find((i) => i.id === itemId);
  }

  createTable(name: string): string {
    const id = newTableId();
    this.state.tables[id] = { name, items: [] };
    this.changed();
    return id;
  }

  subscribeTable(tableId: string, onChange: (table: Table | null) => void): Unsubscribe {
    return this.watch(() => {
      const t = this.state.tables[tableId];
      onChange(t ? { id: tableId, name: t.name } : null);
    });
  }

  renameTable(tableId: string, name: string): void {
    const t = this.state.tables[tableId];
    if (!t) return;
    t.name = name;
    this.changed();
  }

  subscribeItems(tableId: string, onChange: (items: Item[]) => void): Unsubscribe {
    return this.watch(() => {
      const items = this.state.tables[tableId]?.items ?? [];
      onChange(items.map((i) => ({ ...i })).sort(byCreated));
    });
  }

  addItem(tableId: string, name: string, by: string): string {
    const t = this.state.tables[tableId];
    if (!t) throw new Error(`no table ${tableId}`);
    const id = this.newId();
    t.items.push({ id, name, by, createdAt: this.now() });
    this.changed();
    return id;
  }

  setBy(tableId: string, itemId: string, by: string): void {
    const item = this.item(tableId, itemId);
    if (!item) return;
    item.by = by;
    this.changed();
  }

  renameItem(tableId: string, itemId: string, name: string): void {
    const item = this.item(tableId, itemId);
    if (!item) return;
    item.name = name;
    this.changed();
  }

  removeItem(tableId: string, itemId: string): void {
    const t = this.state.tables[tableId];
    if (!t) return;
    t.items = t.items.filter((i) => i.id !== itemId);
    this.changed();
  }

  restoreItem(tableId: string, item: Item): void {
    const t = this.state.tables[tableId];
    if (!t || t.items.some((i) => i.id === item.id)) return;
    t.items.push({ ...item });
    this.changed();
  }

  subscribeSynced(onChange: (synced: boolean) => void): Unsubscribe {
    onChange(true);
    return () => {};
  }
}

export function localStoragePersistence(key: string): Persistence | undefined {
  try {
    if (typeof localStorage === 'undefined') return undefined;
    return {
      load: () => localStorage.getItem(key),
      save: (state) => localStorage.setItem(key, state),
    };
  } catch {
    return undefined;
  }
}

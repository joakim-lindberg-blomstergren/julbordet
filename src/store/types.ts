export type Unsubscribe = () => void;

/** One gathering: the thing a shared link points at. */
export interface Table {
  id: string;
  name: string;
}

/** Something for the table. `by` is who brings it; empty while nobody has taken it. */
export interface Item {
  id: string;
  name: string;
  by: string;
  /** Milliseconds since the epoch. */
  createdAt: number;
}

export interface StoreError {
  code: string;
  message: string;
}

export interface Store {
  /** Creates a table under a fresh secret id and returns the id at once, offline included. */
  createTable(name: string): string;
  /**
   * Delivers the table, or null once the server has confirmed there is none
   * under that id. Nothing is delivered while that is still unknown.
   */
  subscribeTable(
    tableId: string,
    onChange: (table: Table | null) => void,
    onError?: (err: StoreError) => void,
  ): Unsubscribe;
  renameTable(tableId: string, name: string): void;
  subscribeItems(
    tableId: string,
    onChange: (items: Item[]) => void,
    onError?: (err: StoreError) => void,
  ): Unsubscribe;
  addItem(tableId: string, name: string, by: string): string;
  /** Sets who brings an item; '' hands it back as untaken. */
  setBy(tableId: string, itemId: string, by: string): void;
  renameItem(tableId: string, itemId: string, name: string): void;
  removeItem(tableId: string, itemId: string): void;
  /** Puts a removed item back as it was (Undo). */
  restoreItem(tableId: string, item: Item): void;
  /** False while what is shown is only this device's own copy. */
  subscribeSynced(onChange: (synced: boolean) => void): Unsubscribe;
}

export const MAX_ITEM_NAME = 80;
export const MAX_PERSON_NAME = 40;
export const MAX_TABLE_NAME = 60;

export function normalizeName(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

/** "Elin", "elin " and "ELIN" are one person. */
export function nameKey(name: string): string {
  return normalizeName(name).toLocaleLowerCase('sv');
}

const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const ID_LENGTH = 24;

/**
 * The id is the only thing protecting a table (firestore.rules admits anyone
 * who knows it and lets nobody list them), so it is 24 characters from the
 * system's secure random source: about 124 bits.
 */
export function newTableId(): string {
  let id = '';
  const bytes = new Uint8Array(ID_LENGTH * 2);
  while (id.length < ID_LENGTH) {
    crypto.getRandomValues(bytes);
    for (const b of bytes) {
      // 252 is the largest multiple of 36 that fits a byte; above it the
      // remainder would favour the first letters.
      if (b < 252 && id.length < ID_LENGTH) id += ID_ALPHABET[b % 36];
    }
  }
  return id;
}

export function isTableId(id: string): boolean {
  return /^[a-z0-9]{24}$/.test(id);
}

const collator = new Intl.Collator('sv', { sensitivity: 'base', numeric: true });

export function byCreated(a: Item, b: Item): number {
  return a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export interface PersonGroup {
  /** The name as first written on this table. */
  name: string;
  mine: boolean;
  items: Item[];
}

export interface Grouped {
  /** What nobody has taken yet, oldest first. */
  open: Item[];
  /** Taken items per person: me first, then by name (Å, Ä, Ö after Z). */
  people: PersonGroup[];
}

export function groupItems(items: Item[], me: string): Grouped {
  const sorted = [...items].sort(byCreated);
  const meKey = nameKey(me);
  const groups = new Map<string, PersonGroup>();
  const open: Item[] = [];
  for (const item of sorted) {
    const key = nameKey(item.by);
    if (!key) {
      open.push(item);
      continue;
    }
    let group = groups.get(key);
    if (!group) {
      group = { name: normalizeName(item.by), mine: key === meKey, items: [] };
      groups.set(key, group);
    }
    group.items.push(item);
  }
  const people = [...groups.values()].sort(
    (a, b) => Number(b.mine) - Number(a.mine) || collator.compare(a.name, b.name),
  );
  return { open, people };
}

/** Everyone already named on the table, for one-tap name chips. */
export function knownNames(items: Item[]): string[] {
  return groupItems(items, '').people.map((p) => p.name);
}

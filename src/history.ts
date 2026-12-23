import { isTableId, type Table } from './store/types';

/**
 * The tables this phone has opened, most recent first. Kept in the browser
 * only: the server lets nobody list tables, so a table can appear here only
 * after its link was used. Demo tables exist in browser storage alone and get
 * a list of their own, or each mode would offer tables the other cannot open.
 */
const key = (demo: boolean) => (demo ? 'julbordet:opened-demo' : 'julbordet:opened');

export function openedTables(demo: boolean): Table[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key(demo)) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved
      .filter((t) => isTableId(String(t?.id)) && typeof t.name === 'string')
      .map((t) => ({ id: t.id, name: t.name }));
  } catch {
    return [];
  }
}

function save(tables: Table[], demo: boolean) {
  try {
    localStorage.setItem(key(demo), JSON.stringify(tables));
  } catch {
    // Private mode or storage blocked: the menu just has no earlier tables.
  }
}

/** Puts a table first in the list, under the name it has now. */
export function recordOpened(table: Table, demo: boolean): void {
  const rest = openedTables(demo).filter((t) => t.id !== table.id);
  save([{ id: table.id, name: table.name }, ...rest], demo);
}

/** Updates the name of a listed table where it stands. */
export function renameOpened(table: Table, demo: boolean): void {
  const tables = openedTables(demo);
  if (tables.some((t) => t.id === table.id && t.name !== table.name)) {
    save(tables.map((t) => (t.id === table.id ? { id: t.id, name: table.name } : t)), demo);
  }
}

/** Drops a table the server says is gone. */
export function forgetOpened(id: string, demo: boolean): void {
  const tables = openedTables(demo);
  if (tables.some((t) => t.id === id)) save(tables.filter((t) => t.id !== id), demo);
}

import { describe, expect, it } from 'vitest';
import { MemoryStore, type Persistence } from './memory';
import { groupItems, isTableId, knownNames, newTableId, type Item } from './types';

function setup() {
  let t = 1000;
  const store = new MemoryStore(undefined, () => (t += 1));
  const tableId = store.createTable('Julafton');
  let items: Item[] = [];
  store.subscribeItems(tableId, (next) => (items = next));
  return { store, tableId, items: () => items };
}

describe('table ids', () => {
  it('are 24 characters the rules accept, and differ', () => {
    const a = newTableId();
    const b = newTableId();
    expect(isTableId(a)).toBe(true);
    expect(a).not.toBe(b);
  });

  it('reject anything a link could be mangled into', () => {
    expect(isTableId('')).toBe(false);
    expect(isTableId('abc')).toBe(false);
    expect(isTableId('A'.repeat(24))).toBe(false);
    expect(isTableId('a'.repeat(25))).toBe(false);
  });
});

describe('MemoryStore', () => {
  it('reports a table that exists and null for one that does not', () => {
    const { store, tableId } = setup();
    const seen: (string | null)[] = [];
    store.subscribeTable(tableId, (t) => seen.push(t?.name ?? null));
    store.subscribeTable(newTableId(), (t) => seen.push(t?.name ?? null));
    store.renameTable(tableId, 'Julafton hos mormor');
    expect(seen).toEqual(['Julafton', null, 'Julafton hos mormor', null]);
  });

  it('adds items as taken or open, in the order written', () => {
    const { store, tableId, items } = setup();
    store.addItem(tableId, 'Sill', '');
    store.addItem(tableId, 'Glögg', 'Elin');
    expect(items().map((i) => [i.name, i.by])).toEqual([
      ['Sill', ''],
      ['Glögg', 'Elin'],
    ]);
  });

  it('takes, hands back and renames an item', () => {
    const { store, tableId, items } = setup();
    const id = store.addItem(tableId, 'Sill', '');
    store.setBy(tableId, id, 'Joakim');
    expect(items()[0].by).toBe('Joakim');
    store.setBy(tableId, id, '');
    expect(items()[0].by).toBe('');
    store.renameItem(tableId, id, 'Senapssill');
    expect(items()[0].name).toBe('Senapssill');
  });

  it('restores a removed item where it was, once', () => {
    const { store, tableId, items } = setup();
    store.addItem(tableId, 'Skinka', 'Elin');
    const id = store.addItem(tableId, 'Sill', '');
    store.addItem(tableId, 'Glögg', '');
    const removed = items().find((i) => i.id === id)!;
    store.removeItem(tableId, id);
    expect(items().map((i) => i.name)).toEqual(['Skinka', 'Glögg']);
    store.restoreItem(tableId, removed);
    store.restoreItem(tableId, removed);
    expect(items().map((i) => i.name)).toEqual(['Skinka', 'Sill', 'Glögg']);
  });

  it('keeps tables apart', () => {
    const { store, tableId, items } = setup();
    const other = store.createTable('Nyår');
    store.addItem(other, 'Skumpa', '');
    store.addItem(tableId, 'Sill', '');
    expect(items().map((i) => i.name)).toEqual(['Sill']);
  });

  it('survives a reload through its persistence', () => {
    let saved: string | null = null;
    const persistence: Persistence = { load: () => saved, save: (s) => (saved = s) };
    const first = new MemoryStore(persistence);
    const tableId = first.createTable('Julafton');
    first.addItem(tableId, 'Sill', 'Joakim');
    let items: Item[] = [];
    new MemoryStore(persistence).subscribeItems(tableId, (next) => (items = next));
    expect(items.map((i) => [i.name, i.by])).toEqual([['Sill', 'Joakim']]);
  });

  it('starts empty on unreadable saved state', () => {
    const store = new MemoryStore({ load: () => '{not json', save: () => {} });
    expect(isTableId(store.createTable('Julafton'))).toBe(true);
  });
});

describe('groupItems', () => {
  const item = (id: number, name: string, by: string): Item => ({ id: String(id), name, by, createdAt: id });

  it('splits open from taken and puts me first, then Swedish order', () => {
    const g = groupItems(
      [
        item(1, 'Sill', ''),
        item(2, 'Skinka', 'Åsa'),
        item(3, 'Glögg', 'Zlatan'),
        item(4, 'Köttbullar', 'Elin'),
        item(5, 'Lax', ''),
        item(6, 'Julmust', 'Anna'),
      ],
      'elin',
    );
    expect(g.open.map((i) => i.name)).toEqual(['Sill', 'Lax']);
    expect(g.people.map((p) => p.name)).toEqual(['Elin', 'Anna', 'Zlatan', 'Åsa']);
    expect(g.people.map((p) => p.mine)).toEqual([true, false, false, false]);
  });

  it('treats differently typed spellings of a name as one person', () => {
    const g = groupItems([item(1, 'Sill', 'Elin'), item(2, 'Lax', ' elin '), item(3, 'Ost', 'ELIN')], '');
    expect(g.people).toHaveLength(1);
    expect(g.people[0].name).toBe('Elin');
    expect(g.people[0].items.map((i) => i.name)).toEqual(['Sill', 'Lax', 'Ost']);
  });

  it('lists everyone named, without the open rows', () => {
    expect(knownNames([item(1, 'Sill', ''), item(2, 'Lax', 'Bo'), item(3, 'Ost', 'Ada')])).toEqual(['Ada', 'Bo']);
  });
});

// @vitest-environment jsdom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { Routes } from './app';
import { openedTables } from './history';
import { MemoryStore } from './store/memory';
import type { Table } from './store';

const A = 'a'.repeat(24);
const B = 'b'.repeat(24);

/** Answers about a table only when told to, like a server would. */
class SlowStore extends MemoryStore {
  private waiting = new Map<string, (table: Table | null) => void>();
  override subscribeTable(id: string, onChange: (table: Table | null) => void) {
    this.waiting.set(id, onChange);
    return () => void this.waiting.delete(id);
  }
  answer(id: string, name: string | null) {
    return act(() => this.waiting.get(id)!(name === null ? null : { id, name }));
  }
}

let store: SlowStore;
let root: HTMLElement;
const names = () => openedTables(false).map((t) => t.name);
const go = (id: string) =>
  act(() => {
    history.replaceState(null, '', `#/t/${id}`);
    dispatchEvent(new Event('hashchange'));
  });

beforeEach(async () => {
  localStorage.clear();
  store = new SlowStore();
  root = document.createElement('div');
  history.replaceState(null, '', `#/t/${A}`);
  await act(() => render(<Routes backend={{ store, demo: false }} />, root));
  await store.answer(A, 'Julafton');
});
afterEach(() => act(() => render(null, root)));

it('keeps a table listed when coming to it from a link that is not a table', async () => {
  await go(B);
  await store.answer(B, null);
  expect(root.textContent).toContain('Inget julbord här');
  expect(names()).toEqual(['Julafton']);
  await go(A);
  // A has not answered yet, and offline it may never do so.
  expect(names()).toEqual(['Julafton']);
});

it('drops a listed table once the server says it is gone', async () => {
  await store.answer(A, null);
  expect(names()).toEqual([]);
});

it('orders by when a table was opened, not by its latest snapshot', async () => {
  // Another tab opened B meanwhile; A then hears of a rename.
  localStorage.setItem(
    'julbordet:opened',
    JSON.stringify([{ id: B, name: 'Nyår' }, ...openedTables(false)]),
  );
  await store.answer(A, 'Hos mormor');
  expect(names()).toEqual(['Nyår', 'Hos mormor']);
});

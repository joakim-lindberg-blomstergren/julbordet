import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetOpened, openedTables, recordOpened } from './history';

const a = { id: 'a'.repeat(24), name: 'Julafton 2025' };
const b = { id: 'b'.repeat(24), name: 'Julafton 2026' };

describe('opened tables', () => {
  let data: Map<string, string>;
  beforeEach(() => {
    data = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    });
  });

  it('lists the latest opened first, once each, under the current name', () => {
    recordOpened(a, false);
    recordOpened(b, false);
    recordOpened({ ...a, name: 'Hos mormor' }, false);
    expect(openedTables(false)).toEqual([{ ...a, name: 'Hos mormor' }, b]);
  });

  it('keeps demo tables apart', () => {
    recordOpened(a, true);
    expect(openedTables(false)).toEqual([]);
    forgetOpened(a.id, false);
    expect(openedTables(true)).toEqual([a]);
  });

  it('drops a table that is gone', () => {
    recordOpened(a, false);
    recordOpened(b, false);
    forgetOpened(b.id, false);
    expect(openedTables(false)).toEqual([a]);
  });

  it('survives damaged storage', () => {
    data.set('julbordet:opened', '{oops');
    expect(openedTables(false)).toEqual([]);
    data.set('julbordet:opened', JSON.stringify([null, { id: 'short', name: 'x' }, a]));
    expect(openedTables(false)).toEqual([a]);
  });
});

import { useEffect, useState } from 'preact/hooks';
import { isTableId, normalizeName } from './store/types';

/**
 * Who is holding this phone, and which table it was last at. Both live in the
 * browser only: there are no accounts, a guest is the name they typed.
 */
const NAME_KEY = 'julbordet:name';
const LAST_KEY = 'julbordet:last-table';

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode or storage blocked: it is asked for again next visit.
  }
}

let name = normalizeName(read(NAME_KEY));
const listeners = new Set<(name: string) => void>();

export function setMyName(next: string): void {
  name = normalizeName(next);
  write(NAME_KEY, name);
  for (const cb of [...listeners]) cb(name);
}

export function useMyName(): string {
  const [value, setValue] = useState(name);
  useEffect(() => {
    listeners.add(setValue);
    setValue(name);
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return value;
}

/**
 * The installed app starts at the bare address, without the link's table id,
 * so the last table opened is remembered and reopened from there.
 */
export function lastTable(): string {
  const id = read(LAST_KEY);
  return isTableId(id) ? id : '';
}

export function rememberTable(id: string): void {
  write(LAST_KEY, id);
}

export function forgetTable(): void {
  write(LAST_KEY, '');
}

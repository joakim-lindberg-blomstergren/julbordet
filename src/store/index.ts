import { firebaseConfig, isConfigured } from '../firebase-config';
import { MemoryStore, localStoragePersistence } from './memory';
import type { Store } from './types';

export interface Backend {
  store: Store;
  /** True when running against browser storage instead of Firestore. */
  demo: boolean;
}

/**
 * Picks the data layer. The Firebase SDK is loaded on demand so demo mode
 * and the tests never pay for it.
 */
export async function createBackend(): Promise<Backend> {
  const forceDemo = new URLSearchParams(location.search).has('demo');
  if (forceDemo || !isConfigured) {
    return { store: new MemoryStore(localStoragePersistence('julbordet-demo')), demo: true };
  }
  const [{ initializeApp }, { FirestoreStore }] = await Promise.all([
    import('firebase/app'),
    import('./firestore'),
  ]);
  return { store: new FirestoreStore(initializeApp(firebaseConfig)), demo: false };
}

export type { Grouped, Item, PersonGroup, Store, StoreError, Table } from './types';

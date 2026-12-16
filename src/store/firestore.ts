import type { FirebaseApp } from 'firebase/app';
import {
  collection,
  deleteDoc,
  doc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  type DocumentData,
  type Firestore,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  byCreated,
  newTableId,
  type Item,
  type Store,
  type StoreError,
  type Table,
  type Unsubscribe,
} from './types';

/**
 * Firestore layout:
 *   tables/{tableId}             { name, createdAt }
 *   tables/{tableId}/items/{id}  { name, by, createdAt }
 *
 * There is no sign-in. The table id is a long random secret carried in the
 * shared link; firestore.rules lets anyone read and write a table whose id
 * they know and lets nobody list tables. Items are separate documents and
 * every edit writes only the field it changes, so two phones never overwrite
 * each other's rows.
 *
 * Writes are not awaited: offline they resolve only once the server has them,
 * and the local cache shows them at once either way.
 */
export class FirestoreStore implements Store {
  private db: Firestore;
  private synced = new Map<string, boolean>();
  private syncListeners = new Set<(synced: boolean) => void>();

  constructor(app: FirebaseApp) {
    this.db = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  }

  private tableRef(tableId: string) {
    return doc(this.db, 'tables', tableId);
  }

  private itemsRef(tableId: string) {
    return collection(this.db, 'tables', tableId, 'items');
  }

  private itemRef(tableId: string, itemId: string) {
    return doc(this.db, 'tables', tableId, 'items', itemId);
  }

  private write(p: Promise<unknown>) {
    p.catch((err) => console.error('write failed', err));
  }

  private setSynced(tableId: string, value: boolean | null) {
    if (value === null) this.synced.delete(tableId);
    else this.synced.set(tableId, value);
    const all = this.isSynced();
    for (const cb of [...this.syncListeners]) cb(all);
  }

  private isSynced(): boolean {
    return [...this.synced.values()].every(Boolean);
  }

  createTable(name: string): string {
    const id = newTableId();
    this.write(setDoc(this.tableRef(id), { name, createdAt: serverTimestamp() }));
    return id;
  }

  subscribeTable(
    tableId: string,
    onChange: (table: Table | null) => void,
    onError?: (err: StoreError) => void,
  ): Unsubscribe {
    return onSnapshot(
      this.tableRef(tableId),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.exists()) onChange({ id: tableId, name: String(snap.data().name ?? '') });
        // Missing in the cache only means "not seen on this phone yet".
        else if (!snap.metadata.fromCache) onChange(null);
      },
      (err) => onError?.({ code: err.code, message: err.message }),
    );
  }

  renameTable(tableId: string, name: string): void {
    this.write(updateDoc(this.tableRef(tableId), { name }));
  }

  subscribeItems(
    tableId: string,
    onChange: (items: Item[]) => void,
    onError?: (err: StoreError) => void,
  ): Unsubscribe {
    // The same listener feeds the offline banner: fromCache stays true until
    // the server has answered, which is exactly "what you see may be stale".
    const stop = onSnapshot(
      this.itemsRef(tableId),
      { includeMetadataChanges: true },
      (snap) => {
        this.setSynced(tableId, !snap.metadata.fromCache);
        onChange(snap.docs.map(toItem).sort(byCreated));
      },
      (err) => {
        this.setSynced(tableId, false);
        onError?.({ code: err.code, message: err.message });
      },
    );
    return () => {
      stop();
      this.setSynced(tableId, null);
    };
  }

  addItem(tableId: string, name: string, by: string): string {
    const ref = doc(this.itemsRef(tableId));
    this.write(setDoc(ref, { name, by, createdAt: serverTimestamp() }));
    return ref.id;
  }

  setBy(tableId: string, itemId: string, by: string): void {
    this.write(updateDoc(this.itemRef(tableId, itemId), { by }));
  }

  renameItem(tableId: string, itemId: string, name: string): void {
    this.write(updateDoc(this.itemRef(tableId, itemId), { name }));
  }

  removeItem(tableId: string, itemId: string): void {
    this.write(deleteDoc(this.itemRef(tableId, itemId)));
  }

  restoreItem(tableId: string, item: Item): void {
    this.write(
      setDoc(this.itemRef(tableId, item.id), {
        name: item.name,
        by: item.by,
        createdAt: Timestamp.fromMillis(item.createdAt),
      }),
    );
  }

  subscribeSynced(onChange: (synced: boolean) => void): Unsubscribe {
    this.syncListeners.add(onChange);
    onChange(this.isSynced());
    return () => {
      this.syncListeners.delete(onChange);
    };
  }
}

function toItem(snap: QueryDocumentSnapshot<DocumentData>): Item {
  // A row written on this phone has no server time yet; the estimate keeps it
  // in place at the end of the list instead of jumping when the server answers.
  const d = snap.data({ serverTimestamps: 'estimate' });
  return {
    id: snap.id,
    name: String(d.name ?? ''),
    by: String(d.by ?? ''),
    createdAt: d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : 0,
  };
}

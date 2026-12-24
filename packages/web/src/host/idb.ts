import type { KeyValue } from "@kuracode/ui/engine";

const STORE = "kv";

/** The library's records in IndexedDB. Every write is one transaction: all of it is saved, or none. */
export function idbKv(name = "kuracode"): KeyValue {
  let opened: Promise<IDBDatabase> | null = null;
  const open = () =>
    (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        db.onclose = () => (opened = null);
        resolve(db);
      };
    }).catch((err) => {
      opened = null;
      throw err;
    }));

  async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => () => T, retry = true): Promise<T> {
    const db = await open();
    let tx: IDBTransaction;
    try {
      tx = db.transaction(STORE, mode);
    } catch (err) {
      // The browser dropped the connection (Safari does this to pages it had suspended).
      opened = null;
      if (retry) return run(mode, work, false);
      throw err;
    }
    return new Promise((resolve, reject) => {
      const result = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(result());
      tx.onabort = () => reject(tx.error ?? new Error("The browser stopped the save."));
    });
  }

  return {
    name,
    all: () =>
      run("readonly", (store) => {
        const keys = store.getAllKeys();
        const values = store.getAll();
        return () => Object.fromEntries(keys.result.map((key, i) => [String(key), values.result[i]]));
      }),
    get: (keys) =>
      run("readonly", (store) => {
        const found = keys.map((key) => [key, store.get(key)] as const);
        return () => Object.fromEntries(found.filter(([, r]) => r.result !== undefined).map(([key, r]) => [key, r.result]));
      }),
    write: (put, remove) =>
      run("readwrite", (store) => {
        remove.forEach((key) => store.delete(key));
        for (const [key, value] of Object.entries(put)) store.put(value, key);
        return () => undefined;
      }),
  };
}

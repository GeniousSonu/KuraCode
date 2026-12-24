/** Where a library lives: IndexedDB in the web app, chrome.storage.local in the extension, a Map in tests. */
export interface KeyValue {
  /** Tabs with the same store use the same name: it names their locks and the channel they tell each other about changes on. */
  name: string;
  all(): Promise<Record<string, unknown>>;
  get(keys: string[]): Promise<Record<string, unknown>>;
  /**
   * Saves `put` and removes `remove`; a key in both is saved. A store that needs two steps for that
   * saves first, so being stopped in between leaves something twice instead of losing it.
   */
  write(put: Record<string, unknown>, remove: string[]): Promise<void>;
}

let stores = 0;
export function memoryKv(data = new Map<string, unknown>()): KeyValue {
  return {
    name: `memory-${++stores}`,
    all: async () => structuredClone(Object.fromEntries(data)),
    get: async (keys) => structuredClone(Object.fromEntries(keys.filter((k) => data.has(k)).map((k) => [k, data.get(k)]))),
    write: async (put, remove) => {
      remove.forEach((k) => data.delete(k));
      for (const [k, v] of Object.entries(structuredClone(put))) data.set(k, v);
    },
  };
}

const queues = new Map<string, Promise<unknown>>();

/**
 * One at a time across every tab, popup and worker of this origin. Without Web Locks (an insecure
 * origin, an old browser) it still holds inside this page.
 */
export function withLock<T>(name: string, work: () => Promise<T>): Promise<T> {
  if (globalThis.navigator?.locks) return navigator.locks.request(name, work) as Promise<T>;
  const run = (queues.get(name) ?? Promise.resolve()).then(work, work);
  queues.set(name, run.catch(() => {}));
  return run;
}

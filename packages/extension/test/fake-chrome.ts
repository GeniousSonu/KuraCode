/** chrome.storage.local in memory, with change events. */
export function fakeChrome(data: Record<string, any> = {}) {
  const listeners = new Set<(changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, area: string) => void>();
  const tell = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>) => listeners.forEach((l) => l(changes, "local"));
  const local = {
    get: async (keys: string | string[] | null) => structuredClone(keys === null ? data : Object.fromEntries([keys].flat().filter((k) => k in data).map((k) => [k, data[k]]))),
    async set(items: Record<string, unknown>) {
      const changes = Object.fromEntries(Object.entries(items).map(([k, v]) => [k, { oldValue: data[k], newValue: v }]));
      Object.assign(data, structuredClone(items));
      tell(changes);
    },
    async remove(keys: string | string[]) {
      const gone = [keys].flat().filter((k) => k in data);
      const changes = Object.fromEntries(gone.map((k) => [k, { oldValue: data[k] }]));
      for (const k of gone) delete data[k];
      tell(changes);
    },
  };
  return { data, chrome: { storage: { local, onChanged: { addListener: (l: any) => listeners.add(l), removeListener: (l: any) => listeners.delete(l) } } } };
}

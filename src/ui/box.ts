/** The browser's database, for what is too large to stand beside the charts. */
const STORES = ['maps', 'versions'] as const
export type Store = (typeof STORES)[number]
const box = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('datahandle', 2)
  r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s) }
  // A newer version of the app in another tab may need the database for itself.
  r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result) }
  r.onerror = () => no(r.error)
})
export async function inBox<T>(store: Store, mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await box()
  try {
    return await new Promise<T>((ok, no) => { const t = db.transaction(store, mode), r = act(t.objectStore(store)); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error) })
  } finally { db.close() }
}

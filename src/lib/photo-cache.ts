
const dbName = "frame-photos-v1";
export async function cache<T>(key: string, value?: T | null, update?: (previous: T) => T): Promise<T | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onblocked = () => reject(Error("Photo storage is open in another tab."));
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction("files", value === undefined && !update ? "readonly" : "readwrite");
      const store = tx.objectStore("files");
      const request = value === undefined ? store.get(key) : value === null ? store.delete(key) : store.put(value, key);
      if (update) request.onsuccess = () => {
        if (request.result) store.put(update(request.result), key);
      };
      tx.oncomplete = () => resolve(value === undefined ? request.result : undefined);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

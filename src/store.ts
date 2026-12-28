export async function storage(slot: string, data?: unknown) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('god-mode', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('saves')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
  })
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('saves', data ? 'readwrite' : 'readonly')
      const store = tx.objectStore('saves')
      const req = data ? store.put(data, slot) : store.get(slot)
      tx.oncomplete = () => resolve(req.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

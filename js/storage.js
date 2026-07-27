/* storage.js
   Tiny IndexedDB wrapper to persist learner progress fully offline.
   No external dependencies. Falls back to localStorage if IndexedDB
   is unavailable (e.g. some restricted/offline browser contexts).
*/

const SWE_DB_NAME = "swe-trainer-db";
const SWE_DB_VERSION = 1;
const SWE_STORE = "progress";

const SweStorage = (() => {
  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) { resolve(null); return; }
      const req = indexedDB.open(SWE_DB_NAME, SWE_DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(SWE_STORE)) {
          db.createObjectStore(SWE_STORE, { keyPath: "lessonId" });
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = () => resolve(null); // degrade gracefully
    });
    return dbPromise;
  }

  async function markLessonDone(lessonId, data) {
    const db = await openDB();
    const record = { lessonId, done: true, updatedAt: Date.now(), ...data };
    if (!db) {
      localStorage.setItem("swe:" + lessonId, JSON.stringify(record));
      return;
    }
    return new Promise((resolve) => {
      const tx = db.transaction(SWE_STORE, "readwrite");
      tx.objectStore(SWE_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async function getAllProgress() {
    const db = await openDB();
    if (!db) {
      const out = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k.startsWith("swe:")) {
          const v = JSON.parse(localStorage.getItem(k));
          out[v.lessonId] = v;
        }
      }
      return out;
    }
    return new Promise((resolve) => {
      const tx = db.transaction(SWE_STORE, "readonly");
      const req = tx.objectStore(SWE_STORE).getAll();
      req.onsuccess = () => {
        const out = {};
        (req.result || []).forEach(r => out[r.lessonId] = r);
        resolve(out);
      };
      req.onerror = () => resolve({});
    });
  }

  return { markLessonDone, getAllProgress };
})();

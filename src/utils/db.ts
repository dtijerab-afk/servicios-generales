import type { SavedReport } from "../data/inspectionData";

const DB_NAME = "inspeccionCarnes";
const STORE_NAME = "reportes";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function runTx<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const store = tx.objectStore(STORE_NAME);
    const req = operation(store);
    tx.oncomplete = () => {
      db.close();
      resolve(req.result);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export function getAllReports(): Promise<SavedReport[]> {
  return runTx("readonly", (store) => store.getAll());
}

export function saveReport(record: SavedReport): Promise<IDBValidKey> {
  return runTx("readwrite", (store) => store.put(record));
}

export function deleteReport(id: string): Promise<undefined> {
  return runTx("readwrite", (store) => store.delete(id));
}

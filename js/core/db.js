/**
 * db.js : accès à IndexedDB, et rien d’autre.
 * Deux bases séparées : les vraies données, et les données d’exemple.
 */
import { DB_NAME, DEMO_DB_NAME, DB_VERSION, STORES } from "../data/schema.js";

const DEMO_KEY = "muscu-perso:demo";
const connections = new Map();

export function isDemo() {
  try {
    return localStorage.getItem(DEMO_KEY) === "1";
  } catch {
    return false;
  }
}

export function setDemo(active) {
  if (active) localStorage.setItem(DEMO_KEY, "1");
  else localStorage.removeItem(DEMO_KEY);
}

function openDb() {
  const name = isDemo() ? DEMO_DB_NAME : DB_NAME;
  if (!connections.has(name)) {
    const opening = connect(name);
    connections.set(name, opening);
    opening.catch(() => connections.delete(name)); // permet de réessayer
  }
  return connections.get(name);
}

function connect(name) {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error("Ce navigateur ne permet pas d’enregistrer tes données."));
      return;
    }
    const request = indexedDB.open(name, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const store of STORES) {
        if (db.objectStoreNames.contains(store)) continue;
        const created = db.createObjectStore(store, { keyPath: "id" });
        if (store === "sessions") created.createIndex("profileId", "profileId");
      }
    };
    request.onblocked = () => reject(new Error("L’app est ouverte ailleurs. Ferme les autres onglets."));
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      // iOS peut fermer la base en arrière-plan : on la rouvrira au prochain accès.
      db.onclose = () => connections.delete(name);
      db.onversionchange = () => {
        db.close();
        connections.delete(name);
      };
      resolve(db);
    };
  });
}

function read(store, makeRequest) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const request = makeRequest(db.transaction(store, "readonly").objectStore(store));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }),
  );
}

export const get = (store, id) => read(store, (s) => s.get(id));
export const getAll = (store) => read(store, (s) => s.getAll());
export const getAllByProfile = (profileId) => read("sessions", (s) => s.index("profileId").getAll(profileId));

/**
 * Écrit dans plusieurs tables d’un coup : tout est enregistré, ou rien.
 * `write` reçoit { put(table, objet), remove(table, id), clear(table) } et doit être synchrone.
 */
export async function transact(stores, write) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Enregistrement annulé."));
    try {
      write({
        put: (store, value) => tx.objectStore(store).put(value),
        remove: (store, id) => tx.objectStore(store).delete(id),
        clear: (store) => tx.objectStore(store).clear(),
      });
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

export const put = (store, value) => transact([store], (t) => t.put(store, value));
export const remove = (store, id) => transact([store], (t) => t.remove(store, id));

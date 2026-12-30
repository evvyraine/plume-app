import type { Preferences, Project } from "./domain";

const database = new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open("plume-v1", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("data");
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function read<T>(query: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await database;
  return new Promise<T>((resolve, reject) => {
    const request = query(db.transaction("data").objectStore("data"));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function write(update: (store: IDBObjectStore) => void) {
  const db = await database;
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("data", "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    try {
      update(tx.objectStore("data"));
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}
const PREFS_CACHE = "plume-v1:preferences";
function cachedPreferences() {
  try {
    const raw = localStorage.getItem(PREFS_CACHE);
    return raw ? (JSON.parse(raw) as Preferences) : undefined;
  } catch {
    return undefined;
  }
}
export async function loadPreferences() {
  const stored = await read<Preferences | undefined>((s) => s.get("prefs"));
  // The local mirror is written synchronously, so an immediate reload keeps
  // the last selected mode and filters even before IndexedDB finishes.
  return cachedPreferences() ?? stored;
}
export const loadProjects = () =>
  read<Project[] | undefined>((s) => s.get("projects"));
export const keys = () => read((s) => s.getAllKeys());
export function savePreferences(prefs: Preferences) {
  try {
    localStorage.setItem(PREFS_CACHE, JSON.stringify(prefs));
  } catch {
    // IndexedDB remains the primary store when local storage is unavailable.
  }
  return write((s) => s.put(prefs, "prefs"));
}
export const loadModel = (name: string) =>
  read<ArrayBuffer>((s) => s.get(name));
export const saveModel = (name: string, data: ArrayBuffer) =>
  write((s) => s.put(data, name));
export const removeModel = (name: string) => write((s) => s.delete(name));

// Keep a failed recording exportable if browser storage is full.
const temporary = new Map<string, Blob>();
export const loadAudio = async (id: string) =>
  temporary.get(id) ?? read<Blob | undefined>((s) => s.get("audio-" + id));
export const saveProjects = (projects: Project[]) =>
  write((s) => s.put(projects, "projects"));
export async function removeProject(projects: Project[], id: string) {
  await write((s) => {
    s.delete("audio-" + id);
    s.put(projects, "projects");
  });
  temporary.delete(id);
}
export async function saveRecording(
  projects: Project[],
  id: string,
  audio: Blob,
) {
  try {
    await write((s) => {
      s.put(audio, "audio-" + id);
      s.put(projects, "projects");
    });
    temporary.delete(id);
  } catch (error) {
    temporary.set(id, audio);
    throw error;
  }
}

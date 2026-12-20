import { isSafeImageDataUrl, isSafeImageId, PersistedStateSchema } from './security';
import type { AppState } from './types';

const STATE_KEY = 'pleasesave_local_v1';
const IMAGE_FALLBACK_PREFIX = 'pleasesave_img_';
const DB_NAME = 'pleasesave_images_v2';
const STORE_NAME = 'images';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openImageDB(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export function loadLocalState(initialFactory: () => AppState): AppState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return initialFactory();
    const parsed: unknown = JSON.parse(raw);
    const validated = PersistedStateSchema.safeParse(parsed);
    if (!validated.success) {
      return initialFactory();
    }
    return validated.data;
  } catch {
    return initialFactory();
  }
}

export function saveLocalState(state: AppState): boolean {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export async function saveLocalImage(imageId: string, dataUrl: string): Promise<boolean> {
  if (!isSafeImageId(imageId) || !isSafeImageDataUrl(dataUrl)) {
    return false;
  }
  const db = await openImageDB();
  if (db) {
    const ok = await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(dataUrl, imageId);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    if (ok) return true;
  }
  try {
    localStorage.setItem(IMAGE_FALLBACK_PREFIX + imageId, dataUrl);
    return true;
  } catch {
    return false;
  }
}

export async function loadLocalImage(imageId: string): Promise<string | null> {
  if (!isSafeImageId(imageId)) return null;
  const db = await openImageDB();
  if (db) {
    const res = await new Promise<string | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(imageId);
        req.onsuccess = () => resolve(isSafeImageDataUrl(req.result) ? req.result : null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (res) return res;
  }
  try {
    const fallback = localStorage.getItem(IMAGE_FALLBACK_PREFIX + imageId);
    return isSafeImageDataUrl(fallback) ? fallback : null;
  } catch {
    return null;
  }
}

export async function deleteLocalImage(imageId: string): Promise<void> {
  if (!isSafeImageId(imageId)) return;
  const db = await openImageDB();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(imageId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  try {
    localStorage.removeItem(IMAGE_FALLBACK_PREFIX + imageId);
  } catch {
    // ignore
  }
}

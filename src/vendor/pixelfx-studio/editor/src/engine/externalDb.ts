// IndexedDB storage for user-imported external effects (high capacity, avoids 5MB localStorage limit).

import type { GlobalParams, LoopMode, StageConfig } from "./types";

const DB_NAME = "pixelfx-editor-db";
const DB_VERSION = 1;
const STORE_NAME = "external_effects";

export interface ExternalEffectRecord {
  id: string; // e.g. "external/fx_xxx"
  name: string;
  desc?: string;
  author?: string;
  tags?: string[];
  sourceType: "code" | "url" | "base";
  code?: string;
  url?: string;
  baseId?: string;
  params?: Record<string, unknown>;
  global?: Partial<GlobalParams>;
  stage?: Partial<StageConfig>;
  playback?: {
    loopMode?: LoopMode;
    aFrame?: number | null;
    bFrame?: number | null;
    speed?: number;
  };
  createdAt: number;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("无法打开 IndexedDB"));
  });
  return dbPromise;
}

export async function dbListExternalEffects(): Promise<ExternalEffectRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const arr = (req.result as ExternalEffectRecord[]) ?? [];
      arr.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(arr);
    };
    req.onerror = () => reject(req.error ?? new Error("读取外部导入特效失败"));
  });
}

export async function dbPutExternalEffect(record: ExternalEffectRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("保存外部导入特效失败"));
  });
}

export async function dbDeleteExternalEffect(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("删除外部导入特效失败"));
  });
}

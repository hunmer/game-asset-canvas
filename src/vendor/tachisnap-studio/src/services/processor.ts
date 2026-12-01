import type { ProcessMode, ProcessParams, SpriteGridInfo } from '../types';

type PendingEntry = {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
  onProgress?: (current: number, total: number) => void;
};

let worker: Worker | null = null;
let nextReqId = 1;
const pending = new Map<number, PendingEntry>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../workers/snap.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (e: MessageEvent) => {
      const msg = e.data as
        | { id: number; type: 'progress'; current: number; total: number }
        | { id: number; type: 'result'; data: unknown }
        | { id: number; type: 'error'; error: string };
      const entry = pending.get(msg.id);
      if (!entry) return;
      if (msg.type === 'progress') {
        entry.onProgress?.(msg.current, msg.total);
        return;
      }
      pending.delete(msg.id);
      if (msg.type === 'error') {
        entry.reject(new Error(msg.error));
      } else {
        entry.resolve(msg.data);
      }
    };
    worker.onerror = (e) => {
      const err = new Error(e.message || 'Worker 运行失败');
      for (const [, entry] of pending) {
        entry.reject(err);
      }
      pending.clear();
    };
  }
  return worker;
}

function callWorker<T>(
  payload: Record<string, unknown>,
  onProgress?: (current: number, total: number) => void
): Promise<T> {
  const id = nextReqId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, {
      resolve: resolve as (value: unknown) => void,
      reject,
      onProgress,
    });
    getWorker().postMessage({ ...payload, id });
  });
}

export function initWasm(): Promise<void> {
  return callWorker<boolean>({ type: 'init' }).then(() => undefined);
}

export async function createThumbnailAndDims(
  source: Blob,
  maxSize = 96
): Promise<{ width: number; height: number; thumbUrl: string }> {
  const img = new Image();
  const tempUrl = URL.createObjectURL(source);
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('图片解码失败'));
      img.src = tempUrl;
    });
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    const scale = Math.min(1, maxSize / Math.max(width, height, 1));
    const tw = Math.max(1, Math.round(width * scale));
    const th = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = scale < 1;
      ctx.drawImage(img, 0, 0, tw, th);
    }
    const thumbBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png')
    );
    const thumbUrl = thumbBlob ? URL.createObjectURL(thumbBlob) : URL.createObjectURL(source);
    return { width, height, thumbUrl };
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}

export function detectPixelSizeFromBytes(bytes: Uint8Array): Promise<number> {
  return callWorker<number>({ type: 'detect_pixel_size', bytes });
}

export function detectSpriteGridFromBytes(bytes: Uint8Array): Promise<SpriteGridInfo> {
  return callWorker<SpriteGridInfo>({ type: 'detect_sprite_grid', bytes });
}

export function processItemBytes(
  bytes: Uint8Array,
  mode: ProcessMode,
  params: ProcessParams,
  onProgress?: (current: number, total: number) => void
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  return callWorker<{ bytes: Uint8Array; width: number; height: number }>(
    { type: 'process', bytes, mode, params },
    onProgress
  );
}

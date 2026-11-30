import { useEffect, useRef } from 'react';
import type { BridgeInputFile, BridgeVideoCellItem, FileEditState, MediaKind } from '../types/studio';

export const GRIDCUT_MSG = {
  ready: 'gridcut:ready',
  loadMedia: 'gridcut:load-media',
  export: 'gridcut:export',
  exported: 'gridcut:exported',
  state: 'gridcut:state',
  exportVideos: 'gridcut:export-videos',
  exportVideosResult: 'gridcut:export-videos-result',
  exportVideosProgress: 'gridcut:export-videos-progress',
} as const;

export interface GridCutBridgeSnapshot {
  tabs: { id: string; name: string; kind: MediaKind }[];
  states: Record<string, FileEditState>;
}

export interface GridCutExportResult {
  images: { dataUrl: string; fileName: string }[];
  /** 视频切片（父页 ffmpeg 画面裁切产物 http URL） */
  videos?: { url: string; fileName: string }[];
  error?: string;
}

/** 单个视频切片的裁切结果（父页逐项回填） */
export interface BridgeVideoCellResult {
  url?: string;
  error?: string;
}

/** 是否被宿主以 iframe 方式嵌入（独立打开时桥自动停用） */
export function isEmbedded(): boolean {
  try {
    return window.parent !== window;
  } catch {
    return false;
  }
}

/** 编辑器内导出按钮（嵌入模式）点击后把结果推给宿主 */
export function postExportedToParent(payload: GridCutExportResult): void {
  if (!isEmbedded()) return;
  try {
    window.parent.postMessage({ type: GRIDCUT_MSG.exported, payload }, window.location.origin);
  } catch {
    /* 独立模式忽略 */
  }
}

function postToParent(type: string, payload?: unknown): void {
  if (!isEmbedded()) return;
  window.parent.postMessage({ type, payload }, window.location.origin);
}

// ---------- 视频画面裁切（父页 ffmpeg）请求/应答 ----------

interface VideoSliceBatch {
  ids: Set<string>;
  results: Record<string, BridgeVideoCellResult>;
  resolve: (results: Record<string, BridgeVideoCellResult>) => void;
  timer: number;
}

let pendingVideoBatch: VideoSliceBatch | null = null;
let videoProgressHandler: ((done: number, total: number, label?: string) => void) | null = null;

/**
 * 把视频切片 cell 列表发给父页做 ffmpeg 画面裁切，等待父页逐项回填结果。
 * 任一项缺失结果时按超时兜底（默认 20 分钟：crop 滤镜需整段重编码，长视频较慢）。
 */
export function requestVideoCellSlicing(
  items: BridgeVideoCellItem[],
  opts?: { timeoutMs?: number; onProgress?: (done: number, total: number, label?: string) => void }
): Promise<Record<string, BridgeVideoCellResult>> {
  if (!isEmbedded() || items.length === 0) return Promise.resolve({});
  videoProgressHandler = opts?.onProgress ?? null;
  return new Promise((resolve) => {
    const batch: VideoSliceBatch = {
      ids: new Set(items.map((item) => item.id)),
      results: {},
      resolve,
      timer: 0,
    };
    pendingVideoBatch = batch;
    batch.timer = window.setTimeout(() => {
      if (pendingVideoBatch !== batch) return;
      pendingVideoBatch = null;
      videoProgressHandler = null;
      for (const id of batch.ids) {
        if (!(id in batch.results)) batch.results[id] = { error: '宿主 ffmpeg 处理超时' };
      }
      resolve(batch.results);
    }, opts?.timeoutMs ?? 20 * 60 * 1000);
    postToParent(GRIDCUT_MSG.exportVideos, { items });
  });
}

/** 供 useHostBridge 的 message 监听调用：父页逐项回填结果，齐了就 resolve 批次 */
function handleVideoCellResult(payload: unknown): void {
  const batch = pendingVideoBatch;
  if (!batch) return;
  const results = (payload as { results?: Record<string, BridgeVideoCellResult> } | null)?.results;
  if (!results || typeof results !== 'object') return;
  for (const [id, r] of Object.entries(results)) {
    if (batch.ids.has(id)) batch.results[id] = r ?? { error: '未知错误' };
  }
  const allDone = Array.from(batch.ids).every((id) => id in batch.results);
  if (allDone) {
    window.clearTimeout(batch.timer);
    pendingVideoBatch = null;
    videoProgressHandler = null;
    batch.resolve(batch.results);
  }
}

/** 供 useHostBridge 的 message 监听调用：父页裁切进度上报（vendor 展示用） */
function handleVideoCellProgress(payload: unknown): void {
  const p = payload as { done?: number; total?: number; label?: string } | null;
  videoProgressHandler?.(Number(p?.done) || 0, Number(p?.total) || 0, p?.label);
}

export function useHostBridge(opts: {
  snapshot: GridCutBridgeSnapshot;
  onLoadMedia: (payload: { files: BridgeInputFile[]; states?: Record<string, FileEditState> }) => Promise<void>;
  exportAll: () => Promise<GridCutExportResult>;
}): void {
  const optsRef = useRef(opts);
  optsRef.current = opts;

  // 握手 + 指令监听（只在嵌入时挂）
  useEffect(() => {
    if (!isEmbedded()) return;
    postToParent(GRIDCUT_MSG.ready);

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
      if (msg.type === GRIDCUT_MSG.loadMedia) {
        optsRef.current
          .onLoadMedia(msg.payload ?? {})
          .catch((err) => console.error('[gridcut-hostbridge] load-media failed:', err));
      } else if (msg.type === GRIDCUT_MSG.export) {
        (async () => {
          try {
            const result = await optsRef.current.exportAll();
            postToParent(GRIDCUT_MSG.exported, { images: result.images, videos: result.videos ?? [] });
          } catch (err) {
            postToParent(GRIDCUT_MSG.exported, {
              images: [],
              videos: [],
              error: err instanceof Error ? err.message : String(err),
            });
          }
        })();
      } else if (msg.type === GRIDCUT_MSG.exportVideosResult) {
        handleVideoCellResult(msg.payload);
      } else if (msg.type === GRIDCUT_MSG.exportVideosProgress) {
        handleVideoCellProgress(msg.payload);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // 编辑态推送（去抖）：宿主用于关闭对话框时持久化每文件的网格/参考线/裁切状态
  const snapshotKey = JSON.stringify(opts.snapshot);
  useEffect(() => {
    if (!isEmbedded()) return;
    const timer = window.setTimeout(() => {
      postToParent(GRIDCUT_MSG.state, opts.snapshot);
    }, 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshotKey]);
}

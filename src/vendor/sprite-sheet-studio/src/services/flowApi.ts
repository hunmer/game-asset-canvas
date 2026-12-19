/**
 * flowApi — 原桌面版组件依赖的 `flow-sdk` 的双态替代实现。
 *
 * - bridge（画布 iframe 内）：生成/上传经 hostBridge 转发宿主，由宿主调用
 *   画布的【图生图】工作流（generateImages / WORKFLOWS.edit_image）与 uploadFile。
 * - standalone（浏览器直接打开）：只有本地能力（选图/拖拽/下载/草稿），
 *   生成类调用直接抛错提示。
 *
 * 对外签名与原 Flow.* 保持一致，App.tsx 仅需把
 * `import { Flow } from 'flow-sdk'` 换成 `import { flowApi as Flow } from './services/flowApi'`。
 * 约定：mediaId 统一就是可直接用于 <img src> / fetch 的字符串（http URL 或 data URL）。
 */

import {
  isEmbedded,
  onHostMessage,
  postToHost,
  bridgeRequest,
  settleRequest,
} from './hostBridge';

export interface MediaItem {
  mediaId: string;
  mimeType: string;
  name: string;
}

export type StorageValue = string | number | boolean | null | object;

const RUNTIME_BRIDGE = isEmbedded();

/* ------------------------------------------------------------------ */
/* init 握手：宿主在 iframe ready 后发 { state, skeletonUrl }          */
/* ------------------------------------------------------------------ */

let initPayload: { state: unknown; skeletonUrl: string | null } | null = null;
let initResolve: (() => void) | null = null;
const initPromise = new Promise<void>((resolve) => {
  initResolve = resolve;
});

function handleInit(payload: Record<string, unknown>): void {
  if (initPayload) return; // 只认第一次
  initPayload = {
    state: payload.state ?? null,
    skeletonUrl: typeof payload.skeletonUrl === 'string' ? payload.skeletonUrl : null,
  };
  initResolve?.();
}

/* ------------------------------------------------------------------ */
/* 导出收集：宿主「应用到画布」发 export 请求，由 App 注册 collector    */
/* ------------------------------------------------------------------ */

export interface ExportImage {
  base64: string;
  mimeType: string;
  fileName: string;
}

let exportCollector: (() => Promise<ExportImage[]>) | null = null;

/** App 注册导出收集器：返回当前主图 + 全部图层（base64 形态） */
export function registerExportCollector(collector: () => Promise<ExportImage[]>): void {
  exportCollector = collector;
}

async function handleExport(payload: Record<string, unknown>): Promise<void> {
  const requestId = typeof payload.requestId === 'string' ? payload.requestId : null;
  if (!requestId) return;
  try {
    if (!exportCollector) throw new Error('编辑器尚未准备好导出');
    const images = await exportCollector();
    postToHost('exported', {
      requestId,
      images: images.map((img) => ({
        dataUrl: `data:${img.mimeType};base64,${img.base64}`,
        fileName: img.fileName,
      })),
    });
  } catch (err) {
    postToHost('exported', {
      requestId,
      ok: false,
      error: err instanceof Error ? err.message : '导出失败',
    });
  }
}

onHostMessage((type, payload) => {
  if (type === 'init') handleInit(payload);
  else if (type === 'export') void handleExport(payload);
  else if (type === 'generated' || type === 'uploaded' || type === 'exported') {
    settleRequest(payload);
  }
});

if (RUNTIME_BRIDGE) {
  postToHost('ready');
  // 宿主 4s 内未回 init 则放弃等待（iframe 被直接打开等异常场景），继续用默认状态
  setTimeout(() => initResolve?.(), 4000);
}

/** 等待宿主 init 完成（standalone 立即 resolve） */
export function whenReady(): Promise<void> {
  return RUNTIME_BRIDGE ? initPromise : Promise.resolve();
}

/** 宿主通过 init 注入的画布骨架图 URL（节点第一张输入图），无则 null */
export function getInitSkeletonUrl(): string | null {
  return initPayload?.skeletonUrl ?? null;
}

/* ------------------------------------------------------------------ */
/* 媒体工具                                                            */
/* ------------------------------------------------------------------ */

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('读取文件失败'));
    reader.readAsDataURL(file);
  });
}

function splitDataUrl(dataUrl: string): { base64: string; mimeType: string } {
  const match = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl);
  if (!match) throw new Error('无效的 data URL');
  return { mimeType: match[1], base64: match[2] };
}

async function blobToBase64(blob: Blob): Promise<{ base64: string; mimeType: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('读取媒体数据失败'));
    reader.readAsDataURL(blob);
  });
  return splitDataUrl(dataUrl);
}

/** File → MediaItem：bridge 下上传宿主换持久 URL，standalone 直接用 dataUrl */
async function fileToMediaItem(file: File): Promise<MediaItem> {
  const dataUrl = await readFileAsDataUrl(file);
  const { base64, mimeType } = splitDataUrl(dataUrl);
  if (RUNTIME_BRIDGE) {
    const res = await bridgeRequest(
      'upload',
      { base64, mimeType, name: file.name },
      5 * 60 * 1000,
    );
    return { mediaId: res.url as string, mimeType, name: file.name };
  }
  return { mediaId: dataUrl, mimeType, name: file.name };
}

function pickImageFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    document.body.appendChild(input);
    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(file);
    };
    input.addEventListener('change', () => finish(input.files?.[0] ?? null));
    // 用户取消选择不会触发 change，窗口重新聚焦且没有文件时清理
    window.addEventListener(
      'focus',
      () => setTimeout(() => finish(input.files?.[0] ?? null), 800),
      { once: true },
    );
    input.click();
  });
}

/* ------------------------------------------------------------------ */
/* flowApi：与原 Flow SDK 同形                                          */
/* ------------------------------------------------------------------ */

async function generateImageViaHost(params: {
  prompt: string;
  images: string[];
  aspectRatio: string;
  modelDisplayName?: string;
}): Promise<string> {
  if (!RUNTIME_BRIDGE) {
    throw new Error('生成功能需要从画布节点中打开使用（独立预览模式不可用）');
  }
  const res = await bridgeRequest(
    'generate',
    {
      prompt: params.prompt,
      images: params.images,
      aspect: params.aspectRatio,
      modelDisplayName: params.modelDisplayName ?? '',
    },
    35 * 60 * 1000, // 与宿主 workflowTimeoutMinutes 默认 30 分钟对齐并留余量
  );
  if (typeof res.url !== 'string' || !res.url) throw new Error('宿主未返回生成结果');
  return res.url;
}

/* storage：bridge = 内存 + 防抖上报宿主持久化；standalone = localStorage */
const memoryStorage = new Map<string, StorageValue>();
let stateFlushTimer: ReturnType<typeof setTimeout> | undefined;

function storageFlush(key: string, value: StorageValue): void {
  clearTimeout(stateFlushTimer);
  stateFlushTimer = setTimeout(() => {
    if (RUNTIME_BRIDGE) postToHost('state', { state: value });
    else {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* 存储满：忽略 */
      }
    }
  }, 800);
}

export const flowApi = {
  media: {
    /** mediaId 即 URL/dataUrl，直接回显 */
    async getUrl({ mediaId }: { mediaId: string }): Promise<{ url: string }> {
      return { url: mediaId };
    },

    async getBase64({ mediaId }: { mediaId: string }): Promise<{ base64: string; mimeType: string }> {
      const resp = await fetch(mediaId);
      if (!resp.ok) throw new Error(`读取媒体失败（HTTP ${resp.status}）`);
      return blobToBase64(await resp.blob());
    },

    /** 系统文件选择器选图 */
    async select({ filter }: { filter?: string } = {}): Promise<MediaItem | null> {
      void filter;
      const file = await pickImageFile();
      if (!file) return null;
      return fileToMediaItem(file);
    },

    /** 原生拖拽投放目标（bridge/standalone 通用） */
    registerDropTarget({
      element,
      onHoverChange,
      onDrop,
    }: {
      element: React.RefObject<HTMLElement | null>;
      id?: string;
      filter?: string;
      onHoverChange?: (hovered: boolean) => void;
      onDrop: (media: MediaItem) => void;
    }): () => void {
      const onDragOver = (e: DragEvent) => {
        e.preventDefault();
        e.dataTransfer && (e.dataTransfer.dropEffect = 'copy');
        onHoverChange?.(true);
      };
      const onDragLeave = () => onHoverChange?.(false);
      const onDropEvent = (e: DragEvent) => {
        e.preventDefault();
        onHoverChange?.(false);
        const file = e.dataTransfer?.files?.[0];
        if (!file || !file.type.startsWith('image/')) return;
        fileToMediaItem(file)
          .then(onDrop)
          .catch(() => undefined);
      };
      const target = () => element.current;
      const attach = () => {
        const el = target();
        if (!el) return false;
        el.addEventListener('dragover', onDragOver);
        el.addEventListener('dragleave', onDragLeave);
        el.addEventListener('drop', onDropEvent);
        return true;
      };
      // ref 在 effect 执行时可能尚未挂载（严格模式下重跑），轮询短窗口等待
      if (!attach()) {
        const retry = setInterval(() => {
          if (attach()) clearInterval(retry);
        }, 200);
        setTimeout(() => clearInterval(retry), 10000);
        return () => {
          clearInterval(retry);
          const el = target();
          if (el) {
            el.removeEventListener('dragover', onDragOver);
            el.removeEventListener('dragleave', onDragLeave);
            el.removeEventListener('drop', onDropEvent);
          }
        };
      }
      return () => {
        const el = target();
        if (el) {
          el.removeEventListener('dragover', onDragOver);
          el.removeEventListener('dragleave', onDragLeave);
          el.removeEventListener('drop', onDropEvent);
        }
      };
    },
  },

  generate: {
    /** 图生图（宿主跑 WORKFLOWS.edit_image） */
    async image(params: {
      prompt: string;
      referenceImageMediaIds: string[];
      aspectRatio: string;
      modelDisplayName?: string;
      collectionId?: string;
    }): Promise<{ mediaId: string }> {
      const url = await generateImageViaHost({
        prompt: params.prompt,
        images: params.referenceImageMediaIds,
        aspectRatio: params.aspectRatio,
        modelDisplayName: params.modelDisplayName,
      });
      return { mediaId: url };
    },

    /**
     * 图层拆分。画布侧暂无多图层工作流：退化为单层图生图
     * （把整图按拆分指令重绘为一张部件图），返回单元素 layers。
     */
    async imageLayers(params: {
      mediaId: string;
      prompt: string;
    }): Promise<{ layers: { mediaId: string }[]; collectionId?: string | null }> {
      const url = await generateImageViaHost({
        prompt: params.prompt,
        images: [params.mediaId],
        aspectRatio: '1:1',
      });
      return { layers: [{ mediaId: url }], collectionId: null };
    },
  },

  /** base64 上传：bridge 换宿主持久 URL，standalone 拼 dataUrl */
  async upload(params: {
    base64: string;
    mimeType: string;
    name?: string;
    isHidden?: boolean;
  }): Promise<{ mediaId: string }> {
    if (RUNTIME_BRIDGE) {
      const res = await bridgeRequest(
        'upload',
        {
          base64: params.base64,
          mimeType: params.mimeType,
          name: params.name ?? 'upload.png',
        },
        5 * 60 * 1000,
      );
      if (typeof res.url !== 'string' || !res.url) throw new Error('上传失败');
      return { mediaId: res.url };
    }
    return { mediaId: `data:${params.mimeType};base64,${params.base64}` };
  },

  /** 触发浏览器下载（bridge/standalone 通用） */
  async download(params: {
    base64: string;
    mimeType: string;
    filename: string;
  }): Promise<void> {
    const a = document.createElement('a');
    a.href = `data:${params.mimeType};base64,${params.base64}`;
    a.download = params.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  },

  storage: {
    async getItem(key: string): Promise<StorageValue | null> {
      if (RUNTIME_BRIDGE) {
        await initPromise;
        const stored = initPayload?.state;
        return stored === null || stored === undefined ? null : (stored as StorageValue);
      }
      try {
        const raw = localStorage.getItem(key);
        return raw === null ? null : (JSON.parse(raw) as StorageValue);
      } catch {
        return null;
      }
    },
    async setItem(key: string, value: StorageValue): Promise<void> {
      if (RUNTIME_BRIDGE) {
        memoryStorage.set(key, value);
        storageFlush(key, value);
        return;
      }
      storageFlush(key, value);
    },
  },
};

export type { StorageValue };

/**
 * 宿主桥接：当 GridStitch Studio 以 iframe 形式嵌入 flow-spaces「游戏资产生成画布」时，
 * 与父页面（GridStitchStudioDialog.jsx）通过同源 postMessage 通信。
 *
 * 协议（与 vendor/litecanvas 的 hostBridge 同风格）：
 *   - iframe→父 `gridstitch:ready`：编辑器挂载完成，可接收图片
 *   - 父→iframe `gridstitch:load-images`：
 *       payload = { images: [{ dataUrl, fileName }] }，转成 File 帧批量导入（替换现有帧）
 *   - 父→iframe `gridstitch:export`：
 *       payload = { format?: 'png' | 'jpeg' | 'webp', quality?: number }
 *   - iframe→父 `gridstitch:exported`：
 *       payload = { images: [{ dataUrl, fileName }] }，失败时 images=[] 且带 error 字段
 *
 * 动作表另外使用 load-videos / videos-loaded / export-video / video-exported，
 * 通过 Blob 导入及回传视频，并回传各方格对应的原始动作序号。
 *
 * 独立打开（非 iframe）时关闭宿主桥接。
 *
 * 与 litecanvas 不同：useAppStore 是自定义 hook（React state）而非全局 zustand store，
 * 没有 getState()，因此 useHostBridge(store) 需在 App.tsx 内传入 useAppStore() 的返回值，
 * 内部用 ref 保持最新引用。
 */
import { useEffect, useRef } from 'react';
import { DEFAULT_CUTOUT_CONFIG, DEFAULT_GRID_CONFIG, type CutoutConfig, type Frame, type GridConfig } from '../types';
import { computeGridLayout, exportCompositeImage, exportCompositeVideo, loadImageFiles, loadVideoFiles } from '../engine';

const MSG_READY = 'gridstitch:ready';
const MSG_LOAD_IMAGES = 'gridstitch:load-images';
const MSG_EXPORT = 'gridstitch:export';
const MSG_EXPORTED = 'gridstitch:exported';

/** useHostBridge 需要的 store 最小接口（useAppStore 返回值子集） */
interface HostBridgeStore {
  frames: Frame[];
  gridConfig: GridConfig;
  cutoutConfig: CutoutConfig;
  activePresetName: string;
  updateGridConfig: (patch: Partial<GridConfig>, recordHistory?: boolean) => void;
  addFrames: (newFrames: Frame[], replaceAll?: boolean) => void;
  pushToast: (message: string, kind?: 'info' | 'warn' | 'error') => void;
}

export function isEmbedded(): boolean {
  return typeof window !== 'undefined' && window.parent !== window;
}

function postToParent(type: string, payload: Record<string, unknown> = {}): void {
  try {
    window.parent?.postMessage({ type, payload }, window.location.origin);
  } catch (err) {
    console.error('[gridstitch-hostbridge] postMessage failed:', err);
  }
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('blob 转 base64 失败'));
    reader.readAsDataURL(blob);
  });
}

/** dataUrl → File（浏览器支持直接 fetch data: URL） */
async function dataUrlToFile(dataUrl: string, fileName: string): Promise<File> {
  const resp = await fetch(dataUrl);
  const blob = await resp.blob();
  const type = blob.type || 'image/png';
  const name = fileName || `image.${type.split('/')[1] || 'png'}`;
  return new File([blob], name, { type });
}

/** App 挂载时调用：仅在被嵌入时启用消息监听与就绪上报。store 传 useAppStore() 返回值。 */
export function useHostBridge(store: HostBridgeStore): void {
  const storeRef = useRef(store);
  storeRef.current = store;

  useEffect(() => {
    if (!isEmbedded()) return;

    postToParent(MSG_READY);

    const handleLoadImages = async (payload: {
      images?: { dataUrl: string; fileName?: string }[];
    }) => {
      const st = storeRef.current;
      const images = Array.isArray(payload?.images) ? payload.images : [];
      if (!images.length) return;
      const files: File[] = [];
      for (let i = 0; i < images.length; i++) {
        const item = images[i];
        if (!item?.dataUrl) continue;
        try {
          files.push(await dataUrlToFile(item.dataUrl, item.fileName || `输入图-${i + 1}.png`));
        } catch (err) {
          console.error('[gridstitch-hostbridge] load image failed:', err);
          st.pushToast(`输入图载入失败：${item.fileName || i + 1}`, 'error');
        }
      }
      if (!files.length) return;
      // 宿主注入 = 节点输入语义：替换全部现有帧（replaceAll）
      const res = await loadImageFiles(files, 0, 0);
      res.warnings.forEach((w) => st.pushToast(w, 'warn'));
      res.errors.forEach((e) => st.pushToast(e, 'error'));
      if (res.frames.length > 0) {
        st.addFrames(res.frames, true);
      }
    };

    let actionFrameIds: string[] = [];
    const handleLoadVideos = async (payload: {
      videos: { blob: Blob; fileName: string }[];
      grid: { columns: number; rows: number };
      exportOnLoad?: boolean;
    }) => {
      const { videos, grid } = payload;
      const files = videos.map(({ blob, fileName }) => new File([blob], fileName, { type: blob.type }));
      const { frames, errors } = await loadVideoFiles(files, 0, 0);
      if (errors.length || frames.length !== videos.length) {
        frames.forEach((frame) => { if (frame.source.videoUrl) URL.revokeObjectURL(frame.source.videoUrl); });
        throw new Error(errors.join('；') || '部分动作视频未载入');
      }
      actionFrameIds = frames.map((frame) => frame.id);
      const gridConfig: GridConfig = {
        ...DEFAULT_GRID_CONFIG,
        columns: grid.columns,
        minRows: grid.rows,
        cellMode: 'uniform',
        uniformSource: 'manual',
        cellSize: { width: 384, height: 384 },
        background: '#00FF00',
        showGridLines: true,
        gridLineColor: '#D3D3D3',
      };
      if (payload.exportOnLoad) {
        try {
          await handleExportVideo(grid, { frames, gridConfig });
        } finally {
          frames.forEach((frame) => { if (frame.source.videoUrl) URL.revokeObjectURL(frame.source.videoUrl); });
        }
        return;
      }
      const st = storeRef.current;
      st.addFrames(frames, true);
      st.updateGridConfig(gridConfig, false);
      postToParent('gridstitch:videos-loaded');
    };

    const handleExportVideo = async (
      payload: { columns: number; rows: number },
      { frames, gridConfig }: Pick<HostBridgeStore, 'frames' | 'gridConfig'> = storeRef.current,
    ) => {
      const { columns, rows } = payload;
      const layout = computeGridLayout(frames, gridConfig);
      const slots: (number | null)[] = Array(columns * rows).fill(null);
      if (
        layout.columns !== columns || layout.rows !== rows || gridConfig.mergedCells.length ||
        layout.totalWidth * rows !== layout.totalHeight * columns ||
        layout.placed.length !== actionFrameIds.length || !actionFrameIds.length
      ) {
        throw new Error(`请保留 ${columns}×${rows} 方格及全部动作视频`);
      }
      for (const { frame, row, col } of layout.placed) {
        const actionIndex = actionFrameIds.indexOf(frame.id);
        if (actionIndex < 0) throw new Error('请保留原动作视频');
        slots[row * columns + col] = actionIndex;
      }

      const result = await exportCompositeVideo(frames, gridConfig, DEFAULT_CUTOUT_CONFIG);
      postToParent('gridstitch:video-exported', {
        video: { blob: result.blob, fileName: result.filename },
        slots,
      });
    };

    const handleExport = async (payload: {
      format?: 'png' | 'jpeg' | 'webp';
      quality?: number;
    }) => {
      const st = storeRef.current;
      const format = payload?.format || 'png';
      try {
        const result = await exportCompositeImage(st.frames, st.gridConfig, st.cutoutConfig, {
          format,
          quality: payload?.quality,
          presetName: st.activePresetName || 'gridstitch',
        });
        const dataUrl = await blobToDataUrl(result.blob);
        postToParent(MSG_EXPORTED, {
          images: [{ dataUrl, fileName: result.imageName }],
        });
      } catch (err) {
        postToParent(MSG_EXPORTED, {
          images: [],
          error: err instanceof Error ? err.message : String(err),
        });
      }
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
      if (msg.type === MSG_LOAD_IMAGES) {
        handleLoadImages(msg.payload).catch((err) =>
          console.error('[gridstitch-hostbridge] load-images failed:', err)
        );
      } else if (msg.type === 'gridstitch:load-videos') {
        handleLoadVideos(msg.payload).catch((err) =>
          postToParent(msg.payload?.exportOnLoad ? 'gridstitch:video-exported' : 'gridstitch:videos-loaded', {
            error: String(err?.message || err),
          })
        );
      } else if (msg.type === 'gridstitch:export-video') {
        handleExportVideo(msg.payload).catch((err) =>
          postToParent('gridstitch:video-exported', { error: String(err?.message || err) })
        );
      } else if (msg.type === MSG_EXPORT) {
        handleExport(msg.payload).catch((err) =>
          postToParent(MSG_EXPORTED, { images: [], error: String(err?.message || err) })
        );
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

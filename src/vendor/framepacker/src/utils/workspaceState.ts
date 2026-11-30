import {
  AssetStage,
  ExportConfig,
  ExtractionStats,
  FrameEditParams,
  FrameItem,
  FrameMarker,
  GlobalLayerConfig,
  VideoSourceMeta,
  WorkspaceAsset,
} from '../types/FrameStudio';
import { captureVideoPosterThumb, createThumbUrlFromSource, loadImageFromUrl } from './mediaEngine';

/**
 * 画布节点编辑状态持久化：FrameStudio 以 iframe 形式嵌在 FrameEditorDialog
 * 中，关闭对话框即卸载、React 内存态全部丢失。本模块负责把工作区序列化为
 * 纯 JSON（blob 以 dataUrl / 宿主 httpUrl 引用表示）并在重开时恢复。
 *
 * 引用规则（与仓库「图片持久化必须走 uploadFile，不能把 dataUrl 塞进节点
 * data」的约定一致）：
 * - 序列化时 blob 原地内联为 dataUrl，由宿主在保存时统一 uploadFile 成
 *   httpUrl 后再写入节点 data；
 * - 从宿主 httpUrl 恢复出来的 blob 会被登记到 blobOrigins，再次序列化时
 *   直接复用 {httpUrl}，避免反复关闭/打开对话框造成宿主文件重复上传。
 */

export interface SerializedBlobRef {
  /** 宿主（画布工作区）上已存在的文件 URL —— 无需再次上传。 */
  httpUrl?: string;
  /** 内联 base64；仅存在于「宿主尚未上传」的中间快照中。 */
  dataUrl?: string;
}

export interface SerializedFrame {
  uid: string;
  upstreamUrl?: string;
  originalIndex: number;
  timestamp: number;
  width: number;
  height: number;
  fileSize: number;
  selected: boolean;
  marker: FrameMarker;
  grayscaleSig: number[];
  editParams?: FrameEditParams;
  editBrushMaskUrl?: string | null;
  original: SerializedBlobRef;
  edited: SerializedBlobRef | null;
}

/** 视频源：blob 丢失时仅保留元信息（url 恢复为空串）。 */
export interface SerializedVideoSource {
  name: string;
  size: number;
  mimeType: string;
  width: number;
  height: number;
  duration: number;
  httpUrl?: string | null;
  dataUrl?: string | null;
}

export interface SerializedAsset {
  id: string;
  upstreamUrl?: string | null;
  name: string;
  kind: 'video' | 'images' | 'zip';
  stage: AssetStage;
  fps: number;
  extractRange?: { start: number; end: number } | null;
  extractStats: ExtractionStats | null;
  globalLayer: GlobalLayerConfig;
  exportConfig: ExportConfig;
  source: SerializedVideoSource | null;
  frames: SerializedFrame[];
}

export interface SerializedWorkspace {
  version: 1;
  activeAssetId: string | null;
  /** 已注入过（避免重复 import）的上游输入 URL 列表。 */
  importedInputs: string[];
  assets: SerializedAsset[];
}

/** 本地选择的小视频源随快照内联（再大就只保元信息，不做 base64 膨胀）。 */
export const VIDEO_SOURCE_INLINE_LIMIT_BYTES = 16 * 1024 * 1024;

/** blob → 恢复时所来自的宿主 httpUrl；命中则序列化复用引用而非重新上传。 */
const blobOrigins = new WeakMap<Blob, string>();
/** 视频源 blob 不挂在 FrameItem 上，按 assetId 单独登记来源 httpUrl。 */
const sourceHttpUrls = new Map<string, string>();
/** 宿主注入的 File → 其原始 httpUrl；视频源建资产时转入 sourceHttpUrls。 */
const fileOrigins = new WeakMap<File, string>();

/** 登记宿主注入 File 的原始 httpUrl（importFromHost 调用）。 */
export function registerFileOrigin(file: File, httpUrl: string): void {
  fileOrigins.set(file, httpUrl);
}

/** 读取宿主注入 File 的原始 httpUrl（handleImportFiles 视频分支调用）。 */
export function getFileOrigin(file: File): string | undefined {
  return fileOrigins.get(file);
}

/** 手动登记视频源的宿主 httpUrl（防止重复上传）。 */
export function registerSourceHttpUrl(assetId: string, httpUrl: string): void {
  sourceHttpUrls.set(assetId, httpUrl);
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('读取文件数据失败'));
    reader.readAsDataURL(blob);
  });
}

async function refToBlob(ref: SerializedBlobRef | null | undefined): Promise<Blob | null> {
  if (!ref) return null;
  try {
    if (ref.httpUrl) {
      const res = await fetch(ref.httpUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.blob();
    }
    if (ref.dataUrl) {
      const res = await fetch(ref.dataUrl);
      return await res.blob();
    }
  } catch {
    return null;
  }
  return null;
}

function cloneEditParams(params: FrameEditParams): FrameEditParams {
  return JSON.parse(JSON.stringify(params)) as FrameEditParams;
}

async function serializeBlob(blob: Blob): Promise<SerializedBlobRef> {
  const origin = blobOrigins.get(blob);
  if (origin) return { httpUrl: origin };
  return { dataUrl: await blobToDataUrl(blob) };
}

/**
 * 序列化当前工作区。缩略图 blob URL 不持久化（恢复时重新生成）；
 * 视频源超过内联上限时降级为纯元信息。
 */
export async function serializeWorkspace(
  assets: WorkspaceAsset[],
  activeAssetId: string | null,
  importedInputs: string[]
): Promise<SerializedWorkspace> {
  const serialized: SerializedAsset[] = [];
  for (const asset of assets) {
    const frames: SerializedFrame[] = [];
    for (const frame of asset.frames) {
      frames.push({
        uid: frame.uid,
        upstreamUrl: frame.upstreamUrl,
        originalIndex: frame.originalIndex,
        timestamp: frame.timestamp,
        width: frame.width,
        height: frame.height,
        fileSize: frame.fileSize,
        selected: frame.selected,
        marker: frame.marker,
        grayscaleSig: Array.from(frame.grayscaleSig ?? []),
        editParams: frame.editParams ? cloneEditParams(frame.editParams) : undefined,
        editBrushMaskUrl: frame.editBrushMaskUrl ?? null,
        original: await serializeBlob(frame.originalBlob),
        edited: frame.editedBlob ? await serializeBlob(frame.editedBlob) : null,
      });
    }

    let source: SerializedVideoSource | null = null;
    if (asset.source) {
      const meta = asset.source;
      let httpUrl: string | null = null;
      let dataUrl: string | null = null;
      const registered = sourceHttpUrls.get(asset.id);
      if (registered) {
        httpUrl = registered;
      } else if (meta.url && meta.size > 0 && meta.size <= VIDEO_SOURCE_INLINE_LIMIT_BYTES) {
        try {
          const res = await fetch(meta.url);
          const blob = await res.blob();
          if (blob.size <= VIDEO_SOURCE_INLINE_LIMIT_BYTES) {
            dataUrl = await blobToDataUrl(blob);
          }
        } catch {
          // 源视频 blob 已失效 → 仅保留元信息
        }
      }
      source = {
        name: meta.name,
        size: meta.size,
        mimeType: meta.mimeType,
        width: meta.width,
        height: meta.height,
        duration: meta.duration,
        httpUrl,
        dataUrl,
      };
    }

    serialized.push({
      id: asset.id,
      upstreamUrl: asset.upstreamUrl,
      name: asset.name,
      kind: asset.kind,
      stage: asset.stage,
      fps: asset.fps,
      extractRange: asset.extractRange ?? null,
      extractStats: asset.extractStats,
      globalLayer: asset.globalLayer,
      exportConfig: asset.exportConfig,
      source,
      frames,
    });
  }
  return {
    version: 1,
    activeAssetId,
    importedInputs: [...importedInputs],
    assets: serialized,
  };
}

async function restoreThumb(imageUrl: string): Promise<string> {
  try {
    const img = await loadImageFromUrl(imageUrl);
    return await createThumbUrlFromSource(img, img.naturalWidth, img.naturalHeight);
  } catch {
    // 缩略图生成失败时退化为直接引用原图（<img> 也能渲染，只是更重）。
    return imageUrl;
  }
}

async function restoreFrame(sf: SerializedFrame): Promise<FrameItem | null> {
  const originalBlob = await refToBlob(sf.original);
  if (!originalBlob) return null; // 原图拉取失败 → 丢弃该帧并告警
  if (sf.original.httpUrl) blobOrigins.set(originalBlob, sf.original.httpUrl);
  const originalUrl = URL.createObjectURL(originalBlob);
  const originalThumbUrl = await restoreThumb(originalUrl);

  let editedBlob: Blob | null = null;
  let editedUrl: string | null = null;
  let editedThumbUrl: string | null = null;
  const editedBlobRaw = await refToBlob(sf.edited);
  if (editedBlobRaw) {
    if (sf.edited?.httpUrl) blobOrigins.set(editedBlobRaw, sf.edited.httpUrl);
    editedBlob = editedBlobRaw;
    editedUrl = URL.createObjectURL(editedBlob);
    editedThumbUrl = await restoreThumb(editedUrl);
  }

  return {
    uid: sf.uid,
    upstreamUrl: sf.upstreamUrl,
    originalIndex: sf.originalIndex,
    timestamp: sf.timestamp,
    width: sf.width,
    height: sf.height,
    originalBlob,
    originalUrl,
    originalThumbUrl,
    editedBlob,
    editedUrl,
    editedThumbUrl,
    selected: sf.selected,
    marker: sf.marker,
    grayscaleSig: Uint8Array.from(sf.grayscaleSig ?? []),
    fileSize: sf.fileSize,
    editParams: sf.editParams ? cloneEditParams(sf.editParams) : undefined,
    editBrushMaskUrl: sf.editBrushMaskUrl ?? null,
  };
}

/**
 * 从快照恢复工作区。uid / assetId 保持不变（React key 稳定）；
 * 缩略图与素材封面在本地重新生成；视频源 httpUrl 会登记进
 * sourceHttpUrls 供下次序列化复用。
 */
export async function restoreWorkspace(
  snapshot: SerializedWorkspace
): Promise<{ assets: WorkspaceAsset[]; importedInputs: string[] }> {
  if (!snapshot || !Array.isArray(snapshot.assets)) {
    throw new Error('编辑状态快照格式不受支持');
  }
  const restored: WorkspaceAsset[] = [];
  for (const sa of snapshot.assets) {
    const frames: FrameItem[] = [];
    for (const sf of sa.frames) {
      const frame = await restoreFrame(sf);
      if (frame) frames.push(frame);
    }

    let source: VideoSourceMeta | null = null;
    let poster: string | null = null;
    if (sa.source) {
      const blob = await refToBlob(
        sa.source.httpUrl ? { httpUrl: sa.source.httpUrl } : sa.source.dataUrl ? { dataUrl: sa.source.dataUrl } : null
      );
      if (blob) {
        const url = URL.createObjectURL(blob);
        source = {
          name: sa.source.name,
          size: blob.size,
          mimeType: sa.source.mimeType || blob.type || 'video/mp4',
          width: sa.source.width,
          height: sa.source.height,
          duration: sa.source.duration,
          url,
        };
        if (sa.source.httpUrl) sourceHttpUrls.set(sa.id, sa.source.httpUrl);
        if (sa.stage === 'extract' && frames.length === 0) {
          poster = await captureVideoPosterThumb(url);
        }
      } else {
        // 源视频未持久化（本地大文件）：仅保留元信息，url 为空。
        source = {
          name: sa.source.name,
          size: sa.source.size,
          mimeType: sa.source.mimeType,
          width: sa.source.width,
          height: sa.source.height,
          duration: sa.source.duration,
          url: '',
        };
      }
    }

    restored.push({
      id: sa.id,
      upstreamUrl: sa.upstreamUrl,
      name: sa.name,
      kind: sa.kind,
      thumbUrl: frames[0]?.editedThumbUrl ?? frames[0]?.originalThumbUrl ?? poster,
      source,
      extractRange: sa.extractRange ?? null,
      stage: sa.stage,
      fps: sa.fps,
      frames,
      extractStats: sa.extractStats ?? null,
      globalLayer: sa.globalLayer,
      exportConfig: sa.exportConfig,
    });
  }
  return {
    assets: restored,
    importedInputs: Array.isArray(snapshot.importedInputs) ? [...snapshot.importedInputs] : [],
  };
}

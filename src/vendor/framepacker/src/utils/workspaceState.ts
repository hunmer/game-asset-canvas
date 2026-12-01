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
import { captureVideoPosterThumb, describeFrameImage } from './mediaEngine';

export interface SerializedBlobRef {
  httpUrl?: string;
  dataPath?: string;
  dataUrl?: string | null;
  /** 仅通过 postMessage 送给宿主，节点保存前替换为文件引用。 */
  blob?: Blob;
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
  editParams?: FrameEditParams;
  editBrushMaskUrl?: string | null;
  brushMask?: SerializedBlobRef | null;
  original: SerializedBlobRef;
  edited: SerializedBlobRef | null;
}

/** 视频源：blob 丢失时仅保留元信息（url 恢复为空串）。 */
export interface SerializedVideoSource extends SerializedBlobRef {
  name: string;
  size: number;
  mimeType: string;
  width: number;
  height: number;
  duration: number;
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

/** 已落盘文件的 URL 可直接复用。 */
const blobOrigins = new WeakMap<Blob, string>();
const sourceHttpUrls = new WeakMap<VideoSourceMeta, string>();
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
export function registerSourceHttpUrl(source: VideoSourceMeta, httpUrl: string): void {
  sourceHttpUrls.set(source, httpUrl);
}

export function getSourceHttpUrl(source: VideoSourceMeta): string | undefined {
  return sourceHttpUrls.get(source);
}

export function registerBlobOrigin(blob: Blob, url: string): void {
  blobOrigins.set(blob, url);
}

async function fetchBlob(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`无法读取帧编辑器文件（HTTP ${response.status}）`);
  return response.blob();
}

function refUrl(ref?: SerializedBlobRef | null): string | undefined {
  if (ref?.dataPath && !ref.httpUrl) throw new Error('帧编辑器文件引用未解析');
  return ref?.httpUrl || ref?.dataUrl || undefined;
}

function cloneEditParams(params: FrameEditParams): FrameEditParams {
  return JSON.parse(JSON.stringify(params)) as FrameEditParams;
}

function serializeBlob(blob: Blob): SerializedBlobRef {
  const origin = blobOrigins.get(blob);
  if (origin) return { httpUrl: origin };
  return { blob };
}

/**
 * 序列化工作区，缩略图和相似度签名在恢复时重新生成。
 */
export async function serializeWorkspace(
  assets: WorkspaceAsset[],
  activeAssetId: string | null,
  importedInputs: string[]
): Promise<SerializedWorkspace> {
  const serialized: SerializedAsset[] = [];
  const masks = new Map<string, SerializedBlobRef>();
  for (const asset of assets) {
    const frames: SerializedFrame[] = [];
    for (const frame of asset.frames) {
      const maskUrl = frame.editBrushMaskUrl;
      if (maskUrl && !masks.has(maskUrl)) {
        masks.set(maskUrl, maskUrl.startsWith('data:') || maskUrl.startsWith('blob:')
          ? { blob: await fetchBlob(maskUrl) }
          : { httpUrl: maskUrl });
      }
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
        editParams: frame.editParams ? cloneEditParams(frame.editParams) : undefined,
        brushMask: maskUrl ? masks.get(maskUrl) : null,
        original: serializeBlob(frame.originalBlob),
        edited: frame.editedBlob ? serializeBlob(frame.editedBlob) : null,
      });
    }

    let source: SerializedVideoSource | null = null;
    if (asset.source) {
      const meta = asset.source;
      const registered = getSourceHttpUrl(meta);
      source = {
        name: meta.name,
        size: meta.size,
        mimeType: meta.mimeType,
        width: meta.width,
        height: meta.height,
        duration: meta.duration,
        ...(registered ? { httpUrl: registered } : meta.url ? { blob: await fetchBlob(meta.url) } : {}),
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

async function restoreFrame(sf: SerializedFrame): Promise<FrameItem> {
  const originalRef = refUrl(sf.original);
  if (!originalRef) throw new Error('帧编辑器快照缺少原始帧');
  const originalBlob = await fetchBlob(originalRef);
  if (sf.original.httpUrl) registerBlobOrigin(originalBlob, sf.original.httpUrl);
  const originalUrl = URL.createObjectURL(originalBlob);
  const original = await describeFrameImage(originalUrl);

  let editedBlob: Blob | null = null;
  let editedUrl: string | null = null;
  let edited: Awaited<ReturnType<typeof describeFrameImage>> | null = null;
  const editedRef = refUrl(sf.edited);
  if (editedRef) {
    editedBlob = await fetchBlob(editedRef);
    if (sf.edited?.httpUrl) registerBlobOrigin(editedBlob, sf.edited.httpUrl);
    editedUrl = URL.createObjectURL(editedBlob);
    edited = await describeFrameImage(editedUrl);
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
    originalThumbUrl: original.thumbUrl,
    editedBlob,
    editedUrl,
    editedThumbUrl: edited?.thumbUrl ?? null,
    selected: sf.selected,
    marker: sf.marker,
    grayscaleSig: (edited ?? original).grayscaleSig,
    fileSize: sf.fileSize,
    editParams: sf.editParams ? cloneEditParams(sf.editParams) : undefined,
    editBrushMaskUrl: refUrl(sf.brushMask) ?? sf.editBrushMaskUrl ?? null,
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
      frames.push(await restoreFrame(sf));
    }

    let source: VideoSourceMeta | null = null;
    let poster: string | null = null;
    if (sa.source) {
      const sourceRef = refUrl(sa.source);
      const url = sourceRef ? URL.createObjectURL(await fetchBlob(sourceRef)) : '';
      source = {
        name: sa.source.name,
        size: sa.source.size,
        mimeType: sa.source.mimeType,
        width: sa.source.width,
        height: sa.source.height,
        duration: sa.source.duration,
        url,
      };
      if (sa.source.httpUrl) registerSourceHttpUrl(source, sa.source.httpUrl);
      if (url && sa.stage === 'extract' && frames.length === 0) {
        poster = await captureVideoPosterThumb(url);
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

export type MediaKind = 'image' | 'video';

export interface MediaAsset {
  id: string;
  kind: MediaKind;
  name: string;
  url: string;
  width: number;
  height: number;
  duration?: number;
  isObjectUrl: boolean;
  /** 文件来源：宿主桥注入（父页持有原始 URL）还是编辑器内新增 */
  origin?: 'bridge' | 'local';
  /** 宿主注入的原始 dataUrl（origin=bridge 时存在；导出视频切片时回传给父页兜底） */
  sourceDataUrl?: string;
}

export type GuideOrientation = 'h' | 'v';

export interface GuideLine {
  id: string;
  orientation: GuideOrientation;
  /** Position in media natural pixels (0 .. height for 'h', 0 .. width for 'v') */
  position: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type CropHandle = 'move' | 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

export type AspectPresetId = 'free' | '1:1' | '4:3' | '16:9' | '3:4' | '9:16';

export interface SliceCell {
  row: number;
  col: number;
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ImageExportFormat = 'png' | 'jpeg' | 'webp';
export type VideoExportMode = 'frame' | 'video';
export type ThemeMode = 'light' | 'dark';

/**
 * 每个文件（tab）独立的编辑状态：网格/参考线/裁切/导出格式互不影响。
 * key 为 MediaAsset.id（宿主注入的文件即宿主侧 URL，用于跨会话恢复编辑态）。
 */
export interface FileEditState {
  rows: number;
  cols: number;
  rowSplits: number[];
  colSplits: number[];
  guides: GuideLine[];
  cropEnabled: boolean;
  aspectPreset: AspectPresetId;
  cropRect: CropRect;
  imageFormat: ImageExportFormat;
  videoExportMode: VideoExportMode;
  /** 裁切内边距：每个导出切片四边各内缩的像素数（去除素材自带的网格线等边缘残留） */
  cellInset: number;
}

/** 宿主桥注入的输入文件 */
export interface BridgeInputFile {
  id?: string;
  dataUrl: string;
  fileName?: string;
  kind?: MediaKind;
}

/**
 * 视频画面裁切请求项（嵌入模式导出时发给父页，父页调 ffmpeg 裁切后逐项回填结果）。
 * origin=local 的 tab 随消息携带源文件内容；bridge 注入的 tab 由父页按 tabId 映射原始 URL。
 */
export interface BridgeVideoCellItem {
  /** 唯一请求 id（结果回填键） */
  id: string;
  /** 来源文件 tab id */
  tabId: string;
  fileName: string;
  /** 裁切矩形（已做偶数钳制，直接拼进 ffmpeg crop 滤镜） */
  cell: { x: number; y: number; width: number; height: number };
  /** 本地（编辑器内新增）tab 的源文件 dataUrl；宿主注入的 tab 不携带 */
  sourceDataUrl?: string;
}

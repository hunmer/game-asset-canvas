export type ProcessMode = 'image' | 'spritesheet';

export type ThemeMode = 'light' | 'dark';

export type ViewMode = 'compare' | 'original' | 'result';

export interface ProcessParams {
  kColors: number;
  forcedPixelSize: number;
  upscale: number;
  removeBg: boolean;
  bgTolerance: number;
  bgGlobal: boolean;
  useManualBg: boolean;
  bgColorHex: string;
  cols: number;
  rows: number;
  offsetX: number;
  offsetY: number;
  showGrid: boolean;
}

export interface ImageItem {
  id: string;
  name: string;
  bytes: Uint8Array;
  originalUrl: string;
  thumbUrl: string;
  originalWidth: number;
  originalHeight: number;
  detectedPixelSize: number | null;
  resultUrl: string | null;
  resultThumbUrl: string | null;
  resultBytes: Uint8Array | null;
  resultWidth: number | null;
  resultHeight: number | null;
  status: 'idle' | 'processing' | 'done' | 'error';
  progress: string | null;
  error: string | null;
  elapsedMs: number | null;
}

export interface SpriteGridInfo {
  cols: number;
  rows: number;
  frame_w: number;
  frame_h: number;
  pixel_size: number;
  sheet_w: number;
  sheet_h: number;
}

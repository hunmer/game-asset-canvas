import init, {
  detect_pixel_size,
  detect_sprite_grid,
  process_image,
} from '../wasm/pixel_snapper.js';
import type { ProcessMode, ProcessParams, SpriteGridInfo } from '../types';

type WorkerRequest =
  | { id: number; type: 'init' }
  | { id: number; type: 'detect_pixel_size'; bytes: Uint8Array }
  | { id: number; type: 'detect_sprite_grid'; bytes: Uint8Array }
  | { id: number; type: 'process'; bytes: Uint8Array; mode: ProcessMode; params: ProcessParams };

const MAX_GRID_COLS = 64;
const MAX_GRID_ROWS = 64;
const MAX_GRID_CELLS = 256;

let initPromise: Promise<void> | null = null;

function ensureInit(): Promise<void> {
  if (!initPromise) {
    initPromise = init().then(() => undefined);
  }
  return initPromise;
}

function hexToPackedRgb(hex: string): number | undefined {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return undefined;
  const num = Number.parseInt(cleaned, 16);
  return Number.isNaN(num) ? undefined : num;
}

async function bytesToBitmap(bytes: Uint8Array): Promise<ImageBitmap> {
  const blob = new Blob([bytes as BlobPart], { type: 'image/png' });
  return createImageBitmap(blob);
}

async function offscreenToPngBytes(canvas: OffscreenCanvas): Promise<Uint8Array> {
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}

async function processInWorker(
  id: number,
  bytes: Uint8Array,
  mode: ProcessMode,
  params: ProcessParams
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const bgColorRgb =
    params.removeBg && params.useManualBg ? hexToPackedRgb(params.bgColorHex) : undefined;
  const forcedPixelSize = params.forcedPixelSize > 0 ? params.forcedPixelSize : undefined;

  if (mode === 'image') {
    const out = process_image(
      bytes,
      params.kColors,
      forcedPixelSize,
      params.upscale,
      params.removeBg || undefined,
      params.removeBg ? params.bgTolerance : undefined,
      bgColorRgb,
      params.removeBg ? params.bgGlobal : undefined
    );
    const resultBytes = new Uint8Array(out);
    const bmp = await bytesToBitmap(resultBytes);
    const width = bmp.width;
    const height = bmp.height;
    bmp.close();
    return { bytes: resultBytes, width, height };
  }

  const sourceBitmap = await bytesToBitmap(bytes);
  const cols = Math.max(1, params.cols);
  const rows = Math.max(1, params.rows);
  if (cols > MAX_GRID_COLS || rows > MAX_GRID_ROWS || cols * rows > MAX_GRID_CELLS) {
    sourceBitmap.close();
    throw new Error(
      `网格超出上限 (${cols}×${rows}，单边 ≤ ${MAX_GRID_COLS} 且总帧数 ≤ ${MAX_GRID_CELLS})`
    );
  }
  const offsetX = Math.min(Math.max(0, params.offsetX), Math.max(0, sourceBitmap.width - 1));
  const offsetY = Math.min(Math.max(0, params.offsetY), Math.max(0, sourceBitmap.height - 1));
  const cellW = Math.floor((sourceBitmap.width - offsetX) / cols);
  const cellH = Math.floor((sourceBitmap.height - offsetY) / rows);

  if (cellW < 2 || cellH < 2) {
    sourceBitmap.close();
    throw new Error('网格尺寸过小');
  }

  const sliceCanvas = new OffscreenCanvas(cellW, cellH);
  const sliceCtx = sliceCanvas.getContext('2d');
  if (!sliceCtx) {
    sourceBitmap.close();
    throw new Error('Canvas 初始化失败');
  }
  sliceCtx.imageSmoothingEnabled = false;

  const total = cols * rows;
  let effectivePixelSize = forcedPixelSize;
  const processedFrames: ImageBitmap[] = [];

  try {
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        idx++;
        self.postMessage({ id, type: 'progress', current: idx, total });

        sliceCtx.clearRect(0, 0, cellW, cellH);
        sliceCtx.drawImage(
          sourceBitmap,
          offsetX + c * cellW,
          offsetY + r * cellH,
          cellW,
          cellH,
          0,
          0,
          cellW,
          cellH
        );
        const frameInput = await offscreenToPngBytes(sliceCanvas);

        if (!effectivePixelSize) {
          try {
            effectivePixelSize = detect_pixel_size(frameInput);
          } catch {
            effectivePixelSize = undefined;
          }
        }

        const snapped = process_image(
          frameInput,
          params.kColors,
          effectivePixelSize,
          params.upscale,
          params.removeBg || undefined,
          params.removeBg ? params.bgTolerance : undefined,
          bgColorRgb,
          params.removeBg ? params.bgGlobal : undefined
        );
        const frameBitmap = await bytesToBitmap(new Uint8Array(snapped));
        processedFrames.push(frameBitmap);
      }
    }

    const outCellW = Math.max(...processedFrames.map((f) => f.width));
    const outCellH = Math.max(...processedFrames.map((f) => f.height));

    const outCanvas = new OffscreenCanvas(outCellW * cols, outCellH * rows);
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) {
      throw new Error('Canvas 初始化失败');
    }
    outCtx.imageSmoothingEnabled = false;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const frame = processedFrames[r * cols + c];
        const dx = c * outCellW + Math.floor((outCellW - frame.width) / 2);
        const dy = r * outCellH + Math.floor((outCellH - frame.height) / 2);
        outCtx.drawImage(frame, dx, dy);
      }
    }

    const sheetBytes = await offscreenToPngBytes(outCanvas);
    return {
      bytes: sheetBytes,
      width: outCanvas.width,
      height: outCanvas.height,
    };
  } finally {
    sourceBitmap.close();
    for (const f of processedFrames) {
      f.close();
    }
  }
}

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  try {
    await ensureInit();

    if (msg.type === 'init') {
      self.postMessage({ id: msg.id, type: 'result', data: true });
      return;
    }

    if (msg.type === 'detect_pixel_size') {
      const px = detect_pixel_size(msg.bytes);
      self.postMessage({ id: msg.id, type: 'result', data: px });
      return;
    }

    if (msg.type === 'detect_sprite_grid') {
      const info = JSON.parse(detect_sprite_grid(msg.bytes)) as SpriteGridInfo;
      if (
        info.cols > MAX_GRID_COLS ||
        info.rows > MAX_GRID_ROWS ||
        info.cols * info.rows > MAX_GRID_CELLS
      ) {
        throw new Error(
          `网格检测超出上限 (${info.cols}×${info.rows}，单边 ≤ ${MAX_GRID_COLS} 且总帧数 ≤ ${MAX_GRID_CELLS})，请手动输入行列`
        );
      }
      self.postMessage({ id: msg.id, type: 'result', data: info });
      return;
    }

    if (msg.type === 'process') {
      const res = await processInWorker(msg.id, msg.bytes, msg.mode, msg.params);
      self.postMessage(
        { id: msg.id, type: 'result', data: res },
        { transfer: [res.bytes.buffer] }
      );
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    self.postMessage({ id: msg.id, type: 'error', error: message });
  }
};

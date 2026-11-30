import type { AspectPresetId, CropHandle, CropRect, GuideLine, SliceCell } from '../types/studio';

export const MIN_CROP_SIZE = 24;
export const MIN_SPLIT_GAP = 0.02;

/**
 * Returns evenly spaced normalized split positions strictly inside (0, 1).
 * For count <= 1, returns [].
 */
export function createEvenSplits(count: number): number[] {
  const safeCount = Math.max(1, Math.min(24, Math.floor(count)));
  if (safeCount <= 1) return [];
  const splits: number[] = [];
  for (let i = 1; i < safeCount; i++) {
    splits.push(i / safeCount);
  }
  return splits;
}

/**
 * Updates a single split index while keeping strictly monotonic order with a small minimum gap.
 */
export function updateSplitAt(splits: number[], index: number, nextValue: number): number[] {
  if (index < 0 || index >= splits.length) return splits;
  const minVal = index === 0 ? MIN_SPLIT_GAP : splits[index - 1] + MIN_SPLIT_GAP;
  const maxVal = index === splits.length - 1 ? 1 - MIN_SPLIT_GAP : splits[index + 1] - MIN_SPLIT_GAP;
  const clamped = Math.max(minVal, Math.min(maxVal, nextValue));
  const next = [...splits];
  next[index] = clamped;
  return next;
}

export function getAspectRatioValue(preset: AspectPresetId): number | null {
  switch (preset) {
    case '1:1':
      return 1;
    case '4:3':
      return 4 / 3;
    case '16:9':
      return 16 / 9;
    case '3:4':
      return 3 / 4;
    case '9:16':
      return 9 / 16;
    default:
      return null;
  }
}

export function clampCropRect(
  rect: CropRect,
  mediaW: number,
  mediaH: number,
  minSize: number = MIN_CROP_SIZE
): CropRect {
  const safeW = Math.max(1, mediaW);
  const safeH = Math.max(1, mediaH);
  const effectiveMinW = Math.min(minSize, safeW);
  const effectiveMinH = Math.min(minSize, safeH);

  let width = Math.max(effectiveMinW, Math.min(safeW, rect.width));
  let height = Math.max(effectiveMinH, Math.min(safeH, rect.height));
  let x = Math.max(0, Math.min(safeW - width, rect.x));
  let y = Math.max(0, Math.min(safeH - height, rect.y));

  width = Math.min(width, safeW - x);
  height = Math.min(height, safeH - y);

  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
  };
}

/**
 * Fits a centered crop rectangle of the requested aspect ratio inside media bounds.
 */
export function fitAspectCropCentered(
  mediaW: number,
  mediaH: number,
  ratio: number | null
): CropRect {
  if (!ratio || ratio <= 0) {
    return { x: 0, y: 0, width: Math.round(mediaW), height: Math.round(mediaH) };
  }
  const mediaRatio = mediaW / mediaH;
  let width: number;
  let height: number;
  if (mediaRatio > ratio) {
    height = mediaH;
    width = height * ratio;
  } else {
    width = mediaW;
    height = width / ratio;
  }
  const x = (mediaW - width) / 2;
  const y = (mediaH - height) / 2;
  return clampCropRect({ x, y, width, height }, mediaW, mediaH);
}

/**
 * Computes the next crop rectangle given an active drag handle, initial rect, and delta in media pixels.
 */
export function resizeCropRect(
  start: CropRect,
  handle: CropHandle,
  dx: number,
  dy: number,
  mediaW: number,
  mediaH: number,
  aspectRatio: number | null
): CropRect {
  if (handle === 'move') {
    const nextX = Math.max(0, Math.min(mediaW - start.width, start.x + dx));
    const nextY = Math.max(0, Math.min(mediaH - start.height, start.y + dy));
    return {
      x: Math.round(nextX),
      y: Math.round(nextY),
      width: Math.round(start.width),
      height: Math.round(start.height),
    };
  }

  const minW = Math.min(MIN_CROP_SIZE, mediaW);
  const minH = Math.min(MIN_CROP_SIZE, mediaH);

  let left = start.x;
  let top = start.y;
  let right = start.x + start.width;
  let bottom = start.y + start.height;

  if (handle.includes('w')) left = Math.max(0, Math.min(right - minW, start.x + dx));
  if (handle.includes('e')) right = Math.min(mediaW, Math.max(left + minW, start.x + start.width + dx));
  if (handle.includes('n')) top = Math.max(0, Math.min(bottom - minH, start.y + dy));
  if (handle.includes('s')) bottom = Math.min(mediaH, Math.max(top + minH, start.y + start.height + dy));

  let width = right - left;
  let height = bottom - top;

  if (aspectRatio && aspectRatio > 0) {
    const horizontalPrimary =
      handle === 'e' ||
      handle === 'w' ||
      (handle.length === 2 && Math.abs(dx) >= Math.abs(dy));

    if (horizontalPrimary) {
      height = width / aspectRatio;
      if (handle.includes('n')) {
        top = bottom - height;
        if (top < 0) {
          top = 0;
          height = bottom;
          width = height * aspectRatio;
          if (handle.includes('w')) left = right - width;
          else right = left + width;
        }
      } else if (handle === 'e' || handle === 'w') {
        const cy = start.y + start.height / 2;
        top = cy - height / 2;
        bottom = cy + height / 2;
        if (top < 0) {
          top = 0;
          bottom = Math.min(mediaH, height);
        }
        if (bottom > mediaH) {
          bottom = mediaH;
          top = Math.max(0, mediaH - height);
        }
        height = bottom - top;
        width = height * aspectRatio;
        if (handle === 'w') left = right - width;
        else right = left + width;
      } else {
        bottom = top + height;
        if (bottom > mediaH) {
          bottom = mediaH;
          height = bottom - top;
          width = height * aspectRatio;
          if (handle.includes('w')) left = right - width;
          else right = left + width;
        }
      }
    } else {
      width = height * aspectRatio;
      if (handle.includes('w')) {
        left = right - width;
        if (left < 0) {
          left = 0;
          width = right;
          height = width / aspectRatio;
          if (handle.includes('n')) top = bottom - height;
          else bottom = top + height;
        }
      } else if (handle === 'n' || handle === 's') {
        const cx = start.x + start.width / 2;
        left = cx - width / 2;
        right = cx + width / 2;
        if (left < 0) {
          left = 0;
          right = Math.min(mediaW, width);
        }
        if (right > mediaW) {
          right = mediaW;
          left = Math.max(0, mediaW - width);
        }
        width = right - left;
        height = width / aspectRatio;
        if (handle === 'n') top = bottom - height;
        else bottom = top + height;
      } else {
        right = left + width;
        if (right > mediaW) {
          right = mediaW;
          width = right - left;
          height = width / aspectRatio;
          if (handle.includes('n')) top = bottom - height;
          else bottom = top + height;
        }
      }
    }
  }

  return clampCropRect(
    {
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
    },
    mediaW,
    mediaH
  );
}

export function computeActiveBounds(
  mediaW: number,
  mediaH: number,
  cropEnabled: boolean,
  cropRect: CropRect
): CropRect {
  if (!cropEnabled) {
    return { x: 0, y: 0, width: Math.round(mediaW), height: Math.round(mediaH) };
  }
  return clampCropRect(cropRect, mediaW, mediaH);
}

/**
 * Deduplicates sorted cut coordinates that are within 1px of each other.
 */
function mergeCutLines(start: number, end: number, rawCuts: number[]): number[] {
  const minBound = start + 1;
  const maxBound = end - 1;
  const filtered = rawCuts
    .filter((v) => Number.isFinite(v) && v >= minBound && v <= maxBound)
    .map((v) => Math.round(v))
    .sort((a, b) => a - b);

  const merged: number[] = [Math.round(start)];
  for (const cut of filtered) {
    if (cut - merged[merged.length - 1] >= 2 && Math.round(end) - cut >= 2) {
      merged.push(cut);
    }
  }
  merged.push(Math.round(end));
  return merged;
}

/**
 * Computes all output slice cells by combining the active bounds (full media or crop rect),
 * draggable grid splits (normalized inside active bounds), and custom PS ruler guides (in media px).
 */
export function computeSliceRects(params: {
  mediaW: number;
  mediaH: number;
  cropEnabled: boolean;
  cropRect: CropRect;
  rowSplits: number[];
  colSplits: number[];
  guides: GuideLine[];
  includeGuides?: boolean;
  /** 裁切内边距：每个切片四边各内缩 N 像素（默认 0 不内缩）。内缩后尺寸 ≤0 的格被丢弃。 */
  cellInset?: number;
}): SliceCell[] {
  const {
    mediaW,
    mediaH,
    cropEnabled,
    cropRect,
    rowSplits,
    colSplits,
    guides,
    includeGuides = true,
    cellInset = 0,
  } = params;

  if (mediaW <= 0 || mediaH <= 0) return [];

  const bounds = computeActiveBounds(mediaW, mediaH, cropEnabled, cropRect);

  const rawY: number[] = rowSplits.map((t) => bounds.y + t * bounds.height);
  const rawX: number[] = colSplits.map((t) => bounds.x + t * bounds.width);

  if (includeGuides) {
    for (const g of guides) {
      if (g.orientation === 'h') {
        rawY.push(g.position);
      } else {
        rawX.push(g.position);
      }
    }
  }

  const yStops = mergeCutLines(bounds.y, bounds.y + bounds.height, rawY);
  const xStops = mergeCutLines(bounds.x, bounds.x + bounds.width, rawX);

  const cells: SliceCell[] = [];
  let index = 1;
  const inset = cellInset > 0 ? cellInset : 0;
  for (let r = 0; r < yStops.length - 1; r++) {
    for (let c = 0; c < xStops.length - 1; c++) {
      let x = xStops[c];
      let y = yStops[r];
      let width = xStops[c + 1] - x;
      let height = yStops[r + 1] - y;
      if (inset > 0) {
        x += inset;
        y += inset;
        width -= inset * 2;
        height -= inset * 2;
      }
      if (width > 0 && height > 0) {
        cells.push({
          row: r + 1,
          col: c + 1,
          index: index++,
          x,
          y,
          width,
          height,
        });
      }
    }
  }

  return cells;
}

export function screenToMediaCoord(
  screenPos: number,
  mediaOffset: number,
  mediaDisplaySize: number,
  mediaNaturalSize: number
): number {
  if (mediaDisplaySize <= 0 || mediaNaturalSize <= 0) return 0;
  return ((screenPos - mediaOffset) / mediaDisplaySize) * mediaNaturalSize;
}

export function mediaToScreenCoord(
  mediaPos: number,
  mediaOffset: number,
  mediaDisplaySize: number,
  mediaNaturalSize: number
): number {
  if (mediaNaturalSize <= 0) return mediaOffset;
  return mediaOffset + (mediaPos / mediaNaturalSize) * mediaDisplaySize;
}

/**
 * Picks clean Photoshop-style ruler intervals (major label tick & minor subdivision tick).
 */
export function calculateRulerStep(displayPixelsPerMediaPixel: number): {
  major: number;
  minor: number;
} {
  const safeScale = Math.max(0.02, displayPixelsPerMediaPixel);
  const targetMajorPx = 80;
  const rawStep = targetMajorPx / safeScale;
  const candidates = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
  let major = candidates[candidates.length - 1];
  for (const c of candidates) {
    if (c >= rawStep) {
      major = c;
      break;
    }
  }
  const minor = major >= 100 ? major / 5 : major / 5;
  return { major, minor };
}

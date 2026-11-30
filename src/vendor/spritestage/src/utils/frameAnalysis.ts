import type { AtlasFrame, GridConfig } from '../types/sprite';
import { getFrameRect, getTotalFrameCount } from './animationEngine';

/**
 * 空白帧检测：扫描精灵图每一帧（网格切分或图集矩形），标记完全透明的帧。
 *
 * 用途：播放动画时跳过空白帧（行尾补空、跨行动画的空档等），
 * 避免角色在舞台上闪烁消失。检测在每次换图/改网格后运行一次，
 * 结果以帧索引 Set 形式传给动画引擎。
 *
 * 实现说明：
 * - 每帧缩放到 ≤64×64 的小画布再读 alpha：全透明帧在任何缩放下仍全透明，
 *   而缩放采样把逐帧开销从 O(w·h) 降到常数级（600 帧大图也只需几十毫秒）。
 * - alpha 阈值 8/255：容忍抗锯齿边缘噪点。
 * - 画布污染（跨域图）等异常时返回空集，按「无空白帧」处理（不阻断播放）。
 */

const SAMPLE_MAX = 64;
const ALPHA_THRESHOLD = 8;

export function detectBlankFrames(
  image: HTMLImageElement | null,
  grid: GridConfig,
  atlasFrames?: AtlasFrame[]
): ReadonlySet<number> {
  if (!image || !image.complete || image.naturalWidth <= 0) {
    return new Set<number>();
  }

  const total = getTotalFrameCount(grid, atlasFrames);
  if (total <= 0) return new Set<number>();

  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return new Set<number>();

    const blank = new Set<number>();
    for (let i = 0; i < total; i++) {
      const rect = getFrameRect(i, image.naturalWidth, image.naturalHeight, grid, atlasFrames);
      const longest = Math.max(rect.sw, rect.sh);
      const ratio = longest > SAMPLE_MAX ? SAMPLE_MAX / longest : 1;
      const w = Math.max(1, Math.round(rect.sw * ratio));
      const h = Math.max(1, Math.round(rect.sh * ratio));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(image, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, w, h);

      const data = ctx.getImageData(0, 0, w, h).data;
      let hasInk = false;
      for (let p = 3; p < data.length; p += 4) {
        if (data[p] > ALPHA_THRESHOLD) {
          hasInk = true;
          break;
        }
      }
      if (!hasInk) blank.add(i);
    }
    return blank;
  } catch {
    return new Set<number>();
  }
}

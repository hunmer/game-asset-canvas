import React, { useEffect, useRef } from 'react';
import type { AtlasFrame, GridConfig } from '../types/sprite';
import { getFrameRect } from '../utils/animationEngine';

interface FrameThumbnailProps {
  index: number;
  imageElement: HTMLImageElement | null;
  grid: GridConfig;
  atlasFrames?: AtlasFrame[];
  pixelated: boolean;
  size?: number;
  flipX?: boolean;
}

export const FrameThumbnail = React.memo(function FrameThumbnail({
  index, imageElement, grid, atlasFrames, pixelated, size = 60, flipX = false,
}: FrameThumbnailProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);

    if (!imageElement || !imageElement.complete || imageElement.naturalWidth === 0) return;
    const { sx, sy, sw, sh } = getFrameRect(
      index, imageElement.naturalWidth, imageElement.naturalHeight, grid, atlasFrames
    );
    if (sw <= 0 || sh <= 0) return;

    const scale = (size - 4) / Math.max(sw, sh);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.imageSmoothingEnabled = !pixelated;
    ctx.drawImage(imageElement, sx, sy, sw, sh, (size - dw) / 2, (size - dh) / 2, dw, dh);
  }, [index, imageElement, grid, atlasFrames, pixelated, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      aria-hidden="true"
      className="block shrink-0 pointer-events-none"
      style={{ width: size, height: size, transform: flipX ? 'scaleX(-1)' : undefined }}
    />
  );
});

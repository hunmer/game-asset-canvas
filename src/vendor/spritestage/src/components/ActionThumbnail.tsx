import React, { useEffect, useMemo, useState } from 'react';
import type { AtlasFrame, GridConfig, SpriteAction } from '../types/sprite';
import { getPlayableFrames, PREVIEW_REPLAY_GAP_MS } from '../utils/animationEngine';
import { FrameThumbnail } from './FrameThumbnail';

interface ActionThumbnailProps {
  action: SpriteAction;
  active: boolean;
  totalFrames: number;
  defaultFps: number;
  blankFrames: ReadonlySet<number>;
  imageElement: HTMLImageElement | null;
  grid: GridConfig;
  atlasFrames?: AtlasFrame[];
  pixelated: boolean;
  size?: number;
}

export const ActionThumbnail = React.memo(function ActionThumbnail({
  action, active, totalFrames, defaultFps, blankFrames, imageElement, grid, atlasFrames, pixelated, size = 48,
}: ActionThumbnailProps) {
  const { startFrame, endFrame, fps, flipX } = action;
  const frames = useMemo(
    () => getPlayableFrames({ startFrame, endFrame }, totalFrames, blankFrames),
    [startFrame, endFrame, totalFrames, blankFrames]
  );
  const frameDuration = 1000 / Math.max(1, fps && fps > 0 ? fps : defaultFps);
  const [position, setPosition] = useState(0);

  useEffect(() => {
    setPosition(0);
    if (!active || !imageElement || frames.length < 2) return;

    let current = 0;
    let timer: number;
    const advance = () => {
      current = (current + 1) % frames.length;
      setPosition(current);
      timer = window.setTimeout(
        advance, current === frames.length - 1 ? PREVIEW_REPLAY_GAP_MS : frameDuration
      );
    };
    timer = window.setTimeout(advance, frameDuration);
    return () => window.clearTimeout(timer);
  }, [active, frames, frameDuration, imageElement, grid, atlasFrames, flipX]);

  return (
    <span className="shrink-0 overflow-hidden rounded border border-slate-200 bg-white/70 dark:border-slate-700 dark:bg-slate-950/70">
      <FrameThumbnail
        index={frames[active ? position : 0] ?? frames[0]}
        imageElement={imageElement}
        grid={grid}
        atlasFrames={atlasFrames}
        pixelated={pixelated}
        flipX={flipX}
        size={size}
      />
    </span>
  );
});

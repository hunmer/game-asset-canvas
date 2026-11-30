import React, { useEffect, useRef } from 'react';
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import type {
  AtlasFrame,
  GridConfig,
  SpriteAction,
  SpriteSheetSource,
} from '../types/sprite';
import {
  getFrameRect,
  getNormalizedRange,
  getTotalFrameCount,
} from '../utils/animationEngine';

interface SequenceStripProps {
  sheet: SpriteSheetSource;
  imageElement: HTMLImageElement | null;
  grid: GridConfig;
  pixelated: boolean;
  isPlaying: boolean;
  currentFrame: number;
  manualPreviewFrame: number | null;
  selectedAction: SpriteAction | null;
  onTogglePlay: () => void;
  onStepFrame: (delta: number) => void;
  onSelectFrame: (index: number) => void;
  onRangeDrag: (start: number, end: number) => void;
  onGridChange: (grid: GridConfig) => void;
  onSwitchToGridMode: () => void;
}

export const SequenceStrip: React.FC<SequenceStripProps> = ({
  sheet,
  imageElement,
  grid,
  pixelated,
  isPlaying,
  currentFrame,
  manualPreviewFrame,
  selectedAction,
  onTogglePlay,
  onStepFrame,
  onSelectFrame,
  onRangeDrag,
  onGridChange,
  onSwitchToGridMode,
}) => {
  const totalFrames = getTotalFrameCount(grid, sheet.atlasFrames);
  const activeFrame = manualPreviewFrame ?? currentFrame;
  const stripRef = useRef<HTMLDivElement>(null);
  const dragAnchorRef = useRef<number | null>(null);
  const hasDraggedRef = useRef(false);

  const selectedRange = selectedAction
    ? getNormalizedRange(selectedAction, totalFrames)
    : null;

  // Keep playing frame visible in horizontal sequence strip
  useEffect(() => {
    if (!isPlaying || manualPreviewFrame !== null || dragAnchorRef.current !== null) return;
    const container = stripRef.current;
    if (!container) return;
    const tile = container.querySelector<HTMLElement>(`[data-frame-index="${activeFrame}"]`);
    if (!tile) return;

    const tileLeft = tile.offsetLeft;
    const tileRight = tileLeft + tile.offsetWidth;
    const viewLeft = container.scrollLeft;
    const viewRight = viewLeft + container.clientWidth;

    if (tileLeft < viewLeft + 12) {
      container.scrollLeft = Math.max(0, tileLeft - 12);
    } else if (tileRight > viewRight - 12) {
      container.scrollLeft = tileRight - container.clientWidth + 12;
    }
  }, [activeFrame, isPlaying, manualPreviewFrame]);

  useEffect(() => {
    const endDrag = () => {
      dragAnchorRef.current = null;
      hasDraggedRef.current = false;
    };
    window.addEventListener('pointerup', endDrag);
    return () => window.removeEventListener('pointerup', endDrag);
  }, []);

  const handleFramePointerDown = (idx: number, e: React.PointerEvent) => {
    if (e.shiftKey && selectedAction && selectedRange) {
      onRangeDrag(Math.min(selectedRange.start, idx), Math.max(selectedRange.start, idx));
      return;
    }
    dragAnchorRef.current = idx;
    hasDraggedRef.current = false;
  };

  const handleFramePointerEnter = (idx: number) => {
    if (dragAnchorRef.current === null || !selectedAction) return;
    if (idx !== dragAnchorRef.current) {
      hasDraggedRef.current = true;
      onRangeDrag(
        Math.min(dragAnchorRef.current, idx),
        Math.max(dragAnchorRef.current, idx)
      );
    }
  };

  const handleFrameClick = (idx: number) => {
    if (hasDraggedRef.current) return;
    onSelectFrame(idx);
  };

  const isAtlasMode = Boolean(sheet.atlasFrames && sheet.atlasFrames.length > 0);

  return (
    <section
      aria-label="序列帧时间轴"
      className="h-42 shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col select-none"
    >
      {/* Compact toolbar */}
      <div className="h-9 shrink-0 px-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying && manualPreviewFrame === null ? '暂停播放' : '开始播放'}
            className="w-7 h-7 rounded-md flex items-center justify-center bg-blue-600 hover:bg-blue-700 text-white transition-colors shrink-0 cursor-pointer"
          >
            {isPlaying && manualPreviewFrame === null ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5 ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            aria-label="上一帧"
            className="w-7 h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onStepFrame(1)}
            aria-label="下一帧"
            className="w-7 h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <div className="ml-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-100">
              {String(activeFrame).padStart(2, '0')} / {String(totalFrames - 1).padStart(2, '0')}
            </span>
            {selectedAction && selectedRange && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-blue-600 dark:text-blue-400 font-medium truncate max-w-44">
                  {selectedAction.name} [{selectedRange.start}–{selectedRange.end}]
                </span>
              </>
            )}
          </div>
        </div>

        {/* Grid slicer controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isAtlasMode ? (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono tabular-nums">图集 {totalFrames} 帧</span>
              <button
                type="button"
                onClick={onSwitchToGridMode}
                className="h-6 px-2 rounded text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors cursor-pointer whitespace-nowrap"
              >
                切回网格
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span>列</span>
                <input
                  type="number"
                  min={1}
                  max={64}
                  value={grid.cols}
                  onChange={(e) => {
                    const val = Math.max(1, Math.min(64, Number(e.target.value) || 1));
                    onGridChange({ ...grid, cols: val });
                  }}
                  aria-label="网格列数"
                  className="w-12 h-6 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tabular-nums text-xs text-center focus:outline-none focus:border-blue-500"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span>行</span>
                <input
                  type="number"
                  min={1}
                  max={64}
                  value={grid.rows}
                  onChange={(e) => {
                    const val = Math.max(1, Math.min(64, Number(e.target.value) || 1));
                    onGridChange({ ...grid, rows: val });
                  }}
                  aria-label="网格行数"
                  className="w-12 h-6 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tabular-nums text-xs text-center focus:outline-none focus:border-blue-500"
                />
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Horizontal frame sequence */}
      <div
        ref={stripRef}
        data-testid="sequence-strip"
        className="flex-1 overflow-x-auto thin-scrollbar flex items-center gap-1.5 px-3 py-2"
      >
        {Array.from({ length: totalFrames }, (_, idx) => {
          const isCurrent = idx === activeFrame;
          const inSelectedRange =
            selectedRange !== null &&
            idx >= selectedRange.start &&
            idx <= selectedRange.end;

          return (
            <button
              key={idx}
              type="button"
              data-frame-index={idx}
              aria-label={`帧 ${idx}`}
              onPointerDown={(e) => handleFramePointerDown(idx, e)}
              onPointerEnter={() => handleFramePointerEnter(idx)}
              onClick={() => handleFrameClick(idx)}
              className={`relative w-[76px] h-[94px] shrink-0 rounded-lg border flex flex-col items-center justify-between p-1.5 transition-colors cursor-pointer ${
                isCurrent
                  ? 'border-blue-600 dark:border-blue-400 ring-2 ring-blue-600/30 dark:ring-blue-400/35 bg-blue-50/90 dark:bg-blue-950/60'
                  : inSelectedRange
                    ? 'border-blue-300 dark:border-blue-700 bg-blue-50/55 dark:bg-blue-950/30 hover:border-blue-400'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              {/* Selected range top indicator bar */}
              {inSelectedRange && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1.5 right-1.5 h-[2px] rounded-full bg-blue-600 dark:bg-blue-400"
                />
              )}

              <FrameThumbnail
                index={idx}
                imageElement={imageElement}
                grid={grid}
                atlasFrames={sheet.atlasFrames}
                pixelated={pixelated}
              />

              <span
                className={`text-[10px] font-mono tabular-nums leading-none ${
                  isCurrent
                    ? 'text-blue-700 dark:text-blue-300 font-semibold'
                    : inSelectedRange
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {idx}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};

interface FrameThumbnailProps {
  index: number;
  imageElement: HTMLImageElement | null;
  grid: GridConfig;
  atlasFrames?: AtlasFrame[];
  pixelated: boolean;
}

const FrameThumbnail: React.FC<FrameThumbnailProps> = React.memo(
  ({ index, imageElement, grid, atlasFrames, pixelated }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const size = 60;
      ctx.clearRect(0, 0, size, size);

      if (!imageElement || !imageElement.complete || imageElement.naturalWidth === 0) {
        return;
      }

      const rect = getFrameRect(
        index,
        imageElement.naturalWidth,
        imageElement.naturalHeight,
        grid,
        atlasFrames
      );

      if (rect.sw <= 0 || rect.sh <= 0) return;

      const scale = Math.min((size - 4) / rect.sw, (size - 4) / rect.sh);
      const dw = rect.sw * scale;
      const dh = rect.sh * scale;
      const dx = (size - dw) / 2;
      const dy = (size - dh) / 2;

      ctx.imageSmoothingEnabled = !pixelated;
      ctx.drawImage(imageElement, rect.sx, rect.sy, rect.sw, rect.sh, dx, dy, dw, dh);
    }, [index, imageElement, grid.cols, grid.rows, atlasFrames, pixelated]);

    return (
      <canvas
        ref={canvasRef}
        width={60}
        height={60}
        className="w-[60px] h-[60px] pointer-events-none"
      />
    );
  }
);

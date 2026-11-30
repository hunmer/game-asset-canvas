import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import type { GridConfig, SpriteAction, SpriteSheetSource } from '../types/sprite';
import { computePickedRange, getNormalizedRange } from '../utils/animationEngine';

interface SpriteGridEditorProps {
  sheet: SpriteSheetSource;
  grid: GridConfig;
  action: SpriteAction;
  pixelated: boolean;
  onGridChange: (grid: GridConfig) => void;
  onRangeChange: (startFrame: number, endFrame: number) => void;
  onFinish: () => void;
}

export const SpriteGridEditor: React.FC<SpriteGridEditorProps> = ({
  sheet,
  grid,
  action,
  pixelated,
  onGridChange,
  onRangeChange,
  onFinish,
}) => {
  const [pickStep, setPickStep] = useState<'start' | 'end'>('start');
  const stageAreaRef = useRef<HTMLDivElement>(null);
  const [boxSize, setBoxSize] = useState<{ w: number; h: number }>({ w: 512, h: 384 });

  // Reset pick step when switching edited action
  useEffect(() => {
    setPickStep('start');
  }, [action.id]);

  // Fit sprite sheet neatly inside available viewport while preserving exact aspect ratio
  useEffect(() => {
    const el = stageAreaRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const availW = Math.max(160, rect.width - 40);
      const availH = Math.max(160, rect.height - 40);
      const imgW = sheet.width > 0 ? sheet.width : 512;
      const imgH = sheet.height > 0 ? sheet.height : 384;

      const scale = Math.min(availW / imgW, availH / imgH);
      setBoxSize({
        w: Math.max(120, Math.floor(imgW * scale)),
        h: Math.max(120, Math.floor(imgH * scale)),
      });
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sheet.width, sheet.height]);

  const cols = Math.max(1, Math.min(64, Math.floor(grid.cols)));
  const rows = Math.max(1, Math.min(64, Math.floor(grid.rows)));
  const totalFrames = cols * rows;
  const range = getNormalizedRange(action, totalFrames);

  const handleCellClick = (index: number) => {
    const result = computePickedRange(index, pickStep, range.start, totalFrames);
    onRangeChange(result.startFrame, result.endFrame);
    setPickStep(result.nextStep);
  };

  return (
    <div
      data-testid="sprite-grid-editor"
      className="flex-1 flex flex-col min-h-0 overflow-hidden bg-slate-100/80 dark:bg-slate-950 select-none"
    >
      {/* Editor Toolbar */}
      <div className="h-11 shrink-0 px-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate max-w-36">
            {action.name}
          </span>
          <span className="text-xs font-mono tabular-nums text-blue-600 dark:text-blue-400 whitespace-nowrap">
            {range.start}–{range.end}
          </span>

          {/* Pick step toggle */}
          <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setPickStep('start')}
              aria-pressed={pickStep === 'start'}
              className={`h-6 px-2 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                pickStep === 'start'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              设起点
            </button>
            <button
              type="button"
              onClick={() => setPickStep('end')}
              aria-pressed={pickStep === 'end'}
              className={`h-6 px-2 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                pickStep === 'end'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              设终点
            </button>
          </div>
        </div>

        {/* Grid Cols / Rows & Finish */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>列</span>
              <input
                type="number"
                min={1}
                max={64}
                value={cols}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(64, Number(e.target.value) || 1));
                  onGridChange({ cols: val, rows });
                }}
                aria-label="精灵图列数"
                className="w-12 h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tabular-nums text-xs text-center focus:outline-none focus:border-blue-500"
              />
            </label>

            <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>行</span>
              <input
                type="number"
                min={1}
                max={64}
                value={rows}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(64, Number(e.target.value) || 1));
                  onGridChange({ cols, rows: val });
                }}
                aria-label="精灵图行数"
                className="w-12 h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tabular-nums text-xs text-center focus:outline-none focus:border-blue-500"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={onFinish}
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-md text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>完成</span>
          </button>
        </div>
      </div>

      {/* Interactive Sprite Sheet Grid Viewport */}
      <div
        ref={stageAreaRef}
        className="flex-1 min-h-0 overflow-hidden flex items-center justify-center p-5"
      >
        <div
          style={{
            width: `${boxSize.w}px`,
            height: `${boxSize.h}px`,
            backgroundImage:
              'linear-gradient(45deg, rgba(148,163,184,0.14) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.14) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.14) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.14) 75%)',
            backgroundSize: '16px 16px',
            backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
          }}
          className="relative rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm overflow-hidden"
        >
          <img
            src={sheet.src}
            alt={sheet.name}
            draggable={false}
            className={`w-full h-full block pointer-events-none select-none ${
              pixelated ? 'pixelated' : ''
            }`}
          />

          {/* Clickable Grid Cells Overlay */}
          <div
            style={{
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
            }}
            className="absolute inset-0 grid"
          >
            {Array.from({ length: totalFrames }, (_, idx) => {
              const isStart = idx === range.start;
              const isEnd = idx === range.end;
              const inRange = idx >= range.start && idx <= range.end;

              return (
                <button
                  key={idx}
                  type="button"
                  data-grid-cell={idx}
                  aria-label={`选择帧 ${idx}`}
                  onClick={() => handleCellClick(idx)}
                  className={`relative border border-blue-500/30 dark:border-blue-400/25 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                    isStart || isEnd
                      ? 'bg-blue-600/30 ring-2 ring-inset ring-blue-600 dark:ring-blue-400'
                      : inRange
                        ? 'bg-blue-500/20 hover:bg-blue-500/30'
                        : 'hover:bg-blue-500/15'
                  }`}
                >
                  {(isStart || isEnd) && (
                    <span className="absolute top-0 left-0 px-1 py-0.5 text-[10px] leading-none font-semibold bg-blue-600 text-white rounded-br">
                      {isStart && isEnd ? '起·止' : isStart ? '起' : '止'}
                    </span>
                  )}

                  <span
                    className={`absolute bottom-0.5 right-1 text-[10px] font-mono tabular-nums leading-none px-1 rounded ${
                      inRange
                        ? 'bg-blue-600/90 text-white font-semibold'
                        : 'bg-white/75 dark:bg-slate-900/75 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {idx}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

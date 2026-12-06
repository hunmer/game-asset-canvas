import React, { useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import type { GridConfig, SpriteAction, SpriteSheetSource } from '../types/sprite';
import { computePickedRange, getNormalizedRange } from '../utils/animationEngine';
import { SpriteSheetGridViewport } from './SpriteSheetGridViewport';
import { getActionRangeColor, getOtherActionRanges } from '../utils/actionRangeColor';

interface SpriteGridEditorProps {
  sheet: SpriteSheetSource;
  grid: GridConfig;
  action: SpriteAction;
  actions: SpriteAction[];
  showOtherActionRanges: boolean;
  onToggleOtherActionRanges: () => void;
  pixelated: boolean;
  onGridChange: (grid: GridConfig) => void;
  onRangeChange: (startFrame: number, endFrame: number) => void;
  onFinish: () => void;
}

export const SpriteGridEditor: React.FC<SpriteGridEditorProps> = ({
  sheet,
  grid,
  action,
  actions,
  showOtherActionRanges,
  onToggleOtherActionRanges,
  pixelated,
  onGridChange,
  onRangeChange,
  onFinish,
}) => {
  const [pickStep, setPickStep] = useState<'start' | 'end'>('start');

  // Reset pick step when switching edited action
  useEffect(() => {
    setPickStep('start');
  }, [action.id]);

  const cols = Math.max(1, Math.min(64, Math.floor(grid.cols)));
  const rows = Math.max(1, Math.min(64, Math.floor(grid.rows)));
  const totalFrames = cols * rows;
  const range = getNormalizedRange(action, totalFrames);
  const otherRanges = useMemo(
    () => showOtherActionRanges ? getOtherActionRanges(actions, action.id, totalFrames) : [],
    [showOtherActionRanges, actions, action.id, totalFrames]
  );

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
            onClick={onToggleOtherActionRanges}
            aria-pressed={showOtherActionRanges}
            className={`h-7 px-2 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
              showOtherActionRanges
                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            其他动作范围
          </button>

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

      <SpriteSheetGridViewport
        src={sheet.src}
        alt={sheet.name}
        imageWidth={sheet.width}
        imageHeight={sheet.height}
        className="flex-1 min-h-0 p-5"
        imageClassName={pixelated ? 'pixelated' : ''}
      >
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
            const occupants = otherRanges[idx];
            const occupantNames = occupants?.map(({ name }) => name).join('、');

            return (
              <button
                key={idx}
                type="button"
                data-grid-cell={idx}
                aria-label={occupantNames ? `选择帧 ${idx}，已用于 ${occupantNames}` : `选择帧 ${idx}`}
                title={occupantNames ? `已用于：${occupantNames}` : undefined}
                onClick={() => handleCellClick(idx)}
                className={`relative border border-blue-500/30 dark:border-blue-400/25 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                  isStart || isEnd
                    ? 'bg-blue-600/30 ring-2 ring-inset ring-blue-600 dark:ring-blue-400'
                    : inRange
                      ? 'bg-blue-500/20 hover:bg-blue-500/30'
                      : 'hover:bg-blue-500/15'
                }`}
              >
                {occupants && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 bottom-0 flex ${inRange ? 'h-[18%]' : 'h-full'}`}
                  >
                    {occupants.map(({ index }) => (
                      <span
                        key={index}
                        className="flex-1"
                        style={{ backgroundColor: getActionRangeColor(index, inRange ? 0.85 : 0.3) }}
                      />
                    ))}
                  </span>
                )}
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
      </SpriteSheetGridViewport>
    </div>
  );
};

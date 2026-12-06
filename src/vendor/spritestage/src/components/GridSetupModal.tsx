import React, { useEffect, useRef, useState } from 'react';
import { Check, LayoutGrid, X } from 'lucide-react';
import type { GridConfig } from '../types/sprite';
import { SpriteSheetGridViewport } from './SpriteSheetGridViewport';

const MIN_SIDE = 1;
const MAX_SIDE = 64;

interface GridSetupModalProps {
  open: boolean;
  /** 当前精灵表文件名（提示文案用） */
  sheetName: string;
  /** 精灵表 dataUrl（预览用） */
  sheetSrc: string;
  sheetWidth: number;
  sheetHeight: number;
  /** 手动打开时传入当前网格：默认值显示当前行列而非按宽高猜测 */
  initialGrid?: GridConfig;
  onApply: (grid: GridConfig) => void;
  onSkip: () => void;
}

/** 宽高比猜测常见网格：横条 → 1×N；竖长表（≈6 列）→ 6×N；近方形 → 4×4 */
export function guessGridFromSize(width: number, height: number): GridConfig {
  if (width <= 0 || height <= 0) return { cols: 4, rows: 4 };
  const ratio = width / height;
  const clamp = (n: number) => Math.min(MAX_SIDE, Math.max(MIN_SIDE, Math.round(n)));
  if (ratio >= 1.5) {
    return { cols: clamp(ratio), rows: 1 };
  }
  if (ratio <= 2 / 3) {
    return { cols: 6, rows: clamp(6 / ratio) };
  }
  return { cols: 4, rows: 4 };
}

function clampSide(value: string, fallback: number): number {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(MAX_SIDE, Math.max(MIN_SIDE, n));
}

/**
 * 首次载入图片但未设置网格时的行列选择弹窗。
 * 图片预览上实时叠加网格线，帮助用户确认切分方式。
 */
export const GridSetupModal: React.FC<GridSetupModalProps> = ({
  open,
  sheetName,
  sheetSrc,
  sheetWidth,
  sheetHeight,
  initialGrid,
  onApply,
  onSkip,
}) => {
  const [cols, setCols] = useState(4);
  const [rows, setRows] = useState(4);
  const touchedRef = useRef(false);

  // Escape = 跳过（保持当前网格），与 ImportModal 交互一致
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onSkip]);

  // 重开时允许默认值重新跟随（图片宽高在 onload 后才回填）
  useEffect(() => {
    if (open) touchedRef.current = false;
  }, [open]);

  // 用户手动调整前，默认值跟随刷新：手动打开时显示当前网格，首开时按宽高智能猜测
  useEffect(() => {
    if (!open || touchedRef.current) return;
    if (initialGrid) {
      setCols(initialGrid.cols);
      setRows(initialGrid.rows);
      return;
    }
    const guessed = guessGridFromSize(sheetWidth, sheetHeight);
    setCols(guessed.cols);
    setRows(guessed.rows);
  }, [open, sheetWidth, sheetHeight, initialGrid]);

  if (!open) return null;

  const applyManual = (next: GridConfig) => {
    touchedRef.current = true;
    setCols(next.cols);
    setRows(next.rows);
  };

  const quickPresets: { label: string; grid: GridConfig }[] = [
    { label: '横条 1×8', grid: { cols: 8, rows: 1 } },
    { label: '四方 4×4', grid: { cols: 4, rows: 4 } },
    { label: '竖表 6×13', grid: { cols: 6, rows: 13 } },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
      onClick={onSkip}
      role="dialog"
      aria-modal="true"
      aria-label="设置精灵表网格"
    >
      <div
        className="flex h-[80vh] w-[80vw] max-w-none flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <LayoutGrid className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            设置精灵表网格
          </h2>
          <button
            type="button"
            onClick={onSkip}
            aria-label="跳过网格设置"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_100px] gap-4 p-4">
          <section className="flex min-h-0 flex-col gap-3">
            <p className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
              {initialGrid
                ? `调整「${sheetName}」的切分行列，应用后舞台将按新网格切帧。`
                : `「${sheetName}」尚未设置网格。请选择按几列 × 几行切分，舞台将按此网格切帧。`}
            </p>

            {/* 图片预览 + 实时网格叠加 */}
            <SpriteSheetGridViewport
              src={sheetSrc}
              alt="精灵表预览"
              imageWidth={sheetWidth}
              imageHeight={sheetHeight}
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-950/60"
              imageClassName="[image-rendering:pixelated]"
            >
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(59,130,246,0.65) 1px, transparent 1px), linear-gradient(to bottom, rgba(59,130,246,0.65) 1px, transparent 1px)',
                  backgroundSize: `${100 / cols}% ${100 / rows}%`,
                }}
              />
            </SpriteSheetGridViewport>
          </section>

          <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">列数</span>
              <input
                type="number"
                min={MIN_SIDE}
                max={MAX_SIDE}
                value={cols}
                onChange={(e) => {
                  touchedRef.current = true;
                  setCols(clampSide(e.target.value, cols));
                }}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">行数</span>
              <input
                type="number"
                min={MIN_SIDE}
                max={MAX_SIDE}
                value={rows}
                onChange={(e) => {
                  touchedRef.current = true;
                  setRows(clampSide(e.target.value, rows));
                }}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </label>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">常用规格</span>
              {quickPresets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyManual(p.grid)}
                  className={`min-h-7 cursor-pointer rounded-md border px-1 text-[10px] font-medium transition-colors ${
                    cols === p.grid.cols && rows === p.grid.rows
                      ? 'border-blue-500 bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400'
                      : 'border-slate-200 text-slate-700 hover:border-blue-500 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {cols} × {rows} = {cols * rows} 帧
            </div>
          </aside>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onSkip}
            className="h-8 cursor-pointer rounded-md px-3 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            跳过，保持当前网格
          </button>
          <button
            type="button"
            onClick={() => onApply({ cols, rows })}
            className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Check className="h-3.5 w-3.5" />
            应用网格
          </button>
        </div>
      </div>
    </div>
  );
};

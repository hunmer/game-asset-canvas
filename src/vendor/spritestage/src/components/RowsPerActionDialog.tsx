import React, { useEffect, useState } from 'react';
import { Layers, X } from 'lucide-react';
import type { GridConfig } from '../types/sprite';

export interface RowChunkPlan {
  /** 起始行（0 基） */
  startRow: number;
  /** 结束行（0 基，含） */
  endRow: number;
  startFrame: number;
  endFrame: number;
}

/**
 * 按网格行划分动作：每 rowsPerAction 行合并为一个动作，
 * 帧区间 = 行范围 × 每行列数（帧序号按 row * cols + col 递增）。
 */
export function planRowChunkActions(
  grid: GridConfig,
  rowsPerAction: number,
  totalFrames?: number
): RowChunkPlan[] {
  const rows = Math.max(1, Math.floor(grid.rows));
  const cols = Math.max(1, Math.floor(grid.cols));
  const per = Math.min(Math.max(1, Math.floor(rowsPerAction)), rows);
  const maxFrame = Math.max(0, (totalFrames ?? rows * cols) - 1);
  const plans: RowChunkPlan[] = [];
  for (let startRow = 0; startRow < rows; startRow += per) {
    const endRow = Math.min(startRow + per, rows) - 1;
    const startFrame = startRow * cols;
    const endFrame = Math.min((endRow + 1) * cols - 1, maxFrame);
    if (startFrame > endFrame) continue;
    plans.push({ startRow, endRow, startFrame, endFrame });
  }
  return plans;
}

function clampRowsPerAction(value: string, fallback: number, max: number): number {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(Math.max(1, max), Math.max(1, n));
}

interface RowsPerActionDialogProps {
  open: boolean;
  /** 当前网格行数；图集帧模式下传 null（不可用） */
  gridRows: number | null;
  gridCols: number;
  totalFrames: number;
  onConfirm: (rowsPerAction: number) => void;
  onClose: () => void;
}

/**
 * 「根据行数添加动作」对话框：选择每几行合并为一个动作（默认 1 行），
 * 实时预览将生成的动作列表（行范围与帧区间）。
 */
export const RowsPerActionDialog: React.FC<RowsPerActionDialogProps> = ({
  open,
  gridRows,
  gridCols,
  totalFrames,
  onConfirm,
  onClose,
}) => {
  const [rowsPerAction, setRowsPerAction] = useState(1);

  // Escape = 取消，与 GridSetupModal 交互一致
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  // 每次打开重置为默认 1 行
  useEffect(() => {
    if (open) setRowsPerAction(1);
  }, [open]);

  if (!open) return null;

  const maxPer = Math.max(1, gridRows ?? 1);
  const plans =
    gridRows != null
      ? planRowChunkActions({ cols: gridCols, rows: gridRows }, rowsPerAction, totalFrames)
      : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="根据行数添加动作"
    >
      <div
        className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            根据行数添加动作
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭对话框"
            className="w-7 h-7 rounded-md flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {gridRows == null ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              当前为图集帧模式（非网格切分），暂不支持按行添加动作。
            </p>
          ) : (
            <>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                精灵表共 {gridRows} 行 × {gridCols} 列。每几行合并为一个动作？
              </p>

              {/* 行数输入 + 快捷 */}
              <div className="flex items-center gap-2">
                <label className="flex flex-col gap-1.5 flex-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    几行分为一个动作
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={maxPer}
                    value={rowsPerAction}
                    autoFocus
                    onChange={(e) =>
                      setRowsPerAction(clampRowsPerAction(e.target.value, rowsPerAction, maxPer))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onConfirm(rowsPerAction);
                    }}
                    className="h-9 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </label>
                <div className="flex items-end gap-1.5 pb-0.5">
                  {[1, 2, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRowsPerAction(Math.min(n, maxPer))}
                      className={`h-9 px-2.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                        rowsPerAction === n
                          ? 'border-blue-500 text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-500'
                      }`}
                    >
                      {n} 行
                    </button>
                  ))}
                </div>
              </div>

              {/* 生成预览 */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-2">
                <div className="px-1 pb-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  将生成 {plans.length} 个动作：
                </div>
                <div className="max-h-44 overflow-y-auto thin-scrollbar space-y-0.5 px-1">
                  {plans.map((p, i) => (
                    <div
                      key={p.startRow}
                      className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300"
                    >
                      <span className="font-sans font-medium text-slate-700 dark:text-slate-200">
                        动作 {i + 1}
                      </span>
                      <span>
                        行 {p.startRow + 1}
                        {p.endRow > p.startRow ? `–${p.endRow + 1}` : ''} · 帧 {p.startFrame}–
                        {p.endFrame}
                      </span>
                    </div>
                  ))}
                  {plans.length === 0 && (
                    <div className="px-1 py-2 text-[11px] text-slate-400 dark:text-slate-500">
                      无可生成的动作
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            取消
          </button>
          {gridRows != null && (
            <button
              type="button"
              onClick={() => onConfirm(rowsPerAction)}
              disabled={plans.length === 0}
              className="h-8 px-3 rounded-md text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              添加 {plans.length} 个动作
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

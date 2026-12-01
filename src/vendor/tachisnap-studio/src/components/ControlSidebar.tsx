import { Download, FolderArchive, Layers, Play, Sparkles, Wand2 } from 'lucide-react';
import type { ImageItem, ProcessMode, ProcessParams } from '../types';

interface ControlSidebarProps {
  mode: ProcessMode;
  params: ProcessParams;
  activeItem: ImageItem | null;
  itemCount: number;
  doneCount: number;
  wasmReady: boolean;
  isBatchProcessing: boolean;
  onChange: (patch: Partial<ProcessParams>) => void;
  onDetectPixelSize: () => void;
  onDetectGrid: () => void;
  onProcessCurrent: () => void;
  onProcessAll: () => void;
  onExportCurrent: () => void;
  onExportAll: () => void;
}

export function ControlSidebar({
  mode,
  params,
  activeItem,
  itemCount,
  doneCount,
  wasmReady,
  isBatchProcessing,
  onChange,
  onDetectPixelSize,
  onDetectGrid,
  onProcessCurrent,
  onProcessAll,
  onExportCurrent,
  onExportAll,
}: ControlSidebarProps) {
  const busy = isBatchProcessing || activeItem?.status === 'processing';

  return (
    <aside className="sidebar">
      <div className="panel-section">
        <div className="section-header">
          <span>参数</span>
          <button
            type="button"
            className="chip-btn"
            disabled={!wasmReady || !activeItem}
            onClick={onDetectPixelSize}
          >
            <Sparkles size={11} />
            <span>检测像素</span>
          </button>
        </div>

        <div className="field">
          <div className="field-row">
            <span className="field-label">色彩数</span>
            <span className="field-value">{params.kColors}</span>
          </div>
          <input
            type="range"
            className="slider"
            min={2}
            max={64}
            value={params.kColors}
            onChange={(e) => onChange({ kColors: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <div className="field-row">
            <span className="field-label">像素大小</span>
            <span className="field-value">
              {params.forcedPixelSize === 0 ? '自动' : `${params.forcedPixelSize}px`}
            </span>
          </div>
          <input
            type="range"
            className="slider"
            min={0}
            max={32}
            value={params.forcedPixelSize}
            onChange={(e) => onChange({ forcedPixelSize: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <div className="field-row">
            <span className="field-label">放大倍率</span>
            <span className="field-value">{params.upscale}×</span>
          </div>
          <input
            type="range"
            className="slider"
            min={1}
            max={8}
            value={params.upscale}
            onChange={(e) => onChange({ upscale: Number(e.target.value) })}
          />
        </div>
      </div>

      <div className="panel-divider" />

      <div className="panel-section">
        <div className="field-row">
          <span className="field-label">去除背景</span>
          <button
            type="button"
            className={`switch ${params.removeBg ? 'on' : ''}`}
            onClick={() => onChange({ removeBg: !params.removeBg })}
            aria-pressed={params.removeBg}
          >
            <span className="switch-knob" />
          </button>
        </div>

        {params.removeBg && (
          <>
            <div className="field">
              <div className="field-row">
                <span className="field-label">容差</span>
                <span className="field-value">{params.bgTolerance}</span>
              </div>
              <input
                type="range"
                className="slider"
                min={0}
                max={80}
                value={params.bgTolerance}
                onChange={(e) => onChange({ bgTolerance: Number(e.target.value) })}
              />
            </div>

            <div className="field-row">
              <span className="field-label">范围</span>
              <div className="segmented">
                <button
                  type="button"
                  className={`segmented-btn ${!params.bgGlobal ? 'active' : ''}`}
                  onClick={() => onChange({ bgGlobal: false })}
                >
                  边缘
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${params.bgGlobal ? 'active' : ''}`}
                  onClick={() => onChange({ bgGlobal: true })}
                >
                  全局
                </button>
              </div>
            </div>

            <div className="field-row">
              <span className="field-label">指定背景色</span>
              <div className="color-row">
                <button
                  type="button"
                  className={`switch ${params.useManualBg ? 'on' : ''}`}
                  onClick={() => onChange({ useManualBg: !params.useManualBg })}
                  aria-pressed={params.useManualBg}
                >
                  <span className="switch-knob" />
                </button>
                {params.useManualBg && (
                  <input
                    type="color"
                    className="color-picker"
                    value={params.bgColorHex}
                    onChange={(e) => onChange({ bgColorHex: e.target.value })}
                  />
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {mode === 'spritesheet' && (
        <>
          <div className="panel-divider" />
          <div className="panel-section">
            <div className="section-header">
              <span>精灵图网格</span>
              <button
                type="button"
                className="chip-btn"
                disabled={!wasmReady || !activeItem}
                onClick={onDetectGrid}
              >
                <Wand2 size={11} />
                <span>自动检测</span>
              </button>
            </div>

            <div className="grid-2">
              <div className="field">
                <span className="field-label">列数</span>
                <input
                  type="number"
                  className="num-input"
                  min={1}
                  max={64}
                  value={params.cols}
                  onChange={(e) =>
                    onChange({ cols: Math.max(1, Math.min(64, Number(e.target.value) || 1)) })
                  }
                />
              </div>
              <div className="field">
                <span className="field-label">行数</span>
                <input
                  type="number"
                  className="num-input"
                  min={1}
                  max={64}
                  value={params.rows}
                  onChange={(e) =>
                    onChange({ rows: Math.max(1, Math.min(64, Number(e.target.value) || 1)) })
                  }
                />
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <span className="field-label">X 偏移</span>
                <input
                  type="number"
                  className="num-input"
                  min={0}
                  value={params.offsetX}
                  onChange={(e) => onChange({ offsetX: Math.max(0, Number(e.target.value) || 0) })}
                />
              </div>
              <div className="field">
                <span className="field-label">Y 偏移</span>
                <input
                  type="number"
                  className="num-input"
                  min={0}
                  value={params.offsetY}
                  onChange={(e) => onChange({ offsetY: Math.max(0, Number(e.target.value) || 0) })}
                />
              </div>
            </div>

            <div className="field-row">
              <span className="field-label">网格辅助线</span>
              <button
                type="button"
                className={`switch ${params.showGrid ? 'on' : ''}`}
                onClick={() => onChange({ showGrid: !params.showGrid })}
                aria-pressed={params.showGrid}
              >
                <span className="switch-knob" />
              </button>
            </div>
          </div>
        </>
      )}

      {activeItem?.error && <div className="error-banner">{activeItem.error}</div>}

      <div className="sidebar-footer">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!wasmReady || !activeItem || busy}
          onClick={onProcessCurrent}
        >
          <Play size={13} />
          <span>处理当前</span>
        </button>

        {itemCount > 1 && (
          <button
            type="button"
            className="btn"
            disabled={!wasmReady || busy}
            onClick={onProcessAll}
          >
            <Layers size={13} />
            <span>批量处理 ({itemCount})</span>
          </button>
        )}

        <div className="grid-2">
          <button
            type="button"
            className="btn"
            disabled={!activeItem?.resultBytes}
            onClick={onExportCurrent}
          >
            <Download size={13} />
            <span>导出 PNG</span>
          </button>

          <button
            type="button"
            className="btn"
            disabled={doneCount === 0}
            onClick={onExportAll}
          >
            <FolderArchive size={13} />
            <span>全部 ({doneCount})</span>
          </button>
        </div>
      </div>
    </aside>
  );
}

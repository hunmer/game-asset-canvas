import { useCallback, useEffect, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import type { ImageItem, ProcessMode, ProcessParams, ViewMode } from '../types';

interface CompareCanvasProps {
  item: ImageItem;
  mode: ProcessMode;
  params: ProcessParams;
  viewMode: ViewMode;
  zoom: number | 'fit';
}

export function CompareCanvas({ item, mode, params, viewMode, zoom }: CompareCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [split, setSplit] = useState(50);
  const [dragging, setDragging] = useState(false);

  const updateSplitFromClientX = useCallback((clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplit(Math.max(0, Math.min(100, pct)));
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (viewMode !== 'compare' || !item.resultUrl) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
      updateSplitFromClientX(e.clientX);
    },
    [viewMode, item.resultUrl, updateSplitFromClientX]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragging) return;
      updateSplitFromClientX(e.clientX);
    },
    [dragging, updateSplitFromClientX]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  }, []);

  useEffect(() => {
    setSplit(50);
  }, [item.id]);

  const baseW = item.originalWidth || 256;
  const baseH = item.originalHeight || 256;

  const frameStyle: React.CSSProperties =
    zoom === 'fit'
      ? {
          width: `min(100%, calc((100vh - 150px) * ${baseW / baseH}))`,
          aspectRatio: `${baseW} / ${baseH}`,
        }
      : {
          width: `${Math.round(baseW * zoom)}px`,
          height: `${Math.round(baseH * zoom)}px`,
          flexShrink: 0,
        };

  const hasResult = Boolean(item.resultUrl);
  const showCompare = hasResult && viewMode === 'compare';
  const showOnlyResult = hasResult && viewMode === 'result';

  const cols = Math.max(1, params.cols);
  const rows = Math.max(1, params.rows);

  return (
    <div
      ref={containerRef}
      className="compare-frame"
      style={{
        ...frameStyle,
        cursor: showCompare ? 'ew-resize' : 'default',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <img
        src={showOnlyResult && item.resultUrl ? item.resultUrl : item.originalUrl}
        alt={item.name}
        className="compare-img"
        decoding="async"
        draggable={false}
      />

      {showCompare && item.resultUrl && (
        <>
          <div
            className="compare-overlay"
            style={{ clipPath: `inset(0 0 0 ${split}%)` }}
          >
            <img
              src={item.resultUrl}
              alt={item.name}
              className="compare-img"
              decoding="async"
              draggable={false}
            />
          </div>

          <div className="compare-tag left">原图</div>
          <div className="compare-tag right">结果</div>

          <div className="compare-divider" style={{ left: `${split}%` }}>
            <div className="compare-handle">
              <MoveHorizontal size={15} />
            </div>
          </div>
        </>
      )}

      {mode === 'spritesheet' && params.showGrid && (() => {
        const ox = Math.min(Math.max(0, params.offsetX), Math.max(0, baseW - 1));
        const oy = Math.min(Math.max(0, params.offsetY), Math.max(0, baseH - 1));
        const cw = (baseW - ox) / cols;
        const ch = (baseH - oy) / rows;
        const lines: React.ReactNode[] = [];
        const colLabels: React.ReactNode[] = [];
        const rowLabels: React.ReactNode[] = [];

        for (let c = 1; c < cols; c++) {
          const x = ox + c * cw;
          lines.push(
            <line
              key={`v-${c}`}
              x1={x}
              y1={oy}
              x2={x}
              y2={baseH}
              stroke="#10b981"
              strokeWidth={1.5}
              strokeDasharray="5 4"
              strokeOpacity={0.9}
              vectorEffect="non-scaling-stroke"
            />
          );
        }
        for (let r = 1; r < rows; r++) {
          const y = oy + r * ch;
          lines.push(
            <line
              key={`h-${r}`}
              x1={ox}
              y1={y}
              x2={baseW}
              y2={y}
              stroke="#f59e0b"
              strokeWidth={1.5}
              strokeDasharray="5 4"
              strokeOpacity={0.9}
              vectorEffect="non-scaling-stroke"
            />
          );
        }
        lines.push(
          <rect
            key="outer-border"
            x={ox}
            y={oy}
            width={Math.max(0, baseW - ox)}
            height={Math.max(0, baseH - oy)}
            fill="none"
            stroke="#ec4899"
            strokeWidth={1.5}
            strokeDasharray="6 4"
            strokeOpacity={0.9}
            vectorEffect="non-scaling-stroke"
          />
        );

        const topPct = (oy / baseH) * 100;
        const leftPct = (ox / baseW) * 100;

        for (let c = 0; c < cols; c++) {
          const cxPct = ((ox + (c + 0.5) * cw) / baseW) * 100;
          colLabels.push(
            <span
              key={`cl-${c}`}
              className="grid-index grid-index-col"
              style={{ left: `${cxPct}%`, top: `${topPct}%` }}
            >
              {c + 1}
            </span>
          );
        }

        for (let r = 0; r < rows; r++) {
          const cyPct = ((oy + (r + 0.5) * ch) / baseH) * 100;
          rowLabels.push(
            <span
              key={`rl-${r}`}
              className="grid-index grid-index-row"
              style={{ left: `${leftPct}%`, top: `${cyPct}%` }}
            >
              {r + 1}
            </span>
          );
        }

        return (
          <>
            <svg
              className="grid-overlay"
              viewBox={`0 0 ${baseW} ${baseH}`}
              preserveAspectRatio="none"
            >
              {lines}
            </svg>
            <div className="grid-labels">
              {colLabels}
              {rowLabels}
            </div>
          </>
        );
      })()}

      {item.status === 'processing' && (
        <div className="processing-badge">
          <div className="processing-card">
            <div className="spinner" />
            {item.progress && <span className="progress-text">{item.progress}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

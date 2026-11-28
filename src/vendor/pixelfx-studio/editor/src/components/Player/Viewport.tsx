import React, { useEffect, useRef, useState } from "react";
import { Grid3X3, Crosshair, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { useEditorStore } from "../../store/editor";

export const Viewport: React.FC = () => {
  const sequence = useEditorStore((s) => s.sequence);
  const frameIdx = useEditorStore((s) => s.frame);
  const rendering = useEditorStore((s) => s.rendering);
  const stage = useEditorStore((s) => s.stage);
  const global = useEditorStore((s) => s.global);
  const setStage = useEditorStore((s) => s.setStage);

  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [boxSize, setBoxSize] = useState({ w: 640, h: 360 });
  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [spaceDown, setSpaceDown] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; ox: number; oy: number } | null>(null);

  // Measure container
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) setBoxSize({ w: Math.max(100, r.width), h: Math.max(100, r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Track Space key for pan cursor
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !isEditable(e.target)) setSpaceDown(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpaceDown(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // Reset pan when effect dimensions change
  useEffect(() => {
    setPan({ x: 0, y: 0 });
    setManualZoom(null);
  }, [sequence?.fxId]);

  const autoScale = (() => {
    if (!sequence) return 2;
    const padX = 48;
    const padY = 56;
    const fitW = Math.max(1, (boxSize.w - padX) / sequence.w);
    const fitH = Math.max(1, (boxSize.h - padY) / sequence.h);
    const fit = Math.min(fitW, fitH);
    if (fit >= 1) return Math.max(1, Math.min(10, Math.floor(fit)));
    return Math.max(0.25, Number(fit.toFixed(2)));
  })();

  const zoom = manualZoom ?? autoScale;
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  zoomRef.current = zoom;
  panRef.current = pan;

  // Native non-passive wheel listener for Ctrl/Meta + Wheel zoom toward cursor
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const cur = zoomRef.current;
      const dir = e.deltaY < 0 ? 1 : -1;
      let next: number;
      if (dir > 0) {
        const step = cur < 1 ? 0.25 : cur < 8 ? 1 : 2;
        next = Math.min(16, cur >= 1 ? Math.floor(cur) + step : cur + step);
      } else {
        const step = cur <= 1 ? 0.25 : cur <= 8 ? 1 : 2;
        next = Math.max(0.5, cur > 1 ? Math.ceil(cur) - step : cur - step);
      }
      next = Number(next.toFixed(2));
      if (next === cur) return;

      // Anchor zoom around cursor position relative to viewport center
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - (rect.left + rect.width / 2);
      const cy = e.clientY - (rect.top + rect.height / 2);
      const ratio = next / cur;
      const curPan = panRef.current;
      setPan({
        x: Math.round(cx - (cx - curPan.x) * ratio),
        y: Math.round(cy - (cy - curPan.y) * ratio),
      });
      setManualZoom(next);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Blit active frame into preview canvas
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !sequence || !sequence.frames.length) return;
    const f = sequence.frames[Math.min(frameIdx, sequence.frames.length - 1)];
    if (!f) return;
    if (cv.width !== sequence.w || cv.height !== sequence.h) {
      cv.width = sequence.w;
      cv.height = sequence.h;
    }
    const ctx = cv.getContext("2d")!;
    ctx.clearRect(0, 0, sequence.w, sequence.h);
    ctx.drawImage(f.canvas, 0, 0);
  }, [sequence, frameIdx]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button === 1 || (e.button === 0 && spaceDown)) {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      dragRef.current = { startX: e.clientX, startY: e.clientY, ox: pan.x, oy: pan.y };
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    setPan({
      x: dragRef.current.ox + (e.clientX - dragRef.current.startX),
      y: dragRef.current.oy + (e.clientY - dragRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const displayW = sequence ? Math.round(sequence.w * zoom) : 0;
  const displayH = sequence ? Math.round(sequence.h * zoom) : 0;
  const originX = sequence ? (sequence.pivot[0] + Math.round(global.offsetX)) * zoom : 0;
  const originY = sequence ? (sequence.pivot[1] + Math.round(global.offsetY)) * zoom : 0;

  return (
    <div
      ref={boxRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDoubleClick={() => {
        setManualZoom(null);
        setPan({ x: 0, y: 0 });
      }}
      className={`relative flex-1 min-h-0 overflow-hidden bg-[var(--ground)] flex items-center justify-center select-none ${
        spaceDown ? "cursor-grab active:cursor-grabbing" : ""
      }`}
    >
      {/* Subtle stage surround */}
      <div
        className="absolute inset-0 pointer-events-none opacity-60"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, var(--dots) 1px, transparent 0)",
          backgroundSize: "16px 16px",
        }}
      />

      {/* Preview canvas frame */}
      {sequence && (
        <div
          className={`relative border border-[var(--line)] shadow-2xl ${
            stage.bg === "none" ? "pfx-checker" : "bg-[var(--stage)]"
          }`}
          style={{
            width: displayW,
            height: displayH,
            transform: `translate(${pan.x}px, ${pan.y}px)`,
          }}
        >
          <canvas
            ref={canvasRef}
            className="w-full h-full block pfx-pixel"
            style={{ imageRendering: zoom < 1 ? "auto" : "pixelated" }}
          />

          {/* Pixel grid overlay when enabled & zoom >= 3 */}
          {stage.showGrid && zoom >= 3 && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage:
                  "linear-gradient(to right, rgba(255,255,255,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.09) 1px, transparent 1px)",
                backgroundSize: `${zoom}px ${zoom}px`,
              }}
            />
          )}

          {/* Origin crosshair overlay */}
          {stage.showOrigin && (
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              <div
                className="absolute top-0 bottom-0 w-px bg-[var(--patch)]/70"
                style={{ left: originX }}
              />
              <div
                className="absolute left-0 right-0 h-px bg-[var(--patch)]/70"
                style={{ top: originY }}
              />
              <div
                className="absolute w-2 h-2 border border-[var(--patch)] -translate-x-1/2 -translate-y-1/2"
                style={{ left: originX, top: originY }}
              />
            </div>
          )}
        </div>
      )}

      {/* Top-right viewport quick overlays */}
      <div className="absolute top-2.5 right-2.5 flex items-center gap-1 z-10">
        <button
          type="button"
          className="pfx-btn !px-2 !py-1 text-[11px]"
          aria-pressed={stage.showGrid}
          onClick={() => setStage("showGrid", !stage.showGrid)}
          title="像素网格 (缩放 ≥ 3× 显示)"
        >
          <Grid3X3 size={12} />
        </button>
        <button
          type="button"
          className="pfx-btn !px-2 !py-1 text-[11px]"
          aria-pressed={stage.showOrigin}
          onClick={() => setStage("showOrigin", !stage.showOrigin)}
          title="显示原点十字线"
        >
          <Crosshair size={12} />
        </button>
        <div className="w-px h-4 bg-[var(--line)] mx-0.5" />
        <button
          type="button"
          className="pfx-btn !px-1.5 !py-1"
          onClick={() => setManualZoom(Math.max(1, Math.floor(zoom) - 1))}
          title="缩小 (Ctrl+滚轮)"
        >
          <ZoomOut size={12} />
        </button>
        <button
          type="button"
          className="pfx-btn !px-2 !py-1 text-[11px] min-w-[44px]"
          onClick={() => {
            setManualZoom(null);
            setPan({ x: 0, y: 0 });
          }}
          title="重置适应窗口 (双击画布)"
        >
          {manualZoom === null ? `适应 ${zoom}×` : `${zoom}×`}
        </button>
        <button
          type="button"
          className="pfx-btn !px-1.5 !py-1"
          onClick={() => setManualZoom(Math.min(16, Math.floor(zoom) + 1))}
          title="放大 (Ctrl+滚轮)"
        >
          <ZoomIn size={12} />
        </button>
        <button
          type="button"
          className="pfx-btn !px-1.5 !py-1"
          onClick={() => {
            setManualZoom(null);
            setPan({ x: 0, y: 0 });
          }}
          title="重置画布位置与缩放"
        >
          <Maximize2 size={12} />
        </button>
      </div>

      {/* Bottom-left stats readout */}
      {sequence && (
        <div className="absolute bottom-2 left-2.5 flex items-center gap-2 font-mono text-[11px] text-[var(--quiet)] bg-[var(--overlay-bg)] border border-[var(--line)] px-2 py-0.5 pointer-events-none">
          <span>
            {sequence.w}×{sequence.h} px
          </span>
          <span className="text-[var(--line)]">·</span>
          <span>
            {sequence.frames.length}/{sequence.n} f @ {sequence.fps} fps
          </span>
          {sequence.acted && (
            <>
              <span className="text-[var(--line)]">·</span>
              <span className="text-[var(--patch)]">ACT</span>
            </>
          )}
          <span className="text-[var(--line)]">·</span>
          <span>{Math.round(sequence.renderMs)}ms</span>
        </div>
      )}

      {/* Progressive render bar */}
      {rendering && sequence && !sequence.complete && (
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-[var(--panel)]">
          <div
            className="h-full bg-[var(--patch)] transition-all duration-75"
            style={{ width: `${Math.min(100, (sequence.frames.length / Math.max(1, sequence.n)) * 100)}%` }}
          />
        </div>
      )}
    </div>
  );
};

function isEditable(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
}

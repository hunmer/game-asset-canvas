import React, { useEffect, useRef, useState } from "react";
import { useEditorStore } from "../../store/editor";
import type { RenderedFrame } from "../../engine/types";

interface FrameTileProps {
  frame: RenderedFrame;
  w: number;
  h: number;
  active: boolean;
  dimmed: boolean;
  isA: boolean;
  isB: boolean;
  transparentBg: boolean;
}

const FrameTile: React.FC<FrameTileProps> = React.memo(
  ({ frame, w, h, active, dimmed, isA, isB, transparentBg }) => {
    const cvRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
      const cv = cvRef.current;
      if (!cv) return;
      cv.width = frame.canvas.width;
      cv.height = frame.canvas.height;
      const ctx = cv.getContext("2d")!;
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(frame.canvas, 0, 0);
    }, [frame]);

    return (
      <div
        data-frame-idx={frame.index}
        style={{ width: w, height: h }}
        className={`relative flex-none border transition-opacity select-none overflow-hidden ${
          transparentBg ? "pfx-checker" : "bg-[var(--stage)]"
        } ${
          active
            ? "border-[var(--ink)] z-10"
            : isA || isB
            ? "border-[var(--patch)]"
            : "border-[var(--line)] hover:border-[var(--quiet)]"
        } ${dimmed ? "opacity-30" : "opacity-100"}`}
      >
        <canvas
          ref={cvRef}
          className="w-full h-full block pfx-pixel object-contain pointer-events-none"
        />
        <span
          className={`absolute bottom-0 left-0 px-1 py-px font-mono text-[9px] leading-none pointer-events-none ${
            active
              ? "bg-[var(--ink)] text-[var(--ground)] font-semibold"
              : "bg-[var(--overlay-bg)] text-[var(--quiet)]"
          }`}
        >
          {frame.index}
        </span>
      </div>
    );
  }
);
FrameTile.displayName = "FrameTile";

export const FrameStrip: React.FC = () => {
  const sequence = useEditorStore((s) => s.sequence);
  const frame = useEditorStore((s) => s.frame);
  const playing = useEditorStore((s) => s.playing);
  const loopMode = useEditorStore((s) => s.loopMode);
  const aFrame = useEditorStore((s) => s.aFrame);
  const bFrame = useEditorStore((s) => s.bFrame);
  const bg = useEditorStore((s) => s.stage.bg);

  const setFrame = useEditorStore((s) => s.setFrame);
  const setPlaying = useEditorStore((s) => s.setPlaying);
  const stepFrame = useEditorStore((s) => s.stepFrame);
  const setAFrame = useEditorStore((s) => s.setAFrame);
  const setBFrame = useEditorStore((s) => s.setBFrame);
  const clearAB = useEditorStore((s) => s.clearAB);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const [containerW, setContainerW] = useState(600);
  const dragModeRef = useRef<"none" | "scrub" | "a" | "b">("none");

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) setContainerW(r.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const tileH = 54;
  const tileW = sequence
    ? Math.max(44, Math.min(84, Math.round((sequence.w / Math.max(1, sequence.h)) * tileH)))
    : 56;
  const gap = 4;
  const stride = tileW + gap;
  const sidePad = Math.max(16, Math.floor(containerW / 2 - tileW / 2));

  // Auto-scroll so the active frame tracks under the center playhead
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || dragModeRef.current === "a" || dragModeRef.current === "b") return;
    const target = frame * stride;
    if (Math.abs(el.scrollLeft - target) > 1) {
      el.scrollLeft = target;
    }
  }, [frame, stride, sequence]);

  const clientXToFrame = (clientX: number): number => {
    const el = scrollerRef.current;
    if (!el || !sequence) return 0;
    const rect = el.getBoundingClientRect();
    const xInContent = clientX - rect.left + el.scrollLeft - sidePad;
    const idx = Math.floor(xInContent / stride);
    return Math.max(0, Math.min(sequence.frames.length - 1, idx));
  };

  const handleTrackPointerDown = (e: React.PointerEvent) => {
    if (!sequence || !sequence.frames.length) return;
    if (e.altKey) {
      e.preventDefault();
      clearAB();
      return;
    }
    if (e.button !== 0) return;
    dragModeRef.current = "scrub";
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const idx = clientXToFrame(e.clientX);
    setPlaying(false);
    setFrame(idx);
  };

  const handleHandlePointerDown = (which: "a" | "b") => (e: React.PointerEvent) => {
    e.stopPropagation();
    if (e.altKey) {
      clearAB();
      return;
    }
    dragModeRef.current = which;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const mode = dragModeRef.current;
    if (mode === "none" || !sequence) return;
    const idx = clientXToFrame(e.clientX);
    if (mode === "scrub") {
      setFrame(idx);
    } else if (mode === "a") {
      setAFrame(idx);
    } else if (mode === "b") {
      setBFrame(idx);
    }
  };

  const handlePointerUp = () => {
    dragModeRef.current = "none";
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (!sequence) return;
    e.preventDefault();
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(delta) < 1) return;
    if (!playing) {
      stepFrame(delta > 0 ? 1 : -1);
    } else if (scrollerRef.current) {
      scrollerRef.current.scrollLeft += delta;
    }
  };

  const n = sequence?.frames.length ?? 0;
  const effA = aFrame ?? 0;
  const effB = bFrame ?? Math.max(0, n - 1);
  const showAB = loopMode === "ab" || aFrame !== null || bFrame !== null;

  const aLeftPx = sidePad + effA * stride;
  const bRightPx = sidePad + effB * stride + tileW;

  return (
    <div className="relative flex-none h-[92px] bg-[var(--ground)] select-none overflow-hidden">
      {/* Center fixed playhead indicator */}
      <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[2px] bg-[var(--patch)] z-30 pointer-events-none">
        <div className="w-2.5 h-2 bg-[var(--patch)] -translate-x-[4px]" />
      </div>

      {/* Horizontal scrollable frame strip */}
      <div
        ref={scrollerRef}
        onPointerDown={handleTrackPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        className="w-full h-full overflow-x-auto overflow-y-hidden cursor-pointer relative"
      >
        <div
          className="relative h-full flex items-center"
          style={{
            paddingLeft: sidePad,
            paddingRight: sidePad,
            width: sequence ? sidePad * 2 + n * stride - gap : "100%",
          }}
        >
          {/* AB range highlight bar along top */}
          {sequence && n > 0 && showAB && (
            <div
              className="absolute top-1.5 h-[3px] bg-[var(--patch)]/80 pointer-events-none z-20"
              style={{
                left: aLeftPx,
                width: Math.max(tileW, bRightPx - aLeftPx),
              }}
            />
          )}

          {/* Frame thumbnails */}
          <div className="flex items-center" style={{ gap }}>
            {sequence?.frames.map((f) => {
              const outOfAB = showAB && (f.index < effA || f.index > effB);
              return (
                <FrameTile
                  key={f.index}
                  frame={f}
                  w={tileW}
                  h={tileH}
                  active={f.index === frame}
                  dimmed={outOfAB}
                  isA={showAB && f.index === effA}
                  isB={showAB && f.index === effB}
                  transparentBg={bg === "none"}
                />
              );
            })}
          </div>

          {/* Draggable A marker handle */}
          {sequence && n > 0 && showAB && (
            <div
              role="slider"
              aria-label="AB 循环起点 A"
              aria-valuenow={effA}
              onPointerDown={handleHandlePointerDown("a")}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{ left: aLeftPx - 1 }}
              title={`A 点: 第 ${effA} 帧（拖动调整，Alt+点击清除）`}
              className="absolute top-0 bottom-0 w-3 -translate-x-1/2 z-20 cursor-ew-resize group flex flex-col items-center"
            >
              <div className="px-1 py-px bg-[var(--patch)] text-[var(--patch-ink)] font-mono text-[9px] font-bold leading-none">
                A
              </div>
              <div className="w-[2px] flex-1 bg-[var(--patch)] group-hover:bg-[var(--ink)]" />
            </div>
          )}

          {/* Draggable B marker handle */}
          {sequence && n > 0 && showAB && (
            <div
              role="slider"
              aria-label="AB 循环终点 B"
              aria-valuenow={effB}
              onPointerDown={handleHandlePointerDown("b")}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{ left: bRightPx + 1 }}
              title={`B 点: 第 ${effB} 帧（拖动调整，Alt+点击清除）`}
              className="absolute top-0 bottom-0 w-3 -translate-x-1/2 z-20 cursor-ew-resize group flex flex-col items-center"
            >
              <div className="px-1 py-px bg-[var(--patch)] text-[var(--patch-ink)] font-mono text-[9px] font-bold leading-none">
                B
              </div>
              <div className="w-[2px] flex-1 bg-[var(--patch)] group-hover:bg-[var(--ink)]" />
            </div>
          )}
        </div>
      </div>

      {/* Hint badge when empty */}
      {(!sequence || n === 0) && (
        <div className="absolute inset-0 flex items-center justify-center font-mono text-[12px] text-[var(--quiet)]">
          渲染帧序列中...
        </div>
      )}
    </div>
  );
};

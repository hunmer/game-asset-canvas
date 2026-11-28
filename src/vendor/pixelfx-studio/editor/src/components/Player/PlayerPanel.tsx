import React, { useEffect, useRef } from "react";
import { getFx } from "../../engine/catalog";
import { renderSequenceAsync } from "../../engine/FxRenderer";
import { useEditorStore } from "../../store/editor";
import { Viewport } from "./Viewport";
import { TransportBar } from "./TransportBar";
import { FrameStrip } from "./FrameStrip";

export const PlayerPanel: React.FC = () => {
  const fxId = useEditorStore((s) => s.fxId);
  const params = useEditorStore((s) => s.params);
  const global = useEditorStore((s) => s.global);
  const stage = useEditorStore((s) => s.stage);

  const setSequence = useEditorStore((s) => s.setSequence);
  const setRendering = useEditorStore((s) => s.setRendering);

  const prevFxIdRef = useRef<string | null>(null);

  // Debounced full-sequence render whenever effect, params, global, or stage changes
  useEffect(() => {
    const fx = getFx(fxId);
    const immediate = prevFxIdRef.current !== fxId;
    prevFxIdRef.current = fxId;

    let cancelRender: (() => void) | null = null;
    const run = () => {
      setRendering(true);
      cancelRender = renderSequenceAsync(fx, params, global, stage, (seq) => {
        setSequence(seq);
        if (seq.complete) setRendering(false);
      });
    };

    if (immediate) {
      run();
      return () => {
        cancelRender?.();
      };
    }

    const timer = window.setTimeout(run, 120);
    return () => {
      window.clearTimeout(timer);
      cancelRender?.();
    };
  }, [fxId, params, global, stage, setSequence, setRendering]);

  // Playback rAF clock (reads store directly to avoid re-subscribing per frame)
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let acc = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;

      const s = useEditorStore.getState();
      const seq = s.sequence;
      if (s.playing && seq && seq.frames.length > 0) {
        const step = 1 / Math.max(1, seq.fps);
        acc = Math.min(acc + dt * s.speed, 0.25);
        if (acc >= step) {
          let cur = s.frame;
          const n = seq.frames.length;
          const a = s.loopMode === "ab" ? (s.aFrame ?? 0) : 0;
          const b = s.loopMode === "ab" ? (s.bFrame ?? n - 1) : n - 1;
          const lo = Math.max(0, Math.min(n - 1, a));
          const hi = Math.max(lo, Math.min(n - 1, b));
          let stop = false;

          while (acc >= step) {
            acc -= step;
            if (s.loopMode === "once") {
              if (cur >= n - 1) {
                cur = n - 1;
                stop = true;
                break;
              }
              cur++;
            } else if (s.loopMode === "ab") {
              cur = cur < lo || cur >= hi ? lo : cur + 1;
            } else {
              cur = (cur + 1) % n;
            }
          }
          if (stop) {
            useEditorStore.setState({ frame: cur, playing: false });
          } else if (cur !== s.frame) {
            useEditorStore.setState({ frame: cur });
          }
        }
      } else {
        acc = 0;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target;
      if (
        t instanceof HTMLElement &&
        (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)
      ) {
        return;
      }
      const s = useEditorStore.getState();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        s.redo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        s.savePreset();
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        s.togglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        s.stepFrame(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        s.stepFrame(1);
      } else if (e.key === "Home") {
        e.preventDefault();
        s.setFrame(s.loopMode === "ab" && s.aFrame !== null ? s.aFrame : 0);
      } else if (e.key === "End") {
        e.preventDefault();
        const n = s.sequence?.n ?? 1;
        s.setFrame(s.loopMode === "ab" && s.bFrame !== null ? s.bFrame : n - 1);
      } else if (e.key.toLowerCase() === "i") {
        e.preventDefault();
        s.setAFrame(s.frame);
      } else if (e.key.toLowerCase() === "o") {
        e.preventDefault();
        s.setBFrame(s.frame);
      } else if (e.key.toLowerCase() === "l") {
        e.preventDefault();
        s.cycleLoopMode();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <section className="h-full flex flex-col min-w-0 bg-[var(--ground)]">
      <Viewport />
      <TransportBar />
      <FrameStrip />
    </section>
  );
};

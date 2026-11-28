import React, { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import type { FxEntry, GlobalParams } from "../../engine/types";
import { renderThumbnailToCanvas } from "../../engine/FxRenderer";
import { thumbPlayer } from "../../engine/ThumbPlayer";

// Idle render queue so 276 thumbnails never cause jank
type RenderJob = () => void;
const jobQueue: RenderJob[] = [];
let queueScheduled = false;

function scheduleIdle(job: RenderJob) {
  jobQueue.push(job);
  if (queueScheduled) return;
  queueScheduled = true;
  const run = (deadline?: IdleDeadline) => {
    const start = performance.now();
    while (jobQueue.length > 0) {
      const next = jobQueue.shift()!;
      next();
      if (deadline ? deadline.timeRemaining() < 4 : performance.now() - start > 10) break;
    }
    if (jobQueue.length > 0) {
      if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 200 });
      else setTimeout(() => run(), 16);
    } else {
      queueScheduled = false;
    }
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 200 });
  else setTimeout(() => run(), 16);
}

interface ThumbCardProps {
  fx: FxEntry;
  title: string;
  subtitle?: string;
  active: boolean;
  params?: Record<string, unknown>;
  global?: Partial<GlobalParams>;
  onClick: () => void;
  onDelete?: () => void;
}

export const ThumbCard: React.FC<ThumbCardProps> = React.memo(
  ({ fx, title, subtitle, active, params, global, onClick, onDelete }) => {
    const rootRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const renderedRef = useRef(false);
    const hoveredRef = useRef(false);
    const [hovered, setHovered] = useState(false);

    // Lazy static cover rendering via IntersectionObserver + idle queue
    useEffect(() => {
      renderedRef.current = false;
      const el = rootRef.current;
      if (!el) return;
      let cancelled = false;

      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting) && !renderedRef.current) {
            io.disconnect();
            scheduleIdle(() => {
              if (cancelled || hoveredRef.current || !canvasRef.current) return;
              try {
                renderThumbnailToCanvas(fx, canvasRef.current, params, global);
                renderedRef.current = true;
              } catch {
                // ignore broken preview
              }
            });
          }
        },
        { rootMargin: "160px" }
      );
      io.observe(el);
      return () => {
        cancelled = true;
        io.disconnect();
        if (canvasRef.current) thumbPlayer.stop(canvasRef.current);
      };
    }, [fx, params, global]);

    const handleEnter = () => {
      hoveredRef.current = true;
      setHovered(true);
      if (canvasRef.current) {
        try {
          thumbPlayer.start(fx, canvasRef.current, params, global);
        } catch (err) {
          console.error("ThumbPlayer start failed:", fx.id, err);
        }
      }
    };

    const handleLeave = () => {
      hoveredRef.current = false;
      setHovered(false);
      if (canvasRef.current) {
        thumbPlayer.stop(canvasRef.current);
        try {
          renderThumbnailToCanvas(fx, canvasRef.current, params, global);
        } catch {
          // ignore
        }
      }
    };

    return (
      <div
        ref={rootRef}
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
          }
        }}
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
        className={`group relative flex flex-col cursor-pointer border transition-colors bg-[var(--ground)] ${
          active
            ? "border-[var(--patch)]"
            : "border-[var(--line)] hover:border-[var(--quiet)]"
        }`}
      >
        <div
          className="relative w-full bg-[var(--stage)] overflow-hidden"
          style={{ aspectRatio: fx.isScreen ? "16 / 9" : "6 / 5" }}
        >
          <canvas
            ref={canvasRef}
            className="w-full h-full block pfx-pixel"
            aria-label={title}
          />
          {hovered && (
            <span className="absolute top-1 left-1 px-1 py-0.5 bg-[var(--overlay-bg)] border border-[var(--patch)] text-[var(--patch)] font-mono text-[9px] leading-none">
              LIVE
            </span>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="absolute top-1 right-1 p-1 bg-[var(--overlay-bg)] border border-[var(--line)] text-[var(--quiet)] hover:text-[var(--ink)] hover:border-[var(--ink)] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              title="删除预设"
            >
              <Trash2 size={11} />
            </button>
          )}
        </div>
        <div className="px-1.5 py-1 flex items-center justify-between gap-1 border-t border-[var(--line)] bg-[var(--panel)]">
          <span
            className={`text-[11px] leading-tight truncate ${
              active ? "text-[var(--patch)] font-medium" : "text-[var(--ink)]"
            }`}
            title={title}
          >
            {title}
          </span>
          <span className="font-mono text-[10px] text-[var(--quiet)] flex-none">
            {subtitle ?? (fx.meta.loop ? "loop" : `${+fx.meta.duration.toFixed(1)}s`)}
          </span>
        </div>
      </div>
    );
  }
);
ThumbCard.displayName = "ThumbCard";

import React from "react";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Repeat,
  ArrowRightToLine,
  Repeat1,
  X,
} from "lucide-react";
import { useEditorStore } from "../../store/editor";
import type { LoopMode } from "../../engine/types";

const SPEEDS = [0.25, 0.5, 1, 2];

export const TransportBar: React.FC = () => {
  const sequence = useEditorStore((s) => s.sequence);
  const playing = useEditorStore((s) => s.playing);
  const frame = useEditorStore((s) => s.frame);
  const speed = useEditorStore((s) => s.speed);
  const loopMode = useEditorStore((s) => s.loopMode);
  const aFrame = useEditorStore((s) => s.aFrame);
  const bFrame = useEditorStore((s) => s.bFrame);

  const togglePlay = useEditorStore((s) => s.togglePlay);
  const setFrame = useEditorStore((s) => s.setFrame);
  const stepFrame = useEditorStore((s) => s.stepFrame);
  const setSpeed = useEditorStore((s) => s.setSpeed);
  const setLoopMode = useEditorStore((s) => s.setLoopMode);
  const setAFrame = useEditorStore((s) => s.setAFrame);
  const setBFrame = useEditorStore((s) => s.setBFrame);
  const clearAB = useEditorStore((s) => s.clearAB);

  const total = sequence?.n ?? 0;
  const fps = sequence?.fps ?? 30;
  const curTime = fps > 0 ? frame / fps : 0;
  const totalTime = fps > 0 ? Math.max(0, total - 1) / fps : 0;
  const hasAB = aFrame !== null || bFrame !== null;

  const loopButtons: Array<{ mode: LoopMode; label: string; icon: React.ReactNode; title: string }> = [
    { mode: "once", label: "单次", icon: <ArrowRightToLine size={12} />, title: "单次播放" },
    { mode: "loop", label: "无限循环", icon: <Repeat size={12} />, title: "无限循环 (L 切换)" },
    { mode: "ab", label: "AB循环", icon: <Repeat1 size={12} />, title: "AB 区间循环" },
  ];

  return (
    <div className="flex-none border-t border-b border-[var(--line)] bg-[var(--panel)] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 select-none">
      {/* Left: Transport controls */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="pfx-btn !px-1.5"
          onClick={() => setFrame(aFrame !== null && loopMode === "ab" ? aFrame : 0)}
          title="回到起点 (Home)"
        >
          <SkipBack size={13} />
        </button>
        <button
          type="button"
          className="pfx-btn !px-1.5"
          onClick={() => stepFrame(-1)}
          title="上一帧 (←)"
        >
          <ChevronLeft size={13} />
        </button>
        <button
          type="button"
          className="pfx-btn !px-2.5 min-w-[64px]"
          aria-pressed={playing}
          onClick={togglePlay}
          title="播放 / 暂停 (Space)"
        >
          {playing ? <Pause size={13} /> : <Play size={13} />}
          <span>{playing ? "暂停" : "播放"}</span>
        </button>
        <button
          type="button"
          className="pfx-btn !px-1.5"
          onClick={() => stepFrame(1)}
          title="下一帧 (→)"
        >
          <ChevronRight size={13} />
        </button>
        <button
          type="button"
          className="pfx-btn !px-1.5"
          onClick={() => setFrame(bFrame !== null && loopMode === "ab" ? bFrame : Math.max(0, total - 1))}
          title="跳到末尾 (End)"
        >
          <SkipForward size={13} />
        </button>

        {/* Speed */}
        <div className="flex items-center ml-1.5">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              className="pfx-btn !px-1.5 !py-1 text-[11px] -ml-px first:ml-0"
              aria-pressed={speed === s}
              onClick={() => setSpeed(s)}
              title={`播放倍速 ${s}×`}
            >
              {s}×
            </button>
          ))}
        </div>
      </div>

      {/* Middle: Loop mode & AB controls */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center">
          {loopButtons.map((b) => (
            <button
              key={b.mode}
              type="button"
              className="pfx-btn !px-2 !py-1 text-[11px] -ml-px first:ml-0"
              aria-pressed={loopMode === b.mode}
              onClick={() => setLoopMode(b.mode)}
              title={b.title}
            >
              {b.icon}
              <span>{b.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 ml-1">
          <button
            type="button"
            className="pfx-btn !px-2 !py-1 text-[11px]"
            data-active={aFrame !== null ? "true" : undefined}
            onClick={() => setAFrame(frame)}
            title="将当前帧设为 A 点 (快捷键 I)"
          >
            A{aFrame !== null ? `:${aFrame}` : ""}
          </button>
          <button
            type="button"
            className="pfx-btn !px-2 !py-1 text-[11px]"
            data-active={bFrame !== null ? "true" : undefined}
            onClick={() => setBFrame(frame)}
            title="将当前帧设为 B 点 (快捷键 O)"
          >
            B{bFrame !== null ? `:${bFrame}` : ""}
          </button>
          {hasAB && (
            <button
              type="button"
              className="pfx-btn !px-1.5 !py-1 text-[11px] text-[var(--quiet)] hover:text-[var(--ink)]"
              onClick={clearAB}
              title="清除 AB 区间 (Alt+点击时间轴)"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Right: Frame & time counter */}
      <div className="font-mono text-[12px] text-[var(--ink)] flex items-center gap-1.5">
        <span className="text-[var(--patch)] font-medium">
          {String(frame + 1).padStart(2, "0")}
        </span>
        <span className="text-[var(--quiet)]">/ {String(total).padStart(2, "0")} f</span>
        <span className="text-[var(--line)]">·</span>
        <span className="text-[var(--quiet)]">
          {curTime.toFixed(2)}s / {totalTime.toFixed(2)}s
        </span>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from "react";
import { Share2, Check } from "lucide-react";
import { getFx } from "../../engine/catalog";
import { buildShareObject } from "../../engine/codegen";
import { useEditorStore } from "../../store/editor";

export const CodeTab: React.FC = () => {
  const fxId = useEditorStore((s) => s.fxId);
  const displayName = useEditorStore((s) => s.displayName);
  const activePresetId = useEditorStore((s) => s.activePresetId);
  const presets = useEditorStore((s) => s.presets);
  const params = useEditorStore((s) => s.params);
  const global = useEditorStore((s) => s.global);
  const stage = useEditorStore((s) => s.stage);
  const loopMode = useEditorStore((s) => s.loopMode);
  const aFrame = useEditorStore((s) => s.aFrame);
  const bFrame = useEditorStore((s) => s.bFrame);
  const speed = useEditorStore((s) => s.speed);

  const [shared, setShared] = useState(false);

  const fx = getFx(fxId);
  const m = fx.meta;
  const frames = Math.round(m.duration * m.fps) + (m.loop ? 0 : 1);
  const activePreset = activePresetId ? presets.find((p) => p.id === activePresetId) : null;

  const shareJson = useMemo(() => {
    const obj = buildShareObject({
      fx,
      name: displayName,
      desc: activePreset?.desc,
      params,
      global,
      stage,
      loopMode,
      aFrame,
      bFrame,
      speed,
    });
    return JSON.stringify(obj, null, 2);
  }, [fx, displayName, activePreset?.desc, params, global, stage, loopMode, aFrame, bFrame, speed]);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(shareJson);
      setShared(true);
      setTimeout(() => setShared(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="h-full flex flex-col min-h-0">
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3.5">
        {/* Effect Info */}
        <div className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-display text-[22px] leading-tight text-[var(--ink)] truncate">
                {displayName}
              </div>
              <div className="font-mono text-[11px] text-[var(--quiet)] truncate">{fx.id}</div>
            </div>
            <button
              type="button"
              className="pfx-btn pfx-btn-patch flex-none"
              onClick={() => void handleShare()}
              title="复制完整分享 JSON（含代码与预设参数）到剪贴板"
            >
              {shared ? <Check size={13} /> : <Share2 size={13} />}
              <span>{shared ? "已复制 JSON" : "分享"}</span>
            </button>
          </div>
          <p className="m-0 text-[12px] text-[var(--desc-ink)] leading-relaxed">
            {activePreset?.desc || m.desc}
          </p>

          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-[11px] m-0 pt-1">
            <dt className="text-[var(--quiet)]">类型</dt>
            <dd className="m-0">{m.loop ? "循环 (loop)" : "单次 (one-shot)"}</dd>
            <dt className="text-[var(--quiet)]">时长</dt>
            <dd className="m-0">
              {+m.duration.toFixed(2)}s · {frames} 帧 @ {m.fps} fps
            </dd>
            <dt className="text-[var(--quiet)]">原生画布</dt>
            <dd className="m-0">
              {m.size[0]} × {m.size[1]} px (原点 {m.origin[0]}, {m.origin[1]})
            </dd>
            {fx.author && (
              <>
                <dt className="text-[var(--quiet)]">作者</dt>
                <dd className="m-0">{fx.author}</dd>
              </>
            )}
            <dt className="text-[var(--quiet)]">标签</dt>
            <dd className="m-0 text-[var(--quiet)]">{m.tags.join(", ") || "—"}</dd>
          </dl>
        </div>

        <div className="h-px bg-[var(--line)]" />

        {/* Unified Share JSON (Code + Preset combined) */}
        <div className="flex flex-col gap-1.5 flex-1 min-h-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--quiet)]">
              代码与预设数据 (JSON)
            </span>
            <span className="font-mono text-[10px] text-[var(--muted)]">
              可在「本地 → 导入」中直接粘贴还原
            </span>
          </div>
          <pre className="m-0 p-2.5 bg-[var(--panel)] border border-[var(--line)] font-mono text-[11px] leading-relaxed overflow-auto text-[var(--code-ink)] flex-1 min-h-[240px]">
            {shareJson}
          </pre>
        </div>
      </div>
    </div>
  );
};

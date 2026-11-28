import React from "react";
import * as Switch from "@radix-ui/react-switch";
import { BACKDROPS } from "@fx/core/index.js";
import { getFx } from "../../engine/catalog";
import { useEditorStore } from "../../store/editor";
import { NumberSlider } from "./controls/NumberSlider";
import { ColorInput } from "./controls/ColorInput";

const BG_LABELS: Record<string, string> = {
  dark: "暗夜",
  ground: "地面",
  sky: "天空",
  light: "浅色",
  black: "纯黑",
  none: "透明棋盘格",
  custom: "自定义色",
};

export const StageTab: React.FC = () => {
  const fxId = useEditorStore((s) => s.fxId);
  const stage = useEditorStore((s) => s.stage);
  const setStage = useEditorStore((s) => s.setStage);

  const fx = getFx(fxId);
  const bgChoices = [...BACKDROPS, "none", "custom"];

  return (
    <div className="h-full overflow-y-auto p-3 flex flex-col gap-4">
      {/* Backdrop */}
      <div className="flex flex-col gap-2">
        <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink)]">
          舞台背景
        </div>
        <div className="flex flex-wrap gap-1">
          {bgChoices.map((b) => (
            <button
              key={b}
              type="button"
              className="pfx-btn !px-2 !py-1 text-[11px]"
              aria-pressed={stage.bg === b}
              onClick={() => setStage("bg", b)}
            >
              {BG_LABELS[b] ?? b}
            </button>
          ))}
        </div>
        {stage.bg === "custom" && (
          <ColorInput
            label="背景颜色"
            value={stage.customBg}
            onChange={(hex) => setStage("customBg", hex)}
          />
        )}
      </div>

      <div className="h-px bg-[var(--line)]" />

      {/* Actor & Act */}
      <div className="flex flex-col gap-2.5">
        <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink)]">
          角色与表演
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-[var(--quiet)]">
            显示参考角色 {fx.meta.actor ? "" : "(当前特效无角色)"}
          </span>
          <Switch.Root
            className="pfx-switch"
            checked={stage.actor}
            disabled={!fx.meta.actor && !fx.hasAct}
            onCheckedChange={(v) => setStage("actor", v)}
          >
            <Switch.Thumb className="pfx-switch-thumb" />
          </Switch.Root>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-[var(--quiet)]">
            启用完整动作表演 (Act) {fx.hasAct ? "" : "(无)"}
          </span>
          <Switch.Root
            className="pfx-switch"
            checked={stage.acted}
            disabled={!fx.hasAct}
            onCheckedChange={(v) => setStage("acted", v)}
          >
            <Switch.Thumb className="pfx-switch-thumb" />
          </Switch.Root>
        </div>
      </div>

      <div className="h-px bg-[var(--line)]" />

      {/* Canvas & Overlays */}
      <div className="flex flex-col gap-2">
        <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink)]">
          画布与辅助线
        </div>
        <NumberSlider
          label="四周扩展边距"
          value={stage.pad}
          defaultValue={12}
          min={0}
          max={48}
          step={2}
          unit="px"
          onChange={(v) => setStage("pad", v)}
          onReset={() => setStage("pad", 12)}
        />
        <div className="flex items-center justify-between py-1">
          <span className="text-[12px] text-[var(--quiet)]">显示像素网格 (缩放 ≥ 3×)</span>
          <Switch.Root
            className="pfx-switch"
            checked={stage.showGrid}
            onCheckedChange={(v) => setStage("showGrid", v)}
          >
            <Switch.Thumb className="pfx-switch-thumb" />
          </Switch.Root>
        </div>
        <div className="flex items-center justify-between py-1">
          <span className="text-[12px] text-[var(--quiet)]">显示特效原点十字线</span>
          <Switch.Root
            className="pfx-switch"
            checked={stage.showOrigin}
            onCheckedChange={(v) => setStage("showOrigin", v)}
          >
            <Switch.Thumb className="pfx-switch-thumb" />
          </Switch.Root>
        </div>
      </div>
    </div>
  );
};

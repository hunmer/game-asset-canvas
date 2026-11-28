import React, { useMemo, useState } from "react";
import * as Switch from "@radix-ui/react-switch";
import { ChevronDown, ChevronRight, Dices, RotateCcw, Copy, Check, Trash2, Plus, Pencil } from "lucide-react";
import { getFx } from "../../engine/catalog";
import { DEFAULT_GLOBAL } from "../../engine/types";
import { inferParamsSchema, groupParams, type ResolvedParamSpec } from "../../schema/infer";
import { useEditorStore } from "../../store/editor";
import { confirmDialog } from "../../store/dialog";
import { NumberSlider } from "./controls/NumberSlider";
import { RampEditor } from "./controls/RampEditor";
import { ColorInput } from "./controls/ColorInput";
import { PaletteSelect } from "./controls/PaletteSelect";
import { PresetDialog } from "./PresetDialog";

const FPS_PRESETS = [0, 12, 24, 30, 60];

interface SectionProps {
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  onReset?: () => void;
  children: React.ReactNode;
}

const Section: React.FC<SectionProps> = ({ title, badge, defaultOpen = true, onReset, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-[var(--line)]">
      <div className="flex items-center justify-between px-3 py-2 hover:bg-[var(--panel)]">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 flex-1 text-left cursor-pointer"
        >
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink)]">
            {title}
          </span>
          {badge && (
            <span className="font-mono text-[10px] text-[var(--patch)] ml-1">{badge}</span>
          )}
        </button>
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="text-[var(--quiet)] hover:text-[var(--ink)] cursor-pointer p-0.5"
            title={`重置${title}`}
          >
            <RotateCcw size={11} />
          </button>
        )}
      </div>
      {open && <div className="px-3 pb-2.5 flex flex-col gap-1">{children}</div>}
    </div>
  );
};

export const ParamsTab: React.FC = () => {
  const fxId = useEditorStore((s) => s.fxId);
  const activePresetId = useEditorStore((s) => s.activePresetId);
  const dirty = useEditorStore((s) => s.dirty);
  const presets = useEditorStore((s) => s.presets);
  const params = useEditorStore((s) => s.params);
  const global = useEditorStore((s) => s.global);

  const selectEffect = useEditorStore((s) => s.selectEffect);
  const selectPreset = useEditorStore((s) => s.selectPreset);
  const saveAsPreset = useEditorStore((s) => s.saveAsPreset);
  const updatePresetInfo = useEditorStore((s) => s.updatePresetInfo);
  const deletePreset = useEditorStore((s) => s.deletePreset);
  const setParam = useEditorStore((s) => s.setParam);
  const resetParam = useEditorStore((s) => s.resetParam);
  const resetAllParams = useEditorStore((s) => s.resetAllParams);
  const setGlobal = useEditorStore((s) => s.setGlobal);
  const resetGlobal = useEditorStore((s) => s.resetGlobal);
  const randomizeSeed = useEditorStore((s) => s.randomizeSeed);

  const [copied, setCopied] = useState(false);
  const [presetDialog, setPresetDialog] = useState<{ open: boolean; mode: "create" | "edit" }>({
    open: false,
    mode: "create",
  });

  const fx = getFx(fxId);
  const specs = useMemo(() => inferParamsSchema(fx.meta), [fx]);
  const grouped = useMemo(() => groupParams(specs), [specs]);
  const samePresets = useMemo(() => presets.filter((p) => p.base === fxId), [presets, fxId]);
  const activePreset = useMemo(
    () => (activePresetId ? samePresets.find((p) => p.id === activePresetId) ?? null : null),
    [activePresetId, samePresets]
  );

  const seedDefault = typeof fx.meta.options?.seed === "number" ? fx.meta.options.seed : 1;
  const seedVal = typeof params.seed === "number" ? params.seed : seedDefault;
  const hasPaletteOption = "palette" in (fx.meta.options ?? {});

  const globalModCount = (Object.keys(DEFAULT_GLOBAL) as Array<keyof typeof DEFAULT_GLOBAL>).filter(
    (k) => global[k] !== DEFAULT_GLOBAL[k]
  ).length;

  const renderControl = (spec: ResolvedParamSpec) => {
    const hasOverride = spec.key in params;
    const val = hasOverride ? params[spec.key] : spec.defaultValue;

    if (spec.kind === "ramp") {
      return (
        <RampEditor
          key={spec.key}
          label={spec.label}
          value={Array.isArray(val) ? (val as Array<string | number>) : []}
          modified={hasOverride}
          onChange={(next) => setParam(spec.key, next, true)}
          onReset={() => resetParam(spec.key)}
        />
      );
    }

    if (spec.kind === "color") {
      return (
        <ColorInput
          key={spec.key}
          label={spec.label}
          value={typeof val === "string" ? val : "#ffffff"}
          modified={hasOverride}
          onChange={(next) => setParam(spec.key, next, true)}
          onReset={() => resetParam(spec.key)}
        />
      );
    }

    if (spec.kind === "number" || spec.kind === "integer") {
      const numVal = typeof val === "number" ? val : Number(spec.defaultValue ?? 0);
      const numDef = typeof spec.defaultValue === "number" ? spec.defaultValue : 0;
      return (
        <NumberSlider
          key={spec.key}
          label={spec.label}
          value={numVal}
          defaultValue={numDef}
          min={spec.min ?? 0}
          max={spec.max ?? 10}
          step={spec.step ?? (spec.kind === "integer" ? 1 : 0.05)}
          unit={spec.unit}
          desc={spec.desc}
          modified={hasOverride}
          onChange={(v, commit) => setParam(spec.key, v, commit)}
          onReset={() => resetParam(spec.key)}
        />
      );
    }

    if (spec.kind === "boolean") {
      const checked = Boolean(val);
      return (
        <div key={spec.key} className="flex items-center justify-between py-1">
          <div className="flex items-center gap-1.5">
            {hasOverride && <span className="w-1.5 h-1.5 bg-[var(--patch)]" />}
            <span className={`text-[12px] ${hasOverride ? "text-[var(--ink)]" : "text-[var(--quiet)]"}`}>
              {spec.label}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Switch.Root
              className="pfx-switch"
              checked={checked}
              onCheckedChange={(v) => setParam(spec.key, v, true)}
            >
              <Switch.Thumb className="pfx-switch-thumb" />
            </Switch.Root>
            {hasOverride && (
              <button
                type="button"
                onClick={() => resetParam(spec.key)}
                className="text-[var(--quiet)] hover:text-[var(--ink)] cursor-pointer p-0.5"
              >
                <RotateCcw size={11} />
              </button>
            )}
          </div>
        </div>
      );
    }

    if (spec.kind === "select" && spec.options) {
      return (
        <div key={spec.key} className="flex items-center justify-between gap-2 py-1">
          <span className={`text-[12px] ${hasOverride ? "text-[var(--ink)]" : "text-[var(--quiet)]"}`}>
            {spec.label}
          </span>
          <select
            value={String(val)}
            onChange={(e) => {
              const raw = e.target.value;
              const matched = spec.options!.find((o) => String(o) === raw);
              setParam(spec.key, matched ?? raw, true);
            }}
            className="pfx-input !py-0.5 !px-1.5 !text-[11px]"
          >
            {spec.options.map((o) => (
              <option key={String(o)} value={String(o)}>
                {String(o)}
              </option>
            ))}
          </select>
        </div>
      );
    }

    if (spec.kind === "string") {
      return (
        <div key={spec.key} className="flex flex-col gap-1 py-1">
          <div className="flex items-center justify-between">
            <span className={`text-[12px] ${hasOverride ? "text-[var(--ink)]" : "text-[var(--quiet)]"}`}>
              {spec.label}
            </span>
            {hasOverride && (
              <button
                type="button"
                onClick={() => resetParam(spec.key)}
                className="text-[var(--quiet)] hover:text-[var(--ink)] cursor-pointer p-0.5"
              >
                <RotateCcw size={11} />
              </button>
            )}
          </div>
          <input
            type="text"
            value={typeof val === "string" ? val : ""}
            onChange={(e) => setParam(spec.key, e.target.value, true)}
            className="pfx-input w-full"
          />
        </div>
      );
    }

    return (
      <div key={spec.key} className="flex flex-col gap-1 py-1">
        <span className="text-[11px] font-mono text-[var(--quiet)]">{spec.label} (JSON)</span>
        <pre className="m-0 p-1.5 bg-[var(--panel)] border border-[var(--line)] font-mono text-[10px] text-[var(--quiet)] overflow-x-auto">
          {JSON.stringify(val)}
        </pre>
      </div>
    );
  };

  const copyParamsJson = async () => {
    const payload = JSON.stringify({ base: fxId, params, global }, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const handlePresetChange = async (nextVal: string) => {
    const curVal = activePreset?.id ?? "";
    if (nextVal === curVal) return;
    if (dirty) {
      const ok = await confirmDialog({
        title: "切换预设",
        message: "当前参数有未保存的修改，确定切换预设并放弃更改？",
        confirmText: "放弃并切换",
        danger: true,
      });
      if (!ok) return;
    }
    if (!nextVal) {
      selectEffect(fxId);
    } else {
      selectPreset(nextVal);
    }
  };

  const handleDeleteActivePreset = async () => {
    if (!activePreset) return;
    const ok = await confirmDialog({
      title: "删除预设",
      message: `确定要删除预设「${activePreset.name}」吗？此操作无法撤销。`,
      confirmText: "删除",
      danger: true,
    });
    if (ok) {
      deletePreset(activePreset.id);
    }
  };

  const handlePresetDialogSubmit = ({ name, desc, syncParams }: { name: string; desc: string; syncParams: boolean }) => {
    if (presetDialog.mode === "create") {
      saveAsPreset(name, desc);
    } else if (activePreset) {
      updatePresetInfo(activePreset.id, { name, desc, syncParams });
    }
  };

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Top preset switcher for current effect */}
      <div className="flex-none px-3 py-2 border-b border-[var(--line)] bg-[var(--panel)] flex flex-col gap-1.5">
        <div className="flex items-center gap-1">
          <span className="font-mono text-[11px] text-[var(--quiet)] flex-none mr-0.5">
            预设{samePresets.length > 0 ? `(${samePresets.length})` : ""}
          </span>
          <select
            aria-label="当前特效预设列表"
            value={activePreset?.id ?? ""}
            onChange={(e) => void handlePresetChange(e.target.value)}
            className="pfx-input flex-1 min-w-0 !py-1 !px-2 !text-[12px]"
          >
            <option value="">默认 · {fx.name}</option>
            {samePresets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="pfx-btn !p-1.5 flex-none"
            onClick={() => setPresetDialog({ open: true, mode: "create" })}
            title="新建预设"
            aria-label="新建预设"
          >
            <Plus size={13} />
          </button>
          <button
            type="button"
            className="pfx-btn !p-1.5 flex-none"
            disabled={!activePreset}
            onClick={() => setPresetDialog({ open: true, mode: "edit" })}
            title={activePreset ? `编辑预设「${activePreset.name}」信息` : "默认配置不可编辑"}
            aria-label={activePreset ? `编辑预设 ${activePreset.name} 信息` : "默认配置不可编辑"}
          >
            <Pencil size={13} />
          </button>
          <button
            type="button"
            className="pfx-btn !p-1.5 flex-none"
            disabled={!activePreset}
            onClick={() => void handleDeleteActivePreset()}
            title={activePreset ? `删除预设「${activePreset.name}」` : "默认配置不可删除"}
            aria-label={activePreset ? `删除预设 ${activePreset.name}` : "默认配置不可删除"}
          >
            <Trash2 size={13} />
          </button>
        </div>
        {activePreset?.desc && (
          <div className="text-[11px] text-[var(--quiet)] truncate" title={activePreset.desc}>
            {activePreset.desc}
          </div>
        )}
      </div>

      <PresetDialog
        open={presetDialog.open}
        mode={presetDialog.mode}
        fx={fx}
        preset={activePreset}
        dirty={dirty}
        defaultName={`${fx.name} 预设 ${samePresets.length + 1}`}
        onOpenChange={(open) => setPresetDialog((s) => ({ ...s, open }))}
        onSubmit={handlePresetDialogSubmit}
      />

      <div className="flex-1 overflow-y-auto">
        {/* Effect-specific L2/L3 parameters first for direct access */}
        {grouped.map(({ group, items }) => {
          const modCount = items.filter((s) => s.key in params).length;
          return (
            <Section
              key={group}
              title={`特效参数 · ${group}`}
              badge={modCount ? `${modCount} 项已改` : undefined}
              defaultOpen={true}
            >
              {items.map(renderControl)}
            </Section>
          );
        })}

        {/* L1 Universal: Color adjust */}
        <Section
          title="通用色彩调节"
          badge={
            global.hue || global.sat || global.light || global.contrast ? "已调色" : undefined
          }
          defaultOpen={true}
          onReset={
            global.hue || global.sat || global.light || global.contrast
              ? () => {
                  setGlobal("hue", 0, true);
                  setGlobal("sat", 0, false);
                  setGlobal("light", 0, false);
                  setGlobal("contrast", 0, false);
                }
              : undefined
          }
        >
          {hasPaletteOption && (
            <div className="flex items-center justify-between gap-2 py-1">
              <span className="text-[12px] text-[var(--quiet)]">快捷主题色板</span>
              <PaletteSelect
                currentColors={
                  Array.isArray(params.palette)
                    ? (params.palette as string[])
                    : Array.isArray(fx.meta.options?.palette)
                    ? (fx.meta.options.palette as string[])
                    : undefined
                }
                placeholder="选择内置色板..."
                onSelect={(p) => setParam("palette", p, true)}
                className="w-[158px]"
              />
            </div>
          )}
          <NumberSlider
            label="色相偏移"
            value={global.hue}
            defaultValue={0}
            min={-180}
            max={180}
            step={1}
            unit="°"
            onChange={(v, c) => setGlobal("hue", v, c)}
            onReset={() => setGlobal("hue", 0, true)}
          />
          <NumberSlider
            label="饱和度"
            value={Math.round(global.sat * 100)}
            defaultValue={0}
            min={-100}
            max={100}
            step={1}
            unit="%"
            onChange={(v, c) => setGlobal("sat", v / 100, c)}
            onReset={() => setGlobal("sat", 0, true)}
          />
          <NumberSlider
            label="明度"
            value={Math.round(global.light * 100)}
            defaultValue={0}
            min={-100}
            max={100}
            step={1}
            unit="%"
            onChange={(v, c) => setGlobal("light", v / 100, c)}
            onReset={() => setGlobal("light", 0, true)}
          />
          <NumberSlider
            label="对比度"
            value={Math.round(global.contrast * 100)}
            defaultValue={0}
            min={-100}
            max={100}
            step={1}
            unit="%"
            onChange={(v, c) => setGlobal("contrast", v / 100, c)}
            onReset={() => setGlobal("contrast", 0, true)}
          />
        </Section>

        {/* L1 Universal: Transform & Appearance */}
        <Section
          title="通用变换与外观"
          badge={globalModCount > 0 ? `${globalModCount}` : undefined}
          defaultOpen={true}
          onReset={globalModCount > 0 ? resetGlobal : undefined}
        >
          <NumberSlider
            label="辉光强度"
            value={global.lightK}
            defaultValue={1}
            min={0}
            max={3}
            step={0.05}
            unit="×"
            onChange={(v, c) => setGlobal("lightK", v, c)}
            onReset={() => setGlobal("lightK", 1, true)}
          />
          <NumberSlider
            label="旋转角度"
            value={global.angle}
            defaultValue={0}
            min={-180}
            max={180}
            step={1}
            unit="°"
            onChange={(v, c) => setGlobal("angle", v, c)}
            onReset={() => setGlobal("angle", 0, true)}
          />
          <div className="flex items-center justify-between py-1">
            <span className={`text-[12px] ${global.flip ? "text-[var(--ink)] font-medium" : "text-[var(--quiet)]"}`}>
              水平镜像
            </span>
            <Switch.Root
              className="pfx-switch"
              checked={global.flip}
              onCheckedChange={(v) => setGlobal("flip", v, true)}
            >
              <Switch.Thumb className="pfx-switch-thumb" />
            </Switch.Root>
          </div>
          <NumberSlider
            label="水平偏移 X"
            value={global.offsetX}
            defaultValue={0}
            min={-64}
            max={64}
            step={1}
            unit="px"
            onChange={(v, c) => setGlobal("offsetX", v, c)}
            onReset={() => setGlobal("offsetX", 0, true)}
          />
          <NumberSlider
            label="垂直偏移 Y"
            value={global.offsetY}
            defaultValue={0}
            min={-64}
            max={64}
            step={1}
            unit="px"
            onChange={(v, c) => setGlobal("offsetY", v, c)}
            onReset={() => setGlobal("offsetY", 0, true)}
          />

          {/* Seed */}
          <div className="flex items-center justify-between gap-2 py-1">
            <span className={`text-[12px] ${"seed" in params ? "text-[var(--ink)] font-medium" : "text-[var(--quiet)]"}`}>
              随机种子
            </span>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={1}
                max={99999}
                value={seedVal}
                onChange={(e) => setParam("seed", Math.max(1, Number(e.target.value) || 1), true)}
                className="pfx-input w-[68px] text-right !py-0.5 !px-1.5 !text-[11px]"
              />
              <button
                type="button"
                onClick={randomizeSeed}
                className="pfx-btn !px-2 !py-1"
                title="随机生成新种子"
              >
                <Dices size={12} />
              </button>
              {"seed" in params && (
                <button
                  type="button"
                  onClick={() => resetParam("seed")}
                  className="text-[var(--quiet)] hover:text-[var(--ink)] cursor-pointer p-0.5"
                  title="恢复默认种子"
                >
                  <RotateCcw size={11} />
                </button>
              )}
            </div>
          </div>

          {/* Output FPS */}
          <div className="flex items-center justify-between gap-2 py-1">
            <span className="text-[12px] text-[var(--quiet)]">渲染帧率</span>
            <div className="flex items-center">
              {FPS_PRESETS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setGlobal("fps", f, true)}
                  aria-pressed={global.fps === f}
                  className="pfx-btn !px-1.5 !py-1 text-[10px] -ml-px first:ml-0"
                >
                  {f === 0 ? `默认(${fx.meta.fps})` : `${f}`}
                </button>
              ))}
            </div>
          </div>
        </Section>
      </div>

      {/* Bottom sticky action bar */}
      <div className="flex-none p-2 border-t border-[var(--line)] bg-[var(--panel)] flex items-center gap-1.5">
        <button
          type="button"
          onClick={resetAllParams}
          className="pfx-btn flex-1 text-[11px]"
        >
          <RotateCcw size={12} />
          <span>重置全部</span>
        </button>
        <button
          type="button"
          onClick={copyParamsJson}
          className="pfx-btn flex-1 text-[11px]"
        >
          {copied ? <Check size={12} className="text-[var(--patch)]" /> : <Copy size={12} />}
          <span>{copied ? "已复制" : "复制参数 JSON"}</span>
        </button>
      </div>
    </div>
  );
};

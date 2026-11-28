import type { FxMeta, ParamSchemaItem } from "@fx/core/index.js";
import { PARAM_LABELS, GROUP_ORDER } from "./labels";

export type ControlKind = "ramp" | "color" | "integer" | "number" | "seed" | "boolean" | "string" | "select" | "json";

export interface ResolvedParamSpec {
  key: string;
  label: string;
  group: string;
  kind: ControlKind;
  defaultValue: unknown;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: Array<string | number>;
  desc?: string;
}

const HEX_RE = /^#[0-9a-f]{3,8}$/i;

export function isColorStr(v: unknown): v is string {
  return typeof v === "string" && HEX_RE.test(v);
}

export function isRampValue(v: unknown): v is string[] {
  return Array.isArray(v) && v.length > 0 && v.every((c) => typeof c === "number" || isColorStr(c));
}

function guessRange(val: number, isInt: boolean): { min: number; max: number; step: number } {
  if (val === 0) {
    return isInt ? { min: -20, max: 20, step: 1 } : { min: -2, max: 2, step: 0.05 };
  }
  if (val < 0) {
    const abs = Math.abs(val);
    const max = isInt ? Math.max(4, Math.ceil(abs * 3)) : Number((abs * 3).toFixed(2));
    const step = isInt ? 1 : abs < 1 ? 0.02 : abs < 10 ? 0.1 : 1;
    return { min: -max, max, step };
  }
  if (isInt) {
    const max = Math.max(4, Math.ceil(val * 3));
    return { min: 0, max, step: 1 };
  }
  if (val <= 1) {
    return { min: 0, max: Math.max(2, Number((val * 3).toFixed(2))), step: 0.05 };
  }
  const max = Number((val * 3).toFixed(2));
  const step = val < 10 ? 0.1 : val < 50 ? 0.5 : 1;
  return { min: 0, max, step };
}

export function inferParamsSchema(meta: FxMeta): ResolvedParamSpec[] {
  const options = meta.options ?? {};
  const overrides: Record<string, ParamSchemaItem> = meta.schema ?? {};
  const keys = new Set([...Object.keys(options), ...Object.keys(overrides)]);
  const specs: ResolvedParamSpec[] = [];

  for (const key of keys) {
    if (key === "actor") continue;
    const def = options[key];
    const ov = overrides[key];
    const hint = PARAM_LABELS[key];

    let kind: ControlKind = "json";
    let min = ov?.min;
    let max = ov?.max;
    let step = ov?.step;

    if (ov?.type === "select" || (ov?.options && ov.options.length > 0)) {
      kind = "select";
    } else if (key === "seed" && !ov?.type) {
      kind = "seed";
      min = min ?? 1;
      max = max ?? 9999;
      step = step ?? 1;
    } else if (ov?.type === "ramp" || isRampValue(def)) {
      kind = "ramp";
    } else if (ov?.type === "color" || isColorStr(def)) {
      kind = "color";
    } else if (ov?.type === "boolean" || typeof def === "boolean") {
      kind = "boolean";
    } else if (ov?.type === "integer" || (typeof def === "number" && Number.isInteger(def) && !ov?.type)) {
      kind = "integer";
      const g = guessRange(typeof def === "number" ? def : 1, true);
      min = min ?? g.min;
      max = max ?? g.max;
      step = step ?? g.step;
    } else if (ov?.type === "number" || typeof def === "number") {
      kind = "number";
      const g = guessRange(typeof def === "number" ? def : 1, false);
      min = min ?? g.min;
      max = max ?? g.max;
      step = step ?? g.step;
    } else if (ov?.type === "string" || typeof def === "string") {
      kind = "string";
    }

    const defaultGroup =
      kind === "ramp" || kind === "color"
        ? "颜色"
        : kind === "string"
        ? "文本"
        : hint?.group ?? "其他";

    specs.push({
      key,
      label: ov?.label ?? hint?.label ?? key,
      group: ov?.group ?? defaultGroup,
      kind,
      defaultValue: def,
      min,
      max,
      step,
      unit: ov?.unit,
      options: ov?.options,
      desc: ov?.desc,
    });
  }

  return specs;
}

export function groupParams(specs: ResolvedParamSpec[]): Array<{ group: string; items: ResolvedParamSpec[] }> {
  const map = new Map<string, ResolvedParamSpec[]>();
  for (const s of specs) {
    if (s.key === "seed") continue;
    const arr = map.get(s.group) ?? [];
    arr.push(s);
    map.set(s.group, arr);
  }
  const orderIndex = (g: string) => {
    const idx = GROUP_ORDER.indexOf(g);
    return idx === -1 ? 999 : idx;
  };
  return [...map.entries()]
    .sort((a, b) => orderIndex(a[0]) - orderIndex(b[0]))
    .map(([group, items]) => ({ group, items }));
}

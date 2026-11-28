import type { FxEntry, GlobalParams, Preset, StageConfig, LoopMode } from "./types";

function formatVal(v: unknown): string {
  if (Array.isArray(v)) {
    if (v.length > 5 && typeof v[0] === "string") {
      return `[${v.map((x) => JSON.stringify(x)).join(", ")}]`;
    }
    return JSON.stringify(v);
  }
  return JSON.stringify(v);
}

export function generateUsageCode(
  fx: FxEntry,
  params: Record<string, unknown>,
  global: GlobalParams,
  stage: StageConfig
): string {
  const leaf = fx.id.split("/").pop() ?? "effect";
  const varName = leaf.replace(/[^a-zA-Z0-9_-]/g, "").replace(/-(\w)/g, (_, c: string) => c.toUpperCase()) || "effect";
  const acted = fx.hasAct && stage.acted && stage.actor;
  const make = acted ? "createAct" : "createFx";

  const optsObj: Record<string, unknown> = {
    x: 160 + Math.round(global.offsetX),
    y: 120 + Math.round(global.offsetY),
    ...params,
  };
  if (global.flip) optsObj.flip = true;
  if (global.angle) optsObj.angle = Number(((global.angle * Math.PI) / 180).toFixed(4));
  if (global.lightK !== 1) optsObj.light = global.lightK;
  if (global.hue || global.sat || global.light || global.contrast) {
    optsObj.colorAdjust = {
      ...(global.hue ? { hue: global.hue } : {}),
      ...(global.sat ? { sat: global.sat } : {}),
      ...(global.light ? { light: global.light } : {}),
      ...(global.contrast ? { contrast: global.contrast } : {}),
    };
  }

  const entries = Object.entries(optsObj).map(([k, v]) => `  ${k}: ${formatVal(v)},`);
  const optsBlock = entries.length ? `{\n${entries.join("\n")}\n}` : "{}";

  const importLine =
    fx.source === "store" && fx.sourceUrl
      ? `import * as ${varName} from ${JSON.stringify(fx.sourceUrl)}; // 商店特效`
      : `import * as ${varName} from "pixelfx/fx/${fx.id}";`;

  return [
    `import { createFrame, ${make}, composite } from "pixelfx";`,
    importLine,
    ``,
    `const frame = createFrame(320, 180);`,
    `const fx = ${make}(${varName}, ${optsBlock});`,
    ``,
    `// 每帧更新与绘制`,
    `fx.update(dt);`,
    `fx.draw(frame);`,
    `composite(frame, imageData.data, null);`,
    ...(acted ? [``, `// 角色动作时序见 ${varName}.act (poses / hits / freezes)`] : []),
  ].join("\n");
}

export function buildPresetObject(args: {
  id: string;
  name: string;
  desc?: string;
  base: string;
  params: Record<string, unknown>;
  global: GlobalParams;
  stage: StageConfig;
  loopMode: LoopMode;
  aFrame: number | null;
  bFrame: number | null;
  speed: number;
}): Preset {
  return {
    id: args.id,
    name: args.name,
    ...(args.desc?.trim() ? { desc: args.desc.trim() } : {}),
    version: 1,
    base: args.base,
    params: structuredClone(args.params),
    global: { ...args.global },
    stage: { ...args.stage },
    playback: {
      loopMode: args.loopMode,
      aFrame: args.aFrame,
      bFrame: args.bFrame,
      speed: args.speed,
    },
    updatedAt: Date.now(),
  };
}

export function buildShareObject(args: {
  fx: FxEntry;
  name: string;
  desc?: string;
  params: Record<string, unknown>;
  global: GlobalParams;
  stage: StageConfig;
  loopMode: LoopMode;
  aFrame: number | null;
  bFrame: number | null;
  speed: number;
}): Record<string, unknown> {
  const { fx } = args;
  return {
    type: "pixelfx-share",
    version: 1,
    name: args.name,
    ...(args.desc?.trim() ? { desc: args.desc.trim() } : fx.meta.desc ? { desc: fx.meta.desc } : {}),
    ...(fx.author ? { author: fx.author } : {}),
    ...(fx.meta.tags?.length ? { tags: fx.meta.tags } : {}),
    base: fx.id,
    ...(fx.sourceUrl ? { codeUrl: fx.sourceUrl } : {}),
    ...(fx.rawCode ? { code: fx.rawCode } : {}),
    params: structuredClone(args.params),
    global: { ...args.global },
    stage: { ...args.stage },
    playback: {
      loopMode: args.loopMode,
      aFrame: args.aFrame,
      bFrame: args.bFrame,
      speed: args.speed,
    },
    usage: generateUsageCode(fx, args.params, args.global, args.stage),
    updatedAt: Date.now(),
  };
}

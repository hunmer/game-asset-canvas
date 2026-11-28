import { effects, categories, type FxCategory } from "@fx/fx/index.js";
import type { FxMeta, FxModule } from "@fx/core/index.js";
import type { FxEntry } from "./types";

export const CATEGORY_LABELS: Record<string, string> = {
  moves: "完整招式",
  fire: "火焰",
  explosions: "爆炸",
  water: "水流",
  ice: "寒冰",
  lightning: "雷电",
  scifi: "科幻",
  melee: "近战斩击",
  impacts: "受击反馈",
  projectiles: "弹道投射",
  spawn: "生成与消散",
  arcane: "奥术魔法",
  holy: "圣光",
  shadow: "暗影",
  status: "状态 Buff",
  nature: "自然剧毒",
  weather: "天气环境",
  ui: "界面提示",
  pickups: "拾取道具",
  transitions: "转场过渡",
  critters: "小生物",
};

const isScreenMeta = (m: FxMeta) =>
  m.size[0] >= 320 && Math.abs(m.size[0] / m.size[1] - 16 / 9) < 0.05;

export function normalizeFxEntry(
  id: string,
  mod: FxModule,
  extra?: Partial<Pick<FxEntry, "cat" | "name" | "source" | "sourceId" | "sourceName" | "sourceUrl" | "rawCode" | "author">>
): FxEntry {
  const cat = extra?.cat ?? id.split("/")[0] ?? "misc";
  const meta: FxMeta = {
    name: extra?.name ?? id.split("/")[1] ?? id,
    desc: "",
    tags: [],
    size: [64, 64],
    origin: [32, 32],
    duration: 1,
    loop: false,
    fps: 30,
    bg: "dark",
    options: {},
    ...mod.meta,
  };
  return {
    id,
    cat,
    name: extra?.name ?? meta.name,
    mod: { ...mod, meta },
    meta,
    isScreen: isScreenMeta(meta),
    hasAct: !!mod.act,
    source: extra?.source ?? "local",
    sourceId: extra?.sourceId,
    sourceName: extra?.sourceName,
    sourceUrl: extra?.sourceUrl,
    rawCode: extra?.rawCode,
    author: extra?.author,
  };
}

export const FX_LIST: FxEntry[] = Object.entries(effects).map(([id, mod]) =>
  normalizeFxEntry(id, mod, { source: "local" })
);

export const FX_MAP: Map<string, FxEntry> = new Map(FX_LIST.map((f) => [f.id, f]));

export const CATEGORIES: FxCategory[] = categories;

export function registerExternalFx(entry: FxEntry) {
  FX_MAP.set(entry.id, entry);
}

export function unregisterFxById(id: string) {
  FX_MAP.delete(id);
}

export function unregisterExternalFxBySource(sourceId: string) {
  for (const [id, entry] of FX_MAP.entries()) {
    if (entry.source === "store" && entry.sourceId === sourceId) {
      FX_MAP.delete(id);
    }
  }
}

export function getFx(id: string): FxEntry {
  return FX_MAP.get(id) ?? FX_LIST[0];
}

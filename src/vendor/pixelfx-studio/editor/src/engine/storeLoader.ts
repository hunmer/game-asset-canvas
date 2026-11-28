import * as core from "@fx/core/index.js";
import type { FxModule } from "@fx/core/index.js";
import type { EffectGroup, FxEntry } from "./types";
import { normalizeFxEntry, registerExternalFx, unregisterExternalFxBySource } from "./catalog";

export interface StoreCategoryDef {
  id: string;
  name: string;
  label?: string;
  blurb?: string;
  effects?: StoreEffectDef[];
}

export interface StoreEffectDef {
  id: string;
  cat?: string;
  name?: string;
  url: string;
  author?: string;
  tags?: string[];
}

export interface StoreManifest {
  version?: number;
  name: string;
  desc?: string;
  categories?: StoreCategoryDef[];
  effects?: StoreEffectDef[];
}

export interface LoadedStoreBundle {
  manifest: StoreManifest;
  groups: EffectGroup[];
  effects: FxEntry[];
  errors: string[];
  loadedAt: number;
}

// Singleton ESM bridge Blob URL so external/store JS effects can `import { ... } from "pixelfx"`
let coreBridgeUrl: string | null = null;
const IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function getCoreBridgeUrl(): string {
  if (coreBridgeUrl) return coreBridgeUrl;
  (globalThis as Record<string, unknown>).__PIXELFX_CORE__ = core;
  const exportLines = Object.keys(core)
    .filter((k) => k !== "default" && IDENT_RE.test(k))
    .map((k) => `export const ${k} = __C[${JSON.stringify(k)}];`);
  const src = `const __C = globalThis.__PIXELFX_CORE__;\n${exportLines.join("\n")}\nexport default __C;\n`;
  coreBridgeUrl = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
  return coreBridgeUrl;
}

const CORE_SPECIFIER_RE =
  /(\bfrom\s*|import\s*\(\s*)(["'])(pixelfx(?:\/core(?:\/index\.js)?)?|@fx\/core(?:\/index\.js)?|(?:\.\.\/)+core\/index\.js)\2/g;

export async function compileEffectCode(rawCode: string): Promise<FxModule> {
  const bridge = getCoreBridgeUrl();
  const rewritten = rawCode.replace(CORE_SPECIFIER_RE, `$1"${bridge}"`);
  const blobUrl = URL.createObjectURL(new Blob([rewritten], { type: "text/javascript" }));
  try {
    const mod = (await import(/* @vite-ignore */ blobUrl)) as FxModule;
    if (!mod || (!mod.draw && !mod.create)) {
      throw new Error("特效模块未导出 draw 或 create 函数");
    }
    return mod;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export async function loadRemoteEffectModule(scriptUrl: string, cacheBust = false): Promise<FxModule> {
  const fetchUrl = cacheBust
    ? `${scriptUrl}${scriptUrl.includes("?") ? "&" : "?"}_t=${Date.now()}`
    : scriptUrl;
  const res = await fetch(fetchUrl, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status} (${scriptUrl})`);
  const rawCode = await res.text();
  return compileEffectCode(rawCode);
}

export async function loadStoreSource(
  sourceId: string,
  sourceName: string,
  sourceUrl: string,
  cacheBust = false
): Promise<LoadedStoreBundle> {
  const baseAbs = new URL(sourceUrl, window.location.href).href;
  const manifestUrl = cacheBust
    ? `${baseAbs}${baseAbs.includes("?") ? "&" : "?"}_t=${Date.now()}`
    : baseAbs;

  const res = await fetch(manifestUrl, { cache: "no-store" });
  if (!res.ok) throw new Error(`无法加载商店清单 HTTP ${res.status}`);
  const manifest = (await res.json()) as StoreManifest;

  const rawEffects: StoreEffectDef[] = Array.isArray(manifest?.effects)
    ? manifest.effects
    : Array.isArray(manifest?.categories)
      ? manifest.categories.flatMap((c) =>
          Array.isArray(c.effects) ? c.effects.map((e) => ({ ...e, cat: e.cat ?? c.id })) : []
        )
      : [];

  if (!manifest || (!Array.isArray(manifest.effects) && !Array.isArray(manifest.categories))) {
    throw new Error("商店 JSON 格式无效：缺少 categories 或 effects 数组");
  }

  unregisterExternalFxBySource(sourceId);

  const loadedEffects: FxEntry[] = [];
  const errors: string[] = [];

  await Promise.all(
    rawEffects.map(async (item) => {
      try {
        if (!item.url) throw new Error("缺少 url");
        const scriptAbs = new URL(item.url, baseAbs).href;
        const mod = await loadRemoteEffectModule(scriptAbs, cacheBust);
        const rawId = item.id || `${item.cat ?? "store"}/${item.name ?? "effect"}`;
        const cat = item.cat ?? rawId.split("/")[0] ?? "store";
        const fullId = `store:${sourceId}/${rawId}`;

        // Merge manifest tags if provided
        if (item.tags?.length && mod.meta) {
          mod.meta = {
            ...mod.meta,
            tags: Array.from(new Set([...(mod.meta.tags ?? []), ...item.tags])),
          };
        }

        const entry = normalizeFxEntry(fullId, mod, {
          cat,
          name: item.name ?? mod.meta?.name,
          source: "store",
          sourceId,
          sourceName: manifest.name || sourceName,
          sourceUrl: scriptAbs,
          author: item.author,
        });
        registerExternalFx(entry);
        loadedEffects.push(entry);
      } catch (e) {
        errors.push(`${item.id ?? item.url}: ${e instanceof Error ? e.message : String(e)}`);
      }
    })
  );

  // Preserve manifest order
  const orderMap = new Map(
    rawEffects.map((e, idx) => {
      const rawId = e.id || `${e.cat ?? "store"}/${e.name ?? "effect"}`;
      return [`store:${sourceId}/${rawId}`, idx];
    })
  );
  loadedEffects.sort((a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999));

  // Build groups matching manifest.categories order + any extra categories
  const catMap = new Map<string, EffectGroup>();
  for (const c of manifest.categories ?? []) {
    catMap.set(c.id, {
      id: `${sourceId}:${c.id}`,
      name: c.name ?? c.id,
      label: c.label ?? c.name ?? c.id,
      blurb: c.blurb,
      list: [],
    });
  }

  for (const fx of loadedEffects) {
    let g = catMap.get(fx.cat);
    if (!g) {
      g = {
        id: `${sourceId}:${fx.cat}`,
        name: fx.cat,
        label: fx.cat,
        list: [],
      };
      catMap.set(fx.cat, g);
    }
    g.list.push(fx);
  }

  const groups = [...catMap.values()].filter((g) => g.list.length > 0);
  return {
    manifest,
    groups,
    effects: loadedEffects,
    errors,
    loadedAt: Date.now(),
  };
}

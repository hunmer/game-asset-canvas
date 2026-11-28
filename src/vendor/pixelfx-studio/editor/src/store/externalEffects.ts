import { create } from "zustand";
import type { FxModule } from "@fx/core/index.js";
import type { FxEntry, GlobalParams, LoopMode, StageConfig } from "../engine/types";
import { FX_MAP, normalizeFxEntry, registerExternalFx, unregisterFxById } from "../engine/catalog";
import { compileEffectCode, loadRemoteEffectModule } from "../engine/storeLoader";
import {
  dbDeleteExternalEffect,
  dbListExternalEffects,
  dbPutExternalEffect,
  type ExternalEffectRecord,
} from "../engine/externalDb";

export interface ExternalLoadedItem {
  record: ExternalEffectRecord;
  entry: FxEntry | null;
  error?: string;
}

export interface ImportFormPayload {
  name: string;
  desc?: string;
  author?: string;
  tags?: string[];
  sourceType: "code" | "url";
  code?: string;
  url?: string;
}

function makeExternalId(): string {
  return "external/fx_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
}

async function resolveRecordToEntry(record: ExternalEffectRecord): Promise<FxEntry> {
  let mod: FxModule;
  let sourceUrl: string | undefined;
  let rawCode: string | undefined;

  if (record.sourceType === "code") {
    if (!record.code?.trim()) throw new Error("JS 代码内容为空");
    mod = await compileEffectCode(record.code);
    rawCode = record.code;
  } else if (record.sourceType === "url") {
    if (!record.url?.trim()) throw new Error("JS 链接为空");
    const abs = new URL(record.url.trim(), window.location.href).href;
    mod = await loadRemoteEffectModule(abs, false);
    sourceUrl = abs;
  } else if (record.sourceType === "base") {
    const base = record.baseId ? FX_MAP.get(record.baseId) : undefined;
    if (!base) throw new Error(`找不到基础特效: ${record.baseId ?? "(空)"}`);
    mod = { ...base.mod, meta: { ...base.meta } };
    sourceUrl = base.sourceUrl;
    rawCode = base.rawCode;
  } else {
    throw new Error("未知的导入类型");
  }

  // Apply user-provided metadata overrides without mutating original module meta
  const mergedMeta = {
    ...(mod.meta ?? {}),
    name: record.name || mod.meta?.name || record.id,
    ...(record.desc ? { desc: record.desc } : {}),
    ...(record.tags?.length ? { tags: record.tags } : {}),
  };

  const entry = normalizeFxEntry(
    record.id,
    { ...mod, meta: mergedMeta },
    {
      cat: "external",
      name: record.name || mergedMeta.name,
      source: "external",
      sourceName: "外部导入",
      sourceUrl,
      rawCode,
      author: record.author,
    }
  );
  registerExternalFx(entry);
  return entry;
}

interface ExternalEffectsState {
  items: ExternalLoadedItem[];
  hydrated: boolean;
  loading: boolean;

  hydrate: () => Promise<void>;
  importFromForm: (payload: ImportFormPayload) => Promise<ExternalLoadedItem>;
  importFromJsonText: (raw: string) => Promise<ExternalLoadedItem>;
  removeExternal: (id: string) => Promise<void>;
}

export const useExternalEffects = create<ExternalEffectsState>((set, get) => ({
  items: [],
  hydrated: false,
  loading: false,

  hydrate: async () => {
    if (get().hydrated || get().loading) return;
    set({ loading: true });
    try {
      const records = await dbListExternalEffects();
      const loaded: ExternalLoadedItem[] = await Promise.all(
        records.map(async (record) => {
          try {
            const entry = await resolveRecordToEntry(record);
            return { record, entry };
          } catch (e) {
            return {
              record,
              entry: null,
              error: e instanceof Error ? e.message : String(e),
            };
          }
        })
      );
      set({ items: loaded, hydrated: true, loading: false });
    } catch {
      set({ hydrated: true, loading: false });
    }
  },

  importFromForm: async (payload) => {
    const now = Date.now();
    const record: ExternalEffectRecord = {
      id: makeExternalId(),
      name: payload.name.trim(),
      desc: payload.desc?.trim() || undefined,
      author: payload.author?.trim() || undefined,
      tags: payload.tags?.filter(Boolean),
      sourceType: payload.sourceType,
      code: payload.sourceType === "code" ? payload.code : undefined,
      url: payload.sourceType === "url" ? payload.url?.trim() : undefined,
      createdAt: now,
      updatedAt: now,
    };

    const entry = await resolveRecordToEntry(record);
    if (!record.name) {
      record.name = entry.name;
    }
    await dbPutExternalEffect(record);
    const item: ExternalLoadedItem = { record, entry };
    set((s) => ({ items: [item, ...s.items] }));
    return item;
  },

  importFromJsonText: async (raw) => {
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(raw);
    } catch (e) {
      throw new Error(`JSON 格式错误: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
      throw new Error("JSON 根节点必须是对象");
    }

    const codeStr = typeof obj.code === "string" && obj.code.trim() ? obj.code : undefined;
    const urlStr =
      typeof obj.codeUrl === "string" && obj.codeUrl.trim()
        ? obj.codeUrl.trim()
        : typeof obj.url === "string" && obj.url.trim()
        ? obj.url.trim()
        : undefined;
    const baseStr = typeof obj.base === "string" && obj.base.trim() ? obj.base.trim() : undefined;

    let sourceType: "code" | "url" | "base";
    if (codeStr) sourceType = "code";
    else if (urlStr) sourceType = "url";
    else if (baseStr && FX_MAP.has(baseStr)) sourceType = "base";
    else {
      throw new Error(
        baseStr
          ? `未找到基础特效 "${baseStr}"，且 JSON 中未提供 code 或 url`
          : "JSON 需包含 code、url/codeUrl 或有效的 base 特效 ID"
      );
    }

    const now = Date.now();
    const tags = Array.isArray(obj.tags)
      ? obj.tags.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      : undefined;

    const record: ExternalEffectRecord = {
      id: makeExternalId(),
      name:
        typeof obj.name === "string" && obj.name.trim()
          ? obj.name.trim()
          : baseStr
          ? `${FX_MAP.get(baseStr)?.name ?? baseStr} (导入)`
          : "未命名导入特效",
      desc: typeof obj.desc === "string" && obj.desc.trim() ? obj.desc.trim() : undefined,
      author: typeof obj.author === "string" && obj.author.trim() ? obj.author.trim() : undefined,
      tags,
      sourceType,
      code: codeStr,
      url: urlStr,
      baseId: sourceType === "base" ? baseStr : undefined,
      params:
        obj.params && typeof obj.params === "object" && !Array.isArray(obj.params)
          ? (obj.params as Record<string, unknown>)
          : undefined,
      global:
        obj.global && typeof obj.global === "object" && !Array.isArray(obj.global)
          ? (obj.global as Partial<GlobalParams>)
          : undefined,
      stage:
        obj.stage && typeof obj.stage === "object" && !Array.isArray(obj.stage)
          ? (obj.stage as Partial<StageConfig>)
          : undefined,
      playback:
        obj.playback && typeof obj.playback === "object" && !Array.isArray(obj.playback)
          ? (obj.playback as { loopMode?: LoopMode; aFrame?: number | null; bFrame?: number | null; speed?: number })
          : undefined,
      createdAt: now,
      updatedAt: now,
    };

    const entry = await resolveRecordToEntry(record);
    await dbPutExternalEffect(record);
    const item: ExternalLoadedItem = { record, entry };
    set((s) => ({ items: [item, ...s.items] }));
    return item;
  },

  removeExternal: async (id) => {
    await dbDeleteExternalEffect(id);
    unregisterFxById(id);
    set((s) => ({ items: s.items.filter((x) => x.record.id !== id) }));
  },
}));

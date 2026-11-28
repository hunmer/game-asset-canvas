import { create } from "zustand";
import { loadStoreSource, type LoadedStoreBundle } from "../engine/storeLoader";
import { unregisterExternalFxBySource } from "../engine/catalog";

const SOURCES_KEY = "pixelfx.store.sources.v1";

export interface StoreSourceConfig {
  id: string;
  name: string;
  url: string;
  builtin?: boolean;
}

export const DEFAULT_STORE_SOURCES: StoreSourceConfig[] = [
  {
    id: "official-store",
    name: "官方商店",
    url: "/store/categories.json",
    builtin: true,
  },
];

const LEGACY_BUILTIN_IDS = new Set([
  "neon-pack",
  "element-pack",
  "blaze-pack",
  "aura-pack",
]);

function loadSavedSources(): StoreSourceConfig[] {
  try {
    const raw = localStorage.getItem(SOURCES_KEY);
    if (!raw) return DEFAULT_STORE_SOURCES;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr) && arr.length > 0) {
      // Migrate legacy per-pack built-in sources to the unified categories.json source,
      // while preserving any custom user-added store sources.
      const custom = arr.filter(
        (s): s is StoreSourceConfig =>
          !!s &&
          typeof s.id === "string" &&
          typeof s.url === "string" &&
          !s.builtin &&
          !LEGACY_BUILTIN_IDS.has(s.id)
      );
      const merged = [...DEFAULT_STORE_SOURCES, ...custom];
      const changed =
        merged.length !== arr.length ||
        merged.some((m, i) => arr[i]?.id !== m.id || arr[i]?.url !== m.url);
      if (changed) persistSources(merged);
      return merged;
    }
  } catch {
    // ignore
  }
  return DEFAULT_STORE_SOURCES;
}

function persistSources(sources: StoreSourceConfig[]) {
  try {
    localStorage.setItem(SOURCES_KEY, JSON.stringify(sources));
  } catch {
    // ignore
  }
}

export interface SourceRuntimeState {
  status: "idle" | "loading" | "ready" | "error";
  data?: LoadedStoreBundle;
  error?: string;
}

interface StoreSourcesState {
  sources: StoreSourceConfig[];
  selectedSourceId: string; // "__all__" or source.id
  runtime: Record<string, SourceRuntimeState>;

  setSelectedSource: (id: string) => void;
  loadSource: (id: string, force?: boolean) => Promise<void>;
  loadActive: (force?: boolean) => Promise<void>;
  addSource: (input: { name: string; url: string }) => StoreSourceConfig;
  removeSource: (id: string) => void;
  resetDefaultSources: () => void;
}

export const useStoreSources = create<StoreSourcesState>((set, get) => ({
  sources: loadSavedSources(),
  selectedSourceId: "__all__",
  runtime: {},

  setSelectedSource: (id) => {
    set({ selectedSourceId: id });
    void get().loadActive(false);
  },

  loadSource: async (id, force = false) => {
    const src = get().sources.find((s) => s.id === id);
    if (!src) return;
    const cur = get().runtime[id];
    if (!force && (cur?.status === "loading" || cur?.status === "ready")) return;

    set((s) => ({
      runtime: { ...s.runtime, [id]: { ...s.runtime[id], status: "loading", error: undefined } },
    }));

    try {
      const data = await loadStoreSource(src.id, src.name, src.url, force);
      set((s) => ({
        runtime: { ...s.runtime, [id]: { status: "ready", data } },
      }));
    } catch (e) {
      set((s) => ({
        runtime: {
          ...s.runtime,
          [id]: { status: "error", error: e instanceof Error ? e.message : String(e) },
        },
      }));
    }
  },

  loadActive: async (force = false) => {
    const { selectedSourceId, sources, loadSource } = get();
    if (selectedSourceId === "__all__") {
      await Promise.all(sources.map((s) => loadSource(s.id, force)));
    } else {
      await loadSource(selectedSourceId, force);
    }
  },

  addSource: ({ name, url }) => {
    const id = "src_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const entry: StoreSourceConfig = {
      id,
      name: name.trim() || url.trim(),
      url: url.trim(),
      builtin: false,
    };
    const sources = [...get().sources, entry];
    persistSources(sources);
    set({ sources, selectedSourceId: id });
    void get().loadSource(id, true);
    return entry;
  },

  removeSource: (id) => {
    unregisterExternalFxBySource(id);
    const sources = get().sources.filter((s) => s.id !== id);
    persistSources(sources);
    set((s) => {
      const nextRuntime = { ...s.runtime };
      delete nextRuntime[id];
      const selectedSourceId =
        s.selectedSourceId === id ? "__all__" : s.selectedSourceId;
      return { sources, runtime: nextRuntime, selectedSourceId };
    });
  },

  resetDefaultSources: () => {
    persistSources(DEFAULT_STORE_SOURCES);
    set({ sources: DEFAULT_STORE_SOURCES, selectedSourceId: "__all__", runtime: {} });
    void get().loadActive(true);
  },
}));

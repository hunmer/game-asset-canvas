import { create } from "zustand";
import { getFx, FX_MAP } from "../engine/catalog";
import {
  DEFAULT_GLOBAL,
  DEFAULT_STAGE,
  type GlobalParams,
  type LoopMode,
  type Preset,
  type RenderSequence,
  type StageConfig,
} from "../engine/types";
import { buildPresetObject } from "../engine/codegen";
import type { ExternalEffectRecord } from "../engine/externalDb";

const PRESETS_KEY = "pixelfx.presets.v1";
const DRAFT_KEY = "pixelfx.draft.v1";
const THEME_KEY = "pixelfx.theme.v1";
const SFX_KEY = "pixelfx.sfx.v1";
const MAX_HISTORY = 100;

export type ThemeMode = "dark" | "light";

function loadTheme(): ThemeMode {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === "light" || v === "dark") return v;
  } catch {
    // ignore
  }
  return "dark";
}

function applyTheme(theme: ThemeMode) {
  try {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

function loadSfx(): boolean {
  try {
    const v = localStorage.getItem(SFX_KEY);
    if (v === "0") return false;
  } catch {
    // ignore
  }
  return true;
}

const initialTheme = loadTheme();
applyTheme(initialTheme);
const initialSfx = loadSfx();

interface Snapshot {
  params: Record<string, unknown>;
  global: GlobalParams;
}

interface DraftData {
  fxId: string;
  activePresetId: string | null;
  displayName: string;
  params: Record<string, unknown>;
  global: GlobalParams;
  stage: StageConfig;
  loopMode: LoopMode;
  aFrame: number | null;
  bFrame: number | null;
  speed: number;
}

function loadPresets(): Preset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function persistPresets(presets: Preset[]) {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // ignore quota error
  }
}

function loadDraft(): DraftData | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (d && typeof d.fxId === "string" && FX_MAP.has(d.fxId)) return d;
  } catch {
    // ignore
  }
  return null;
}

function persistDraft(d: DraftData) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  } catch {
    // ignore
  }
}

function getHashFxId(): string | null {
  try {
    const h = location.hash;
    const m = h.match(/fx=([^&]+)/);
    if (m) {
      const id = decodeURIComponent(m[1]);
      if (FX_MAP.has(id)) return id;
    }
  } catch {
    // ignore
  }
  return null;
}

function syncHash(fxId: string) {
  try {
    const target = `#fx=${encodeURIComponent(fxId)}`;
    if (location.hash !== target) history.replaceState(null, "", target);
  } catch {
    // ignore
  }
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a as Record<string, unknown>);
    const kb = Object.keys(b as Record<string, unknown>);
    return ka.length === kb.length && ka.every((k) => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
  }
  return false;
}

function makeId(): string {
  return "preset_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
}

const initialHash = getHashFxId();
const initialDraft = initialHash ? null : loadDraft();
const initialFxId = initialHash ?? initialDraft?.fxId ?? (FX_MAP.has("fire/fireball") ? "fire/fireball" : getFx("").id);
const initialFx = getFx(initialFxId);

export interface EditorState {
  // Active effect / preset
  fxId: string;
  activePresetId: string | null;
  displayName: string;
  dirty: boolean;

  // Parameters
  params: Record<string, unknown>;
  global: GlobalParams;
  stage: StageConfig;

  // Playback
  playing: boolean;
  frame: number;
  speed: number;
  loopMode: LoopMode;
  aFrame: number | null;
  bFrame: number | null;

  // Rendered sequence cache
  sequence: RenderSequence | null;
  rendering: boolean;

  // Presets & History
  presets: Preset[];
  past: Snapshot[];
  future: Snapshot[];

  // UI state
  theme: ThemeMode;
  sfxEnabled: boolean;
  exportOpen: boolean;
  activeTab: "params" | "stage" | "code";

  // Actions
  selectEffect: (fxId: string) => void;
  selectExternalEffect: (record: ExternalEffectRecord) => void;
  selectPreset: (presetId: string) => void;
  setParam: (key: string, value: unknown, pushHistory?: boolean) => void;
  resetParam: (key: string) => void;
  resetAllParams: () => void;
  setGlobal: <K extends keyof GlobalParams>(key: K, value: GlobalParams[K], pushHistory?: boolean) => void;
  resetGlobal: () => void;
  setStage: <K extends keyof StageConfig>(key: K, value: StageConfig[K]) => void;
  randomizeSeed: () => void;

  setDisplayName: (name: string) => void;
  savePreset: () => Preset;
  saveAsPreset: (name?: string, desc?: string) => Preset;
  updatePresetInfo: (presetId: string, info: { name: string; desc?: string; syncParams?: boolean }) => void;
  deletePreset: (presetId: string) => void;
  importPresetJson: (raw: string) => { ok: boolean; error?: string };

  setPlaying: (playing: boolean) => void;
  togglePlay: () => void;
  setFrame: (frame: number) => void;
  stepFrame: (delta: number) => void;
  setSpeed: (speed: number) => void;
  setLoopMode: (mode: LoopMode) => void;
  cycleLoopMode: () => void;
  setAFrame: (frame: number | null) => void;
  setBFrame: (frame: number | null) => void;
  clearAB: () => void;

  setSequence: (seq: RenderSequence | null) => void;
  setRendering: (rendering: boolean) => void;
  toggleTheme: () => void;
  toggleSfx: () => void;
  setExportOpen: (open: boolean) => void;
  setActiveTab: (tab: "params" | "stage" | "code") => void;

  undo: () => void;
  redo: () => void;
}

function saveCurrentDraft(s: EditorState) {
  persistDraft({
    fxId: s.fxId,
    activePresetId: s.activePresetId,
    displayName: s.displayName,
    params: s.params,
    global: s.global,
    stage: s.stage,
    loopMode: s.loopMode,
    aFrame: s.aFrame,
    bFrame: s.bFrame,
    speed: s.speed,
  });
}

export const useEditorStore = create<EditorState>((set, get) => ({
  fxId: initialFxId,
  activePresetId: initialDraft?.activePresetId ?? null,
  displayName: initialDraft?.displayName ?? initialFx.name,
  dirty: false,

  params: initialDraft?.params ?? {},
  global: { ...DEFAULT_GLOBAL, ...(initialDraft?.global ?? {}) },
  stage: { ...DEFAULT_STAGE, bg: initialFx.meta.bg, ...(initialDraft?.stage ?? {}) },

  playing: true,
  frame: 0,
  speed: initialDraft?.speed ?? 1,
  loopMode: initialDraft?.loopMode ?? "loop",
  aFrame: initialDraft?.aFrame ?? null,
  bFrame: initialDraft?.bFrame ?? null,

  sequence: null,
  rendering: false,

  presets: loadPresets(),
  past: [],
  future: [],

  theme: initialTheme,
  sfxEnabled: initialSfx,
  exportOpen: false,
  activeTab: "params",

  selectEffect: (fxId) => {
    const fx = getFx(fxId);
    syncHash(fx.id);
    set((s) => {
      const next: Partial<EditorState> = {
        fxId: fx.id,
        activePresetId: null,
        displayName: fx.name,
        dirty: false,
        params: {},
        global: { ...DEFAULT_GLOBAL },
        stage: { ...s.stage, bg: fx.meta.bg },
        frame: 0,
        aFrame: null,
        bFrame: null,
        loopMode: "loop",
        playing: true,
        past: [],
        future: [],
      };
      const merged = { ...s, ...next };
      saveCurrentDraft(merged);
      return next;
    });
  },

  selectExternalEffect: (record) => {
    const fx = getFx(record.id);
    syncHash(fx.id);
    set((s) => {
      const next: Partial<EditorState> = {
        fxId: fx.id,
        activePresetId: null,
        displayName: record.name || fx.name,
        dirty: false,
        params: structuredClone(record.params ?? {}),
        global: { ...DEFAULT_GLOBAL, ...(record.global ?? {}) },
        stage: { ...DEFAULT_STAGE, ...(record.stage ?? {}), bg: record.stage?.bg ?? fx.meta.bg },
        frame: record.playback?.aFrame ?? 0,
        loopMode: record.playback?.loopMode ?? "loop",
        aFrame: record.playback?.aFrame ?? null,
        bFrame: record.playback?.bFrame ?? null,
        speed: record.playback?.speed ?? 1,
        playing: true,
        past: [],
        future: [],
      };
      const merged = { ...s, ...next };
      saveCurrentDraft(merged);
      return next;
    });
  },

  selectPreset: (presetId) => {
    const preset = get().presets.find((p) => p.id === presetId);
    if (!preset) return;
    const fx = getFx(preset.base);
    syncHash(fx.id);
    set((s) => {
      const next: Partial<EditorState> = {
        fxId: fx.id,
        activePresetId: preset.id,
        displayName: preset.name,
        dirty: false,
        params: structuredClone(preset.params ?? {}),
        global: { ...DEFAULT_GLOBAL, ...(preset.global ?? {}) },
        stage: { ...DEFAULT_STAGE, ...(preset.stage ?? {}), bg: preset.stage?.bg ?? fx.meta.bg },
        frame: preset.playback?.aFrame ?? 0,
        loopMode: preset.playback?.loopMode ?? "loop",
        aFrame: preset.playback?.aFrame ?? null,
        bFrame: preset.playback?.bFrame ?? null,
        speed: preset.playback?.speed ?? 1,
        playing: true,
        past: [],
        future: [],
      };
      const merged = { ...s, ...next };
      saveCurrentDraft(merged);
      return next;
    });
  },

  setParam: (key, value, pushHistory = true) => {
    const s = get();
    const fx = getFx(s.fxId);
    const def = fx.meta.options?.[key];
    const nextParams = { ...s.params };
    if (deepEqual(value, def)) {
      delete nextParams[key];
    } else {
      nextParams[key] = value;
    }
    const past = pushHistory
      ? [...s.past.slice(-(MAX_HISTORY - 1)), { params: structuredClone(s.params), global: { ...s.global } }]
      : s.past;
    set({ params: nextParams, dirty: true, past, future: pushHistory ? [] : s.future });
    saveCurrentDraft(get());
  },

  resetParam: (key) => {
    const s = get();
    if (!(key in s.params)) return;
    const nextParams = { ...s.params };
    delete nextParams[key];
    const past = [...s.past.slice(-(MAX_HISTORY - 1)), { params: structuredClone(s.params), global: { ...s.global } }];
    set({ params: nextParams, dirty: true, past, future: [] });
    saveCurrentDraft(get());
  },

  resetAllParams: () => {
    const s = get();
    const past = [...s.past.slice(-(MAX_HISTORY - 1)), { params: structuredClone(s.params), global: { ...s.global } }];
    set({ params: {}, global: { ...DEFAULT_GLOBAL }, dirty: true, past, future: [] });
    saveCurrentDraft(get());
  },

  setGlobal: (key, value, pushHistory = true) => {
    const s = get();
    if (s.global[key] === value) return;
    const past = pushHistory
      ? [...s.past.slice(-(MAX_HISTORY - 1)), { params: structuredClone(s.params), global: { ...s.global } }]
      : s.past;
    set({ global: { ...s.global, [key]: value }, dirty: true, past, future: pushHistory ? [] : s.future });
    saveCurrentDraft(get());
  },

  resetGlobal: () => {
    const s = get();
    const past = [...s.past.slice(-(MAX_HISTORY - 1)), { params: structuredClone(s.params), global: { ...s.global } }];
    set({ global: { ...DEFAULT_GLOBAL }, dirty: true, past, future: [] });
    saveCurrentDraft(get());
  },

  setStage: (key, value) => {
    set((s) => {
      const stage = { ...s.stage, [key]: value };
      const next = { ...s, stage };
      saveCurrentDraft(next);
      return { stage };
    });
  },

  randomizeSeed: () => {
    const seed = 1 + Math.floor(Math.random() * 9999);
    get().setParam("seed", seed, true);
  },

  setDisplayName: (rawName) => {
    const name = rawName.trim();
    if (!name) return;
    const s = get();
    if (s.activePresetId) {
      const presets = s.presets.map((p) =>
        p.id === s.activePresetId ? { ...p, name, updatedAt: Date.now() } : p
      );
      persistPresets(presets);
      set({ displayName: name, presets });
      saveCurrentDraft(get());
    } else {
      // Renaming a built-in effect automatically saves it as a preset
      const preset = buildPresetObject({
        id: makeId(),
        name,
        base: s.fxId,
        params: s.params,
        global: s.global,
        stage: s.stage,
        loopMode: s.loopMode,
        aFrame: s.aFrame,
        bFrame: s.bFrame,
        speed: s.speed,
      });
      const presets = [preset, ...s.presets];
      persistPresets(presets);
      set({ displayName: name, activePresetId: preset.id, dirty: false, presets });
      saveCurrentDraft(get());
    }
  },

  savePreset: () => {
    const s = get();
    if (s.activePresetId) {
      const existing = s.presets.find((p) => p.id === s.activePresetId);
      const updated = buildPresetObject({
        id: s.activePresetId,
        name: s.displayName,
        desc: existing?.desc,
        base: s.fxId,
        params: s.params,
        global: s.global,
        stage: s.stage,
        loopMode: s.loopMode,
        aFrame: s.aFrame,
        bFrame: s.bFrame,
        speed: s.speed,
      });
      const presets = s.presets.map((p) => (p.id === s.activePresetId ? updated : p));
      persistPresets(presets);
      set({ presets, dirty: false });
      saveCurrentDraft(get());
      return updated;
    }
    return s.saveAsPreset(`${s.displayName} (自定义)`);
  },

  saveAsPreset: (customName, desc) => {
    const s = get();
    const name = (customName ?? `${s.displayName} 副本`).trim() || s.displayName;
    const preset = buildPresetObject({
      id: makeId(),
      name,
      desc,
      base: s.fxId,
      params: s.params,
      global: s.global,
      stage: s.stage,
      loopMode: s.loopMode,
      aFrame: s.aFrame,
      bFrame: s.bFrame,
      speed: s.speed,
    });
    const presets = [preset, ...s.presets];
    persistPresets(presets);
    set({ presets, activePresetId: preset.id, displayName: name, dirty: false });
    saveCurrentDraft(get());
    return preset;
  },

  updatePresetInfo: (presetId, info) => {
    const s = get();
    const name = info.name.trim();
    if (!name) return;
    const desc = info.desc?.trim() || undefined;
    const isCurrent = s.activePresetId === presetId;
    const presets = s.presets.map((p) => {
      if (p.id !== presetId) return p;
      if (isCurrent && info.syncParams) {
        return buildPresetObject({
          id: p.id,
          name,
          desc,
          base: s.fxId,
          params: s.params,
          global: s.global,
          stage: s.stage,
          loopMode: s.loopMode,
          aFrame: s.aFrame,
          bFrame: s.bFrame,
          speed: s.speed,
        });
      }
      const next: Preset = { ...p, name, updatedAt: Date.now() };
      if (desc) next.desc = desc;
      else delete next.desc;
      return next;
    });
    persistPresets(presets);
    set({
      presets,
      ...(isCurrent ? { displayName: name, ...(info.syncParams ? { dirty: false } : {}) } : {}),
    });
    saveCurrentDraft(get());
  },

  deletePreset: (presetId) => {
    const s = get();
    const presets = s.presets.filter((p) => p.id !== presetId);
    persistPresets(presets);
    if (s.activePresetId === presetId) {
      const fx = getFx(s.fxId);
      set({
        presets,
        activePresetId: null,
        displayName: fx.name,
        dirty: false,
        params: {},
        global: { ...DEFAULT_GLOBAL },
        past: [],
        future: [],
      });
    } else {
      set({ presets });
    }
    saveCurrentDraft(get());
  },

  importPresetJson: (raw) => {
    try {
      const obj = JSON.parse(raw);
      if (!obj || typeof obj.base !== "string" || !FX_MAP.has(obj.base)) {
        return { ok: false, error: `未知的基础特效: ${obj?.base ?? "(空)"}` };
      }
      const preset: Preset = buildPresetObject({
        id: makeId(),
        name: typeof obj.name === "string" && obj.name.trim() ? obj.name.trim() : getFx(obj.base).name + " (导入)",
        desc: typeof obj.desc === "string" ? obj.desc : undefined,
        base: obj.base,
        params: obj.params && typeof obj.params === "object" ? obj.params : {},
        global: { ...DEFAULT_GLOBAL, ...(obj.global ?? {}) },
        stage: { ...DEFAULT_STAGE, bg: getFx(obj.base).meta.bg, ...(obj.stage ?? {}) },
        loopMode: obj.playback?.loopMode ?? "loop",
        aFrame: obj.playback?.aFrame ?? null,
        bFrame: obj.playback?.bFrame ?? null,
        speed: obj.playback?.speed ?? 1,
      });
      const presets = [preset, ...get().presets];
      persistPresets(presets);
      set({ presets });
      get().selectPreset(preset.id);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "JSON 解析失败" };
    }
  },

  setPlaying: (playing) => set({ playing }),
  togglePlay: () => {
    const s = get();
    if (!s.playing && s.sequence && s.loopMode === "once" && s.frame >= s.sequence.n - 1) {
      set({ frame: 0, playing: true });
    } else {
      set({ playing: !s.playing });
    }
  },
  setFrame: (frame) => {
    const n = get().sequence?.n ?? 1;
    const clamped = Math.max(0, Math.min(Math.max(0, n - 1), Math.round(frame)));
    set({ frame: clamped });
  },
  stepFrame: (delta) => {
    const s = get();
    const n = s.sequence?.n ?? 1;
    if (n <= 0) return;
    let next = s.frame + delta;
    if (next < 0) next = n - 1;
    if (next >= n) next = 0;
    set({ playing: false, frame: next });
  },
  setSpeed: (speed) => set({ speed }),
  setLoopMode: (loopMode) => {
    set({ loopMode });
    if (loopMode === "ab") {
      const s = get();
      const n = s.sequence?.n ?? 1;
      if (s.aFrame === null && s.bFrame === null && n > 1) {
        set({ aFrame: 0, bFrame: n - 1 });
      }
    }
  },
  cycleLoopMode: () => {
    const order: LoopMode[] = ["loop", "ab", "once"];
    const cur = get().loopMode;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    get().setLoopMode(next);
  },
  setAFrame: (aFrame) => {
    const s = get();
    const n = s.sequence?.n ?? 1;
    if (aFrame === null) {
      set({ aFrame: null });
      return;
    }
    const clamped = Math.max(0, Math.min(n - 1, Math.round(aFrame)));
    let bFrame = s.bFrame;
    if (bFrame !== null && clamped > bFrame) bFrame = clamped;
    set({ aFrame: clamped, bFrame, loopMode: "ab" });
  },
  setBFrame: (bFrame) => {
    const s = get();
    const n = s.sequence?.n ?? 1;
    if (bFrame === null) {
      set({ bFrame: null });
      return;
    }
    const clamped = Math.max(0, Math.min(n - 1, Math.round(bFrame)));
    let aFrame = s.aFrame;
    if (aFrame !== null && clamped < aFrame) aFrame = clamped;
    set({ bFrame: clamped, aFrame, loopMode: "ab" });
  },
  clearAB: () => set({ aFrame: null, bFrame: null, loopMode: "loop" }),

  setSequence: (sequence) => {
    set((s) => {
      if (!sequence) return { sequence: null };
      const maxIdx = Math.max(0, sequence.n - 1);
      const frame = Math.min(s.frame, maxIdx);
      const aFrame = s.aFrame !== null ? Math.min(s.aFrame, maxIdx) : null;
      const bFrame = s.bFrame !== null ? Math.min(s.bFrame, maxIdx) : null;
      return { sequence, frame, aFrame, bFrame };
    });
  },
  setRendering: (rendering) => set({ rendering }),
  toggleTheme: () => {
    const next: ThemeMode = get().theme === "dark" ? "light" : "dark";
    applyTheme(next);
    set({ theme: next });
  },
  toggleSfx: () => {
    const next = !get().sfxEnabled;
    try {
      localStorage.setItem(SFX_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
    set({ sfxEnabled: next });
  },
  setExportOpen: (exportOpen) => set({ exportOpen }),
  setActiveTab: (activeTab) => set({ activeTab }),

  undo: () => {
    const s = get();
    if (!s.past.length) return;
    const prev = s.past[s.past.length - 1];
    const future = [{ params: structuredClone(s.params), global: { ...s.global } }, ...s.future.slice(0, MAX_HISTORY - 1)];
    set({
      params: prev.params,
      global: prev.global,
      past: s.past.slice(0, -1),
      future,
      dirty: true,
    });
    saveCurrentDraft(get());
  },

  redo: () => {
    const s = get();
    if (!s.future.length) return;
    const next = s.future[0];
    const past = [...s.past.slice(-(MAX_HISTORY - 1)), { params: structuredClone(s.params), global: { ...s.global } }];
    set({
      params: next.params,
      global: next.global,
      past,
      future: s.future.slice(1),
      dirty: true,
    });
    saveCurrentDraft(get());
  },
}));

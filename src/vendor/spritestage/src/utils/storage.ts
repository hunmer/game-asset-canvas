import type {
  GridConfig,
  PersistedWorkspaceState,
  SpriteAction,
  StageConfig,
  StagePreset,
} from '../types/sprite';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const WORKSPACE_STORAGE_KEY = 'spritestage:workspace:v1';
const LEGACY_PRESETS_STORAGE_KEY = 'spritestage:presets:v1';
export const PRESETS_STORAGE_KEY = 'spritestage:presets:v2';

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isValidGrid(grid: unknown): grid is GridConfig {
  if (!grid || typeof grid !== 'object') return false;
  const g = grid as Record<string, unknown>;
  return (
    typeof g.cols === 'number' &&
    Number.isFinite(g.cols) &&
    g.cols >= 1 &&
    g.cols <= 64 &&
    typeof g.rows === 'number' &&
    Number.isFinite(g.rows) &&
    g.rows >= 1 &&
    g.rows <= 64
  );
}

function sanitizeAction(raw: unknown): SpriteAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  if (typeof a.id !== 'string' || typeof a.name !== 'string') return null;
  const validBindings = new Set([
    'idle',
    'move_up',
    'move_down',
    'move_left',
    'move_right',
    'move_up_left',
    'move_up_right',
    'move_down_left',
    'move_down_right',
    'jump',
    'skill',
  ]);
  if (typeof a.binding !== 'string' || !validBindings.has(a.binding)) return null;
  const startFrame = typeof a.startFrame === 'number' && Number.isFinite(a.startFrame) ? Math.max(0, Math.floor(a.startFrame)) : 0;
  const endFrame = typeof a.endFrame === 'number' && Number.isFinite(a.endFrame) ? Math.max(0, Math.floor(a.endFrame)) : startFrame;

  return {
    id: a.id,
    name: a.name,
    binding: a.binding as SpriteAction['binding'],
    hotkey: typeof a.hotkey === 'string' ? a.hotkey : undefined,
    startFrame,
    endFrame,
    fps: typeof a.fps === 'number' && Number.isFinite(a.fps) && a.fps > 0 ? a.fps : undefined,
    loop: Boolean(a.loop),
    flipX: Boolean(a.flipX),
  };
}

export function loadWorkspaceState(
  defaults: PersistedWorkspaceState,
  storage: StorageLike | null = getDefaultStorage()
): PersistedWorkspaceState {
  if (!storage) return defaults;
  try {
    const raw = storage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspaceState>;
    const grid = isValidGrid(parsed.grid) ? parsed.grid : defaults.grid;
    const actions = Array.isArray(parsed.actions)
      ? parsed.actions.map(sanitizeAction).filter((a): a is SpriteAction => a !== null)
      : defaults.actions;

    const mergedConfig: StageConfig = {
      ...defaults.config,
      ...(parsed.config && typeof parsed.config === 'object' ? parsed.config : {}),
    };
    // Never restore 'image' background without a loaded custom background image
    if (mergedConfig.background === 'image') {
      mergedConfig.background = defaults.config.background;
    }

    return { grid, actions, config: mergedConfig };
  } catch {
    return defaults;
  }
}

export function saveWorkspaceState(
  state: PersistedWorkspaceState,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    const toSave: PersistedWorkspaceState = {
      grid: state.grid,
      actions: state.actions,
      config: {
        ...state.config,
        background: state.config.background === 'image' ? 'grid' : state.config.background,
      },
    };
    storage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(toSave));
    return true;
  } catch {
    return false;
  }
}

export function loadPresets(
  defaultPresets: StagePreset[],
  storage: StorageLike | null = getDefaultStorage(),
  addedPresets: StagePreset[] = []
): StagePreset[] {
  const defaults = [...defaultPresets, ...addedPresets];
  if (!storage) return defaults;
  try {
    const current = storage.getItem(PRESETS_STORAGE_KEY);
    const raw = current ?? storage.getItem(LEGACY_PRESETS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaults;
    const presets = parsed
      .filter(
        (p): p is StagePreset =>
          Boolean(p) &&
          typeof p === 'object' &&
          typeof p.id === 'string' &&
          typeof p.name === 'string' &&
          isValidGrid(p.grid) &&
          Array.isArray(p.actions) &&
          Boolean(p.config) &&
          typeof p.config === 'object'
      )
      .map((p) => ({
        ...p,
        actions: p.actions.map(sanitizeAction).filter((a): a is SpriteAction => a !== null),
      }));
    if (current !== null) return presets;
    return [...presets, ...addedPresets.filter((preset) => !presets.some(({ id }) => id === preset.id))];
  } catch {
    return defaults;
  }
}

export function savePresets(
  presets: StagePreset[],
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
    return true;
  } catch {
    return false;
  }
}

export function createPresetSnapshot(
  name: string,
  grid: GridConfig,
  actions: SpriteAction[],
  config: StageConfig,
  now = Date.now()
): StagePreset {
  return {
    id: `preset_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim(),
    grid: { ...grid },
    actions: actions.map((a) => ({ ...a })),
    config: {
      ...config,
      background: config.background === 'image' ? 'grid' : config.background,
    },
    updatedAt: now,
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPresetSnapshot,
  loadPresets,
  loadWorkspaceState,
  PRESETS_STORAGE_KEY,
  savePresets,
  saveWorkspaceState,
  type StorageLike,
  WORKSPACE_STORAGE_KEY,
} from './storage';
import type { PersistedWorkspaceState, StagePreset } from '../types/sprite';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

const defaults: PersistedWorkspaceState = {
  grid: { cols: 8, rows: 6 },
  actions: [
    { id: 'a1', name: '待机', binding: 'idle', startFrame: 0, endFrame: 3, fps: 6, loop: true, flipX: false },
  ],
  config: {
    fps: 10,
    moveSpeed: 220,
    scale: 2.5,
    background: 'grid',
    backgroundFit: 'cover',
    pixelated: true,
    autoFlipX: true,
    showGridOverlay: false,
    showOrigin: false,
    showFootShadow: true,
    footLineY: 0.92,
  },
};

test('saveWorkspaceState and loadWorkspaceState persist grid rows/cols and empty action lists', () => {
  const mem = createMemoryStorage();
  const saved: PersistedWorkspaceState = {
    grid: { cols: 4, rows: 5 },
    actions: [],
    config: { ...defaults.config, fps: 14, background: 'studio' },
  };
  assert.equal(saveWorkspaceState(saved, mem), true);

  const loaded = loadWorkspaceState(defaults, mem);
  assert.deepEqual(loaded.grid, { cols: 4, rows: 5 });
  assert.deepEqual(loaded.actions, []);
  assert.equal(loaded.config.fps, 14);
  assert.equal(loaded.config.background, 'studio');
});

test('loadWorkspaceState falls back gracefully on corrupted JSON', () => {
  const mem = createMemoryStorage();
  mem.setItem(WORKSPACE_STORAGE_KEY, '{broken json');
  const loaded = loadWorkspaceState(defaults, mem);
  assert.deepEqual(loaded.grid, defaults.grid);
  assert.equal(loaded.actions.length, 1);
});

test('presets save, load, update, and clone snapshots cleanly', () => {
  const mem = createMemoryStorage();
  const p1 = createPresetSnapshot('测试预设', { cols: 6, rows: 4 }, defaults.actions, defaults.config, 1000);
  const p2 = createPresetSnapshot('预设二', { cols: 8, rows: 6 }, [], { ...defaults.config, moveSpeed: 300 }, 2000);

  // Mutating original action should not mutate saved snapshot
  const clonedInput = [{ ...defaults.actions[0] }];
  const p3 = createPresetSnapshot('独立快照', { cols: 8, rows: 6 }, clonedInput, defaults.config, 3000);
  clonedInput[0].name = '被修改';
  assert.equal(p3.actions[0].name, '待机');

  assert.equal(savePresets([p1, p2, p3], mem), true);
  const loaded: StagePreset[] = loadPresets([], mem);
  assert.equal(loaded.length, 3);
  assert.equal(loaded[0].name, '测试预设');
  assert.deepEqual(loaded[0].grid, { cols: 6, rows: 4 });
  assert.equal(loaded[1].config.moveSpeed, 300);

  // Corrupted presets fallback
  mem.setItem(PRESETS_STORAGE_KEY, 'not-an-array');
  assert.equal(loadPresets([p1], mem).length, 1);
});

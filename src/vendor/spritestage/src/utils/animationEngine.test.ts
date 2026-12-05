import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBackgroundDrawRect,
  computePickedRange,
  getFrameRect,
  getNormalizedRange,
  getPlayableFrames,
  resolveMovementVector,
  stepStageSimulation,
  triggerJumpState,
  triggerSkillState,
} from './animationEngine';
import type { SpriteAction, StageConfig, StageRuntimeState } from '../types/sprite';

const baseConfig: StageConfig = {
  fps: 10,
  moveSpeed: 200,
  scale: 2,
  background: 'grid',
  backgroundFit: 'cover',
  pixelated: true,
  autoFlipX: true,
  showGridOverlay: false,
  showOrigin: false,
  showFootShadow: true,
  footLineY: 0.92,
};

const sampleActions: SpriteAction[] = [
  { id: 'idle', name: '待机', binding: 'idle', startFrame: 0, endFrame: 3, fps: 10, loop: true, flipX: false },
  { id: 'right', name: '右走', binding: 'move_right', startFrame: 8, endFrame: 11, fps: 10, loop: true, flipX: false },
  { id: 'jump', name: '跳跃', binding: 'jump', startFrame: 4, endFrame: 7, fps: 10, loop: false, flipX: false },
  { id: 'slash', name: '斩击', binding: 'skill', hotkey: 'j', startFrame: 16, endFrame: 18, fps: 10, loop: false, flipX: false },
];

const initialState: StageRuntimeState = {
  x: 200,
  y: 200,
  z: 0,
  vz: 0,
  currentActionId: 'idle',
  activeSkillId: null,
  frameIndex: 0,
  frameTimerMs: 0,
  flipX: false,
  facing: 'down',
  isMoving: false,
  manualPreviewFrame: null,
  moveTarget: null,
  previewLoopActionId: null,
};

test('resolveMovementVector normalizes diagonal movement speed', () => {
  const vec = resolveMovementVector(new Set(['w', 'd']));
  assert.ok(Math.abs(vec.vx - Math.SQRT1_2) < 1e-6);
  assert.ok(Math.abs(vec.vy + Math.SQRT1_2) < 1e-6);
  assert.equal(vec.primaryDir, 'up_right');

  const cancelled = resolveMovementVector(new Set(['a', 'd']));
  assert.equal(cancelled.vx, 0);
  assert.equal(cancelled.vy, 0);
  assert.equal(cancelled.primaryDir, null);
});

test('resolveMovementVector reports 8-way diagonal primaryDir when two walk keys are held', () => {
  assert.equal(resolveMovementVector(new Set(['w', 'a'])).primaryDir, 'up_left');
  assert.equal(resolveMovementVector(new Set(['s', 'd'])).primaryDir, 'down_right');
  assert.equal(resolveMovementVector(new Set(['s', 'a'])).primaryDir, 'down_left');
  // Arrow-key aliases combine with WASD too
  assert.equal(resolveMovementVector(new Set(['arrowup', 'd'])).primaryDir, 'up_right');
  // Single keys keep axis directions
  assert.equal(resolveMovementVector(new Set(['w'])).primaryDir, 'up');
  assert.equal(resolveMovementVector(new Set(['d'])).primaryDir, 'right');
});

test('stepStageSimulation plays a diagonal-bound action when two walk keys are held', () => {
  const bounds = { width: 400, height: 400 };
  const diagonalActions: SpriteAction[] = [
    ...sampleActions,
    { id: 'up_right_walk', name: '右上走', binding: 'move_up_right', startFrame: 20, endFrame: 23, fps: 10, loop: true, flipX: false },
  ];

  const s = stepStageSimulation(
    initialState,
    diagonalActions,
    baseConfig,
    24,
    new Set(['w', 'd']),
    100,
    bounds,
    true
  );

  assert.equal(s.currentActionId, 'up_right_walk');
  // Diagonal collapses facing onto its horizontal component for auto-flip semantics
  assert.equal(s.facing, 'right');
  assert.equal(s.flipX, false);
  assert.ok(Math.abs(s.x - (200 + Math.SQRT1_2 * 200 * 0.1)) < 1e-6);
  assert.ok(Math.abs(s.y - (200 - Math.SQRT1_2 * 200 * 0.1)) < 1e-6);
});

test('stepStageSimulation falls back to the horizontal action when no diagonal binding exists', () => {
  const bounds = { width: 400, height: 400 };
  const s = stepStageSimulation(
    initialState,
    sampleActions,
    baseConfig,
    24,
    new Set(['w', 'd']),
    100,
    bounds,
    true
  );

  // Legacy behaviour preserved: W+D without a move_up_right action plays move_right
  assert.equal(s.currentActionId, 'right');
  assert.equal(s.facing, 'right');
  assert.equal(s.frameIndex, 9);
});

test('getFrameRect slices uniform grid and explicit atlas rects accurately', () => {
  const r = getFrameRect(9, 512, 384, { cols: 8, rows: 6 });
  assert.deepEqual(r, { sx: 64, sy: 64, sw: 64, sh: 64 });

  const custom = getFrameRect(
    1,
    512,
    384,
    { cols: 8, rows: 6 },
    [
      { x: 0, y: 0, w: 32, h: 32 },
      { x: 40, y: 12, w: 48, h: 64 },
    ]
  );
  assert.deepEqual(custom, { sx: 40, sy: 12, sw: 48, sh: 64 });
});

test('getNormalizedRange clamps reversed and out-of-bounds indices', () => {
  const range = getNormalizedRange(
    { id: 'x', name: 'x', binding: 'idle', startFrame: 50, endFrame: 5, loop: true, flipX: false },
    16
  );
  assert.deepEqual(range, { start: 5, end: 15, count: 11 });
});

test('stepStageSimulation moves character with WASD and auto-flips left when only right action exists', () => {
  const bounds = { width: 400, height: 400 };
  const s1 = stepStageSimulation(
    initialState,
    sampleActions,
    baseConfig,
    24,
    new Set(['a']),
    100,
    bounds,
    true
  );

  assert.equal(s1.currentActionId, 'right');
  assert.equal(s1.flipX, true);
  assert.equal(s1.x, 180);
  assert.equal(s1.frameIndex, 9); // starts at 8 on action switch, then advances 1 frame at 10fps in 100ms
});

test('skill trigger plays to completion and returns to idle automatically', () => {
  const bounds = { width: 400, height: 400 };
  const skill = sampleActions[3];
  let s = triggerSkillState(initialState, skill, 24);
  assert.equal(s.activeSkillId, 'slash');
  assert.equal(s.frameIndex, 16);

  // Step 100ms -> frame 17
  s = stepStageSimulation(s, sampleActions, baseConfig, 24, new Set(), 100, bounds, true);
  assert.equal(s.activeSkillId, 'slash');
  assert.equal(s.frameIndex, 17);

  // Step 100ms -> frame 18
  s = stepStageSimulation(s, sampleActions, baseConfig, 24, new Set(), 100, bounds, true);
  assert.equal(s.activeSkillId, 'slash');
  assert.equal(s.frameIndex, 18);

  // Step 100ms -> finishes non-looping skill and returns to idle frame 0
  s = stepStageSimulation(s, sampleActions, baseConfig, 24, new Set(), 100, bounds, true);
  assert.equal(s.activeSkillId, null);
  assert.equal(s.currentActionId, 'idle');
  assert.equal(s.frameIndex, 0);
});

test('computeBackgroundDrawRect calculates cover and contain rects accurately', () => {
  const cover = computeBackgroundDrawRect(800, 600, 400, 200, 'cover');
  assert.deepEqual(cover, { dx: -200, dy: 0, dw: 1200, dh: 600 });

  const contain = computeBackgroundDrawRect(800, 600, 400, 200, 'contain');
  assert.deepEqual(contain, { dx: 0, dy: 100, dw: 800, dh: 400 });
});

test('computePickedRange sets start then end frame including reverse clicks', () => {
  const step1 = computePickedRange(10, 'start', 0, 48);
  assert.deepEqual(step1, { startFrame: 10, endFrame: 10, nextStep: 'end' });

  const step2Forward = computePickedRange(15, 'end', step1.startFrame, 48);
  assert.deepEqual(step2Forward, { startFrame: 10, endFrame: 15, nextStep: 'start' });

  const step2Reverse = computePickedRange(4, 'end', step1.startFrame, 48);
  assert.deepEqual(step2Reverse, { startFrame: 4, endFrame: 10, nextStep: 'start' });
});

test('stepStageSimulation handles empty actions list safely', () => {
  const next = stepStageSimulation(
    initialState,
    [],
    baseConfig,
    24,
    new Set(['d']),
    100,
    { width: 400, height: 400 },
    true
  );
  assert.equal(next.currentActionId, null);
  assert.equal(next.x, 220);
});

test('triggerJumpState launches parabolic jump arc, allows air movement, and lands back to idle', () => {
  const bounds = { width: 400, height: 400 };
  const jumpAction = sampleActions[2];
  let s = triggerJumpState(initialState, jumpAction, 24);
  assert.equal(s.currentActionId, 'jump');
  assert.ok(s.vz > 0);

  // Mid-air step while moving right
  s = stepStageSimulation(s, sampleActions, baseConfig, 24, new Set(['d']), 100, bounds, true);
  assert.equal(s.currentActionId, 'jump');
  assert.ok(s.z > 20);
  assert.equal(s.x, 220);

  // Double-jump ignored while airborne
  const ignored = triggerJumpState(s, jumpAction, 24);
  assert.equal(ignored, s);

  // Simulate until landed (~700ms total)
  for (let i = 0; i < 8; i++) {
    s = stepStageSimulation(s, sampleActions, baseConfig, 24, new Set(), 100, bounds, true);
  }
  assert.equal(s.z, 0);
  assert.equal(s.vz, 0);
  assert.equal(s.currentActionId, 'idle');
});

test('getPlayableFrames removes blank frames and falls back to start when all blank', () => {
  const action: SpriteAction = {
    id: 'a', name: 'a', binding: 'idle', startFrame: 2, endFrame: 7, loop: true, flipX: false,
  };
  const playable = getPlayableFrames(action, 48, new Set([3, 5, 7]));
  assert.deepEqual(playable, [2, 4, 6]);

  // Without blank set: full range
  assert.deepEqual(getPlayableFrames(action, 48), [2, 3, 4, 5, 6, 7]);

  // Entirely blank range falls back to [start]
  assert.deepEqual(getPlayableFrames(action, 48, new Set([2, 3, 4, 5, 6, 7])), [2]);
});

test('stepStageSimulation skips blank frames during playback', () => {
  const bounds = { width: 400, height: 400 };
  const blank = new Set([1, 3]); // idle 0-3 with frames 1 and 3 blank
  const s1 = stepStageSimulation(
    initialState,
    sampleActions,
    baseConfig,
    24,
    new Set(),
    100,
    bounds,
    true,
    blank
  );
  // idle starts at frame 0, 100ms at 10fps advances one step -> frame 2 (skips 1)
  assert.equal(s1.currentActionId, 'idle');
  assert.equal(s1.frameIndex, 2);

  const s2 = stepStageSimulation(s1, sampleActions, baseConfig, 24, new Set(), 100, bounds, true, blank);
  // loops back to frame 0 (frame 3 blank, wraps to start)
  assert.equal(s2.frameIndex, 0);
});

test('triggerSkillState snaps skill start onto first non-blank frame', () => {
  const blank = new Set([16, 17]);
  const skill = sampleActions[3]; // slash 16-18
  const s = triggerSkillState(initialState, skill, 24, blank);
  assert.equal(s.frameIndex, 18);
  assert.equal(s.activeSkillId, 'slash');
});

test('stepStageSimulation walks toward a click-to-walk moveTarget and keeps it until arrival', () => {
  const bounds = { width: 400, height: 400 };
  const state: StageRuntimeState = { ...initialState, moveTarget: { x: 400, y: 200 } };

  const s = stepStageSimulation(
    { ...state },
    sampleActions,
    baseConfig,
    24,
    new Set<string>(),
    100,
    bounds,
    true
  );

  assert.equal(s.x, 220); // 200px/s * 0.1s toward the target
  assert.equal(s.y, 200);
  assert.ok(s.isMoving);
  assert.equal(s.currentActionId, 'right');
  assert.deepEqual(s.moveTarget, { x: 400, y: 200 });
});

test('stepStageSimulation snaps onto the moveTarget and clears it when within one step', () => {
  const bounds = { width: 400, height: 400 };
  const state: StageRuntimeState = { ...initialState, moveTarget: { x: 210, y: 200 } };

  const s = stepStageSimulation(
    { ...state },
    sampleActions,
    baseConfig,
    24,
    new Set<string>(),
    100,
    bounds,
    true
  );

  assert.equal(s.x, 210);
  assert.equal(s.y, 200);
  assert.equal(s.moveTarget, null);
  assert.equal(s.isMoving, false);
  assert.equal(s.currentActionId, 'idle');
});

test('stepStageSimulation cancels moveTarget navigation when a walk key is pressed', () => {
  const bounds = { width: 400, height: 400 };
  const state: StageRuntimeState = { ...initialState, moveTarget: { x: 380, y: 380 } };

  const s = stepStageSimulation(
    { ...state },
    sampleActions,
    baseConfig,
    24,
    new Set(['d']),
    100,
    bounds,
    true
  );

  assert.equal(s.moveTarget, null);
  assert.ok(s.x > 200); // keyboard vector applied instead
  assert.equal(s.currentActionId, 'right');
});

test('stepStageSimulation auto-walk uses 8-way primaryDir so diagonal bindings play', () => {
  const bounds = { width: 600, height: 600 };
  const diagonalActions: SpriteAction[] = [
    ...sampleActions,
    { id: 'up_right_walk', name: '右上走', binding: 'move_up_right', startFrame: 20, endFrame: 23, fps: 10, loop: true, flipX: false },
  ];
  const state: StageRuntimeState = { ...initialState, x: 300, y: 300, moveTarget: { x: 500, y: 100 } };

  const s = stepStageSimulation(
    { ...state },
    diagonalActions,
    baseConfig,
    24,
    new Set<string>(),
    100,
    bounds,
    true
  );

  assert.equal(s.currentActionId, 'up_right_walk');
  assert.equal(s.facing, 'right');
  assert.ok(s.x > 300 && s.y < 300);
  const len = Math.hypot(s.x - 300, s.y - 300);
  assert.ok(Math.abs(len - 20) < 1e-6); // full moveSpeed toward the target
});

test('preview loop pins the auditioned action and replays after a 2s hold on the last frame', () => {
  const bounds = { width: 400, height: 400 };
  // 试播斩击（skill、loop=false、帧 16-18，fps 10 → 每帧 100ms）
  let s: StageRuntimeState = {
    ...initialState,
    currentActionId: 'slash',
    activeSkillId: 'slash',
    frameIndex: 16,
    frameTimerMs: 0,
    previewLoopActionId: 'slash',
  };

  s = stepStageSimulation(s, sampleActions, baseConfig, 24, new Set(), 100, bounds, true);
  assert.equal(s.currentActionId, 'slash');
  assert.equal(s.frameIndex, 17);

  s = stepStageSimulation(s, sampleActions, baseConfig, 24, new Set(), 100, bounds, true);
  assert.equal(s.frameIndex, 18);

  // 末帧驻留：1.9s 内保持在末帧且不退出 skill 模式（dt 被钳制到 100ms，用 19 步累积）
  for (let i = 0; i < 19; i += 1) {
    s = stepStageSimulation(s, sampleActions, baseConfig, 24, new Set(), 100, bounds, true);
    assert.equal(s.frameIndex, 18);
  }
  assert.equal(s.activeSkillId, 'slash');
  assert.equal(s.previewLoopActionId, 'slash');

  // 驻留满 2s → 从头重播
  s = stepStageSimulation(s, sampleActions, baseConfig, 24, new Set(), 100, bounds, true);
  assert.equal(s.frameIndex, 16);
});

test('preview loop pins a move-bound action even while standing still', () => {
  const bounds = { width: 400, height: 400 };
  // 正常静止时 resolve 会回 idle；试播钉住 right（帧 8-11）
  let s: StageRuntimeState = {
    ...initialState,
    currentActionId: 'right',
    frameIndex: 8,
    frameTimerMs: 0,
    previewLoopActionId: 'right',
  };
  for (let i = 0; i < 6; i += 1) {
    s = stepStageSimulation(s, sampleActions, baseConfig, 24, new Set(), 100, bounds, true);
    assert.equal(s.currentActionId, 'right');
    assert.ok(s.frameIndex >= 8 && s.frameIndex <= 11);
  }
});

test('preview loop marker is dropped when the action no longer exists', () => {
  const bounds = { width: 400, height: 400 };
  const s = stepStageSimulation(
    { ...initialState, previewLoopActionId: 'gone' },
    sampleActions,
    baseConfig,
    24,
    new Set(),
    100,
    bounds,
    true
  );
  assert.equal(s.previewLoopActionId, null);
  assert.equal(s.currentActionId, 'idle');
});

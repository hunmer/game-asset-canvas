import type {
  AtlasFrame,
  GridConfig,
  SpriteAction,
  StageConfig,
  StageRuntimeState,
} from '../types/sprite';

export interface FrameRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface MovementVector {
  vx: number;
  vy: number;
  primaryDir: 'up' | 'down' | 'left' | 'right' | null;
}

export interface StageBounds {
  width: number;
  height: number;
  paddingX?: number;
  paddingY?: number;
}

export interface BackgroundDrawRect {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

/**
 * Compute centered draw rectangle for a custom stage background image in 'cover' or 'contain' mode.
 */
export function computeBackgroundDrawRect(
  stageW: number,
  stageH: number,
  imgW: number,
  imgH: number,
  fit: 'cover' | 'contain'
): BackgroundDrawRect {
  if (stageW <= 0 || stageH <= 0 || imgW <= 0 || imgH <= 0) {
    return { dx: 0, dy: 0, dw: 0, dh: 0 };
  }
  const scale =
    fit === 'cover'
      ? Math.max(stageW / imgW, stageH / imgH)
      : Math.min(stageW / imgW, stageH / imgH);
  const dw = imgW * scale;
  const dh = imgH * scale;
  return {
    dx: (stageW - dw) / 2,
    dy: (stageH - dh) / 2,
    dw,
    dh,
  };
}

/**
 * Resolve next start/end frame selection when clicking cells on the sprite sheet grid.
 */
export function computePickedRange(
  clickedIndex: number,
  pickStep: 'start' | 'end',
  currentStart: number,
  totalFrames: number
): { startFrame: number; endFrame: number; nextStep: 'start' | 'end' } {
  const maxIdx = Math.max(0, totalFrames - 1);
  const clamped = Math.max(0, Math.min(maxIdx, Math.floor(clickedIndex)));
  if (pickStep === 'start') {
    return { startFrame: clamped, endFrame: clamped, nextStep: 'end' };
  }
  const safeStart = Math.max(0, Math.min(maxIdx, Math.floor(currentStart)));
  return {
    startFrame: Math.min(safeStart, clamped),
    endFrame: Math.max(safeStart, clamped),
    nextStep: 'start',
  };
}

/**
 * Normalize a keyboard event key into a consistent lowercase token.
 */
export function normalizeKey(key: string): string {
  if (key === ' ') return 'space';
  return key.toLowerCase();
}

/**
 * Compute total frame count from either explicit atlas frames or uniform grid.
 */
export function getTotalFrameCount(
  grid: GridConfig,
  atlasFrames?: AtlasFrame[]
): number {
  if (atlasFrames && atlasFrames.length > 0) {
    return atlasFrames.length;
  }
  return Math.max(1, Math.floor(grid.cols) * Math.floor(grid.rows));
}

/**
 * Normalize an action's [startFrame, endFrame] safely within [0, totalFrames - 1].
 */
export function getNormalizedRange(
  action: SpriteAction,
  totalFrames: number
): { start: number; end: number; count: number } {
  const maxIdx = Math.max(0, totalFrames - 1);
  const rawStart = Math.max(0, Math.min(maxIdx, Math.floor(action.startFrame)));
  const rawEnd = Math.max(0, Math.min(maxIdx, Math.floor(action.endFrame)));
  const start = Math.min(rawStart, rawEnd);
  const end = Math.max(rawStart, rawEnd);
  return { start, end, count: end - start + 1 };
}

/**
 * Action playback sequence: normalized range with blank frames removed.
 * Playback always steps through this list, so fully transparent frames
 * (trailing row padding, gaps in cross-row animations) never flash on stage.
 * If every frame in range is blank, falls back to [start] (renders as before).
 */
export function getPlayableFrames(
  action: SpriteAction,
  totalFrames: number,
  blankFrames?: ReadonlySet<number>
): number[] {
  const { start, end } = getNormalizedRange(action, totalFrames);
  const frames: number[] = [];
  for (let i = start; i <= end; i++) {
    if (!blankFrames || !blankFrames.has(i)) frames.push(i);
  }
  if (frames.length === 0) frames.push(start);
  return frames;
}

/**
 * Resolve source rectangle on the sprite sheet image for a given 0-based frame index.
 */
export function getFrameRect(
  frameIndex: number,
  imageWidth: number,
  imageHeight: number,
  grid: GridConfig,
  atlasFrames?: AtlasFrame[]
): FrameRect {
  if (atlasFrames && atlasFrames.length > 0) {
    const safeIdx = Math.max(0, Math.min(atlasFrames.length - 1, Math.floor(frameIndex)));
    const f = atlasFrames[safeIdx];
    return { sx: f.x, sy: f.y, sw: f.w, sh: f.h };
  }

  const cols = Math.max(1, Math.floor(grid.cols));
  const rows = Math.max(1, Math.floor(grid.rows));
  const total = cols * rows;
  const safeIdx = Math.max(0, Math.min(total - 1, Math.floor(frameIndex)));

  const col = safeIdx % cols;
  const row = Math.floor(safeIdx / cols);
  const sw = imageWidth / cols;
  const sh = imageHeight / rows;

  return {
    sx: col * sw,
    sy: row * sh,
    sw,
    sh,
  };
}

/**
 * Compute normalized 2D movement vector from currently pressed keys (WASD + Arrow aliases).
 */
export function resolveMovementVector(pressedKeys: ReadonlySet<string>): MovementVector {
  const up = pressedKeys.has('w') || pressedKeys.has('arrowup');
  const down = pressedKeys.has('s') || pressedKeys.has('arrowdown');
  const left = pressedKeys.has('a') || pressedKeys.has('arrowleft');
  const right = pressedKeys.has('d') || pressedKeys.has('arrowright');

  let vx = 0;
  let vy = 0;
  if (left) vx -= 1;
  if (right) vx += 1;
  if (up) vy -= 1;
  if (down) vy += 1;

  let primaryDir: MovementVector['primaryDir'] = null;
  if (vx !== 0 && vy !== 0) {
    const inv = Math.SQRT1_2;
    vx *= inv;
    vy *= inv;
    primaryDir = vx < 0 ? 'left' : 'right';
  } else if (vx < 0) {
    primaryDir = 'left';
  } else if (vx > 0) {
    primaryDir = 'right';
  } else if (vy < 0) {
    primaryDir = 'up';
  } else if (vy > 0) {
    primaryDir = 'down';
  }

  return { vx, vy, primaryDir };
}

/**
 * Find a skill action bound to a specific normalized key.
 */
export function findSkillByKey(
  actions: SpriteAction[],
  normalizedKey: string
): SpriteAction | undefined {
  return actions.find(
    (a) => a.binding === 'skill' && a.hotkey && normalizeKey(a.hotkey) === normalizedKey
  );
}

export const JUMP_INITIAL_VELOCITY = 420;
export const JUMP_GRAVITY = 1280;

/**
 * Find the action bound to the jump (Space) binding.
 */
export function findJumpAction(actions: SpriteAction[]): SpriteAction | undefined {
  return actions.find((a) => a.binding === 'jump');
}

/**
 * Determine which action and horizontal flip state should be active given current input & runtime state.
 */
export function resolveActiveAction(
  state: StageRuntimeState,
  actions: SpriteAction[],
  movement: MovementVector,
  autoFlipX: boolean
): { action: SpriteAction | null; flipX: boolean; isSkill: boolean } {
  if (actions.length === 0) {
    return { action: null, flipX: state.flipX, isSkill: false };
  }

  // 1. Active skill takes priority until finished
  if (state.activeSkillId) {
    const skill = actions.find((a) => a.id === state.activeSkillId);
    if (skill) {
      const flip = skill.flipX ? !state.flipX : state.facing === 'left' && autoFlipX;
      return { action: skill, flipX: flip, isSkill: true };
    }
  }

  // 2. Airborne jump action takes priority while z > 0 or ascending
  if (state.z > 0 || state.vz > 0) {
    const jumpAction = findJumpAction(actions);
    if (jumpAction) {
      const jumpFlip =
        autoFlipX && state.facing === 'left' ? !jumpAction.flipX : jumpAction.flipX;
      return { action: jumpAction, flipX: jumpFlip, isSkill: false };
    }
  }

  const idleAction = actions.find((a) => a.binding === 'idle');
  const upAction = actions.find((a) => a.binding === 'move_up');
  const downAction = actions.find((a) => a.binding === 'move_down');
  const leftAction = actions.find((a) => a.binding === 'move_left');
  const rightAction = actions.find((a) => a.binding === 'move_right');

  // 2. Movement direction actions with graceful fallbacks & auto-flip
  if (movement.primaryDir) {
    if (movement.primaryDir === 'left') {
      if (leftAction) {
        return { action: leftAction, flipX: leftAction.flipX, isSkill: false };
      }
      if (rightAction) {
        return {
          action: rightAction,
          flipX: autoFlipX ? !rightAction.flipX : rightAction.flipX,
          isSkill: false,
        };
      }
    }

    if (movement.primaryDir === 'right') {
      if (rightAction) {
        return { action: rightAction, flipX: rightAction.flipX, isSkill: false };
      }
      if (leftAction) {
        return {
          action: leftAction,
          flipX: autoFlipX ? !leftAction.flipX : leftAction.flipX,
          isSkill: false,
        };
      }
    }

    if (movement.primaryDir === 'up') {
      if (upAction) {
        return { action: upAction, flipX: upAction.flipX, isSkill: false };
      }
      const fallback = rightAction ?? downAction ?? leftAction ?? idleAction ?? actions[0];
      return {
        action: fallback,
        flipX: fallback.flipX,
        isSkill: false,
      };
    }

    if (movement.primaryDir === 'down') {
      if (downAction) {
        return { action: downAction, flipX: downAction.flipX, isSkill: false };
      }
      const fallback = rightAction ?? upAction ?? leftAction ?? idleAction ?? actions[0];
      return {
        action: fallback,
        flipX: fallback.flipX,
        isSkill: false,
      };
    }
  }

  // 3. Idle fallback
  const chosenIdle = idleAction ?? actions[0];
  const idleFlip =
    autoFlipX && state.facing === 'left' ? !chosenIdle.flipX : chosenIdle.flipX;
  return { action: chosenIdle, flipX: idleFlip, isSkill: false };
}

/**
 * Trigger a skill action immediately on runtime state.
 */
export function triggerSkillState(
  state: StageRuntimeState,
  skillAction: SpriteAction,
  totalFrames: number,
  blankFrames?: ReadonlySet<number>
): StageRuntimeState {
  const start = getPlayableFrames(skillAction, totalFrames, blankFrames)[0];
  return {
    ...state,
    activeSkillId: skillAction.id,
    currentActionId: skillAction.id,
    frameIndex: start,
    frameTimerMs: 0,
    manualPreviewFrame: null,
  };
}

/**
 * Trigger a jump arc immediately when grounded (or re-trigger when previewing).
 */
export function triggerJumpState(
  state: StageRuntimeState,
  jumpAction: SpriteAction | undefined,
  totalFrames: number,
  forceRestart = false,
  blankFrames?: ReadonlySet<number>
): StageRuntimeState {
  if (!forceRestart && (state.z > 0 || state.vz > 0)) {
    return state;
  }

  if (jumpAction) {
    const start = getPlayableFrames(jumpAction, totalFrames, blankFrames)[0];
    return {
      ...state,
      z: Math.max(0.01, state.z),
      vz: JUMP_INITIAL_VELOCITY,
      activeSkillId: null,
      currentActionId: jumpAction.id,
      frameIndex: start,
      frameTimerMs: 0,
      manualPreviewFrame: null,
    };
  }

  return {
    ...state,
    z: Math.max(0.01, state.z),
    vz: JUMP_INITIAL_VELOCITY,
    manualPreviewFrame: null,
  };
}

/**
 * Advance character position, vertical jump arc, and frame animation by dtMs (pure, deterministic).
 * blankFrames (optional) lists fully transparent sheet frames; playback skips them.
 */
export function stepStageSimulation(
  state: StageRuntimeState,
  actions: SpriteAction[],
  config: StageConfig,
  totalFrames: number,
  pressedKeys: ReadonlySet<string>,
  dtMs: number,
  bounds: StageBounds,
  isPlaying: boolean,
  blankFrames?: ReadonlySet<number>
): StageRuntimeState {
  const clampedDt = Math.max(0, Math.min(100, dtMs));
  const movement = resolveMovementVector(pressedKeys);
  const isMoving = movement.vx !== 0 || movement.vy !== 0;

  let nextFacing = state.facing;
  if (movement.primaryDir) {
    nextFacing = movement.primaryDir;
  }

  // Update horizontal/vertical ground position smoothly when moving
  const dtSec = clampedDt / 1000;
  const padX = bounds.paddingX ?? 32;
  const padY = bounds.paddingY ?? 32;
  const minX = Math.min(bounds.width / 2, padX);
  const maxX = Math.max(bounds.width / 2, bounds.width - padX);
  const minY = Math.min(bounds.height / 2, padY);
  const maxY = Math.max(bounds.height / 2, bounds.height - padY);

  const nextX = Math.max(minX, Math.min(maxX, state.x + movement.vx * config.moveSpeed * dtSec));
  const nextY = Math.max(minY, Math.min(maxY, state.y + movement.vy * config.moveSpeed * dtSec));

  // Integrate vertical jump arc physics
  let nextZ = state.z;
  let nextVz = state.vz;
  if (isPlaying && (nextZ > 0 || nextVz > 0)) {
    nextZ += nextVz * dtSec - 0.5 * JUMP_GRAVITY * dtSec * dtSec;
    nextVz -= JUMP_GRAVITY * dtSec;
    if (nextZ <= 0) {
      nextZ = 0;
      nextVz = 0;
    }
  }

  // Resolve active action
  const resolved = resolveActiveAction(
    { ...state, z: nextZ, vz: nextVz, facing: nextFacing },
    actions,
    movement,
    config.autoFlipX
  );

  if (!resolved.action) {
    return {
      ...state,
      x: nextX,
      y: nextY,
      z: nextZ,
      vz: nextVz,
      facing: nextFacing,
      isMoving,
      currentActionId: null,
    };
  }

  const action = resolved.action;
  const playable = getPlayableFrames(action, totalFrames, blankFrames);
  const actionChanged = state.currentActionId !== action.id;

  let frameIndex = state.frameIndex;
  let frameTimerMs = state.frameTimerMs;
  let activeSkillId = state.activeSkillId;

  // Map current frame onto the playable sequence; stale/blank indices snap to the start.
  let pos = playable.indexOf(frameIndex);
  if (actionChanged || pos < 0) {
    pos = 0;
    frameTimerMs = 0;
  }
  frameIndex = playable[pos];

  if (isPlaying && state.manualPreviewFrame === null) {
    const effectiveFps = Math.max(1, action.fps && action.fps > 0 ? action.fps : config.fps);
    const frameDurationMs = 1000 / effectiveFps;
    frameTimerMs += clampedDt;

    while (frameTimerMs >= frameDurationMs) {
      frameTimerMs -= frameDurationMs;
      if (pos < playable.length - 1) {
        pos += 1;
      } else if (action.loop) {
        pos = 0;
      } else if (resolved.isSkill) {
        // Non-looping skill finished: exit skill mode cleanly
        activeSkillId = null;
        frameTimerMs = 0;
        const postResolved = resolveActiveAction(
          { ...state, z: nextZ, vz: nextVz, activeSkillId: null, facing: nextFacing },
          actions,
          movement,
          config.autoFlipX
        );
        if (postResolved.action) {
          const postStart = getPlayableFrames(postResolved.action, totalFrames, blankFrames)[0];
          return {
            ...state,
            x: nextX,
            y: nextY,
            z: nextZ,
            vz: nextVz,
            facing: nextFacing,
            isMoving,
            activeSkillId: null,
            currentActionId: postResolved.action.id,
            frameIndex: postStart,
            frameTimerMs: 0,
            flipX: postResolved.flipX,
          };
        }
        break;
      } else {
        // Non-looping non-skill stays on final frame
        pos = playable.length - 1;
        frameTimerMs = 0;
        break;
      }
    }
    frameIndex = playable[pos];
  }

  return {
    ...state,
    x: nextX,
    y: nextY,
    z: nextZ,
    vz: nextVz,
    facing: nextFacing,
    isMoving,
    activeSkillId,
    currentActionId: action.id,
    frameIndex,
    frameTimerMs,
    flipX: resolved.flipX,
  };
}

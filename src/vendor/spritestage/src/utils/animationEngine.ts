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

export type MovementDir =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'up_left'
  | 'up_right'
  | 'down_left'
  | 'down_right';

export interface MovementVector {
  vx: number;
  vy: number;
  primaryDir: MovementDir | null;
}

type DiagonalDir = 'up_left' | 'up_right' | 'down_left' | 'down_right';

const DIAGONAL_DIRS: ReadonlySet<DiagonalDir> = new Set([
  'up_left',
  'up_right',
  'down_left',
  'down_right',
]);

/** 斜角方向 → 对应的动作绑定名 */
const DIAGONAL_BINDINGS: Record<DiagonalDir, 'move_up_left' | 'move_up_right' | 'move_down_left' | 'move_down_right'> = {
  up_left: 'move_up_left',
  up_right: 'move_up_right',
  down_left: 'move_down_left',
  down_right: 'move_down_right',
};

/**
 * Map an 8-way primary direction onto the 4-way runtime facing
 * (diagonals collapse onto their horizontal component) so the
 * autoFlipX / jump-flip semantics stay unchanged.
 */
export function facingFromPrimaryDir(dir: MovementDir): 'up' | 'down' | 'left' | 'right' {
  switch (dir) {
    case 'up_left':
    case 'down_left':
      return 'left';
    case 'up_right':
    case 'down_right':
      return 'right';
    case 'up':
      return 'up';
    case 'down':
      return 'down';
    case 'left':
      return 'left';
    case 'right':
      return 'right';
  }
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
  action: Pick<SpriteAction, 'startFrame' | 'endFrame'>,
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
  action: Pick<SpriteAction, 'startFrame' | 'endFrame'>,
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
 * Derive the 8-way direction (4 axis + 4 diagonal) from a non-zero movement vector's signs.
 * Shared by keyboard movement and click-to-walk auto navigation.
 */
export function dirFromVector(vx: number, vy: number): MovementDir | null {
  if (vx !== 0 && vy !== 0) {
    return vy < 0 ? (vx < 0 ? 'up_left' : 'up_right') : vx < 0 ? 'down_left' : 'down_right';
  }
  if (vx < 0) return 'left';
  if (vx > 0) return 'right';
  if (vy < 0) return 'up';
  if (vy > 0) return 'down';
  return null;
}

/**
 * Compute normalized 2D movement vector from currently pressed keys (WASD + Arrow aliases).
 * When two orthogonal walk keys are held together the vector moves diagonally and
 * primaryDir reports the 8-way diagonal (e.g. W+D → 'up_right') so diagonal-bound
 * actions can take over; callers without a diagonal binding fall back to the
 * horizontal component, matching the previous 4-way behaviour.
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

  if (vx !== 0 && vy !== 0) {
    const inv = Math.SQRT1_2;
    vx *= inv;
    vy *= inv;
  }

  return { vx, vy, primaryDir: dirFromVector(vx, vy) };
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

  // 0. Preview loop pins the auditioned action above everything else (skill/jump/movement/idle).
  //    Cleared by user interaction (keyboard / stage click) or when the action is deleted.
  const previewLoopId = state.previewLoopActionId ?? null;
  if (previewLoopId) {
    const previewAction = actions.find((a) => a.id === previewLoopId);
    if (previewAction) {
      const previewFlip =
        autoFlipX && state.facing === 'left' ? !previewAction.flipX : previewAction.flipX;
      return { action: previewAction, flipX: previewFlip, isSkill: false };
    }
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
    // 2a. Diagonal input (two walk keys held): diagonal-bound action wins first
    const diagonalDir = DIAGONAL_DIRS.has(movement.primaryDir as DiagonalDir)
      ? (movement.primaryDir as DiagonalDir)
      : null;
    if (diagonalDir) {
      const diagonalAction = actions.find((a) => a.binding === DIAGONAL_BINDINGS[diagonalDir]);
      if (diagonalAction) {
        return { action: diagonalAction, flipX: diagonalAction.flipX, isSkill: false };
      }
    }

    // 2b. Otherwise fall back to the axis direction (diagonals collapse onto their
    //     horizontal component, preserving the classic 4-way behaviour)
    const axisDir = diagonalDir
      ? diagonalDir === 'up_left' || diagonalDir === 'down_left'
        ? 'left'
        : 'right'
      : movement.primaryDir;

    if (axisDir === 'left') {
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

    if (axisDir === 'right') {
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

    if (axisDir === 'up') {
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

    if (axisDir === 'down') {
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
 * 试播循环重播间隔：动作播到末帧后驻留这段时间再从头重播。
 */
export const PREVIEW_REPLAY_GAP_MS = 2000;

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
  const keyMovement = resolveMovementVector(pressedKeys);

  // Keyboard input always wins and cancels an active click-to-walk target.
  let movement = keyMovement;
  let moveTarget = state.moveTarget ?? null;
  let arrived = false;
  if (keyMovement.vx !== 0 || keyMovement.vy !== 0) {
    moveTarget = null;
  } else if (moveTarget) {
    const dx = moveTarget.x - state.x;
    const dy = moveTarget.y - state.y;
    const dist = Math.hypot(dx, dy);
    const dtSecEarly = clampedDt / 1000;
    const step = config.moveSpeed * dtSecEarly;
    if (dist <= step || dist < 0.5) {
      // Close enough: snap onto the target this frame and finish navigation.
      movement = { vx: 0, vy: 0, primaryDir: null };
      arrived = true;
    } else {
      const inv = 1 / dist;
      movement = { vx: dx * inv, vy: dy * inv, primaryDir: dirFromVector(dx, dy) };
    }
  }

  const isMoving = movement.vx !== 0 || movement.vy !== 0;

  let nextFacing = state.facing;
  if (movement.primaryDir) {
    nextFacing = facingFromPrimaryDir(movement.primaryDir);
  }

  // Update horizontal/vertical ground position smoothly when moving
  const dtSec = clampedDt / 1000;
  const padX = bounds.paddingX ?? 32;
  const padY = bounds.paddingY ?? 32;
  const minX = Math.min(bounds.width / 2, padX);
  const maxX = Math.max(bounds.width / 2, bounds.width - padX);
  const minY = Math.min(bounds.height / 2, padY);
  const maxY = Math.max(bounds.height / 2, bounds.height - padY);

  let nextX: number;
  let nextY: number;
  if (arrived && moveTarget) {
    nextX = Math.max(minX, Math.min(maxX, moveTarget.x));
    nextY = Math.max(minY, Math.min(maxY, moveTarget.y));
    moveTarget = null;
  } else {
    nextX = Math.max(minX, Math.min(maxX, state.x + movement.vx * config.moveSpeed * dtSec));
    nextY = Math.max(minY, Math.min(maxY, state.y + movement.vy * config.moveSpeed * dtSec));
  }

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
      moveTarget,
    };
  }

  const action = resolved.action;
  const playable = getPlayableFrames(action, totalFrames, blankFrames);
  const actionChanged = state.currentActionId !== action.id;
  // 试播循环是否钉住了当前动作（resolve 已保证 preview 目标优先；此处动作被删时自动失效）
  const previewLoopId = state.previewLoopActionId ?? null;
  const previewLoop = previewLoopId !== null && action.id === previewLoopId;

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

    // 试播循环：目标动作播到末帧后驻留 PREVIEW_REPLAY_GAP_MS 再从头重播（忽略动作自身 loop 设置）
    if (previewLoop && pos >= playable.length - 1) {
      if (frameTimerMs >= PREVIEW_REPLAY_GAP_MS) {
        pos = 0;
        frameTimerMs = 0;
        frameIndex = playable[pos];
      }
    } else {
      while (frameTimerMs >= frameDurationMs) {
        frameTimerMs -= frameDurationMs;
        if (pos < playable.length - 1) {
          pos += 1;
          if (previewLoop && pos === playable.length - 1) {
            // 进入末帧时清零计时，驻留间隔从末帧起算
            frameTimerMs = 0;
          }
        } else if (previewLoop || action.loop) {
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
            moveTarget,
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
  }

  // 试播目标已被删除时清掉孤儿标记（resolve 钉住时 previewLoop 恒为 true，字段原样透传）
  const nextPreviewLoopId =
    previewLoopId !== null && actions.some((a) => a.id === previewLoopId) ? previewLoopId : null;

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
    moveTarget,
    previewLoopActionId: nextPreviewLoopId,
  };
}

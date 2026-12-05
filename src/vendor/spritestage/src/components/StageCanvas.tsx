import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Grid2x2, RotateCcw } from 'lucide-react';
import type {
  GridConfig,
  SpriteAction,
  SpriteSheetSource,
  StageConfig,
  StageRuntimeState,
} from '../types/sprite';
import {
  computeBackgroundDrawRect,
  findJumpAction,
  findSkillByKey,
  getFrameRect,
  getPlayableFrames,
  getNormalizedRange,
  getTotalFrameCount,
  normalizeKey,
  stepStageSimulation,
  triggerJumpState,
  triggerSkillState,
} from '../utils/animationEngine';

export interface StageHudSnapshot {
  actionId: string | null;
  actionName: string;
  frameIndex: number;
  x: number;
  y: number;
  z: number;
  flipX: boolean;
  isMoving: boolean;
}

interface StageCanvasProps {
  sheet: SpriteSheetSource;
  imageElement: HTMLImageElement | null;
  backgroundImageElement: HTMLImageElement | null;
  grid: GridConfig;
  actions: SpriteAction[];
  config: StageConfig;
  isPlaying: boolean;
  isDark: boolean;
  isCapturingKey: boolean;
  manualPreviewFrame: number | null;
  blankFrames: ReadonlySet<number>;
  /** 调整脚底水平线期间为 true：舞台上短暂显示脚底参考线 */
  footLineHighlight?: boolean;
  triggerActionRequest: { actionId: string; nonce: number } | null;
  /** 底部播放按钮触发的试播循环请求（目标动作 + 递增 nonce），侧边试播走 triggerActionRequest */
  previewLoopRequest: { actionId: string; nonce: number } | null;
  /** 舞台内技能键帽点击 = 试播该动作（与侧边 Play 一致：钉住循环 + 2s 间隔） */
  onTriggerAction: (id: string) => void;
  onClearManualPreview: () => void;
  onUpdateConfig: (patch: Partial<StageConfig>) => void;
  onHudChange: (snapshot: StageHudSnapshot) => void;
  onDropFiles: (files: FileList) => void;
}

export const StageCanvas: React.FC<StageCanvasProps> = ({
  sheet,
  imageElement,
  backgroundImageElement,
  grid,
  actions,
  config,
  isPlaying,
  isDark,
  isCapturingKey,
  manualPreviewFrame,
  blankFrames,
  footLineHighlight,
  triggerActionRequest,
  previewLoopRequest,
  onTriggerAction,
  onClearManualPreview,
  onUpdateConfig,
  onHudChange,
  onDropFiles,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [activeKeysList, setActiveKeysList] = useState<string[]>([]);
  const [hud, setHud] = useState<StageHudSnapshot>({
    actionId: null,
    actionName: '待机',
    frameIndex: 0,
    x: 0,
    y: 0,
    z: 0,
    flipX: false,
    isMoving: false,
  });
  const [isDragOver, setIsDragOver] = useState(false);

  // Refs so the single rAF loop always reads latest props without tearing down canvas
  const propsRef = useRef({
    sheet,
    imageElement,
    backgroundImageElement,
    grid,
    actions,
    config,
    isPlaying,
    isDark,
    isCapturingKey,
    manualPreviewFrame,
    blankFrames,
    footLineHighlight,
    onClearManualPreview,
    onHudChange,
  });
  propsRef.current = {
    sheet,
    imageElement,
    backgroundImageElement,
    grid,
    actions,
    config,
    isPlaying,
    isDark,
    isCapturingKey,
    manualPreviewFrame,
    blankFrames,
    footLineHighlight,
    onClearManualPreview,
    onHudChange,
  };

  const pressedKeysRef = useRef<Set<string>>(new Set());
  const stageSizeRef = useRef<{ width: number; height: number }>({ width: 800, height: 500 });
  const hasUserMovedRef = useRef(false);

  const runtimeRef = useRef<StageRuntimeState>({
    x: 400,
    y: 250,
    z: 0,
    vz: 0,
    currentActionId: null,
    activeSkillId: null,
    frameIndex: 0,
    frameTimerMs: 0,
    flipX: false,
    facing: 'down',
    isMoving: false,
    manualPreviewFrame: null,
    moveTarget: null,
    previewLoopActionId: null,
  });

  // Any real interaction (walk/jump/skill key, stage click) exits preview-loop playback.
  const clearPreviewLoop = () => {
    if (runtimeRef.current.previewLoopActionId !== null) {
      runtimeRef.current = { ...runtimeRef.current, previewLoopActionId: null };
    }
  };

  // Sync manualPreviewFrame prop into runtimeRef
  useEffect(() => {
    runtimeRef.current.manualPreviewFrame = manualPreviewFrame;
    if (manualPreviewFrame !== null) {
      runtimeRef.current.frameIndex = manualPreviewFrame;
    }
  }, [manualPreviewFrame]);

  // Handle explicit action trigger requests (from sidebar Play button or on-stage keycap).
  // 试播语义：被触发的动作进入试播循环（钉住 + 末帧驻留 2s 重播），键盘/点击交互退出。
  useEffect(() => {
    if (!triggerActionRequest) return;
    const target = propsRef.current.actions.find((a) => a.id === triggerActionRequest.actionId);
    if (!target) return;
    const total = getTotalFrameCount(propsRef.current.grid, propsRef.current.sheet.atlasFrames);
    const curBlank = propsRef.current.blankFrames;
    if (target.binding === 'skill') {
      runtimeRef.current = {
        ...triggerSkillState(runtimeRef.current, target, total, curBlank),
        previewLoopActionId: target.id,
      };
    } else if (target.binding === 'jump') {
      runtimeRef.current = {
        ...triggerJumpState(runtimeRef.current, target, total, true, curBlank),
        previewLoopActionId: target.id,
      };
    } else {
      const start = getPlayableFrames(target, total, curBlank)[0];
      runtimeRef.current = {
        ...runtimeRef.current,
        z: 0,
        vz: 0,
        activeSkillId: null,
        currentActionId: target.id,
        previewLoopActionId: target.id,
        frameIndex: start,
        frameTimerMs: 0,
        flipX: target.flipX,
        manualPreviewFrame: null,
      };
    }
    propsRef.current.onClearManualPreview();
  }, [triggerActionRequest]);

  // Bottom play-bar preview loop request: pin the requested action into preview loop playback.
  useEffect(() => {
    if (!previewLoopRequest) return;
    const target = propsRef.current.actions.find((a) => a.id === previewLoopRequest.actionId);
    if (!target) return;
    const total = getTotalFrameCount(propsRef.current.grid, propsRef.current.sheet.atlasFrames);
    const start = getPlayableFrames(target, total, propsRef.current.blankFrames)[0];
    runtimeRef.current = {
      ...runtimeRef.current,
      z: 0,
      vz: 0,
      activeSkillId: null,
      currentActionId: target.id,
      previewLoopActionId: target.id,
      frameIndex: start,
      frameTimerMs: 0,
      flipX: target.flipX,
      manualPreviewFrame: null,
      moveTarget: null,
    };
    propsRef.current.onClearManualPreview();
  }, [previewLoopRequest]);

  // Keyboard listeners on window
  useEffect(() => {
    const syncKeysUi = () => {
      setActiveKeysList(Array.from(pressedKeysRef.current));
    };

    const isInputFocused = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (propsRef.current.isCapturingKey) return;
      if (isInputFocused(e.target)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = normalizeKey(e.key);
      const isMoveKey =
        key === 'w' ||
        key === 'a' ||
        key === 's' ||
        key === 'd' ||
        key === 'arrowup' ||
        key === 'arrowdown' ||
        key === 'arrowleft' ||
        key === 'arrowright';

      const matchedSkill = findSkillByKey(propsRef.current.actions, key);
      const jumpAction = findJumpAction(propsRef.current.actions);

      if (isMoveKey) {
        hasUserMovedRef.current = true;
        if (key.startsWith('arrow')) {
          e.preventDefault();
        }
        if (propsRef.current.manualPreviewFrame !== null) {
          propsRef.current.onClearManualPreview();
        }
        clearPreviewLoop();
        if (!pressedKeysRef.current.has(key)) {
          pressedKeysRef.current.add(key);
          syncKeysUi();
        }
        return;
      }

      if (key === 'space' && (!matchedSkill || jumpAction)) {
        e.preventDefault();
        if (propsRef.current.manualPreviewFrame !== null) {
          propsRef.current.onClearManualPreview();
        }
        if (!e.repeat) {
          clearPreviewLoop();
          const total = getTotalFrameCount(
            propsRef.current.grid,
            propsRef.current.sheet.atlasFrames
          );
          runtimeRef.current = triggerJumpState(
            runtimeRef.current,
            jumpAction,
            total,
            false,
            propsRef.current.blankFrames
          );
        }
        return;
      }

      if (matchedSkill) {
        if (key === 'space') {
          e.preventDefault();
        }
        if (propsRef.current.manualPreviewFrame !== null) {
          propsRef.current.onClearManualPreview();
        }
        if (!e.repeat) {
          clearPreviewLoop();
          const total = getTotalFrameCount(
            propsRef.current.grid,
            propsRef.current.sheet.atlasFrames
          );
          runtimeRef.current = triggerSkillState(
            runtimeRef.current,
            matchedSkill,
            total,
            propsRef.current.blankFrames
          );
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = normalizeKey(e.key);
      if (pressedKeysRef.current.delete(key)) {
        syncKeysUi();
      }
    };

    const handleBlur = () => {
      if (pressedKeysRef.current.size > 0) {
        pressedKeysRef.current.clear();
        syncKeysUi();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  // ResizeObserver + single rAF loop
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(200, Math.floor(rect.width));
      const h = Math.max(200, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;

      stageSizeRef.current = { width: w, height: h };

      if (!hasUserMovedRef.current) {
        runtimeRef.current.x = w / 2;
        runtimeRef.current.y = h / 2;
      } else {
        runtimeRef.current.x = Math.max(32, Math.min(w - 32, runtimeRef.current.x));
        runtimeRef.current.y = Math.max(32, Math.min(h - 32, runtimeRef.current.y));
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let lastHudKey = '';

    const tick = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;

      const {
        sheet: curSheet,
        imageElement: curImg,
        backgroundImageElement: curBgImg,
        grid: curGrid,
        actions: curActions,
        config: curConfig,
        isPlaying: curPlaying,
        isDark: curDark,
        blankFrames: curBlank,
        footLineHighlight: curFootHighlight,
        onHudChange: reportHud,
      } = propsRef.current;

      const { width, height } = stageSizeRef.current;
      const totalFrames = getTotalFrameCount(curGrid, curSheet.atlasFrames);

      const nextState = stepStageSimulation(
        runtimeRef.current,
        curActions,
        curConfig,
        totalFrames,
        pressedKeysRef.current,
        dt,
        { width, height, paddingX: 36, paddingY: 36 },
        curPlaying,
        curBlank
      );
      runtimeRef.current = nextState;

      // Render stage
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const dpr = canvas.width / Math.max(1, width);
        ctx.save();
        ctx.scale(dpr, dpr);
        drawStageBackground(
          ctx,
          width,
          height,
          curConfig.background,
          curDark,
          curBgImg,
          curConfig.backgroundFit,
          curConfig.pixelated
        );

        // Click-to-walk target marker (cleared on arrival, so it fades out automatically)
        if (nextState.moveTarget) {
          const t = nextState.moveTarget;
          ctx.save();
          ctx.strokeStyle = 'rgba(34, 197, 94, 0.95)';
          ctx.lineWidth = 1.5;
          const r = 7;
          ctx.beginPath();
          ctx.moveTo(t.x, t.y - r);
          ctx.lineTo(t.x + r, t.y);
          ctx.lineTo(t.x, t.y + r);
          ctx.lineTo(t.x - r, t.y);
          ctx.closePath();
          ctx.stroke();
          ctx.fillStyle = 'rgba(34, 197, 94, 0.95)';
          ctx.fillRect(t.x - 1.5, t.y - 1.5, 3, 3);
          ctx.restore();
        }

        const displayFrame =
          nextState.manualPreviewFrame !== null
            ? Math.max(0, Math.min(totalFrames - 1, nextState.manualPreviewFrame))
            : nextState.frameIndex;

        if (curImg && curImg.complete && curImg.naturalWidth > 0) {
          const rect = getFrameRect(
            displayFrame,
            curImg.naturalWidth,
            curImg.naturalHeight,
            curGrid,
            curSheet.atlasFrames
          );

          const drawW = rect.sw * curConfig.scale;
          const drawH = rect.sh * curConfig.scale;
          const spriteCenterY = nextState.y - nextState.z;
          const shadowScale = Math.max(0.45, 1 - nextState.z / 160);

          // Foot line: relative height of the feet inside the sprite (0 top .. 1 bottom).
          // Legacy snapshots default to 0.92, matching the old fixed shadow offset (y + 0.42 * drawH).
          const footLineY = Math.min(1.05, Math.max(-0.05, curConfig.footLineY ?? 0.92));
          const footGroundY = nextState.y + (footLineY - 0.5) * drawH;

          // Ground shadow pinned at the foot line, shrinking smoothly with jump height
          if (curConfig.showFootShadow ?? true) {
            ctx.save();
            const baseAlpha = curConfig.background === 'studio' || curDark ? 0.45 : 0.14;
            const shadowAlpha = Math.max(0.05, baseAlpha * shadowScale);
            ctx.fillStyle =
              curConfig.background === 'studio' || curDark
                ? `rgba(2, 6, 23, ${shadowAlpha.toFixed(3)})`
                : `rgba(15, 23, 42, ${shadowAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(
              nextState.x,
              footGroundY,
              Math.max(8, drawW * 0.24 * shadowScale),
              Math.max(4, drawH * 0.08 * shadowScale),
              0,
              0,
              Math.PI * 2
            );
            ctx.fill();
            ctx.restore();
          }

          // Draw sprite lifted vertically by jump height z
          ctx.save();
          ctx.imageSmoothingEnabled = !curConfig.pixelated;
          ctx.translate(Math.round(nextState.x), Math.round(spriteCenterY));
          if (nextState.flipX) {
            ctx.scale(-1, 1);
          }
          ctx.drawImage(
            curImg,
            rect.sx,
            rect.sy,
            rect.sw,
            rect.sh,
            -drawW / 2,
            -drawH / 2,
            drawW,
            drawH
          );
          ctx.restore();

          // Optional bounding box & origin crosshair
          if (curConfig.showGridOverlay) {
            ctx.save();
            ctx.strokeStyle = 'rgba(37, 99, 235, 0.75)';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 3]);
            ctx.strokeRect(
              Math.round(nextState.x - drawW / 2) + 0.5,
              Math.round(spriteCenterY - drawH / 2) + 0.5,
              Math.round(drawW),
              Math.round(drawH)
            );
            ctx.restore();
          }

          if (curConfig.showOrigin) {
            ctx.save();
            ctx.strokeStyle = '#2563EB';
            ctx.lineWidth = 1;
            const cx = Math.round(nextState.x) + 0.5;
            const cy = Math.round(spriteCenterY) + 0.5;
            ctx.beginPath();
            ctx.moveTo(cx - 8, cy);
            ctx.lineTo(cx + 8, cy);
            ctx.moveTo(cx, cy - 8);
            ctx.lineTo(cx, cy + 8);
            ctx.stroke();
            ctx.restore();
          }

          // Foot line guide: shown briefly while the foot line slider is being adjusted
          if (curFootHighlight) {
            const halfW = Math.max(drawW * 0.65, 28);
            const lx = Math.round(nextState.x);
            const ly = Math.round(footGroundY) + 0.5;
            ctx.save();
            ctx.strokeStyle = 'rgba(14, 165, 233, 0.95)';
            ctx.lineWidth = 1;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.moveTo(lx - halfW + 0.5, ly);
            ctx.lineTo(lx + halfW + 0.5, ly);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(lx - halfW + 0.5, ly - 3.5);
            ctx.lineTo(lx - halfW + 0.5, ly + 3.5);
            ctx.moveTo(lx + halfW + 0.5, ly - 3.5);
            ctx.lineTo(lx + halfW + 0.5, ly + 3.5);
            ctx.stroke();
            ctx.fillStyle = 'rgba(14, 165, 233, 0.95)';
            ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.textAlign = 'right';
            ctx.fillText(`脚底线 ${Math.round(footLineY * 100)}%`, lx + halfW - 3, ly - 5);
            ctx.restore();
          }
        }

        ctx.restore();
      }

      // Report HUD snapshot only when meaningful values changed (avoids 60Hz React churn)
      const displayFrame =
        nextState.manualPreviewFrame !== null
          ? nextState.manualPreviewFrame
          : nextState.frameIndex;
      const rx = Math.round(nextState.x);
      const ry = Math.round(nextState.y);
      const rz = Math.round(nextState.z);
      const activeAction = curActions.find((a) => a.id === nextState.currentActionId);
      const actionName = activeAction?.name ?? '待机';
      const hudKey = `${nextState.currentActionId ?? ''}|${actionName}|${displayFrame}|${rx}|${ry}|${rz}|${nextState.flipX ? 1 : 0}`;

      if (hudKey !== lastHudKey) {
        lastHudKey = hudKey;
        const snapshot: StageHudSnapshot = {
          actionId: nextState.currentActionId,
          actionName,
          frameIndex: displayFrame,
          x: rx,
          y: ry,
          z: rz,
          flipX: nextState.flipX,
          isMoving: nextState.isMoving,
        };
        setHud(snapshot);
        reportHud(snapshot);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const handleResetCenter = () => {
    hasUserMovedRef.current = false;
    runtimeRef.current.x = stageSizeRef.current.width / 2;
    runtimeRef.current.y = stageSizeRef.current.height / 2;
    runtimeRef.current.z = 0;
    runtimeRef.current.vz = 0;
  };

  // Click-to-walk: clicking the stage sets an auto-navigation target the rAF loop walks toward.
  // Keyboard walk input cancels it inside stepStageSimulation.
  const handleStageClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const native = e.nativeEvent;
    const x = native.offsetX;
    const y = native.offsetY;
    const stage = stageSizeRef.current;
    if (x < 0 || y < 0 || x > stage.width || y > stage.height) return;
    hasUserMovedRef.current = true;
    if (propsRef.current.manualPreviewFrame !== null) {
      propsRef.current.onClearManualPreview();
    }
    clearPreviewLoop();
    runtimeRef.current = { ...runtimeRef.current, moveTarget: { x, y } };
  };

  // Virtual pointer hold for on-screen WASD keys
  const pressVirtualKey = (key: string) => {
    hasUserMovedRef.current = true;
    if (propsRef.current.manualPreviewFrame !== null) {
      propsRef.current.onClearManualPreview();
    }
    clearPreviewLoop();
    pressedKeysRef.current.add(key);
    setActiveKeysList(Array.from(pressedKeysRef.current));
  };

  const releaseVirtualKey = (key: string) => {
    pressedKeysRef.current.delete(key);
    setActiveKeysList(Array.from(pressedKeysRef.current));
  };

  const fireVirtualJump = () => {
    if (propsRef.current.manualPreviewFrame !== null) {
      propsRef.current.onClearManualPreview();
    }
    clearPreviewLoop();
    const total = getTotalFrameCount(propsRef.current.grid, propsRef.current.sheet.atlasFrames);
    const jumpAction = findJumpAction(propsRef.current.actions);
    runtimeRef.current = triggerJumpState(
      runtimeRef.current,
      jumpAction,
      total,
      false,
      propsRef.current.blankFrames
    );
  };

  const jumpAction = findJumpAction(actions);
  const skillActions = actions.filter((a) => a.binding === 'skill' && a.hotkey);
  const isStageDarkBg = config.background === 'studio' || isDark;

  return (
      <div
        ref={containerRef}
        data-testid="stage-canvas"
        data-action={hud.actionName}
        data-frame={hud.frameIndex}
        data-pos-x={hud.x}
        data-pos-y={hud.y}
        data-z={hud.z}
        data-bg={config.background}
        data-bg-fit={config.backgroundFit}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          if (e.dataTransfer.files.length > 0) {
            onDropFiles(e.dataTransfer.files);
          }
        }}
        className="flex-1 relative min-h-0 overflow-hidden select-none"
      >
        <canvas
          ref={canvasRef}
          className="block w-full h-full cursor-crosshair"
          onClick={handleStageClick}
        />

        {/* Top-left clean unboxed telemetry readout */}
        <div
          className={`pointer-events-none absolute top-3 left-3.5 flex items-center gap-2.5 text-xs font-mono tabular-nums ${
            config.background === 'image'
              ? isDark
                ? 'px-2 py-1 rounded-md bg-slate-950/75 text-slate-200'
                : 'px-2 py-1 rounded-md bg-white/85 text-slate-700'
              : isStageDarkBg
                ? 'text-slate-300'
                : 'text-slate-600'
          }`}
        >
          <span
            className={`font-sans font-semibold ${
              config.background === 'image'
                ? isDark
                  ? 'text-white'
                  : 'text-slate-900'
                : isStageDarkBg
                  ? 'text-white'
                  : 'text-slate-900'
            }`}
          >
            {hud.actionName}
          </span>
          <span aria-hidden="true" className="opacity-40">·</span>
          <span>#{String(hud.frameIndex).padStart(2, '0')}</span>
          <span aria-hidden="true" className="opacity-40">·</span>
          <span>
            {hud.x}, {hud.y}
          </span>
        </div>

      {/* Top-right compact stage utility buttons */}
      <div className="absolute top-2.5 right-3 flex items-center gap-1">
        <button
          type="button"
          onClick={() => onUpdateConfig({ showGridOverlay: !config.showGridOverlay })}
          aria-label="切换边界框"
          aria-pressed={config.showGridOverlay}
          title="边界框"
          className={`w-7 h-7 rounded-md flex items-center justify-center border transition-colors cursor-pointer ${
            config.showGridOverlay
              ? 'bg-blue-600 text-white border-blue-600'
              : isStageDarkBg
                ? 'bg-slate-900/75 text-slate-300 border-slate-700 hover:border-blue-500'
                : 'bg-white/85 text-slate-600 border-slate-200 hover:border-blue-400'
          }`}
        >
          <Grid2x2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onUpdateConfig({ showOrigin: !config.showOrigin })}
          aria-label="切换中心轴"
          aria-pressed={config.showOrigin}
          title="中心轴"
          className={`w-7 h-7 rounded-md flex items-center justify-center border transition-colors cursor-pointer ${
            config.showOrigin
              ? 'bg-blue-600 text-white border-blue-600'
              : isStageDarkBg
                ? 'bg-slate-900/75 text-slate-300 border-slate-700 hover:border-blue-500'
                : 'bg-white/85 text-slate-600 border-slate-200 hover:border-blue-400'
          }`}
        >
          <Crosshair className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={handleResetCenter}
          aria-label="角色归位"
          title="角色归位"
          className={`w-7 h-7 rounded-md flex items-center justify-center border transition-colors cursor-pointer ${
            isStageDarkBg
              ? 'bg-slate-900/75 text-slate-300 border-slate-700 hover:border-blue-500'
              : 'bg-white/85 text-slate-600 border-slate-200 hover:border-blue-400'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Bottom-left interactive WASD & skill hotkey cluster */}
      <div className="absolute bottom-3 left-3.5 flex items-end gap-4">
        {/* WASD keys */}
        <div className="flex flex-col items-center gap-1">
          <KeyCap
            label="W"
            ariaLabel="向上移动 W"
            active={activeKeysList.includes('w') || activeKeysList.includes('arrowup')}
            darkSurface={isStageDarkBg}
            onHoldStart={() => pressVirtualKey('w')}
            onHoldEnd={() => releaseVirtualKey('w')}
          />
          <div className="flex items-center gap-1">
            <KeyCap
              label="A"
              ariaLabel="向左移动 A"
              active={activeKeysList.includes('a') || activeKeysList.includes('arrowleft')}
              darkSurface={isStageDarkBg}
              onHoldStart={() => pressVirtualKey('a')}
              onHoldEnd={() => releaseVirtualKey('a')}
            />
            <KeyCap
              label="S"
              ariaLabel="向下移动 S"
              active={activeKeysList.includes('s') || activeKeysList.includes('arrowdown')}
              darkSurface={isStageDarkBg}
              onHoldStart={() => pressVirtualKey('s')}
              onHoldEnd={() => releaseVirtualKey('s')}
            />
            <KeyCap
              label="D"
              ariaLabel="向右移动 D"
              active={activeKeysList.includes('d') || activeKeysList.includes('arrowright')}
              darkSurface={isStageDarkBg}
              onHoldStart={() => pressVirtualKey('d')}
              onHoldEnd={() => releaseVirtualKey('d')}
            />
          </div>
        </div>

        {/* Space jump keycap */}
        <button
          type="button"
          onClick={fireVirtualJump}
          aria-label={`跳跃 (SPACE)`}
          title={jumpAction?.name ?? '跳跃'}
          className={`h-7 px-2.5 rounded-md border text-[11px] font-mono font-semibold uppercase transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            hud.z > 0
              ? 'bg-blue-600 text-white border-blue-600'
              : isStageDarkBg
                ? 'bg-slate-900/80 text-slate-200 border-slate-700 hover:border-blue-400'
                : 'bg-white/90 text-slate-700 border-slate-200 hover:border-blue-400'
          }`}
        >
          <span>SPACE</span>
          <span className="font-sans font-normal text-[11px] opacity-75">
            {jumpAction?.name ?? '跳跃'}
          </span>
        </button>

        {/* Bound skill keys */}
        {skillActions.length > 0 && (
          <div className="flex items-center gap-1.5">
            {skillActions.map((act) => {
              const isActive = hud.actionId === act.id;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => onTriggerAction(act.id)}
                  aria-label={`触发技能 ${act.name} (${act.hotkey?.toUpperCase()})`}
                  title={act.name}
                  className={`h-7 min-w-7 px-2 rounded-md border text-[11px] font-mono font-semibold uppercase transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-600 text-white border-blue-600'
                      : isStageDarkBg
                        ? 'bg-slate-900/80 text-slate-200 border-slate-700 hover:border-blue-400'
                        : 'bg-white/90 text-slate-700 border-slate-200 hover:border-blue-400'
                  }`}
                >
                  <span>{act.hotkey === 'space' ? 'SPACE' : act.hotkey}</span>
                  <span className="font-sans font-normal text-[11px] opacity-75">
                    {act.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Drag-and-drop highlight ring */}
      {isDragOver && (
        <div className="pointer-events-none absolute inset-2 rounded-lg border-2 border-dashed border-blue-500 bg-blue-600/10 flex items-center justify-center">
          <span className="text-sm font-semibold text-blue-700 dark:text-blue-300 bg-white/90 dark:bg-slate-900/90 px-4 py-2 rounded-md border border-blue-200 dark:border-blue-800">
            松开以导入精灵图或资源包
          </span>
        </div>
      )}
    </div>
  );
};

interface KeyCapProps {
  label: string;
  ariaLabel: string;
  active: boolean;
  darkSurface: boolean;
  onHoldStart: () => void;
  onHoldEnd: () => void;
}

const KeyCap: React.FC<KeyCapProps> = ({
  label,
  ariaLabel,
  active,
  darkSurface,
  onHoldStart,
  onHoldEnd,
}) => (
  <button
    type="button"
    aria-label={ariaLabel}
    onPointerDown={onHoldStart}
    onPointerUp={onHoldEnd}
    onPointerLeave={onHoldEnd}
    onPointerCancel={onHoldEnd}
    className={`w-7 h-7 rounded-md border text-[11px] font-mono font-semibold flex items-center justify-center transition-colors cursor-pointer ${
      active
        ? 'bg-blue-600 text-white border-blue-600'
        : darkSurface
          ? 'bg-slate-900/80 text-slate-300 border-slate-700 hover:border-blue-400'
          : 'bg-white/90 text-slate-700 border-slate-200 hover:border-blue-400'
    }`}
  >
    {label}
  </button>
);

function drawStageBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bg: StageConfig['background'],
  isDark: boolean,
  bgImage: HTMLImageElement | null,
  bgFit: StageConfig['backgroundFit'],
  pixelated: boolean
) {
  if (bg === 'image' && bgImage && bgImage.complete && bgImage.naturalWidth > 0) {
    ctx.fillStyle = isDark ? '#0B1120' : '#F8FAFC';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.imageSmoothingEnabled = !pixelated;
    if (bgFit === 'tile') {
      const pattern = ctx.createPattern(bgImage, 'repeat');
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, w, h);
      }
    } else {
      const rect = computeBackgroundDrawRect(
        w,
        h,
        bgImage.naturalWidth,
        bgImage.naturalHeight,
        bgFit
      );
      ctx.drawImage(bgImage, rect.dx, rect.dy, rect.dw, rect.dh);
    }
    ctx.restore();
    return;
  }

  if (bg === 'solid') {
    ctx.fillStyle = isDark ? '#0B1120' : '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (bg === 'studio') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, h);
    // Subtle radial focus light at center
    const grad = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, Math.max(w, h) * 0.6);
    grad.addColorStop(0, 'rgba(37, 99, 235, 0.14)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (bg === 'checker') {
    const size = 20;
    const c1 = isDark ? '#0F172A' : '#F8FAFC';
    const c2 = isDark ? '#162033' : '#EEF2F7';
    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = c2;
    for (let y = 0; y < h; y += size) {
      for (let x = ((y / size) % 2) * size; x < w; x += size * 2) {
        ctx.fillRect(x, y, size, size);
      }
    }
    return;
  }

  if (bg === 'arena') {
    ctx.fillStyle = isDark ? '#0D1B2A' : '#EFF6FF';
    ctx.fillRect(0, 0, w, h);
    const tile = 48;
    ctx.strokeStyle = isDark ? 'rgba(59, 130, 246, 0.14)' : 'rgba(37, 99, 235, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= w; x += tile) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = 0; y <= h; y += tile) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();

    // Inner arena boundary
    ctx.strokeStyle = isDark ? 'rgba(96, 165, 250, 0.25)' : 'rgba(37, 99, 235, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(24.5, 24.5, Math.max(0, w - 49), Math.max(0, h - 49));
    return;
  }

  // Default: 'grid' (blueprint cool white / navy)
  ctx.fillStyle = isDark ? '#0B1220' : '#F8FAFC';
  ctx.fillRect(0, 0, w, h);

  const step = 32;
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(37, 99, 235, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= w; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = 0; y <= h; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();

  // Center axes
  const cx = Math.floor(w / 2) + 0.5;
  const cy = Math.floor(h / 2) + 0.5;
  ctx.strokeStyle = isDark ? 'rgba(59, 130, 246, 0.22)' : 'rgba(37, 99, 235, 0.16)';
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, h);
  ctx.moveTo(0, cy);
  ctx.lineTo(w, cy);
  ctx.stroke();
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GridSetupModal } from './components/GridSetupModal';
import { ImportModal } from './components/ImportModal';
import { InspectorPanel } from './components/InspectorPanel';
import { planRowChunkActions } from './components/RowsPerActionDialog';
import { SequenceStrip } from './components/SequenceStrip';
import { SpriteGridEditor } from './components/SpriteGridEditor';
import { StageCanvas, type StageHudSnapshot } from './components/StageCanvas';
import { TopBar } from './components/TopBar';
import storyCast from './data/story-cast-presets.json';
import heroSheet from '../../../assets/character-presets/story_cast/hero.png?url';
import bestFriendSheet from '../../../assets/character-presets/story_cast/best_friend.png?url';
import elfCompanionSheet from '../../../assets/character-presets/story_cast/elf_companion.png?url';
import type {
  CustomBackgroundSource,
  GridConfig,
  ParsedAssetPack,
  SpriteAction,
  SpriteSheetSource,
  StageConfig,
  StagePreset,
} from './types/sprite';
import { getTotalFrameCount } from './utils/animationEngine';
import { detectBlankFrames } from './utils/frameAnalysis';
import { parseAtlasJson, parseGodotTres, parseUnityMeta } from './utils/assetImporters';
import {
  DEFAULT_ACTIONS,
  DEFAULT_GRID,
  generateDefaultSpriteSheetDataUrl,
} from './utils/defaultSpriteSheet';
import { useHostBridge, type HostLoadMediaPayload } from './utils/hostBridge';
import {
  createPresetSnapshot,
  loadPresets,
  loadWorkspaceState,
  savePresets,
  saveWorkspaceState,
} from './utils/storage';

const DEFAULT_STAGE_CONFIG: StageConfig = {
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
};

const STORY_CAST_SHEETS: Record<string, { src: string; name: string }> = {
  story_cast_hero: { src: heroSheet, name: 'hero.png' },
  story_cast_best_friend: { src: bestFriendSheet, name: 'best_friend.png' },
  story_cast_elf_companion: { src: elfCompanionSheet, name: 'elf_companion.png' },
};

const STORY_CAST_PRESETS: StagePreset[] = storyCast.characters.map((character) => ({
  ...character,
  grid: storyCast.grid,
  actions: storyCast.actions as SpriteAction[],
  config: { ...DEFAULT_STAGE_CONFIG, ...storyCast.config, background: 'grid', backgroundFit: 'cover' },
}));

const DEFAULT_PRESETS: StagePreset[] = [
  {
    id: 'preset_default_knight',
    name: '默认蓝白骑士',
    grid: DEFAULT_GRID,
    actions: DEFAULT_ACTIONS,
    config: DEFAULT_STAGE_CONFIG,
    updatedAt: 1,
  },
  {
    id: 'preset_rpg_4dir',
    name: 'RPG 四向行走 (4×4)',
    grid: { cols: 4, rows: 4 },
    actions: [
      { id: 'rpg_idle', name: '待机', binding: 'idle', startFrame: 0, endFrame: 0, fps: 6, loop: true, flipX: false },
      { id: 'rpg_down', name: '向下行走', binding: 'move_down', startFrame: 0, endFrame: 3, fps: 8, loop: true, flipX: false },
      { id: 'rpg_left', name: '向左行走', binding: 'move_left', startFrame: 4, endFrame: 7, fps: 8, loop: true, flipX: false },
      { id: 'rpg_right', name: '向右行走', binding: 'move_right', startFrame: 8, endFrame: 11, fps: 8, loop: true, flipX: false },
      { id: 'rpg_up', name: '向上行走', binding: 'move_up', startFrame: 12, endFrame: 15, fps: 8, loop: true, flipX: false },
    ],
    config: { ...DEFAULT_STAGE_CONFIG, fps: 8 },
    updatedAt: 2,
  },
];

export default function App() {
  const [isDark, setIsDark] = useState(false);

  const initialSheet = useMemo<SpriteSheetSource>(() => {
    const generated = generateDefaultSpriteSheetDataUrl();
    return {
      name: 'azure_knight.png',
      src: generated.src,
      width: generated.width,
      height: generated.height,
      sourceFormat: 'builtin',
    };
  }, []);

  // Hydrate persisted grid (rows/cols), action list, and stage config from localStorage
  const hydratedWorkspace = useMemo(
    () =>
      loadWorkspaceState({
        grid: DEFAULT_GRID,
        actions: DEFAULT_ACTIONS,
        config: DEFAULT_STAGE_CONFIG,
      }),
    []
  );

  const [sheet, setSheet] = useState<SpriteSheetSource>(initialSheet);
  const [imageElement, setImageElement] = useState<HTMLImageElement | null>(null);
  // 空白帧索引集：播放动画时跳过（行尾补空/跨行动画空档），换图或改网格后重算
  const [blankFrames, setBlankFrames] = useState<ReadonlySet<number>>(() => new Set<number>());
  const [customBackground, setCustomBackground] = useState<CustomBackgroundSource | null>(null);
  const [backgroundImageElement, setBackgroundImageElement] = useState<HTMLImageElement | null>(
    null
  );
  const [grid, setGrid] = useState<GridConfig>(hydratedWorkspace.grid);
  const [actions, setActions] = useState<SpriteAction[]>(hydratedWorkspace.actions);
  const [selectedActionId, setSelectedActionId] = useState<string | null>(
    hydratedWorkspace.actions[0]?.id ?? null
  );
  const [editingActionId, setEditingActionId] = useState<string | null>(null);
  const [showOtherActionRanges, setShowOtherActionRanges] = useState(true);
  const [config, setConfig] = useState<StageConfig>(hydratedWorkspace.config);

  // Persisted presets
  const [presets, setPresets] = useState<StagePreset[]>(() => loadPresets(DEFAULT_PRESETS, undefined, STORY_CAST_PRESETS));
  const [activePresetId, setActivePresetId] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [manualPreviewFrame, setManualPreviewFrame] = useState<number | null>(null);
  const [capturingActionId, setCapturingActionId] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  // 宿主注入图片但未携带网格时的行列选择弹窗（非 null 即打开）
  const [gridSetupSheet, setGridSetupSheet] = useState<{ key: string; name: string } | null>(null);
  const [gridSetupPending, setGridSetupPending] = useState(false);
  // 顶栏「网格」按钮手动打开的行列调节弹窗（与首开引导共用 GridSetupModal）
  const [manualGridOpen, setManualGridOpen] = useState(false);
  // 用户跳过后不再对同一张图重复弹（切到其它无网格图仍会弹）
  const gridSetupSkippedKeysRef = useRef<Set<string>>(new Set());
  const [triggerActionRequest, setTriggerActionRequest] = useState<{
    actionId: string;
    nonce: number;
  } | null>(null);
  const [previewLoopRequest, setPreviewLoopRequest] = useState<{
    actionId: string;
    nonce: number;
  } | null>(null);

  const [hud, setHud] = useState<StageHudSnapshot>({
    actionId: hydratedWorkspace.actions[0]?.id ?? null,
    actionName: hydratedWorkspace.actions[0]?.name ?? '待机',
    frameIndex: 0,
    x: 0,
    y: 0,
    z: 0,
    flipX: false,
    isMoving: false,
  });

  // Sync Tailwind v4 class-based dark mode on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  // Persist grid (rows/cols), action list, and stage config
  useEffect(() => {
    saveWorkspaceState({ grid, actions, config });
  }, [grid, actions, config]);

  // Persist presets
  useEffect(() => {
    savePresets(presets);
  }, [presets]);

  // Load HTMLImageElement whenever sheet.src changes
  useEffect(() => {
    if (!sheet.src) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      setImageElement(img);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        setSheet((prev) =>
          prev.width === img.naturalWidth && prev.height === img.naturalHeight
            ? prev
            : { ...prev, width: img.naturalWidth, height: img.naturalHeight }
        );
      }
    };
    img.src = sheet.src;
    return () => {
      cancelled = true;
    };
  }, [sheet.src]);

  // Detect fully transparent frames whenever the sheet image / grid / atlas changes
  useEffect(() => {
    setBlankFrames(detectBlankFrames(imageElement, grid, sheet.atlasFrames));
  }, [imageElement, grid, sheet.atlasFrames]);

  // Load HTMLImageElement whenever customBackground.src changes
  useEffect(() => {
    if (!customBackground?.src) {
      setBackgroundImageElement(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        setBackgroundImageElement(img);
      }
    };
    img.src = customBackground.src;
    return () => {
      cancelled = true;
    };
  }, [customBackground?.src]);

  const totalFrames = getTotalFrameCount(grid, sheet.atlasFrames);
  const selectedAction = useMemo(
    () => actions.find((a) => a.id === selectedActionId) ?? null,
    [actions, selectedActionId]
  );
  const editingAction = useMemo(
    () => actions.find((a) => a.id === editingActionId) ?? null,
    [actions, editingActionId]
  );

  const loadImageFile = useCallback((file: File, keepAtlas = false) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setSheet((prev) => ({
        name: file.name,
        src: dataUrl,
        width: prev.width,
        height: prev.height,
        atlasFrames: keepAtlas ? prev.atlasFrames : undefined,
        sourceFormat: keepAtlas ? prev.sourceFormat : 'image',
      }));
      setManualPreviewFrame(null);
    };
    reader.readAsDataURL(file);
  }, []);

  const handleApplyPack = useCallback((pack: ParsedAssetPack, imageFile?: File) => {
    if (imageFile) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        setSheet({
          name: imageFile.name,
          src: dataUrl,
          width: 0,
          height: 0,
          atlasFrames: pack.atlasFrames,
          sourceFormat: pack.format,
        });
      };
      reader.readAsDataURL(imageFile);
    } else {
      setSheet((prev) => ({
        ...prev,
        name: `${pack.name} (${pack.format.toUpperCase()})`,
        atlasFrames: pack.atlasFrames,
        sourceFormat: pack.format,
      }));
    }

    if (pack.inferredGrid) {
      setGrid(pack.inferredGrid);
    }
    if (pack.actions.length > 0) {
      setActions(pack.actions);
      setSelectedActionId(pack.actions[0].id);
    }
    setEditingActionId(null);
    setManualPreviewFrame(null);
    setIsPlaying(true);
  }, []);

  const handleDropFiles = useCallback(
    async (fileList: FileList) => {
      const files = Array.from(fileList);
      const imageFile = files.find((f) => /\.(png|jpe?g|webp|gif)$/i.test(f.name));
      const configFile = files.find((f) => /\.(tres|meta|json)$/i.test(f.name));

      if (configFile) {
        try {
          const text = await configFile.text();
          const lower = configFile.name.toLowerCase();
          const pack = lower.endsWith('.tres')
            ? parseGodotTres(text, configFile.name)
            : lower.endsWith('.meta')
              ? parseUnityMeta(text, configFile.name, sheet.height || 384)
              : parseAtlasJson(text, configFile.name);
          if (pack.atlasFrames.length > 0) {
            handleApplyPack(pack, imageFile);
            return;
          }
        } catch {
          // Fall through to plain image load if config fails
        }
      }

      if (imageFile) {
        loadImageFile(imageFile, false);
      }
    },
    [handleApplyPack, loadImageFile, sheet.height]
  );

  const handleResetDefault = useCallback(() => {
    setSheet(initialSheet);
    setGridSetupPending(false);
    setGrid(DEFAULT_GRID);
    setActions(DEFAULT_ACTIONS);
    setSelectedActionId(DEFAULT_ACTIONS[0]?.id ?? null);
    setEditingActionId(null);
    setManualPreviewFrame(null);
    setIsPlaying(true);
  }, [initialSheet]);

  // ===== 画布宿主桥（嵌入 flow-spaces iframe 时生效，独立打开时自动关闭）=====
  const handleHostLoadMedia = useCallback((payload: HostLoadMediaPayload) => {
    const sheetInfo = payload.sheet;
    if (sheetInfo?.dataUrl) {
      setSheet({
        name: sheetInfo.fileName || 'sprite-sheet.png',
        src: sheetInfo.dataUrl,
        width: 0,
        height: 0,
        atlasFrames: sheetInfo.atlasFrames,
        sourceFormat: sheetInfo.sourceFormat ?? 'image',
      });
      setManualPreviewFrame(null);
      setIsPlaying(true);
    }
    const bg = payload.background;
    if (bg?.dataUrl) {
      setCustomBackground({ name: bg.fileName || 'background.png', src: bg.dataUrl });
      setConfig((prev) => (prev.background === 'image' ? prev : { ...prev, background: 'image' }));
    }
    const state = payload.state;
    if (state) {
      if (state.grid) setGrid(state.grid);
      if (state.actions) {
        setActions(state.actions);
        setSelectedActionId(state.actions[0]?.id ?? null);
        setEditingActionId(null);
      }
      if (state.config) {
        setConfig((prev) => {
          const merged = { ...prev, ...state.config };
          // 草稿要求图片背景但本次消息未带背景 → 回退网格，避免空白舞台
          if (merged.background === 'image' && !bg?.dataUrl && !customBackground) {
            merged.background = 'grid';
          }
          return merged;
        });
      }
    }
    // 首次载入图片但未设置网格（非图集帧模式）→ 弹出行列选择；
    // 带网格或图集帧则直接恢复。
    if (!sheetInfo?.dataUrl) return;
    const needsGrid = !sheetInfo.atlasFrames?.length && !state?.grid;
    setGridSetupPending(needsGrid);
    if (needsGrid) {
      const key = sheetInfo.url ?? `${sheetInfo.fileName ?? ''}|${sheetInfo.dataUrl.length}`;
      if (!gridSetupSkippedKeysRef.current.has(key)) {
        setGridSetupSheet({ key, name: sheetInfo.fileName || 'sprite-sheet.png' });
      }
    } else {
      setGridSetupSheet(null);
    }
  }, [customBackground]);

  const bridgeSnapshot = useMemo(
    () => ({ grid, actions, config, sheet, customBackground, gridSetupPending }),
    [grid, actions, config, sheet, customBackground, gridSetupPending]
  );
  const sendSnapshot = useHostBridge({
    defaultSheetSrc: initialSheet.src,
    snapshot: bridgeSnapshot,
    onLoadMedia: handleHostLoadMedia,
  });

  // 调整「脚底水平线」时在舞台上短暂高亮参考线（跳过首次挂载）
  const [footLineHighlight, setFootLineHighlight] = useState(false);
  const footLineYPrevRef = useRef<number | undefined>(config.footLineY);
  useEffect(() => {
    if (footLineYPrevRef.current === config.footLineY) return;
    footLineYPrevRef.current = config.footLineY;
    setFootLineHighlight(true);
    const t = window.setTimeout(() => setFootLineHighlight(false), 1400);
    return () => window.clearTimeout(t);
  }, [config.footLineY]);

  const handleAddAction = useCallback(() => {
    const usedKeys = new Set(
      actions.filter((a) => a.binding === 'skill' && a.hotkey).map((a) => a.hotkey!)
    );
    const nextKey = ['j', 'k', 'l', 'u', 'i', 'o', 'q', 'e'].find((k) => !usedKeys.has(k)) ?? 'u';
    const maxIdx = Math.max(0, totalFrames - 1);
    const newAction: SpriteAction = {
      id: `act_${Date.now()}`,
      name: `技能 ${actions.filter((a) => a.binding === 'skill').length + 1}`,
      binding: 'skill',
      hotkey: nextKey,
      startFrame: 0,
      endFrame: Math.min(3, maxIdx),
      fps: config.fps,
      loop: false,
      flipX: false,
    };
    setActions((prev) => [...prev, newAction]);
    setSelectedActionId(newAction.id);
  }, [actions, config.fps, totalFrames]);

  const handleClearAllActions = useCallback(() => {
    setActions([]);
    setSelectedActionId(null);
    setEditingActionId(null);
    setCapturingActionId(null);
  }, []);

  /** 根据网格行批量添加动作：每 rowsPerAction 行合并为一个动作 */
  const handleAddActionsByRows = useCallback(
    (rowsPerAction: number) => {
      if (sheet.atlasFrames) return;
      const plans = planRowChunkActions(grid, rowsPerAction, totalFrames);
      if (plans.length === 0) return;
      const usedKeys = new Set(
        actions.filter((a) => a.binding === 'skill' && a.hotkey).map((a) => a.hotkey!)
      );
      const keyPool = ['j', 'k', 'l', 'u', 'i', 'o', 'q', 'e', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'z', 'c', 'v'];
      // 编号接在已有「动作 N」之后，避免重名
      const startNo =
        actions.reduce((acc, a) => {
          const m = /^动作 (\d+)$/.exec(a.name);
          return m ? Math.max(acc, Number(m[1])) : acc;
        }, 0) + 1;
      const base = Date.now();
      const newActions: SpriteAction[] = plans.map((chunk, i) => {
        const nextKey = keyPool.find((k) => !usedKeys.has(k));
        if (nextKey) usedKeys.add(nextKey);
        return {
          id: `act_${base}_${i}`,
          name: `动作 ${startNo + i}`,
          binding: 'skill' as const,
          hotkey: nextKey,
          startFrame: chunk.startFrame,
          endFrame: chunk.endFrame,
          fps: config.fps,
          loop: false,
          flipX: false,
        };
      });
      setActions((prev) => [...prev, ...newActions]);
      setSelectedActionId(newActions[newActions.length - 1].id);
    },
    [actions, config.fps, grid, sheet.atlasFrames, totalFrames]
  );

  const handleUpdateAction = useCallback((id: string, patch: Partial<SpriteAction>) => {
    setActions((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  }, []);

  const handleDeleteAction = useCallback(
    (id: string) => {
      setActions((prev) => {
        const next = prev.filter((a) => a.id !== id);
        if (selectedActionId === id) {
          setSelectedActionId(next[0]?.id ?? null);
        }
        if (editingActionId === id) {
          setEditingActionId(null);
        }
        return next;
      });
    },
    [selectedActionId, editingActionId]
  );

  const handleToggleEditAction = useCallback(
    (id: string) => {
      setSelectedActionId(id);
      setEditingActionId((prev) => {
        const next = prev === id ? null : id;
        if (next !== null && sheet.atlasFrames) {
          setSheet((s) => ({ ...s, atlasFrames: undefined, sourceFormat: 'image' }));
        }
        return next;
      });
    },
    [sheet.atlasFrames]
  );

  const handleFinishGridEdit = useCallback(() => {
    const finishedId = editingActionId;
    setEditingActionId(null);
    if (finishedId) {
      setIsPlaying(true);
      setManualPreviewFrame(null);
      setTriggerActionRequest((prev) => ({ actionId: finishedId, nonce: (prev?.nonce ?? 0) + 1 }));
    }
  }, [editingActionId]);

  const handleGridChange = useCallback((nextGrid: GridConfig) => {
    setGrid(nextGrid);
    setGridSetupPending(false);
    setSheet((prev) =>
      prev.atlasFrames ? { ...prev, atlasFrames: undefined, sourceFormat: 'image' } : prev
    );
  }, []);

  const applyGridSetup = useCallback((nextGrid: GridConfig) => {
    handleGridChange(nextGrid);
    sendSnapshot({
      ...bridgeSnapshot,
      grid: nextGrid,
      gridSetupPending: false,
      sheet: sheet.atlasFrames ? { ...sheet, atlasFrames: undefined, sourceFormat: 'image' } : sheet,
    }, true);
  }, [bridgeSnapshot, handleGridChange, sendSnapshot, sheet]);

  // 网格选择弹窗：应用行列 / 跳过（跳过后本次打开期间同一张图不再弹）
  const handleApplyGridSetup = useCallback(
    (nextGrid: GridConfig) => {
      applyGridSetup(nextGrid);
      setGridSetupSheet(null);
    },
    [applyGridSetup]
  );
  const handleSkipGridSetup = useCallback(() => {
    setGridSetupSheet((prev) => {
      if (prev) gridSetupSkippedKeysRef.current.add(prev.key);
      return null;
    });
  }, []);
  // 顶栏手动打开：首开引导未在弹时才允许（首开弹窗打开期间按钮不可达），应用=改网格，跳过=仅关闭（不记 skipped）
  const handleApplyGridSetupManually = useCallback(
    (nextGrid: GridConfig) => {
      applyGridSetup(nextGrid);
      setManualGridOpen(false);
    },
    [applyGridSetup]
  );
  const handleSkipGridSetupManually = useCallback(() => {
    setManualGridOpen(false);
  }, []);

  const handleTriggerAction = useCallback((id: string) => {
    setEditingActionId(null);
    setIsPlaying(true);
    setManualPreviewFrame(null);
    setTriggerActionRequest((prev) => ({ actionId: id, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const handleTogglePlay = useCallback(() => {
    // 恢复播放（暂停→播放 / 手动选帧→播放）时，对当前动作开启试播循环（循环播放，每轮间隔 2 秒）
    const beginPreviewLoop = () => {
      const targetId = hud.actionId ?? selectedActionId ?? actions[0]?.id ?? null;
      if (!targetId) return;
      setPreviewLoopRequest((prev) => ({ actionId: targetId, nonce: (prev?.nonce ?? 0) + 1 }));
    };
    if (manualPreviewFrame !== null) {
      setManualPreviewFrame(null);
      setIsPlaying(true);
      beginPreviewLoop();
      return;
    }
    if (!isPlaying) {
      setIsPlaying(true);
      beginPreviewLoop();
    } else {
      setIsPlaying(false);
    }
  }, [manualPreviewFrame, isPlaying, hud.actionId, selectedActionId, actions]);

  const handleStepFrame = useCallback(
    (delta: number) => {
      setIsPlaying(false);
      setManualPreviewFrame((prev) => {
        const base = prev ?? hud.frameIndex;
        return (base + delta + totalFrames) % totalFrames;
      });
    },
    [hud.frameIndex, totalFrames]
  );

  const handleRangeDrag = useCallback(
    (start: number, end: number) => {
      if (!selectedActionId) return;
      handleUpdateAction(selectedActionId, { startFrame: start, endFrame: end });
    },
    [selectedActionId, handleUpdateAction]
  );

  const handleUpdateConfig = useCallback((patch: Partial<StageConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUploadBackground = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setCustomBackground({ name: file.name, src: dataUrl });
      setConfig((prev) => ({ ...prev, background: 'image' }));
    };
    reader.readAsDataURL(file);
  }, []);

  const handleClearBackground = useCallback(() => {
    setCustomBackground(null);
    setBackgroundImageElement(null);
    setConfig((prev) => (prev.background === 'image' ? { ...prev, background: 'grid' } : prev));
  }, []);

  // Presets handlers
  const handleSavePreset = useCallback(
    (name: string) => {
      const created = createPresetSnapshot(name, grid, actions, config);
      setPresets((prev) => [created, ...prev]);
      setActivePresetId(created.id);
    },
    [grid, actions, config]
  );

  const handleApplyPreset = useCallback(
    (id: string) => {
      const found = presets.find((p) => p.id === id);
      if (!found) return;
      setGrid({ ...found.grid });
      setActions(found.actions.map((a) => ({ ...a })));
      setConfig((prev) => ({
        ...prev,
        ...found.config,
        background:
          found.config.background === 'image' && !customBackground
            ? 'grid'
            : found.config.background,
      }));
      const presetSheet = STORY_CAST_SHEETS[found.id];
      if (presetSheet) {
        const src = new URL(presetSheet.src, window.location.href).href;
        setSheet({ name: presetSheet.name, src, width: 0, height: 0, sourceFormat: 'image', presetUrl: src });
        setGridSetupSheet(null);
      } else {
        setSheet((prev) =>
          prev.atlasFrames ? { ...prev, atlasFrames: undefined, sourceFormat: 'image' } : prev
        );
      }
      setGridSetupPending(false);
      setSelectedActionId(found.actions[0]?.id ?? null);
      setEditingActionId(null);
      setActivePresetId(found.id);
      setManualPreviewFrame(null);
      setIsPlaying(true);
    },
    [presets, customBackground]
  );

  const handleRenamePreset = useCallback((id: string, name: string) => {
    setPresets((prev) =>
      prev.map((p) => (p.id === id ? { ...p, name, updatedAt: Date.now() } : p))
    );
  }, []);

  const handleOverwritePreset = useCallback(
    (id: string) => {
      setPresets((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...p,
                grid: { ...grid },
                actions: actions.map((a) => ({ ...a })),
                config: {
                  ...config,
                  background: config.background === 'image' ? 'grid' : config.background,
                },
                updatedAt: Date.now(),
              }
            : p
        )
      );
      setActivePresetId(id);
    },
    [grid, actions, config]
  );

  const handleDeletePreset = useCallback(
    (id: string) => {
      setPresets((prev) => prev.filter((p) => p.id !== id));
      if (activePresetId === id) {
        setActivePresetId(null);
      }
    },
    [activePresetId]
  );

  const handleSwitchToGridMode = useCallback(() => {
    setSheet((prev) => ({ ...prev, atlasFrames: undefined, sourceFormat: 'image' }));
  }, []);

  const sheetDimensions =
    sheet.width > 0 && sheet.height > 0
      ? `${sheet.width}×${sheet.height} · ${totalFrames}帧`
      : `${totalFrames}帧`;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <TopBar
        sheetName={sheet.name}
        sheetDimensions={sheetDimensions}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onUploadImage={(file) => loadImageFile(file, false)}
        onOpenImportModal={() => setImportModalOpen(true)}
        onOpenGridSetup={() => {
          if (sheet.src && !sheet.atlasFrames) setManualGridOpen(true);
        }}
        gridAdjustable={Boolean(sheet.src) && !sheet.atlasFrames}
      />

      <main className="flex-1 flex min-h-0">
        {/* Left: Stage OR Sprite Grid Editor (top) + Horizontal Sequence Strip (bottom) */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {editingAction ? (
            <SpriteGridEditor
              sheet={sheet}
              grid={grid}
              action={editingAction}
              actions={actions}
              showOtherActionRanges={showOtherActionRanges}
              onToggleOtherActionRanges={() => setShowOtherActionRanges((show) => !show)}
              pixelated={config.pixelated}
              onGridChange={handleGridChange}
              onRangeChange={(startFrame, endFrame) =>
                handleUpdateAction(editingAction.id, { startFrame, endFrame })
              }
              onFinish={handleFinishGridEdit}
            />
          ) : (
            <StageCanvas
              sheet={sheet}
              imageElement={imageElement}
              backgroundImageElement={backgroundImageElement}
              grid={grid}
              actions={actions}
              config={config}
              isPlaying={isPlaying}
              isDark={isDark}
              isCapturingKey={capturingActionId !== null}
              manualPreviewFrame={manualPreviewFrame}
              blankFrames={blankFrames}
              footLineHighlight={footLineHighlight}
              triggerActionRequest={triggerActionRequest}
              previewLoopRequest={previewLoopRequest}
              onTriggerAction={handleTriggerAction}
              onClearManualPreview={() => setManualPreviewFrame(null)}
              onUpdateConfig={handleUpdateConfig}
              onHudChange={setHud}
              onDropFiles={(files) => {
                void handleDropFiles(files);
              }}
            />
          )}

          <SequenceStrip
            sheet={sheet}
            imageElement={imageElement}
            grid={grid}
            pixelated={config.pixelated}
            isPlaying={isPlaying}
            currentFrame={hud.frameIndex}
            manualPreviewFrame={manualPreviewFrame}
            selectedAction={selectedAction}
            defaultFps={config.fps}
            blankFrames={blankFrames}
            onTogglePlay={handleTogglePlay}
            onStepFrame={handleStepFrame}
            onSelectFrame={(idx) => {
              setIsPlaying(false);
              setManualPreviewFrame(idx);
            }}
            onRangeDrag={handleRangeDrag}
            onGridChange={handleGridChange}
            onSwitchToGridMode={handleSwitchToGridMode}
          />
        </div>

        {/* Right: Actions / Presets & Stage Parameters */}
        <InspectorPanel
          actions={actions}
          selectedActionId={selectedActionId}
          editingActionId={editingActionId}
          showOtherActionRanges={showOtherActionRanges}
          imageElement={imageElement}
          grid={grid}
          atlasFrames={sheet.atlasFrames}
          blankFrames={blankFrames}
          playingActionId={hud.actionId}
          totalFrames={totalFrames}
          gridRows={sheet.atlasFrames ? null : grid.rows}
          gridCols={grid.cols}
          config={config}
          customBackground={customBackground}
          presets={presets}
          activePresetId={activePresetId}
          capturingActionId={capturingActionId}
          onSelectAction={setSelectedActionId}
          onToggleEditAction={handleToggleEditAction}
          onAddAction={handleAddAction}
          onAddActionsByRows={handleAddActionsByRows}
          onClearAllActions={handleClearAllActions}
          onUpdateAction={handleUpdateAction}
          onDeleteAction={handleDeleteAction}
          onTriggerAction={handleTriggerAction}
          onSetCapturingActionId={setCapturingActionId}
          onUpdateConfig={handleUpdateConfig}
          onUploadBackground={handleUploadBackground}
          onClearBackground={handleClearBackground}
          onSavePreset={handleSavePreset}
          onApplyPreset={handleApplyPreset}
          onRenamePreset={handleRenamePreset}
          onOverwritePreset={handleOverwritePreset}
          onDeletePreset={handleDeletePreset}
        />
      </main>

      <ImportModal
        open={importModalOpen}
        currentImageHeight={sheet.height}
        onClose={() => setImportModalOpen(false)}
        onApplyPack={handleApplyPack}
        onResetDefault={handleResetDefault}
      />

      <GridSetupModal
        open={gridSetupSheet !== null || manualGridOpen}
        sheetName={gridSetupSheet?.name ?? sheet.name}
        initialGrid={gridSetupSheet !== null ? undefined : grid}
        sheetSrc={sheet.src}
        sheetWidth={sheet.width}
        sheetHeight={sheet.height}
        onApply={gridSetupSheet !== null ? handleApplyGridSetup : handleApplyGridSetupManually}
        onSkip={gridSetupSheet !== null ? handleSkipGridSetup : handleSkipGridSetupManually}
      />
    </div>
  );
}

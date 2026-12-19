import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { flowApi as Flow, getInitSkeletonUrl, registerExportCollector, whenReady, type MediaItem } from './services/flowApi';
import {
  Upload,
  Sparkles,
  Layers,
  Shirt,
  Eye,
  EyeOff,
  RefreshCw,
  Check,
  X,
  Trash2,
  Download,
  CheckSquare,
  Square,
  Image as ImageIcon,
  Loader2,
  ChevronDown,
  Columns,
} from 'lucide-react';
import { useFlowState } from './hooks/useFlowState';
import {
  DEFAULT_STUDIO_STATE,
  isValidStudioState,
  type StudioState,
  type ActionItem,
  type LayerItem,
  type SheetVersion,
} from './types';
import { mergeActionSheetsToBase64 } from './utils/spriteUtils';
const IMAGE_MODEL = '🍌 Nano Banana 3';
const SPLIT_LAYER_INSTRUCTION =
  '用这张图使用图层拆分功能，先拆除骨架图，再精细拆分成上衣、裤子、鞋子、道具等独立部件，拆出来的各个部件保持在图层中的原始位置不变';
export function App() {
  const [state, setState, hydrated] = useFlowState<StudioState>(
    'sprite_studio_v3',
    DEFAULT_STUDIO_STATE,
    isValidStudioState,
  );
  // In-memory resolved URLs for mediaIds
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});
  const resolvingRef = useRef<Set<string>>(new Set());
  // Ephemeral UI states
  const [actionPrompt, setActionPrompt] = useState('');
  const [actionColumns, setActionColumns] = useState<number>(8);
  const [isGeneratingAction, setIsGeneratingAction] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    prompt: string;
    columns: number;
    mediaId: string;
  } | null>(null);
  const [isGeneratingOutfit, setIsGeneratingOutfit] = useState(false);
  const [showOutfitModal, setShowOutfitModal] = useState(false);
  const [outfitPrompt, setOutfitPrompt] = useState('');
  const [outfitAspectRatio, setOutfitAspectRatio] = useState('16:9');
  const [isSplittingLayers, setIsSplittingLayers] = useState(false);
  const [hoveredLayerId, setHoveredLayerId] = useState<string | null>(null);
  const [regenLayerTarget, setRegenLayerTarget] = useState<LayerItem | null>(null);
  const [regenLayerPrompt, setRegenLayerPrompt] = useState('');
  const [isRegeneratingLayer, setIsRegeneratingLayer] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCompareMode, setIsCompareMode] = useState(false);
  const [comparePos, setComparePos] = useState(50);
  const [isSkeletonDropHovered, setIsSkeletonDropHovered] = useState(false);
  const skeletonDropRef = useRef<HTMLButtonElement | null>(null);
  // Hydrate URLs for any mediaId in state or pendingAction
  const allMediaIds = useMemo(() => {
    const ids = new Set<string>();
    if (state.skeleton?.mediaId) ids.add(state.skeleton.mediaId);
    state.actions.forEach((a) => ids.add(a.mediaId));
    state.versions.forEach((v) => {
      if (v.mediaId) ids.add(v.mediaId);
    });
    state.layers.forEach((l) => ids.add(l.mediaId));
    if (pendingAction?.mediaId) ids.add(pendingAction.mediaId);
    return Array.from(ids);
  }, [state, pendingAction]);
  useEffect(() => {
    let cancelled = false;
    for (const mediaId of allMediaIds) {
      if (resolvedUrls[mediaId] || resolvingRef.current.has(mediaId)) continue;
      resolvingRef.current.add(mediaId);
      Flow.media
        .getUrl({ mediaId })
        .then(({ url }) => {
          if (!cancelled) {
            setResolvedUrls((prev) => ({ ...prev, [mediaId]: url }));
          }
        })
        .catch(() => {
          // Ignore individual hydration errors
        })
        .finally(() => {
          resolvingRef.current.delete(mediaId);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [allMediaIds, resolvedUrls]);
  // 画布骨架图输入注入：宿主 init 携带节点第一张输入图时替换 skeleton（画布输入是权威源）；
  // 未携带（节点无输入）时保留编辑器草稿。bridge 下 useFlowState 的 hydration 已等待
  // init 完成，因此 hydrated 变 true 时 getInitSkeletonUrl() 一定已可用。
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    whenReady().then(() => {
      if (cancelled) return;
      const skeletonUrl = getInitSkeletonUrl();
      if (skeletonUrl && state.skeleton?.mediaId !== skeletonUrl) {
        setState((prev) =>
          prev.skeleton?.mediaId === skeletonUrl
            ? prev
            : {
                ...prev,
                skeleton: { mediaId: skeletonUrl, mimeType: 'image/png', name: '画布输入图' },
              },
        );
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);
  // Register drag-and-drop for skeleton upload
  const handleSkeletonMedia = useCallback(
    (media: MediaItem) => {
      setState((prev) => ({
        ...prev,
        skeleton: {
          mediaId: media.mediaId,
          mimeType: media.mimeType,
          name: media.name,
        },
      }));
      setErrorMsg(null);
    },
    [setState],
  );
  useEffect(() => {
    const unregister = Flow.media.registerDropTarget({
      element: skeletonDropRef,
      id: 'skeleton-upload',
      filter: 'image',
      onHoverChange: setIsSkeletonDropHovered,
      onDrop: handleSkeletonMedia,
    });
    return unregister;
  }, [handleSkeletonMedia]);
  const handleSelectSkeleton = async () => {
    try {
      setErrorMsg(null);
      const media = await Flow.media.select({ filter: 'image' });
      if (media) {
        handleSkeletonMedia(media);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '选择骨架图失败');
    }
  };
  // Generate Action Sprite Sheet
  const handleGenerateAction = async (overridePrompt?: string, overrideCols?: number) => {
    const promptText = (overridePrompt ?? actionPrompt).trim();
    const cols = overrideCols ?? actionColumns;
    if (!state.skeleton) {
      setErrorMsg('请先上传角色骨架图');
      return;
    }
    if (!promptText) {
      setErrorMsg('请输入动作描述');
      return;
    }
    setIsGeneratingAction(true);
    setErrorMsg(null);
    try {
      const fullPrompt = `Based on the character skeleton/rig reference image, generate a clean 2D game character sprite sheet in 1 horizontal row with exactly ${cols} equal-width animation frames showing the action: "${promptText}". Keep character proportions, silhouette, and style consistent with the skeleton. Arrange frames strictly left-to-right in 1 row and ${cols} columns on a clean solid neutral background, no text, no labels, no grid lines.`;
      const result = await Flow.generate.image({
        prompt: fullPrompt,
        referenceImageMediaIds: [state.skeleton.mediaId],
        aspectRatio: '16:9',
        modelDisplayName: IMAGE_MODEL,
      });
      setPendingAction({
        prompt: promptText,
        columns: cols,
        mediaId: result.mediaId,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '生成动作序列帧失败');
    } finally {
      setIsGeneratingAction(false);
    }
  };
  const handleConfirmPendingAction = () => {
    if (!pendingAction) return;
    const newAction: ActionItem = {
      id: `act_${Date.now()}`,
      prompt: pendingAction.prompt,
      columns: pendingAction.columns,
      mediaId: pendingAction.mediaId,
      createdAt: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      actions: [newAction, ...prev.actions],
      selectedActionIds: [...prev.selectedActionIds, newAction.id],
      activeVersionId: null, // Switch to live merged view
      activeTab: 'original',
    }));
    setPendingAction(null);
    setActionPrompt('');
  };
  const handleUploadSpriteSheetToActions = async () => {
    try {
      setErrorMsg(null);
      const media = await Flow.media.select({ filter: 'image' });
      if (!media) return;
      const newAction: ActionItem = {
        id: `act_${Date.now()}`,
        prompt: media.name ? media.name.replace(/\.[^/.]+$/, '') : '上传精灵图',
        columns: actionColumns,
        mediaId: media.mediaId,
        createdAt: Date.now(),
      };
      setState((prev) => ({
        ...prev,
        actions: [newAction, ...prev.actions],
        selectedActionIds: [...prev.selectedActionIds, newAction.id],
        activeVersionId: null,
        activeTab: 'actions',
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '上传精灵图失败');
    }
  };
  const handleToggleActionSelect = (id: string) => {
    setState((prev) => {
      const exists = prev.selectedActionIds.includes(id);
      const nextSelected = exists
        ? prev.selectedActionIds.filter((item) => item !== id)
        : [...prev.selectedActionIds, id];
      return {
        ...prev,
        selectedActionIds: nextSelected,
        activeVersionId: null, // Real-time update to merged grid
      };
    });
  };
  const handleDeleteAction = (id: string) => {
    setState((prev) => ({
      ...prev,
      actions: prev.actions.filter((a) => a.id !== id),
      selectedActionIds: prev.selectedActionIds.filter((sid) => sid !== id),
    }));
  };
  const selectedActions = useMemo(
    () => state.actions.filter((a) => state.selectedActionIds.includes(a.id)),
    [state.actions, state.selectedActionIds],
  );
  const activeVersion = useMemo(
    () => state.versions.find((v) => v.id === state.activeVersionId) ?? null,
    [state.versions, state.activeVersionId],
  );
  // Helper to get a mediaId for the current center original view (applying aspect ratio & crop)
  const getCurrentOriginalMediaId = async (): Promise<string> => {
    if (activeVersion?.mediaId) {
      return activeVersion.mediaId;
    }
    if (selectedActions.length > 0) {
      const merged = await mergeActionSheetsToBase64(
        selectedActions,
        state.actionAspectRatio,
        state.actionFitMode,
      );
      const uploaded = await Flow.upload({
        base64: merged.base64,
        mimeType: merged.mimeType,
        name: 'merged_sprite_sheet.png',
        isHidden: true,
      });
      return uploaded.mediaId;
    }
    if (state.skeleton) {
      return state.skeleton.mediaId;
    }
    throw new Error('请先选择至少一个动作或上传骨架图');
  };
  // Generate New Outfit
  const handleGenerateOutfit = async () => {
    if (!outfitPrompt.trim()) {
      setErrorMsg('请输入新衣服的提示词');
      return;
    }
    setIsGeneratingOutfit(true);
    setErrorMsg(null);
    try {
      const baseMediaId = await getCurrentOriginalMediaId();
      const refs = state.skeleton
        ? [baseMediaId, state.skeleton.mediaId]
        : [baseMediaId];
      const prompt = `Keep the exact character pose, frame layout, and animation sequence from the sprite sheet reference, but dress the character in a new outfit: "${outfitPrompt.trim()}". Maintain consistent proportions across every frame on a clean neutral background.`;
      const result = await Flow.generate.image({
        prompt,
        referenceImageMediaIds: refs,
        aspectRatio: '16:9',
        modelDisplayName: IMAGE_MODEL,
      });
      const newVersion: SheetVersion = {
        id: `ver_${Date.now()}`,
        label: `换装 v${state.versions.length + 1}: ${outfitPrompt.trim().slice(0, 12)}`,
        mediaId: result.mediaId,
        source: 'outfit',
        outfitPrompt: outfitPrompt.trim(),
        createdAt: Date.now(),
      };
      setState((prev) => ({
        ...prev,
        versions: [newVersion, ...prev.versions],
        activeVersionId: newVersion.id,
        activeTab: 'original',
      }));
      setShowOutfitModal(false);
      setOutfitPrompt('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '生成新衣服失败');
    } finally {
      setIsGeneratingOutfit(false);
    }
  };
  // Split Layers
  const handleSplitLayers = async () => {
    setIsSplittingLayers(true);
    setErrorMsg(null);
    try {
      const targetMediaId = await getCurrentOriginalMediaId();
      const result = await Flow.generate.imageLayers({
        mediaId: targetMediaId,
        prompt: SPLIT_LAYER_INSTRUCTION,
      });
      const newLayers: LayerItem[] = result.layers.map((layer, idx) => ({
        id: `layer_${Date.now()}_${idx}`,
        name: idx === 0 ? '背景层' : `部件 ${idx}`,
        mediaId: layer.mediaId,
        visible: true,
      }));
      setState((prev) => ({
        ...prev,
        layers: newLayers,
        layerCollectionId: result.collectionId ?? null,
        activeTab: 'parts',
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '拆分图层失败');
    } finally {
      setIsSplittingLayers(false);
    }
  };
  // Toggle Layer Visibility
  const handleToggleLayerVisible = (id: string) => {
    setState((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)),
    }));
  };
  // Regenerate Single Layer
  const handleRegenerateLayer = async () => {
    if (!regenLayerTarget || !regenLayerPrompt.trim()) return;
    setIsRegeneratingLayer(true);
    setErrorMsg(null);
    try {
      const result = await Flow.generate.image({
        prompt: `Modify this character sprite part/layer according to feedback: "${regenLayerPrompt.trim()}". Keep the exact same position, scale, and transparent-friendly background.`,
        referenceImageMediaIds: [regenLayerTarget.mediaId],
        aspectRatio: '16:9',
        modelDisplayName: IMAGE_MODEL,
        ...(state.layerCollectionId ? { collectionId: state.layerCollectionId } : {}),
      });
      setState((prev) => ({
        ...prev,
        layers: prev.layers.map((l) =>
          l.id === regenLayerTarget.id ? { ...l, mediaId: result.mediaId } : l,
        ),
      }));
      setRegenLayerTarget(null);
      setRegenLayerPrompt('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '重新生成部件失败');
    } finally {
      setIsRegeneratingLayer(false);
    }
  };
  // Download current original image + all split part layers
  const handleDownloadCurrent = async () => {
    try {
      setErrorMsg(null);
      if (activeVersion?.mediaId) {
        const { base64, mimeType } = await Flow.media.getBase64({
          mediaId: activeVersion.mediaId,
        });
        await Flow.download({
          base64,
          mimeType: (mimeType as 'image/png' | 'image/jpeg') || 'image/png',
          filename: `sprite_${activeVersion.id}.png`,
        });
      } else if (selectedActions.length > 0) {
        const merged = await mergeActionSheetsToBase64(selectedActions);
        await Flow.download({
          base64: merged.base64,
          mimeType: merged.mimeType,
          filename: 'merged_actions.png',
        });
      }
      for (let i = 0; i < state.layers.length; i++) {
        const layer = state.layers[i];
        const { base64, mimeType } = await Flow.media.getBase64({
          mediaId: layer.mediaId,
        });
        await Flow.download({
          base64,
          mimeType: (mimeType as 'image/png' | 'image/jpeg') || 'image/png',
          filename: `part_${i + 1}.png`,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '导出失败');
    }
  };
  const handleDownloadSingleLayer = async (layer: LayerItem, index: number) => {
    try {
      setErrorMsg(null);
      const { base64, mimeType } = await Flow.media.getBase64({
        mediaId: layer.mediaId,
      });
      await Flow.download({
        base64,
        mimeType: (mimeType as 'image/png' | 'image/jpeg') || 'image/png',
        filename: `part_${index + 1}.png`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '下载部件失败');
    }
  };
  const handleDownloadAction = async (act: ActionItem, index: number) => {
    try {
      setErrorMsg(null);
      const { base64, mimeType } = await Flow.media.getBase64({
        mediaId: act.mediaId,
      });
      await Flow.download({
        base64,
        mimeType: (mimeType as 'image/png' | 'image/jpeg') || 'image/png',
        filename: `action_${index + 1}.png`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '下载动作序列帧失败');
    }
  };
  // 导出收集：宿主「应用到画布」发 export 请求，这里返回当前主图（选中版本 / 合并动作 / 骨架）+ 全部图层
  useEffect(() => {
    registerExportCollector(async () => {
      const images: { base64: string; mimeType: string; fileName: string }[] = [];
      if (activeVersion?.mediaId) {
        const { base64, mimeType } = await Flow.media.getBase64({ mediaId: activeVersion.mediaId });
        images.push({ base64, mimeType, fileName: `sprite_${activeVersion.id}.png` });
      } else if (selectedActions.length > 0) {
        const merged = await mergeActionSheetsToBase64(
          selectedActions,
          state.actionAspectRatio,
          state.actionFitMode,
        );
        images.push({
          base64: merged.base64,
          mimeType: merged.mimeType,
          fileName: 'merged_sprite_sheet.png',
        });
      } else if (state.skeleton) {
        const { base64, mimeType } = await Flow.media.getBase64({ mediaId: state.skeleton.mediaId });
        images.push({ base64, mimeType, fileName: 'skeleton.png' });
      }
      for (let i = 0; i < state.layers.length; i++) {
        const layer = state.layers[i];
        const { base64, mimeType } = await Flow.media.getBase64({ mediaId: layer.mediaId });
        images.push({ base64, mimeType, fileName: `part_${i + 1}.png` });
      }
      if (!images.length) throw new Error('没有可导出的内容（请先生成或上传）');
      return images;
    });
  }, [activeVersion, selectedActions, state]);
  if (!hydrated) {
    return (
      <div className="h-full w-full bg-[#0d0f14] flex items-center justify-center text-slate-400">
        <Loader2 className="animate-spin mr-2" size={18} />
        <span className="text-sm">正在加载工作区...</span>
      </div>
    );
  }
  return (
    <div className="h-full w-full bg-[#0d0f14] text-slate-100 flex flex-col overflow-hidden select-none">
      {/* Error Banner */}
      {errorMsg && (
        <div className="bg-rose-950/80 border-b border-rose-800/60 px-4 py-2 text-xs text-rose-200 flex items-center justify-between shrink-0">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-300 hover:text-white ml-3"
          >
            <X size={14} />
          </button>
        </div>
      )}
      {/* Main 3-Pane Studio Layout */}
      <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        {/* LEFT PANE: Skeleton Upload, Action Generator, Multi-select Action List */}
        <aside className="order-2 md:order-1 w-full md:w-72 md:flex-none md:shrink-0 md:h-full bg-[#13161f] border-t md:border-t-0 md:border-r border-slate-800/90 flex flex-col min-h-0 overflow-y-auto">
          <div className="p-3 space-y-4">
            {/* 1. Skeleton Upload */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300 tracking-wide">
                  1. 角色骨架图
                </span>
                {state.skeleton && (
                  <button
                    type="button"
                    onClick={handleSelectSkeleton}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300"
                  >
                    更换
                  </button>
                )}
              </div>
              <button
                ref={skeletonDropRef}
                type="button"
                onClick={handleSelectSkeleton}
                className={`w-full rounded-lg border border-dashed transition-colors p-2 flex flex-col items-center justify-center gap-1.5 min-h-[96px] ${
                  isSkeletonDropHovered
                    ? 'border-indigo-400 bg-indigo-500/10'
                    : 'border-slate-700 hover:border-slate-500 bg-[#0d0f14]/60'
                }`}
              >
                {state.skeleton && resolvedUrls[state.skeleton.mediaId] ? (
                  <img
                    src={resolvedUrls[state.skeleton.mediaId]}
                    alt="角色骨架"
                    className="max-h-24 w-auto object-contain rounded"
                  />
                ) : (
                  <>
                    <Upload size={18} className="text-slate-400" />
                    <span className="text-xs text-slate-400">
                      点击或拖拽上传骨架图
                    </span>
                  </>
                )}
              </button>
            </section>
            {/* 2. Action Prompt & Columns */}
            <section className="space-y-2 pt-2 border-t border-slate-800/80">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300 tracking-wide">
                  2. 生成动作序列帧
                </span>
                <div className="flex items-center gap-1">
                  <span className="text-[11px] text-slate-400">列数:</span>
                  <select
                    value={actionColumns}
                    onChange={(e) => setActionColumns(Number(e.target.value))}
                    className="bg-[#0d0f14] border border-slate-700 rounded px-1.5 py-0.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    {[4, 6, 8, 10, 12].map((col) => (
                      <option key={col} value={col}>
                        {col}列
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <textarea
                value={actionPrompt}
                onChange={(e) => setActionPrompt(e.target.value)}
                placeholder="输入动作描述，如：向前挥剑斩击、蓄力跳跃..."
                rows={2}
                className="w-full rounded-lg bg-[#0d0f14] border border-slate-700 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
              />
              <button
                type="button"
                disabled={isGeneratingAction || !state.skeleton}
                onClick={() => handleGenerateAction()}
                className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-white flex items-center justify-center gap-1.5 transition-colors"
              >
                {isGeneratingAction ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>生成中...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    <span>生成序列帧 (1行{actionColumns}列)</span>
                  </>
                )}
              </button>
              {/* Pending Action Confirmation Card */}
              {pendingAction && (
                <div className="rounded-lg border border-indigo-500/50 bg-indigo-950/20 p-2.5 space-y-2">
                  <div className="text-[11px] text-indigo-300 font-medium">
                    序列帧预览（确认后添加到动作列表）
                  </div>
                  {resolvedUrls[pendingAction.mediaId] ? (
                    <img
                      src={resolvedUrls[pendingAction.mediaId]}
                      alt="序列帧预览"
                      className="w-full h-16 object-contain bg-[#0d0f14] rounded border border-slate-800"
                    />
                  ) : (
                    <div className="w-full h-16 bg-[#0d0f14] rounded flex items-center justify-center">
                      <Loader2 size={16} className="animate-spin text-indigo-400" />
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmPendingAction}
                      className="flex-1 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white flex items-center justify-center gap-1"
                    >
                      <Check size={13} />
                      <span>确认添加</span>
                    </button>
                    <button
                      type="button"
                      disabled={isGeneratingAction}
                      onClick={() =>
                        handleGenerateAction(pendingAction.prompt, pendingAction.columns)
                      }
                      className="flex-1 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-xs font-medium text-slate-200 flex items-center justify-center gap-1"
                    >
                      <RefreshCw size={13} />
                      <span>重新生成</span>
                    </button>
                  </div>
                </div>
              )}
            </section>
            {/* 3. Action List (Multi-select, First Frame Thumbnail) */}
            <section className="space-y-2 pt-2 border-t border-slate-800/80">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-300 tracking-wide">
                  3. 动作列表 ({state.actions.length})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleUploadSpriteSheetToActions}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-0.5"
                    title="直接上传一整张完整的精灵图到动作列表"
                  >
                    <Upload size={11} />
                    <span>上传精灵图</span>
                  </button>
                  <span className="text-[11px] text-slate-400">
                    已选 {state.selectedActionIds.length}
                  </span>
                </div>
              </div>
              {state.actions.length === 0 ? (
                <div className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-800 rounded-lg">
                  暂无动作，请先生成并确认添加
                </div>
              ) : (
                <div className="space-y-1.5">
                  {state.actions.map((act, index) => {
                    const isSelected = state.selectedActionIds.includes(act.id);
                    const url = resolvedUrls[act.mediaId];
                    return (
                      <div
                        key={act.id}
                        onClick={() => handleToggleActionSelect(act.id)}
                        className={`group flex items-center gap-2 p-1.5 rounded-lg border cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-indigo-600/15 border-indigo-500/60'
                            : 'bg-[#0d0f14]/60 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-indigo-400 shrink-0">
                          {isSelected ? <CheckSquare size={15} /> : <Square size={15} className="text-slate-500" />}
                        </div>
                        {/* First frame cropped thumbnail */}
                        <div className="w-10 h-10 rounded bg-[#0d0f14] border border-slate-800 overflow-hidden shrink-0 relative">
                          {url ? (
                            <img
                              src={url}
                              alt={act.prompt}
                              className="h-full max-w-none object-cover object-left"
                              style={{ width: `${act.columns * 100}%` }}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <ImageIcon size={12} className="text-slate-600" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs text-slate-200 truncate">
                            {act.prompt}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            1行 × {act.columns}列
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadAction(act, index);
                          }}
                          className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-emerald-400 transition-opacity"
                          title="下载动作序列帧"
                        >
                          <Download size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteAction(act.id);
                          }}
                          className="opacity-0 group-hover:opacity-100 p-1 text-slate-500 hover:text-rose-400 transition-opacity"
                          title="删除动作"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </aside>
        {/* CENTER PANE: Tabs (原图 / 部件图), Version Select, Merged Grid / Layer Composite */}
        <main className="order-1 md:order-2 flex-1 min-h-[260px] max-h-[45vh] md:max-h-none md:min-h-0 flex flex-col overflow-hidden bg-[#0a0c10]">
          {/* Center Top Bar */}
          <div className="h-11 px-3 border-b border-slate-800/90 bg-[#13161f]/80 flex items-center justify-between gap-2 shrink-0">
            {/* Tabs: 动作 / 原图 / 部件图 + 对比 */}
            <div className="flex items-center gap-1 bg-[#0d0f14] p-0.5 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setIsCompareMode(false);
                  setState((prev) => ({ ...prev, activeTab: 'actions' }));
                }}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  !isCompareMode && state.activeTab === 'actions'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                动作
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCompareMode(false);
                  setState((prev) => ({ ...prev, activeTab: 'original' }));
                }}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  !isCompareMode && state.activeTab === 'original'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                原图
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCompareMode(false);
                  setState((prev) => ({ ...prev, activeTab: 'parts' }));
                }}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  !isCompareMode && state.activeTab === 'parts'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                部件图
              </button>
              <button
                type="button"
                onClick={() => setIsCompareMode((v) => !v)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors flex items-center gap-1 ${
                  isCompareMode
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="滑条对比动作列表与原图"
              >
                <Columns size={13} />
                <span>对比</span>
              </button>
            </div>
            {/* Version Select & Export */}
            <div className="flex items-center gap-2">
              <div className="relative flex items-center">
                <select
                  value={state.activeVersionId ?? ''}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      activeVersionId: e.target.value || null,
                      activeTab: 'original',
                    }))
                  }
                  className="appearance-none bg-[#0d0f14] border border-slate-700 rounded-md pl-2.5 pr-7 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">
                    实时合并动作 ({selectedActions.length})
                  </option>
                  {state.versions.map((ver) => (
                    <option key={ver.id} value={ver.id}>
                      {ver.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={13}
                  className="pointer-events-none absolute right-2 text-slate-400"
                />
              </div>
              <button
                type="button"
                onClick={handleDownloadCurrent}
                disabled={!activeVersion?.mediaId && selectedActions.length === 0}
                className="p-1.5 rounded-md border border-slate-700 bg-[#0d0f14] text-slate-300 hover:text-white hover:border-slate-500 disabled:opacity-40"
                title="导出当前序列帧"
              >
                <Download size={14} />
              </button>
            </div>
          </div>
          {/* Center Canvas / Grid Viewport */}
          <div className="flex-1 min-h-0 overflow-auto p-4 flex items-center justify-center relative">
            {isCompareMode ? (
              /* 对比模式：滑条对比 合并动作列表 vs 原图 */
              selectedActions.length === 0 || !activeVersion?.mediaId ? (
                <div className="text-center text-slate-500 space-y-2 max-w-xs">
                  <Columns size={32} className="mx-auto text-slate-600" />
                  <p className="text-xs leading-relaxed">
                    请先在左侧勾选动作，并在右侧点击「生成新衣服」生成原图后，即可使用滑条对比
                  </p>
                </div>
              ) : (
                <div className="w-full max-w-4xl space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                    <span>左侧：动作列表（合并）</span>
                    <span>右侧：{activeVersion.label}</span>
                  </div>
                  <div
                    className="relative w-full rounded-lg border border-slate-800 bg-[#13161f] overflow-hidden select-none touch-none cursor-ew-resize"
                    onPointerMove={(e) => {
                      if (e.buttons !== 1) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const pct = ((e.clientX - rect.left) / rect.width) * 100;
                      setComparePos(Math.max(0, Math.min(100, pct)));
                    }}
                    onPointerDown={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const pct = ((e.clientX - rect.left) / rect.width) * 100;
                      setComparePos(Math.max(0, Math.min(100, pct)));
                    }}
                  >
                    {/* Base layer: Generated Original Image (sets natural dimensions) */}
                    {resolvedUrls[activeVersion.mediaId] && (
                      <img
                        src={resolvedUrls[activeVersion.mediaId]}
                        alt={activeVersion.label}
                        draggable={false}
                        className="w-full h-auto block pointer-events-none select-none"
                      />
                    )}
                    {/* Top layer: Seamless merged actions adapted to match original image dimensions */}
                    <div
                      className="absolute inset-0 w-full h-full flex flex-col pointer-events-none select-none"
                      style={{
                        clipPath: `inset(0 ${100 - comparePos}% 0 0)`,
                      }}
                    >
                      {selectedActions.map((act) => {
                        const url = resolvedUrls[act.mediaId];
                        return url ? (
                          <img
                            key={act.id}
                            src={url}
                            alt={act.prompt}
                            draggable={false}
                            className="flex-1 min-h-0 w-full h-full object-cover block pointer-events-none select-none"
                          />
                        ) : null;
                      })}
                    </div>
                    {/* Slider Divider */}
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-amber-400 pointer-events-none"
                      style={{ left: `${comparePos}%` }}
                    >
                      <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg text-[10px] font-bold">
                        ↔
                      </div>
                    </div>
                  </div>
                </div>
              )
            ) : state.activeTab === 'actions' ? (
              /* 动作 Tab: 支持修改比例 + 裁切选择，选中的动作列表无缝合并在一起 */
              <div className="w-full max-w-4xl flex flex-col gap-3 self-start">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#13161f] border border-slate-800 rounded-lg px-3 py-2">
                  <span className="text-xs text-slate-300 font-medium">
                    画布比例与裁切设置（生成新衣服将按此比例输出）
                  </span>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-xs text-slate-400">
                      <span>比例:</span>
                      <select
                        value={state.actionAspectRatio}
                        onChange={(e) =>
                          setState((prev) => ({
                            ...prev,
                            actionAspectRatio: e.target.value,
                          }))
                        }
                        className="bg-[#0d0f14] border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                      >
                        {['16:9', '1:1', '4:3', '3:4', '9:16', '21:9'].map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-slate-400">
                      <span>裁切:</span>
                      <select
                        value={state.actionFitMode}
                        onChange={(e) =>
                          setState((prev) => ({
                            ...prev,
                            actionFitMode: e.target.value as StudioState['actionFitMode'],
                          }))
                        }
                        className="bg-[#0d0f14] border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="cover">填充裁切</option>
                        <option value="contain">完整适应</option>
                        <option value="fill">拉伸铺满</option>
                      </select>
                    </label>
                  </div>
                </div>
                {selectedActions.length === 0 ? (
                  <div className="text-center text-slate-500 space-y-2 py-12">
                    <ImageIcon size={32} className="mx-auto text-slate-600" />
                    <p className="text-xs leading-relaxed">
                      请在左侧动作列表中勾选至少一个动作
                    </p>
                  </div>
                ) : (
                  <div
                    className="w-full flex flex-col rounded-lg border border-slate-800 bg-[#13161f] overflow-hidden"
                    style={{
                      aspectRatio: state.actionAspectRatio.replace(':', '/'),
                    }}
                  >
                    {selectedActions.map((act) => {
                      const url = resolvedUrls[act.mediaId];
                      return url ? (
                        <img
                          key={act.id}
                          src={url}
                          alt={act.prompt}
                          className={`flex-1 min-h-0 w-full h-full block ${
                            state.actionFitMode === 'cover'
                              ? 'object-cover'
                              : state.actionFitMode === 'contain'
                              ? 'object-contain'
                              : 'object-fill'
                          }`}
                        />
                      ) : (
                        <div key={act.id} className="flex-1 flex items-center justify-center">
                          <Loader2 size={18} className="animate-spin text-indigo-400" />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : state.activeTab === 'original' ? (
              /* 原图 Tab: 生图（换装）之后的图，支持比例与填充方式调节 */
              <div className="w-full max-w-4xl flex flex-col gap-3 self-start">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#13161f] border border-slate-800 rounded-lg px-3 py-2">
                  <span className="text-xs text-slate-300 font-medium">
                    原图比例与填充方式
                  </span>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-xs text-slate-400">
                      <span>比例:</span>
                      <select
                        value={state.originalAspectRatio}
                        onChange={(e) =>
                          setState((prev) => ({
                            ...prev,
                            originalAspectRatio: e.target.value,
                          }))
                        }
                        className="bg-[#0d0f14] border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                      >
                        {['16:9', '1:1', '4:3', '3:4', '9:16', '21:9'].map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-slate-400">
                      <span>填充:</span>
                      <select
                        value={state.originalFitMode}
                        onChange={(e) =>
                          setState((prev) => ({
                            ...prev,
                            originalFitMode: e.target.value as StudioState['originalFitMode'],
                          }))
                        }
                        className="bg-[#0d0f14] border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="contain">完整适应</option>
                        <option value="cover">填充裁切</option>
                        <option value="fill">拉伸铺满</option>
                      </select>
                    </label>
                  </div>
                </div>
                {activeVersion?.mediaId ? (
                  <div
                    className="w-full rounded-lg border border-slate-800 bg-[#13161f] overflow-hidden flex items-center justify-center"
                    style={{
                      aspectRatio: state.originalAspectRatio.replace(':', '/'),
                    }}
                  >
                    {resolvedUrls[activeVersion.mediaId] ? (
                      <img
                        src={resolvedUrls[activeVersion.mediaId]}
                        alt={activeVersion.label}
                        className={`w-full h-full block ${
                          state.originalFitMode === 'cover'
                            ? 'object-cover'
                            : state.originalFitMode === 'contain'
                            ? 'object-contain'
                            : 'object-fill'
                        }`}
                      />
                    ) : (
                      <Loader2 size={24} className="animate-spin text-indigo-400" />
                    )}
                  </div>
                ) : (
                  <div className="text-center text-slate-500 space-y-2 py-12">
                    <Shirt size={32} className="mx-auto text-slate-600" />
                    <p className="text-xs leading-relaxed">
                      点击右侧「生成新衣服」后，生成的换装序列帧将显示在此处
                    </p>
                  </div>
                )}
              </div>
            ) : (
              /* 部件图 Tab */
              state.layers.length === 0 ? (
                <div className="text-center text-slate-500 space-y-2 max-w-xs">
                  <Layers size={32} className="mx-auto text-slate-600" />
                  <p className="text-xs leading-relaxed">
                    点击右侧「拆分图层」按钮，将当前角色序列帧拆分为独立部件
                  </p>
                </div>
              ) : (
                <div className="relative w-full max-w-4xl aspect-video bg-[#13161f] rounded-lg border border-slate-800 overflow-hidden">
                  {state.layers.map((layer) => {
                    if (!layer.visible) return null;
                    const url = resolvedUrls[layer.mediaId];
                    if (!url) return null;
                    const isHovered = hoveredLayerId === layer.id;
                    return (
                      <img
                        key={layer.id}
                        src={url}
                        alt={layer.name}
                        className="absolute inset-0 w-full h-full object-contain transition-all duration-150 pointer-events-none"
                        style={
                          isHovered
                            ? {
                                filter:
                                  'drop-shadow(0 0 2px #38bdf8) drop-shadow(0 0 6px #38bdf8)',
                                zIndex: 20,
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              )
            )}
          </div>
        </main>
        {/* RIGHT PANE: 【生成新衣服】【拆分图层】 + Layer List */}
        <aside className="order-3 w-full md:w-72 md:flex-none md:shrink-0 md:h-full bg-[#13161f] border-t md:border-t-0 md:border-l border-slate-800/90 flex flex-col min-h-0 overflow-hidden">
          {/* Top Action Buttons */}
          <div className="p-3 border-b border-slate-800/80 grid grid-cols-2 gap-2 shrink-0">
            <button
              type="button"
              disabled={isGeneratingOutfit || (!state.skeleton && selectedActions.length === 0)}
              onClick={() => setShowOutfitModal(true)}
              className="py-2 px-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-white flex items-center justify-center gap-1.5 transition-colors"
            >
              {isGeneratingOutfit ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Shirt size={14} />
              )}
              <span>生成新衣服</span>
            </button>
            <button
              type="button"
              disabled={isSplittingLayers || (!state.skeleton && selectedActions.length === 0 && !activeVersion)}
              onClick={handleSplitLayers}
              className="py-2 px-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-white flex items-center justify-center gap-1.5 transition-colors"
            >
              {isSplittingLayers ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Layers size={14} />
              )}
              <span>拆分图层</span>
            </button>
          </div>
          {/* Bottom Layer List */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-300 tracking-wide">
                部件列表 ({state.layers.length})
              </span>
              <select
                value={state.partsBg}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    partsBg: e.target.value as StudioState['partsBg'],
                  }))
                }
                className="bg-[#0d0f14] border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-200 focus:outline-none focus:border-cyan-500"
                title="选择部件图背景"
              >
                <option value="checker">透明网格</option>
                <option value="dark">深色背景</option>
                <option value="light">浅色背景</option>
                <option value="green">绿幕背景</option>
              </select>
            </div>
            {state.layers.length === 0 ? (
              <div className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-800 rounded-lg">
                暂无拆分部件
              </div>
            ) : (
              <div className="space-y-1.5">
                {state.layers
                  .filter((layer) => layer.name !== '背景层')
                  .map((layer, index) => {
                  const url = resolvedUrls[layer.mediaId];
                  const isHovered = hoveredLayerId === layer.id;
                  return (
                    <div
                      key={layer.id}
                      onMouseEnter={() => setHoveredLayerId(layer.id)}
                      onMouseLeave={() => setHoveredLayerId(null)}
                      className={`flex items-center gap-2 p-1.5 rounded-lg border transition-colors ${
                        isHovered
                          ? 'bg-cyan-500/15 border-cyan-400/70'
                          : 'bg-[#0d0f14]/60 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="w-9 h-9 rounded bg-[#0d0f14] border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                        {url ? (
                          <img
                            src={url}
                            alt={layer.name}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <Loader2 size={12} className="animate-spin text-slate-500" />
                        )}
                      </div>
                      <span className="flex-1 min-w-0 text-xs text-slate-200 truncate">
                        {layer.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleLayerVisible(layer.id)}
                        className="p-1 text-slate-400 hover:text-white"
                        title={layer.visible ? '隐藏部件' : '显示部件'}
                      >
                        {layer.visible ? <Eye size={14} /> : <EyeOff size={14} className="text-slate-600" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadSingleLayer(layer, index)}
                        className="p-1 text-slate-400 hover:text-emerald-400"
                        title="下载此部件"
                      >
                        <Download size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRegenLayerTarget(layer);
                          setRegenLayerPrompt('');
                        }}
                        className="p-1 text-slate-400 hover:text-cyan-400"
                        title="重新生成此部件"
                      >
                        <RefreshCw size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
      {/* Modal: Generate New Outfit */}
      {showOutfitModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-[#151821] border border-slate-700 p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">生成新衣服</h3>
              <button
                type="button"
                onClick={() => setShowOutfitModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300">生成比例:</span>
              <select
                value={outfitAspectRatio}
                onChange={(e) => setOutfitAspectRatio(e.target.value)}
                className="bg-[#0d0f14] border border-slate-700 rounded-md px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-violet-500"
              >
                {['16:9', '1:1', '4:3', '3:4', '9:16', '21:9'].map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              value={outfitPrompt}
              onChange={(e) => setOutfitPrompt(e.target.value)}
              placeholder="输入新服装描述，例如：赛博朋克机甲风衣、红色武士铠甲..."
              rows={3}
              className="w-full rounded-lg bg-[#0d0f14] border border-slate-700 p-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500 resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowOutfitModal(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isGeneratingOutfit || !outfitPrompt.trim()}
                onClick={handleGenerateOutfit}
                className="px-4 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-xs font-medium text-white flex items-center gap-1.5"
              >
                {isGeneratingOutfit && <Loader2 size={13} className="animate-spin" />}
                <span>开始生成</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal: Regenerate Single Layer */}
      {regenLayerTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-[#151821] border border-slate-700 p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                重新生成：{regenLayerTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => setRegenLayerTarget(null)}
                className="text-slate-400 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>
            <textarea
              value={regenLayerPrompt}
              onChange={(e) => setRegenLayerPrompt(e.target.value)}
              placeholder="输入修改意见，例如：将护肩改为金色金属材质、边缘更锐利..."
              rows={3}
              className="w-full rounded-lg bg-[#0d0f14] border border-slate-700 p-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500 resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRegenLayerTarget(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isRegeneratingLayer || !regenLayerPrompt.trim()}
                onClick={handleRegenerateLayer}
                className="px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-xs font-medium text-white flex items-center gap-1.5"
              >
                {isRegeneratingLayer && <Loader2 size={13} className="animate-spin" />}
                <span>重新生成</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
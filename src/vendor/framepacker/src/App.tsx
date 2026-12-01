import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileArchive,
  Grid,
  Keyboard,
  Scissors,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_EXPORT_CONFIG,
  DEFAULT_GLOBAL_LAYER,
  ExportConfig,
  ExtractionStats,
  FrameItem,
  GlobalLayerConfig,
  VideoSourceMeta,
  WorkspaceAsset,
} from './types/FrameStudio';
import { AssetSidebar } from './components/AssetSidebar';
import { StepExtract } from './components/StepExtract';
import { StepOrganize } from './components/StepOrganize';
import { ExportModal } from './components/ExportModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ApplyParamsDialog } from './components/ApplyParamsDialog';
import {
  ApplyParamFields,
  applyParamsToAsset,
  mergeAppliedAsset,
} from './utils/applyParams';
import {
  captureVideoPosterThumb,
  importGifAsFrames,
  importImagesAsFrames,
  importZipAsFrames,
  probeVideoMetadata,
  revokeFrameUrls,
} from './utils/mediaEngine';
import { formatTimecode } from './utils/timecode';
import { extractVideoFrames, type VideoFrameExtractor } from './utils/extractVideoFrames';
import {
  getFileOrigin,
  registerFileOrigin,
  registerSourceHttpUrl,
  restoreWorkspace,
  serializeWorkspace,
  SerializedWorkspace,
} from './utils/workspaceState';

const MAX_FILE_BYTES = 500 * 1024 * 1024;

interface ConfirmRequest {
  title: string;
  detail: string;
  confirmLabel: string;
  onConfirm: () => void;
}

/**
 * 宿主注入的预设参数（FrameEditorDialog 的 framestudio:apply-params）：
 * - fps / frameCount：抽帧帧率（frameCount 按视频时长换算，如 72 = 每 5° 一帧）
 * - format：导出格式 id（如 'png-zip'）
 * - lockFps / lockFormat：锁死对应控件（立绘转台等场景：帧数与格式必须匹配消费端）
 */
interface HostPresetParams {
  fps?: number;
  frameCount?: number;
  format?: string;
  lockFps?: boolean;
  lockFormat?: boolean;
}

function makeAssetId(): string {
  return `asset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export default function App() {
  const emptyFileInputRef = useRef<HTMLInputElement | null>(null);

  const [assets, setAssets] = useState<WorkspaceAsset[]>([]);
  const [activeAssetId, setActiveAssetId] = useState<string | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [isDraggingEmpty, setIsDraggingEmpty] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmReq, setConfirmReq] = useState<ConfirmRequest | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  // 「应用到其他素材」弹窗：记录来源素材 id；后台应用期间按素材 id 显示 loader。
  const [applySourceId, setApplySourceId] = useState<string | null>(null);
  const [applyProcessingIds, setApplyProcessingIds] = useState<string[]>([]);
  // 是否已有一个应用流程在后台执行（防止并发应用互相覆盖）。
  const applyInFlightRef = useRef(false);
  // 异步应用循环期间以 ref 为唯一数据源，避免闭包读到旧 assets。
  const assetsRef = useRef<WorkspaceAsset[]>(assets);
  // 已从宿主注入过的上游输入 URL（用于持久化去重，防止重开对话框时重复导入）。
  const importedInputsRef = useRef<string[]>([]);
  // message 监听器闭包需要读取「当前」激活素材 id。
  const activeAssetIdRef = useRef<string | null>(activeAssetId);
  const hostExtractionRef = useRef(false);
  const extractFrames = useCallback<VideoFrameExtractor>((source, ...options) =>
    extractVideoFrames(hostExtractionRef.current, source, ...options), []);
  // 宿主注入的预设参数（可选；立绘转台等消费端锁死帧率/导出格式）。
  const [hostPreset, setHostPreset] = useState<HostPresetParams | null>(null);
  // 已应用过预设的素材 id（每素材只应用一次，避免覆盖用户后续手动调整）。
  const presetAppliedIdsRef = useRef<Set<string>>(new Set());

  const activeAsset = useMemo(
    () => assets.find((a) => a.id === activeAssetId) ?? null,
    [assets, activeAssetId]
  );

  const applySourceAsset = useMemo(
    () => (applySourceId ? assets.find((a) => a.id === applySourceId) ?? null : null),
    [assets, applySourceId]
  );

  // 有帧、可批量导出的素材。
  const exportableAssets = useMemo(
    () => assets.filter((a) => a.frames.length > 0),
    [assets]
  );

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (!shortcutsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShortcutsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcutsOpen]);

  const updateAsset = useCallback(
    (id: string, updater: (prev: WorkspaceAsset) => WorkspaceAsset) => {
      setAssets((prev) => prev.map((a) => (a.id === id ? updater(a) : a)));
    },
    []
  );

  useEffect(() => {
    assetsRef.current = assets;
  }, [assets]);

  useEffect(() => {
    activeAssetIdRef.current = activeAssetId;
  }, [activeAssetId]);

  // ===== 宿主预设参数：应用到「尚未抽帧的视频素材」（新导入/重开恢复皆覆盖） =====
  // frameCount 模式按视频时长换算 fps（如 72 帧 / 6s = 12fps），clamp 到抽帧控件 1-60。
  // 已抽帧的素材不动（保留用户已完成的抽取结果与导出配置）。
  useEffect(() => {
    if (!hostPreset) return;
    setAssets((prev) => {
      let changed = false;
      const next = prev.map((a) => {
        if (presetAppliedIdsRef.current.has(a.id)) return a;
        if (a.frames.length > 0 || !a.source) return a;
        presetAppliedIdsRef.current.add(a.id);
        const patch: Partial<WorkspaceAsset> = {};
        if (typeof hostPreset.fps === 'number' && hostPreset.fps > 0) {
          patch.fps = Math.round(hostPreset.fps);
        } else if (typeof hostPreset.frameCount === 'number' && hostPreset.frameCount > 0 && a.source.duration > 0) {
          patch.fps = Math.max(1, Math.min(60, Math.round(hostPreset.frameCount / a.source.duration)));
        }
        if (hostPreset.format) {
          patch.exportConfig = { ...a.exportConfig, format: hostPreset.format as ExportConfig['format'] };
        }
        if (Object.keys(patch).length === 0) return a;
        changed = true;
        return { ...a, ...patch };
      });
      return changed ? next : prev;
    });
  }, [assets, hostPreset]);

  const handleImportFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const oversized = files.find((f) => f.size > MAX_FILE_BYTES);
      if (oversized) {
        notify(`${oversized.name} 超过 500MB`);
        return;
      }

      const zipFiles = files.filter(
        (f) => f.name.toLowerCase().endsWith('.zip') || f.type === 'application/zip'
      );
      for (const zf of zipFiles) {
        try {
          const imported = await importZipAsFrames(zf);
          if (imported.length === 0) {
            notify(`${zf.name} 内未发现图片`);
            continue;
          }
          const id = makeAssetId();
          const newAsset: WorkspaceAsset = {
            id,
            name: zf.name,
            upstreamUrl: getFileOrigin(zf) ?? null,
            kind: 'zip',
            thumbUrl: imported[0]?.originalThumbUrl ?? null,
            source: null,
            stage: 'organize',
            fps: 20,
            frames: imported,
            extractStats: {
              path: 'import',
              durationMs: 0,
              frameCount: imported.length,
              skippedFrames: 0,
            },
            globalLayer: { ...DEFAULT_GLOBAL_LAYER },
            exportConfig: {
              ...DEFAULT_EXPORT_CONFIG,
              prefix: zf.name.replace(/\.[^.]+$/, ''),
            },
          };
          setAssets((prev) => [...prev, newAsset]);
          setActiveAssetId(id);
          notify(`已导入 ${imported.length} 帧`);
        } catch (err) {
          notify(err instanceof Error ? err.message : 'ZIP 解析失败');
        }
      }

      const videoFiles = files.filter(
        (f) =>
          f.type.startsWith('video/') ||
          /\.(mp4|mov|webm|avi|ogg|mkv)$/i.test(f.name)
      );
      for (const vf of videoFiles) {
        try {
          const meta = await probeVideoMetadata(vf);
          const poster = await captureVideoPosterThumb(meta.url);
          const id = makeAssetId();
          const origin = getFileOrigin(vf);
          const newAsset: WorkspaceAsset = {
            id,
            name: meta.name,
            upstreamUrl: origin ?? null,
            kind: 'video',
            thumbUrl: poster,
            source: meta,
            stage: 'extract',
            fps: 20,
            frames: [],
            extractStats: null,
            globalLayer: { ...DEFAULT_GLOBAL_LAYER },
            exportConfig: {
              ...DEFAULT_EXPORT_CONFIG,
              prefix: meta.name.replace(/\.[^.]+$/, ''),
            },
          };
          setAssets((prev) => [...prev, newAsset]);
          setActiveAssetId(id);
          // 宿主注入的视频：登记来源 httpUrl，持久化时直接复用。
          if (origin) registerSourceHttpUrl(meta, origin);
        } catch (err) {
          notify(err instanceof Error ? err.message : '视频加载失败');
        }
      }

      // Animated GIFs → split into frames directly
      const gifFiles = files.filter(
        (f) => !zipFiles.includes(f) && (f.type === 'image/gif' || /\.gif$/i.test(f.name))
      );
      const gifHandled: File[] = [];
      for (const gf of gifFiles) {
        try {
          const imported = await importGifAsFrames(gf);
          if (imported.length === 0) continue; // static GIF → falls through to image import
          gifHandled.push(gf);
          const id = makeAssetId();
          const newAsset: WorkspaceAsset = {
            id,
            name: gf.name,
            upstreamUrl: getFileOrigin(gf) ?? null,
            kind: 'images',
            thumbUrl: imported[0]?.originalThumbUrl ?? null,
            source: null,
            stage: 'organize',
            fps: 20,
            frames: imported,
            extractStats: {
              path: 'import',
              durationMs: 0,
              frameCount: imported.length,
              skippedFrames: 0,
            },
            globalLayer: { ...DEFAULT_GLOBAL_LAYER },
            exportConfig: {
              ...DEFAULT_EXPORT_CONFIG,
              prefix: gf.name.replace(/\.[^.]+$/, ''),
            },
          };
          setAssets((prev) => [...prev, newAsset]);
          setActiveAssetId(id);
          notify(`GIF 已拆分 ${imported.length} 帧`);
        } catch (err) {
          notify(err instanceof Error ? err.message : 'GIF 拆分失败');
        }
      }

      const imageFiles = files.filter(
        (f) =>
          !zipFiles.includes(f) &&
          !videoFiles.includes(f) &&
          !gifHandled.includes(f) &&
          (f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp)$/i.test(f.name))
      );
      if (imageFiles.length > 0) {
        try {
          const imported = await importImagesAsFrames(imageFiles, 0, getFileOrigin);
          if (imported.length > 0) {
            const id = makeAssetId();
            const label =
              imageFiles.length === 1
                ? imageFiles[0].name
                : `${imageFiles[0].name} (+${imageFiles.length - 1})`;
            const newAsset: WorkspaceAsset = {
              id,
              name: label,
              upstreamUrl: null,
              kind: 'images',
              thumbUrl: imported[0]?.originalThumbUrl ?? null,
              source: null,
              stage: 'organize',
              fps: 20,
              frames: imported,
              extractStats: {
                path: 'import',
                durationMs: 0,
                frameCount: imported.length,
                skippedFrames: 0,
              },
              globalLayer: { ...DEFAULT_GLOBAL_LAYER },
              exportConfig: {
                ...DEFAULT_EXPORT_CONFIG,
                prefix: imageFiles[0].name.replace(/\.[^.]+$/, ''),
              },
            };
            setAssets((prev) => [...prev, newAsset]);
            setActiveAssetId(id);
            notify(`已导入 ${imported.length} 帧`);
          }
        } catch (err) {
          notify(err instanceof Error ? err.message : '图片导入失败');
        }
      }
    },
    [notify]
  );

  // ===== 嵌入画布节点（iframe）双向通信：宿主注入上游输入 =====
  // 1) 挂载完成后通知宿主「FrameStudio 就绪」，宿主（FrameEditorDialog）收到
  //    后回发 `framestudio:import-from-node`；2) 收到注入消息后把每个 URL
  //    fetch 成 File 复用 handleImportFiles 分流（GIF/视频/ZIP/图片序列）。
  // 独立（非嵌入）打开时 window.parent === window，跳过握手避免自导入。
  const importFromHost = useCallback(
    async (files: Array<{ name: string; url: string }>) => {
      // 登记已注入的输入 URL，序列化进 importedInputs 防止下次重开重复导入。
      for (const f of files) {
        if (!importedInputsRef.current.includes(f.url)) {
          importedInputsRef.current = [...importedInputsRef.current, f.url];
        }
      }
      const fetched: File[] = [];
      for (const f of files) {
        try {
          const res = await fetch(f.url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const blob = await res.blob();
          const file = new File([blob], f.name, { type: blob.type || 'application/octet-stream' });
          // 登记原始 httpUrl：视频源建资产后序列化直接复用该引用，避免重传。
          registerFileOrigin(file, f.url);
          fetched.push(file);
        } catch {
          notify(`上游输入拉取失败：${f.name}`);
        }
      }
      if (fetched.length > 0) await handleImportFiles(fetched);
    },
    [handleImportFiles, notify]
  );

  // 宿主注入编辑状态快照（对话框重开时）：恢复工作区并回执 state-restored。
  const handleRestoreState = useCallback(
    async (snapshot: SerializedWorkspace) => {
      let error: string | undefined;
      try {
        const restored = await restoreWorkspace(snapshot);
        setAssets(restored.assets);
        setActiveAssetId(
          restored.assets.some((a) => a.id === snapshot.activeAssetId)
            ? snapshot.activeAssetId
            : restored.assets[0]?.id ?? null
        );
        importedInputsRef.current = [...restored.importedInputs];
        if (restored.assets.length > 0) {
          notify(`已恢复 ${restored.assets.length} 个素材`);
        }
      } catch (err) {
        error = err instanceof Error ? err.message : '编辑状态恢复失败';
        notify(error);
      }
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'framestudio:state-restored', payload: { error } }, window.location.origin);
      }
    },
    [notify]
  );

  useEffect(() => {
    const post = (msg: unknown) => {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(msg, window.location.origin);
      }
    };
    post({ type: 'framestudio:ready' });
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const data = event.data;
      if (!data || typeof data !== 'object' || typeof (data as { type?: unknown }).type !== 'string') return;
      const msg = data as {
        type: string;
        enabled?: boolean;
        payload?: {
          files?: Array<{ name: string; url: string }>;
          snapshot?: SerializedWorkspace;
        };
      };
      if (msg.type === 'framestudio:extraction-backend') {
        hostExtractionRef.current = msg.enabled === true;
        return;
      }
      if (msg.type === 'framestudio:import-from-node' && Array.isArray(msg.payload?.files)) {
        void importFromHost(msg.payload!.files!);
        return;
      }
      if (msg.type === 'framestudio:restore-state' && msg.payload?.snapshot) {
        void handleRestoreState(msg.payload.snapshot);
        return;
      }
      if (msg.type === 'framestudio:apply-params' && msg.payload) {
        // 宿主预设（可选）：立绘转台等消费端锁帧率/导出格式，见 HostPresetParams。
        const p = msg.payload as {
          preset?: HostPresetParams;
        };
        if (p.preset && typeof p.preset === 'object') {
          setHostPreset(p.preset);
        }
        return;
      }
      if (msg.type === 'framestudio:collect-state') {
        // 宿主保存新增 Blob，并将文件引用写入节点。
        void (async () => {
          try {
            const snapshot = await serializeWorkspace(
              assetsRef.current,
              activeAssetIdRef.current,
              importedInputsRef.current
            );
            post({ type: 'framestudio:collected-state', payload: { snapshot } });
          } catch (err) {
            post({
              type: 'framestudio:collected-state',
              payload: {
                error: err instanceof Error ? err.message : '工作区序列化失败',
              },
            });
          }
        })();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [importFromHost, handleRestoreState]);

  const handleRemoveAsset = (id: string) => {
    const target = assets.find((a) => a.id === id);
    if (!target) return;

    const executeRemove = () => {
      revokeFrameUrls(target.frames);
      if (target.source?.url) {
        URL.revokeObjectURL(target.source.url);
      }
      if (target.thumbUrl && target.frames.length === 0) {
        URL.revokeObjectURL(target.thumbUrl);
      }
      setAssets((prev) => {
        const remaining = prev.filter((a) => a.id !== id);
        if (activeAssetId === id) {
          setActiveAssetId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
    };

    if (target.frames.length > 0) {
      setConfirmReq({
        title: '移除素材',
        detail: `确认移除 ${target.name}（${target.frames.length} 帧）`,
        confirmLabel: '确认移除',
        onConfirm: executeRemove,
      });
    } else {
      executeRemove();
    }
  };

  const handleActiveSourceChange = (src: VideoSourceMeta | null) => {
    if (!activeAsset) return;
    if (src === null) {
      handleRemoveAsset(activeAsset.id);
      return;
    }
    updateAsset(activeAsset.id, (prev) => ({
      ...prev,
      name: src.name,
      source: src,
    }));
  };

  const handleActiveFramesExtracted = (newFrames: FrameItem[], stats: ExtractionStats) => {
    if (!activeAsset) return;
    revokeFrameUrls(activeAsset.frames);
    updateAsset(activeAsset.id, (prev) => ({
      ...prev,
      frames: newFrames,
      extractStats: stats,
      stage: 'organize',
      thumbUrl: newFrames[0]?.originalThumbUrl ?? prev.thumbUrl,
      exportConfig: { ...prev.exportConfig, fps: prev.fps },
    }));
    notify(`已提取 ${newFrames.length} 帧`);
  };

  // 抽帧时间范围回写资产（供「应用到其他素材」与切换素材后恢复）
  const handleActiveRangePersist = useCallback(
    (range: { start: number; end: number } | null) => {
      if (!activeAssetId) return;
      updateAsset(activeAssetId, (prev) => ({ ...prev, extractRange: range }));
    },
    [activeAssetId, updateAsset]
  );

  const handleApplyParams = useCallback(
    async (sourceId: string, targetIds: string[], fields: ApplyParamFields) => {
      if (applyInFlightRef.current) {
        notify('正在应用参数，请等待完成后再试');
        return;
      }
      const source = assetsRef.current.find((a) => a.id === sourceId);
      if (!source || targetIds.length === 0) return;
      applyInFlightRef.current = true;
      // 立即关闭对话框，处理转入后台：素材列表逐个显示 loader，完成后缩略图自动刷新。
      setApplySourceId(null);
      setApplyProcessingIds(targetIds);
      let applied = 0;
      try {
        for (const targetId of targetIds) {
          const target = assetsRef.current.find((a) => a.id === targetId);
          if (!target) {
            // 处理期间被删除的素材直接跳过。
            setApplyProcessingIds((prev) => prev.filter((id) => id !== targetId));
            continue;
          }
          try {
            const appliedAsset = await applyParamsToAsset(target, source, fields, extractFrames);
            // 写回时按 uid 合并：对话框已关闭，用户可能在此期间继续编辑素材。
            const current = assetsRef.current.find((a) => a.id === targetId);
            if (current) {
              const merged = mergeAppliedAsset(target, current, appliedAsset, source, fields);
              if (merged !== current) {
                assetsRef.current = assetsRef.current.map((a) => (a.id === merged.id ? merged : a));
                setAssets(assetsRef.current);
                applied++;
              }
            } else if (target.frames.length === 0) {
              revokeFrameUrls(appliedAsset.frames);
            }
          } finally {
            setApplyProcessingIds((prev) => prev.filter((id) => id !== targetId));
          }
        }
        notify(`已应用到 ${applied} 个素材`);
      } catch (err) {
        notify(err instanceof Error ? err.message : '应用参数失败');
        // 出错时清掉剩余 loader，避免素材卡片一直转圈。
        setApplyProcessingIds([]);
      } finally {
        applyInFlightRef.current = false;
      }
    },
    [extractFrames, notify]
  );

  const activeMetaWidth = activeAsset?.frames[0]?.width ?? activeAsset?.source?.width;
  const activeMetaHeight = activeAsset?.frames[0]?.height ?? activeAsset?.source?.height;

  return (
    <div className="h-screen overflow-hidden flex flex-col bg-[#F5F9FF] text-[#0F2140]">
      <input
        ref={emptyFileInputRef}
        type="file"
        multiple
        accept="video/*,image/*,.zip"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Desktop Split Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Sidebar: Uploaded Asset List */}
        <AssetSidebar
          assets={assets}
          activeAssetId={activeAssetId}
          processingAssetIds={applyProcessingIds}
          onSelectAsset={setActiveAssetId}
          onRemoveAsset={handleRemoveAsset}
          onImportFiles={(fl) => void handleImportFiles(fl)}
          onApplyParams={setApplySourceId}
        />

        {/* Right Panel: Active Asset Workspace */}
        <main
          data-testid="workspace-panel"
          className="flex-1 min-w-0 flex flex-col bg-[#F5F9FF] overflow-hidden"
        >
          {/* Right Panel Header with Top-Right Export Button */}
          <div className="h-13 shrink-0 bg-white border-b border-[#D9E6FA] px-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              {activeAsset ? (
                <>
                  <h1
                    data-testid="active-asset-title"
                    className="text-sm font-semibold text-[#0F2140] truncate max-w-[260px]"
                  >
                    {activeAsset.name}
                  </h1>
                  <div className="hidden sm:flex items-center gap-1.5 font-mono text-xs text-[#738EB5] tabular-nums whitespace-nowrap">
                    {activeMetaWidth && activeMetaHeight && (
                      <span>
                        {activeMetaWidth}×{activeMetaHeight}
                      </span>
                    )}
                    {activeAsset.frames.length > 0 ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#2563EB] font-medium">
                          {activeAsset.frames.length} 帧
                        </span>
                      </>
                    ) : activeAsset.source ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimecode(activeAsset.source.duration)}</span>
                      </>
                    ) : null}
                  </div>

                  {activeAsset.source && (
                    <div className="inline-flex items-center p-0.5 rounded-lg bg-[#EFF6FF] ml-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          updateAsset(activeAsset.id, (prev) => ({
                            ...prev,
                            stage: 'extract',
                          }))
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          activeAsset.stage === 'extract'
                            ? 'bg-white text-[#1D4ED8] shadow-xs'
                            : 'text-[#4A658C] hover:text-[#0F2140]'
                        }`}
                      >
                        <Scissors className="w-3.5 h-3.5" />
                        帧提取
                      </button>
                      <button
                        type="button"
                        disabled={activeAsset.frames.length === 0}
                        onClick={() =>
                          updateAsset(activeAsset.id, (prev) => ({
                            ...prev,
                            stage: 'organize',
                          }))
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap disabled:opacity-40 ${
                          activeAsset.stage === 'organize'
                            ? 'bg-white text-[#1D4ED8] shadow-xs'
                            : 'text-[#4A658C] hover:text-[#0F2140]'
                        }`}
                      >
                        <Grid className="w-3.5 h-3.5" />
                        编辑与整理
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <h1 className="text-sm font-semibold text-[#738EB5] whitespace-nowrap">
                  工作区
                </h1>
              )}
            </div>

            {/* Top-Right Actions */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                aria-label="快捷键"
                onClick={() => setShortcutsOpen(true)}
                className="p-1.5 text-[#4A658C] hover:text-[#1D4ED8] bg-white border border-[#D9E6FA] rounded-lg hover:bg-[#EFF6FF] transition-colors"
              >
                <Keyboard className="w-4 h-4" />
              </button>
              <button
                type="button"
                data-testid="open-export-modal-btn"
                disabled={exportableAssets.length === 0}
                onClick={() => setExportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                导出
              </button>
            </div>
          </div>

          {/* Right Panel Body */}
          {!activeAsset ? (
            <div className="flex-1 min-h-0 overflow-y-auto p-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingEmpty(true);
                }}
                onDragLeave={() => setIsDraggingEmpty(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingEmpty(false);
                  if (e.dataTransfer.files.length > 0) {
                    void handleImportFiles(e.dataTransfer.files);
                  }
                }}
                className={`h-full min-h-[420px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-5 p-8 transition-colors ${
                  isDraggingEmpty
                    ? 'border-[#2563EB] bg-[#EFF6FF]'
                    : 'border-[#CBDDF8] bg-white'
                }`}
              >
                <div className="w-14 h-14 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <Upload className="w-6 h-6" />
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => emptyFileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-4 h-4" />
                    选择素材
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#738EB5] tabular-nums">
                  <span>MP4 / MOV / WebM</span>
                  <span aria-hidden="true">·</span>
                  <span>PNG / JPG / GIF</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <FileArchive className="w-3.5 h-3.5" />
                    ZIP
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>≤ 500MB</span>
                </div>
              </div>
            </div>
          ) : activeAsset.stage === 'extract' ? (
            <div className="flex-1 min-h-0 overflow-y-auto p-5">
              <div className="rounded-xl bg-white border border-[#D9E6FA] p-5">
                <StepExtract
                  key={activeAsset.id}
                  source={activeAsset.source}
                  onSourceChange={handleActiveSourceChange}
                  fps={activeAsset.fps}
                  extractFrames={extractFrames}
                  onFpsChange={(nextFps) =>
                    updateAsset(activeAsset.id, (prev) => ({
                      ...prev,
                      fps: nextFps,
                      exportConfig: { ...prev.exportConfig, fps: nextFps },
                    }))
                  }
                  onFramesExtracted={handleActiveFramesExtracted}
                  onRequestConfirm={setConfirmReq}
                  onNotify={notify}
                  initialRange={activeAsset.extractRange ?? null}
                  onRangePersist={handleActiveRangePersist}
                  fpsLocked={Boolean(hostPreset?.lockFps)}
                />
              </div>
            </div>
          ) : (
            /* StepOrganize manages its own scrolling and keeps the preview bar fixed at the bottom */
            <div className="flex-1 min-h-0 p-5">
              <StepOrganize
                key={activeAsset.id}
                frames={activeAsset.frames}
                onFramesChange={(nextFrames) =>
                  updateAsset(activeAsset.id, (prev) => ({
                    ...prev,
                    frames: nextFrames,
                  }))
                }
                fps={activeAsset.fps}
                onFpsChange={(nextFps) =>
                  updateAsset(activeAsset.id, (prev) => ({
                    ...prev,
                    fps: nextFps,
                    exportConfig: { ...prev.exportConfig, fps: nextFps },
                  }))
                }
                globalLayer={activeAsset.globalLayer}
                onGlobalLayerChange={(nextLayer: GlobalLayerConfig) =>
                  updateAsset(activeAsset.id, (prev) => ({
                    ...prev,
                    globalLayer: nextLayer,
                  }))
                }
                onRequestConfirm={setConfirmReq}
                onNotify={notify}
                fpsLocked={Boolean(hostPreset?.lockFps)}
              />
            </div>
          )}
        </main>
      </div>

      {/* Export Dialog triggered by top-right Export button（多素材：缩略图切换 + 统一导出下拉） */}
      <ExportModal
        open={exportModalOpen && exportableAssets.length > 0}
        assets={exportableAssets}
        defaultAssetId={activeAsset?.id ?? null}
        onConfigChange={(assetId: string, nextConfig: ExportConfig) => {
          updateAsset(assetId, (prev) => ({
            ...prev,
            exportConfig: nextConfig,
          }));
        }}
        onClose={() => setExportModalOpen(false)}
        onNotify={notify}
        formatLocked={Boolean(hostPreset?.lockFormat)}
      />

      {/* Apply Params Dialog: 把当前素材的参数覆盖到其他素材（应用后立即转后台处理） */}
      {applySourceAsset && (
        <ApplyParamsDialog
          source={applySourceAsset}
          assets={assets}
          onClose={() => setApplySourceId(null)}
          onApply={(targetIds, fields) => {
            void handleApplyParams(applySourceAsset.id, targetIds, fields);
          }}
        />
      )}

      {/* Shortcuts Modal (PRD S2-19) */}
      {shortcutsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="快捷键"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2140]/35 backdrop-blur-[2px] p-4"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="w-full max-w-xs rounded-xl bg-white border border-[#BFDBFE] shadow-xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EDF3FC]">
              <h3 className="text-sm font-semibold text-[#0F2140]">快捷键</h3>
              <button
                type="button"
                aria-label="关闭快捷键"
                onClick={() => setShortcutsOpen(false)}
                className="p-1 text-[#738EB5] hover:text-[#0F2140]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-xs">
              {[
                ['Space', '播放 / 暂停预览'],
                ['Ctrl / ⌘ + A', '全选 / 取消全选'],
                ['Shift + 点击', '范围选择帧'],
                ['← / →', '灯箱切换帧'],
                ['Esc', '关闭弹窗'],
              ].map(([key, action]) => (
                <div key={key} className="flex items-center justify-between py-1">
                  <span className="text-[#4A658C]">{action}</span>
                  <kbd className="px-2 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] font-mono text-[11px] text-[#1D4ED8]">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification (Strict White & Blue) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="app-toast"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#1E3A8A] text-white text-xs font-medium shadow-lg border border-[#3B82F6]/30"
        >
          <Check className="w-3.5 h-3.5 text-[#93C5FD] shrink-0" />
          <span>{toast}</span>
          <button
            type="button"
            aria-label="关闭提示"
            onClick={() => setToast(null)}
            className="text-[#BFDBFE] hover:text-white ml-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={confirmReq !== null}
        title={confirmReq?.title ?? ''}
        detail={confirmReq?.detail ?? ''}
        confirmLabel={confirmReq?.confirmLabel ?? '确认'}
        onCancel={() => setConfirmReq(null)}
        onConfirm={() => {
          const fn = confirmReq?.onConfirm;
          setConfirmReq(null);
          fn?.();
        }}
      />
    </div>
  );
}

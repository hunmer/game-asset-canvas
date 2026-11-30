import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ControlPanel } from './components/ControlPanel';
import { FileTabs } from './components/FileTabs';
import { MediaStage } from './components/MediaStage';
import { isEmbedded, postExportedToParent, requestVideoCellSlicing, useHostBridge } from './services/hostBridge';
import type { GridCutExportResult } from './services/hostBridge';
import type {
  AspectPresetId,
  BridgeInputFile,
  BridgeVideoCellItem,
  CropRect,
  FileEditState,
  GuideLine,
  GuideOrientation,
  MediaAsset,
  MediaKind,
  ThemeMode,
} from './types/studio';
import {
  clampCellForVideoCrop,
  computeTabCells,
  dataUrlToFile,
  downloadExportResultZip,
  exportAllTabsZip,
  exportSlicesToDataUrls,
  generateDemoVideoBlob,
  mediaAssetToDataUrl,
  pad2,
  sanitizeBaseName,
} from './utils/exportZip';
import {
  clampCropRect,
  createEvenSplits,
  fitAspectCropCentered,
  getAspectRatioValue,
} from './utils/slicingMath';

const SAMPLE_IMAGE_URL = './src/assets/images/demo_architecture_grid_1796005243662.jpg';

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem('gridcut-theme');
  if (stored === 'dark' || stored === 'light') return stored;
  return 'light';
}

function genId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function createDefaultEditState(tab: Pick<MediaAsset, 'width' | 'height'>): FileEditState {
  return {
    rows: 3,
    cols: 3,
    rowSplits: createEvenSplits(3),
    colSplits: createEvenSplits(3),
    guides: [],
    cropEnabled: false,
    aspectPreset: 'free',
    cropRect: { x: 0, y: 0, width: tab.width, height: tab.height },
    imageFormat: 'png',
    videoExportMode: 'video',
    cellInset: 0,
  };
}

/** 恢复宿主持久化的编辑态：字段级校验 + 越界裁切钳制，坏值回退默认 */
function normalizeEditState(raw: unknown, tab: MediaAsset): FileEditState {
  const def = createDefaultEditState(tab);
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<FileEditState>;
  const clampInt = (v: unknown, min: number, max: number, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fb;
  const rows = clampInt(r.rows, 1, 12, def.rows);
  const cols = clampInt(r.cols, 1, 12, def.cols);
  const isSplits = (v: unknown): v is number[] =>
    Array.isArray(v) && v.length > 0 && v.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1);
  const isRect = (v: unknown): v is CropRect =>
    !!v && typeof v === 'object' &&
    typeof (v as CropRect).x === 'number' && typeof (v as CropRect).y === 'number' &&
    typeof (v as CropRect).width === 'number' && typeof (v as CropRect).height === 'number';
  const guides = Array.isArray(r.guides)
    ? r.guides.filter(
        (g): g is GuideLine =>
          !!g && typeof g === 'object' && typeof g.id === 'string' &&
          (g.orientation === 'h' || g.orientation === 'v') &&
          typeof g.position === 'number' && Number.isFinite(g.position)
      )
    : [];
  return {
    rows,
    cols,
    rowSplits: isSplits(r.rowSplits) ? r.rowSplits : createEvenSplits(rows),
    colSplits: isSplits(r.colSplits) ? r.colSplits : createEvenSplits(cols),
    guides,
    cropEnabled: r.cropEnabled === true,
    aspectPreset:
      r.aspectPreset === 'free' || r.aspectPreset === '1:1' || r.aspectPreset === '4:3' ||
      r.aspectPreset === '16:9' || r.aspectPreset === '3:4' || r.aspectPreset === '9:16'
        ? r.aspectPreset
        : 'free',
    cropRect: isRect(r.cropRect)
      ? clampCropRect(r.cropRect, tab.width, tab.height)
      : { x: 0, y: 0, width: tab.width, height: tab.height },
    imageFormat:
      r.imageFormat === 'png' || r.imageFormat === 'jpeg' || r.imageFormat === 'webp'
        ? r.imageFormat
        : 'png',
    // 默认导出视频（用户预期「视频导入导出视频」）；显式存过 frame 的保留，可切回
    videoExportMode: r.videoExportMode === 'frame' ? 'frame' : 'video',
    cellInset: clampInt(r.cellInset, 0, 40, 0),
  };
}

/** File → MediaAsset（测宽高；video 读 metadata）；kind 显式声明时优先于 mime 推断 */
async function fileToMediaAsset(file: File, id?: string, kind?: MediaKind): Promise<MediaAsset> {
  const assetKind: MediaKind = kind ?? (file.type.startsWith('video/') ? 'video' : 'image');
  const objectUrl = URL.createObjectURL(file);
  if (assetKind === 'video') {
    const video = document.createElement('video');
    video.preload = 'metadata';
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error(`视频解析失败：${file.name}`));
      };
      video.src = objectUrl;
    });
    return {
      id: id ?? genId('video'),
      kind: 'video',
      name: file.name,
      url: objectUrl,
      width: video.videoWidth || 1280,
      height: video.videoHeight || 720,
      duration: video.duration || 0,
      isObjectUrl: true,
    };
  }
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`图片解析失败：${file.name}`));
    };
    img.src = objectUrl;
  });
  return {
    id: id ?? genId('img'),
    kind: 'image',
    name: file.name,
    url: objectUrl,
    width: img.naturalWidth || 1200,
    height: img.naturalHeight || 800,
    isObjectUrl: true,
  };
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [tabs, setTabs] = useState<MediaAsset[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [editStates, setEditStates] = useState<Record<string, FileEditState>>({});
  const [showGuidesAndGrid, setShowGuidesAndGrid] = useState<boolean>(true);

  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isGeneratingSampleVideo, setIsGeneratingSampleVideo] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pickerModeRef = useRef<'append' | 'replace'>('append');
  const mediaElementRef = useRef<HTMLImageElement | HTMLVideoElement | null>(null);
  /** tabId → object URL，统一登记便于撤销 */
  const objectUrlsRef = useRef<Map<string, string>>(new Map());
  /** tabs 的最新值（回调内部读取） */
  const tabsRef = useRef<MediaAsset[]>([]);
  tabsRef.current = tabs;

  const activeTab = useMemo(
    () => (activeTabId ? tabs.find((t) => t.id === activeTabId) ?? null : null),
    [tabs, activeTabId]
  );
  const activeState = useMemo<FileEditState>(
    () => (activeTab ? editStates[activeTab.id] ?? createDefaultEditState(activeTab) : createDefaultEditState({ width: 0, height: 0 })),
    [editStates, activeTab]
  );

  // Sync Tailwind v4 .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('gridcut-theme', theme);
  }, [theme]);

  const updateActiveState = useCallback(
    (patch: Partial<FileEditState>) => {
      if (!activeTabId) return;
      setEditStates((prev) => {
        const current = prev[activeTabId] ?? createDefaultEditState({ width: 1, height: 1 });
        return { ...prev, [activeTabId]: { ...current, ...patch } };
      });
    },
    [activeTabId]
  );

  /** 追加文件为新的 tab（第一个新文件激活） */
  const appendFiles = useCallback(async (files: File[]) => {
    const usable = files.filter((f) => f && (f.type.startsWith('image/') || f.type.startsWith('video/')));
    if (usable.length === 0) return;
    const loaded: MediaAsset[] = [];
    const errors: string[] = [];
    for (const file of usable) {
      try {
        const tab = await fileToMediaAsset(file);
        objectUrlsRef.current.set(tab.id, tab.url);
        loaded.push(tab);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }
    if (loaded.length > 0) {
      setTabs((prev) => [...prev, ...loaded]);
      setEditStates((prev) => {
        const next = { ...prev };
        for (const tab of loaded) next[tab.id] = createDefaultEditState(tab);
        return next;
      });
      // 无激活 tab 时才激活首个新文件；已有激活则保持，避免打断当前编辑
      setActiveTabId((prevActive) => prevActive ?? loaded[0].id);
      setExportError(errors.length ? errors.join('；') : null);
    } else if (errors.length) {
      setExportError(errors.join('；'));
    }
  }, []);

  const closeTab = useCallback((id: string) => {
    const url = objectUrlsRef.current.get(id);
    if (url) {
      URL.revokeObjectURL(url);
      objectUrlsRef.current.delete(id);
    }
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      const next = prev.filter((t) => t.id !== id);
      setActiveTabId((cur) => {
        if (cur !== id) return cur;
        return next[Math.min(idx, next.length - 1)]?.id ?? null;
      });
      return next;
    });
    setEditStates((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setExportError(null);
  }, []);

  /** 用新文件替换激活 tab（保位置重插，编辑态重置） */
  const replaceActiveTab = useCallback(async (file: File) => {
    const old = tabsRef.current.find((t) => t.id === activeTabId);
    if (!old) {
      await appendFiles([file]);
      return;
    }
    let fresh: MediaAsset;
    try {
      fresh = await fileToMediaAsset(file);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : String(err));
      return;
    }
    objectUrlsRef.current.set(fresh.id, fresh.url);
    const oldIdx = tabsRef.current.findIndex((t) => t.id === old.id);
    setTabs((prev) => {
      const next = [...prev];
      next.splice(oldIdx, 1, fresh);
      return next;
    });
    setEditStates((prev) => {
      const next = { ...prev };
      delete next[old.id];
      next[fresh.id] = createDefaultEditState(fresh);
      return next;
    });
    setActiveTabId(fresh.id);
    setExportError(null);
    const oldUrl = objectUrlsRef.current.get(old.id);
    if (oldUrl) {
      URL.revokeObjectURL(oldUrl);
      objectUrlsRef.current.delete(old.id);
    }
  }, [activeTabId, appendFiles]);

  const loadSampleImage = useCallback(() => {
    const img = new Image();
    img.onload = () => {
      const tab: MediaAsset = {
        id: genId('sample-img'),
        kind: 'image',
        name: 'architecture_sample.jpg',
        url: SAMPLE_IMAGE_URL,
        width: img.naturalWidth || 1408,
        height: img.naturalHeight || 1056,
        isObjectUrl: false,
      };
      setTabs((prev) => [...prev, tab]);
      setEditStates((prev) => ({ ...prev, [tab.id]: createDefaultEditState(tab) }));
      if (tabsRef.current.length === 0) setActiveTabId(tab.id);
      setExportError(null);
    };
    img.src = SAMPLE_IMAGE_URL;
  }, []);

  // 首次启动：独立模式自动载入示例图；嵌入模式等宿主注入
  const bootedRef = useRef(false);
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    if (!isEmbedded()) loadSampleImage();
    return () => {
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrlsRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadSampleVideo = useCallback(async () => {
    setIsGeneratingSampleVideo(true);
    setExportError(null);
    try {
      const blob = await generateDemoVideoBlob();
      if (!blob) {
        setExportError('当前浏览器不支持视频录制');
        return;
      }
      const file = new File([blob], 'motion_sample.webm', { type: 'video/webm' });
      await appendFiles([file]);
    } catch {
      setExportError('示例视频生成失败');
    } finally {
      setIsGeneratingSampleVideo(false);
    }
  }, [appendFiles]);

  const triggerUpload = useCallback((mode: 'append' | 'replace' = 'append') => {
    pickerModeRef.current = mode;
    fileInputRef.current?.click();
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    if (pickerModeRef.current === 'replace') {
      replaceActiveTab(files[0]).then(() => appendFiles(files.slice(1)));
    } else {
      appendFiles(files);
    }
  };

  // ---------- 宿主桥 ----------
  const handleBridgeLoadMedia = async (payload: { files?: BridgeInputFile[]; states?: Record<string, FileEditState> }) => {
    const items = Array.isArray(payload?.files) ? payload.files : [];
    if (items.length === 0) return;
    // 宿主注入 = 节点输入语义：替换全部现有 tab。
    // 先撤销旧 objectURL（若放到循环后，会把本轮新建的 URL 一并 revoke，导出时图片加载失败）
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrlsRef.current.clear();
    const loaded: MediaAsset[] = [];
    const errors: string[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item?.dataUrl) continue;
      const fileName = item.fileName || `输入-${i + 1}`;
      try {
        const file = await dataUrlToFile(item.dataUrl, fileName);
        const kind: MediaKind = item.kind ?? (file.type.startsWith('video/') ? 'video' : 'image');
        const tab = await fileToMediaAsset(file, item.id, kind);
        // bridge 来源：父页持有原始 URL（视频切片导出时按 tabId 映射，无需回传文件内容）
        tab.origin = 'bridge';
        tab.sourceDataUrl = item.dataUrl;
        objectUrlsRef.current.set(tab.id, tab.url);
        loaded.push(tab);
      } catch (err) {
        errors.push(`${fileName}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (loaded.length === 0) {
      setExportError(errors.length ? `输入载入失败 → ${errors.join('；')}` : '输入载入失败');
      return;
    }
    setTabs(loaded);
    const restore = payload?.states;
    setEditStates(() => {
      const next: Record<string, FileEditState> = {};
      for (const tab of loaded) {
        next[tab.id] = normalizeEditState(restore?.[tab.id], tab);
      }
      return next;
    });
    setActiveTabId(loaded[0].id);
    setExportError(errors.length ? `部分输入载入失败 → ${errors.join('；')}` : null);
  };

  /**
   * 嵌入模式导出：图片 tab 本地渲染切片 dataUrl；视频 tab 把 cell（偶数钳制）发给父页
   * 做 ffmpeg 画面裁切（整段重编码输出 mp4），逐项等待回填后合成 exported 结果。
   * holdExportingWindow：导出窗口（isExporting/进度）不自动收尾，由调用方延续使用
   * （嵌入模式「下载 ZIP 压缩包」复用本链路后接着打包下载）。
   */
  const runExportToCanvas = async (opts?: {
    holdExportingWindow?: boolean;
  }): Promise<GridCutExportResult> => {
    if (isExporting) throw new Error('正在导出中，请稍候');
    if (tabs.length === 0) throw new Error('尚无文件可导出');

    const imageTabs = tabs.filter((t) => t.kind === 'image');
    const videoTabs = tabs.filter((t) => t.kind === 'video');

    // 视频切片请求项（源文件解析是异步的，先构建）
    const videoItems: BridgeVideoCellItem[] = [];
    for (const tab of videoTabs) {
      const st = editStates[tab.id] ?? createDefaultEditState(tab);
      const cells = computeTabCells(tab, st);
      // 本地 tab 父页无 URL 映射，随请求携带源文件；bridge tab 由父页按 tabId 取原始 URL
      let sourceDataUrl: string | undefined;
      if (tab.origin !== 'bridge') {
        try {
          sourceDataUrl = await mediaAssetToDataUrl(tab);
        } catch {
          sourceDataUrl = undefined;
        }
      }
      for (const cell of cells) {
        videoItems.push({
          id: `${tab.id}#${cell.index}`,
          tabId: tab.id,
          fileName: `${sanitizeBaseName(tab.name)}_r${pad2(cell.row)}_c${pad2(cell.col)}.mp4`,
          cell: clampCellForVideoCrop(cell, tab.width, tab.height),
          ...(sourceDataUrl ? { sourceDataUrl } : {}),
        });
      }
    }

    const imageCellTotal = imageTabs.reduce(
      (sum, tab) => sum + computeTabCells(tab, editStates[tab.id] ?? createDefaultEditState(tab)).length,
      0
    );
    if (imageCellTotal === 0 && videoItems.length === 0) {
      throw new Error('没有可导出的切片（请先调整网格/裁切）');
    }

    // 进度权重：图片渲染段 [0, imageShare]，视频 ffmpeg 段 [imageShare, 100]
    const imageShare = videoItems.length > 0 ? (imageCellTotal > 0 ? 40 : 0) : 100;

    setIsExporting(true);
    setExportProgress(0);
    setExportError(null);
    try {
      const images = imageCellTotal > 0
        ? await exportSlicesToDataUrls({
            tabs: imageTabs,
            states: editStates,
            defaultState: createDefaultEditState({ width: 1, height: 1 }),
            onProgress: (percent) => setExportProgress(Math.round((percent / 100) * imageShare)),
          })
        : [];

      const videos: { url: string; fileName: string }[] = [];
      if (videoItems.length > 0) {
        const results = await requestVideoCellSlicing(videoItems, {
          timeoutMs: 20 * 60 * 1000,
          onProgress: (done, total, label) => {
            const pct = imageShare + (total > 0 ? (done / total) * (100 - imageShare) : 0);
            setExportProgress(Math.min(100, Math.round(pct)));
            if (label) setExportError(null);
          },
        });
        const errs: string[] = [];
        for (const item of videoItems) {
          const r = results[item.id];
          if (r?.url) videos.push({ url: r.url, fileName: item.fileName });
          else errs.push(`${item.fileName}: ${r?.error || '裁切失败'}`);
        }
        if (errs.length > 0) {
          throw new Error(`视频切片失败 → ${errs.join('；')}`);
        }
      }

      if (images.length === 0 && videos.length === 0) {
        throw new Error('没有可导出的切片（请先调整网格/裁切）');
      }
      return { images, videos };
    } finally {
      if (!opts?.holdExportingWindow) {
        window.setTimeout(() => {
          setIsExporting(false);
          setExportProgress(0);
        }, 450);
      }
    }
  };

  const bridgeSnapshot = useMemo(
    () => ({
      tabs: tabs.map((t) => ({ id: t.id, name: t.name, kind: t.kind })),
      states: editStates,
    }),
    [tabs, editStates]
  );

  useHostBridge({
    snapshot: bridgeSnapshot,
    onLoadMedia: handleBridgeLoadMedia,
    exportAll: runExportToCanvas,
  });

  // ---------- 网格 / 参考线 / 裁切（写入激活 tab 的独立编辑态） ----------
  const handleChangeRows = (nextRows: number) => {
    updateActiveState({ rows: nextRows, rowSplits: createEvenSplits(nextRows) });
  };

  const handleChangeCols = (nextCols: number) => {
    updateActiveState({ cols: nextCols, colSplits: createEvenSplits(nextCols) });
  };

  const handleApplyGridPreset = (r: number, c: number) => {
    updateActiveState({
      rows: r,
      cols: c,
      rowSplits: createEvenSplits(r),
      colSplits: createEvenSplits(c),
    });
  };

  const handleResetGridEven = () => {
    updateActiveState({
      rowSplits: createEvenSplits(activeState.rows),
      colSplits: createEvenSplits(activeState.cols),
    });
  };

  const handleAddGuide = useCallback((orientation: GuideOrientation, position: number) => {
    setEditStates((prev) => {
      if (!activeTabId) return prev;
      const cur = prev[activeTabId] ?? createDefaultEditState({ width: 1, height: 1 });
      return {
        ...prev,
        [activeTabId]: {
          ...cur,
          guides: [
            ...cur.guides,
            {
              id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              orientation,
              position: Math.round(position),
            },
          ],
        },
      };
    });
  }, [activeTabId]);

  const handleAddQuickGuide = useCallback(
    (orientation: GuideOrientation) => {
      if (!activeTab) return;
      const base = orientation === 'h' ? activeTab.height : activeTab.width;
      const guides = (editStates[activeTab.id] ?? createDefaultEditState(activeTab)).guides;
      const sameCount = guides.filter((g) => g.orientation === orientation).length;
      const offset = ((sameCount % 5) - 2) * 0.06;
      const pos = Math.round(base * (0.5 + offset));
      handleAddGuide(orientation, Math.max(10, Math.min(base - 10, pos)));
    },
    [activeTab, editStates, handleAddGuide]
  );

  const handleUpdateGuide = useCallback((id: string, position: number) => {
    setEditStates((prev) => {
      if (!activeTabId) return prev;
      const cur = prev[activeTabId];
      if (!cur) return prev;
      return {
        ...prev,
        [activeTabId]: { ...cur, guides: cur.guides.map((g) => (g.id === id ? { ...g, position } : g)) },
      };
    });
  }, [activeTabId]);

  const handleRemoveGuide = useCallback((id: string) => {
    setEditStates((prev) => {
      if (!activeTabId) return prev;
      const cur = prev[activeTabId];
      if (!cur) return prev;
      return { ...prev, [activeTabId]: { ...cur, guides: cur.guides.filter((g) => g.id !== id) } };
    });
  }, [activeTabId]);

  const handleToggleCrop = (enabled: boolean) => {
    if (enabled && activeTab) {
      const cur = activeState;
      const ok =
        cur.cropRect.width > 0 && cur.cropRect.height > 0 &&
        cur.cropRect.width <= activeTab.width && cur.cropRect.height <= activeTab.height;
      updateActiveState({
        cropEnabled: enabled,
        cropRect: ok ? cur.cropRect : { x: 0, y: 0, width: activeTab.width, height: activeTab.height },
      });
    } else {
      updateActiveState({ cropEnabled: enabled });
    }
  };

  const handleSelectAspectPreset = (preset: AspectPresetId) => {
    updateActiveState({ aspectPreset: preset });
    if (!activeTab) return;
    const ratio = getAspectRatioValue(preset);
    if (ratio) {
      updateActiveState({ cropRect: fitAspectCropCentered(activeTab.width, activeTab.height, ratio) });
    }
  };

  const handleUpdateCropField = (field: keyof CropRect, value: number) => {
    if (!activeTab) return;
    updateActiveState({
      cropRect: clampCropRect({ ...activeState.cropRect, [field]: value }, activeTab.width, activeTab.height),
    });
  };

  const handleResetCrop = () => {
    if (!activeTab) return;
    updateActiveState({
      aspectPreset: 'free',
      cropRect: { x: 0, y: 0, width: activeTab.width, height: activeTab.height },
    });
  };

  const slices = useMemo(() => {
    if (!activeTab) return [];
    return computeTabCells(activeTab, activeState);
  }, [activeTab, activeState]);

  /** 全部文件的切片总数（嵌入模式导出按钮文案） */
  const totalSliceCount = useMemo(() => {
    let sum = 0;
    for (const tab of tabs) {
      const st = editStates[tab.id] ?? createDefaultEditState(tab);
      sum += computeTabCells(tab, st).length;
    }
    return sum;
  }, [tabs, editStates]);

  const handleExportZip = async () => {
    if (isEmbedded()) {
      try {
        const result = await runExportToCanvas();
        postExportedToParent(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : '导出失败';
        setExportError(message);
        postExportedToParent({ images: [], videos: [], error: message });
      }
      return;
    }
    await handleDownloadZipAll();
  };

  /** 下载 ZIP 压缩包：全部文件（tab）打包成一个 zip 触发浏览器下载。
   *  嵌入模式与「导出到画布」共用同一数据链——图片本地渲染 + 视频经父页 ffmpeg
   *  画面裁切成 mp4（而非首帧 PNG），末端改为打包下载；独立模式走本地
   *  MediaRecorder 录制（videoExportMode='video' 时）或当前帧渲染。 */
  const handleDownloadZipAll = async () => {
    if (isEmbedded()) {
      try {
        // runExportToCanvas 自带 isExporting 防重入/进度/错误文案；holdExportingWindow
        // 让导出窗口延续到打包下载结束，避免按钮中途复原
        const result = await runExportToCanvas({ holdExportingWindow: true });
        try {
          await downloadExportResultZip({
            images: result.images ?? [],
            videos: result.videos ?? [],
          });
        } finally {
          window.setTimeout(() => {
            setIsExporting(false);
            setExportProgress(0);
          }, 450);
        }
      } catch (err) {
        setExportError(err instanceof Error ? err.message : '导出失败');
        window.setTimeout(() => {
          setIsExporting(false);
          setExportProgress(0);
        }, 450);
      }
      return;
    }
    if (isExporting) return;
    if (totalSliceCount === 0) {
      setExportError('没有可导出的切片（请先调整网格/裁切）');
      return;
    }
    setIsExporting(true);
    setExportProgress(0);
    setExportError(null);
    try {
      await exportAllTabsZip({
        tabs,
        states: editStates,
        defaultState: createDefaultEditState({ width: 1, height: 1 }),
        // 激活 tab 用页面当前媒体元素（视频 frame 模式可「暂停到指定帧再导出」）
        activeElementFor: (tab) => (tab.id === activeTabId ? mediaElementRef.current : null),
        onProgress: setExportProgress,
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : '导出失败');
    } finally {
      window.setTimeout(() => {
        setIsExporting(false);
        setExportProgress(0);
      }, 450);
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#F4F7FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={handleFileInputChange}
      />

      <FileTabs
        tabs={tabs}
        activeTabId={activeTabId}
        theme={theme}
        onSelectTab={setActiveTabId}
        onCloseTab={closeTab}
        onTriggerUpload={() => triggerUpload('append')}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />

      <main className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        <MediaStage
          media={activeTab}
          theme={theme}
          rowSplits={activeState.rowSplits}
          colSplits={activeState.colSplits}
          guides={activeState.guides}
          cropEnabled={activeState.cropEnabled}
          cropRect={activeState.cropRect}
          cropAspectRatio={getAspectRatioValue(activeState.aspectPreset)}
          slices={slices}
          cellInset={activeState.cellInset}
          showGuidesAndGrid={showGuidesAndGrid}
          isEmbedded={isEmbedded()}
          onToggleShowGuidesAndGrid={() => setShowGuidesAndGrid((v) => !v)}
          onChangeRowSplits={(rowSplits) => updateActiveState({ rowSplits })}
          onChangeColSplits={(colSplits) => updateActiveState({ colSplits })}
          onAddGuide={handleAddGuide}
          onUpdateGuide={handleUpdateGuide}
          onRemoveGuide={handleRemoveGuide}
          onChangeCropRect={(cropRect) => updateActiveState({ cropRect })}
          onDropFiles={appendFiles}
          onTriggerUpload={() => triggerUpload('append')}
          onLoadSampleImage={loadSampleImage}
          onLoadSampleVideo={loadSampleVideo}
          isGeneratingSampleVideo={isGeneratingSampleVideo}
          mediaElementRef={mediaElementRef}
        />

        <ControlPanel
          media={activeTab}
          rows={activeState.rows}
          cols={activeState.cols}
          guides={activeState.guides}
          cropEnabled={activeState.cropEnabled}
          cropRect={activeState.cropRect}
          aspectPreset={activeState.aspectPreset}
          sliceCount={slices.length}
          imageFormat={activeState.imageFormat}
          videoExportMode={activeState.videoExportMode}
          cellInset={activeState.cellInset}
          isExporting={isExporting}
          exportProgress={exportProgress}
          exportError={exportError}
          isGeneratingSampleVideo={isGeneratingSampleVideo}
          isEmbedded={isEmbedded()}
          totalSliceCount={totalSliceCount}
          onChangeRows={handleChangeRows}
          onChangeCols={handleChangeCols}
          onApplyGridPreset={handleApplyGridPreset}
          onResetGridEven={handleResetGridEven}
          onAddQuickGuide={handleAddQuickGuide}
          onUpdateGuide={handleUpdateGuide}
          onRemoveGuide={handleRemoveGuide}
          onClearGuides={() => updateActiveState({ guides: [] })}
          onToggleCrop={handleToggleCrop}
          onSelectAspectPreset={handleSelectAspectPreset}
          onUpdateCropField={handleUpdateCropField}
          onResetCrop={handleResetCrop}
          onChangeImageFormat={(imageFormat) => updateActiveState({ imageFormat })}
          onChangeVideoExportMode={(videoExportMode) => updateActiveState({ videoExportMode })}
          onChangeCellInset={(cellInset) => updateActiveState({ cellInset: Math.max(0, Math.min(40, Math.round(cellInset))) })}
          onExportZip={handleExportZip}
          onDownloadZip={handleDownloadZipAll}
          onTriggerUpload={() => triggerUpload('append')}
          onReplaceMedia={() => triggerUpload('replace')}
          onClearMedia={() => activeTabId && closeTab(activeTabId)}
          onLoadSampleImage={loadSampleImage}
          onLoadSampleVideo={loadSampleVideo}
        />
      </main>
    </div>
  );
}

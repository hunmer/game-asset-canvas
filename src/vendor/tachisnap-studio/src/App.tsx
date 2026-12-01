import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Grid3X3,
  Image as ImageIcon,
  Moon,
  Sun,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CompareCanvas } from './components/CompareCanvas';
import { ControlSidebar } from './components/ControlSidebar';
import { ThumbnailStrip } from './components/ThumbnailStrip';
import {
  createThumbnailAndDims,
  detectPixelSizeFromBytes,
  detectSpriteGridFromBytes,
  initWasm,
  processItemBytes,
} from './services/processor';
import { useHostBridge } from './services/hostBridge';
import type { BridgeInputFile, BridgeStateRestore, TachiSnapBridgeState, TachiSnapExportResult } from './services/hostBridge';
import type { ImageItem, ProcessMode, ProcessParams, ThemeMode, ViewMode } from './types';

const DEFAULT_PARAMS: ProcessParams = {
  kColors: 16,
  forcedPixelSize: 0,
  upscale: 1,
  removeBg: false,
  bgTolerance: 20,
  bgGlobal: false,
  useManualBg: false,
  bgColorHex: '#ffffff',
  cols: 4,
  rows: 2,
  offsetX: 0,
  offsetY: 0,
  showGrid: true,
};

const ZOOM_STEPS = [0.5, 1, 2, 3, 4, 6, 8];

function stripExt(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** PNG 字节转 dataUrl（宿主桥导出用：跨 iframe 传递图片数据） */
async function pngBytesToDataUrl(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes);
  const blob = new Blob([copy.buffer as ArrayBuffer], { type: 'image/png' });
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('PNG 转 base64 失败'));
    reader.readAsDataURL(blob);
  });
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('tachisnap-theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [mode, setMode] = useState<ProcessMode>('image');
  const [params, setParams] = useState<ProcessParams>(DEFAULT_PARAMS);
  const [items, setItems] = useState<ImageItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('compare');
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [wasmReady, setWasmReady] = useState(false);
  const [wasmError, setWasmError] = useState<string | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const itemsRef = useRef<ImageItem[]>([]);
  itemsRef.current = items;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('tachisnap-theme', theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    initWasm()
      .then(() => {
        if (active) setWasmReady(true);
      })
      .catch((err: unknown) => {
        if (active) setWasmError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const item of itemsRef.current) {
        URL.revokeObjectURL(item.originalUrl);
        URL.revokeObjectURL(item.thumbUrl);
        if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
        if (item.resultThumbUrl) URL.revokeObjectURL(item.resultThumbUrl);
      }
    };
  }, []);

  const activeItem = useMemo(
    () => items.find((i) => i.id === activeId) ?? null,
    [items, activeId]
  );

  const doneCount = useMemo(
    () => items.filter((i) => Boolean(i.resultBytes)).length,
    [items]
  );

  const updateItem = useCallback((id: string, updater: (prev: ImageItem) => ImageItem) => {
    setItems((prev) => prev.map((item) => (item.id === id ? updater(item) : item)));
  }, []);

  const processSingle = useCallback(
    /**
     * 处理单张图片并写回 items 状态。
     * 返回处理产物（宿主桥导出时收集），失败返回 null（错误已写入 item.error）。
     */
    async (
      item: ImageItem,
      currentMode: ProcessMode,
      currentParams: ProcessParams
    ): Promise<{ bytes: Uint8Array; width: number; height: number } | null> => {
      updateItem(item.id, (prev) => ({
        ...prev,
        status: 'processing',
        progress: null,
        error: null,
      }));
      const t0 = performance.now();
      try {
        const res = await processItemBytes(
          item.bytes,
          currentMode,
          currentParams,
          (current, total) => {
            updateItem(item.id, (prev) => ({
              ...prev,
              progress: `${current} / ${total}`,
            }));
          }
        );
        const resultBlob = new Blob([res.bytes as BlobPart], { type: 'image/png' });
        const resultUrl = URL.createObjectURL(resultBlob);
        const { thumbUrl: resultThumbUrl } = await createThumbnailAndDims(resultBlob);
        const elapsedMs = Math.round(performance.now() - t0);
        updateItem(item.id, (prev) => {
          if (prev.resultUrl) URL.revokeObjectURL(prev.resultUrl);
          if (prev.resultThumbUrl) URL.revokeObjectURL(prev.resultThumbUrl);
          return {
            ...prev,
            resultUrl,
            resultThumbUrl,
            resultBytes: res.bytes,
            resultWidth: res.width,
            resultHeight: res.height,
            status: 'done',
            progress: null,
            error: null,
            elapsedMs,
          };
        });
        return { bytes: res.bytes, width: res.width, height: res.height };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        updateItem(item.id, (prev) => ({
          ...prev,
          status: 'error',
          progress: null,
          error: message,
        }));
        return null;
      }
    },
    [updateItem]
  );

  const addFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
      if (files.length === 0) return;

      const created: ImageItem[] = [];
      for (const file of files) {
        const [buffer, meta] = await Promise.all([
          file.arrayBuffer(),
          createThumbnailAndDims(file),
        ]);
        const bytes = new Uint8Array(buffer);
        const originalUrl = URL.createObjectURL(file);
        created.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          name: file.name,
          bytes,
          originalUrl,
          thumbUrl: meta.thumbUrl,
          originalWidth: meta.width,
          originalHeight: meta.height,
          detectedPixelSize: null,
          resultUrl: null,
          resultThumbUrl: null,
          resultBytes: null,
          resultWidth: null,
          resultHeight: null,
          status: 'idle',
          progress: null,
          error: null,
          elapsedMs: null,
        });
      }

      setItems((prev) => [...prev, ...created]);
      setActiveId((prev) => prev ?? created[0].id);

      const first = created[0];
      if (
        wasmReady &&
        mode === 'image' &&
        first.originalWidth * first.originalHeight <= 1_500_000
      ) {
        void processSingle(first, mode, params);
      }
    },
    [wasmReady, mode, params, processSingle]
  );

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files: File[] = [];
      if (e.clipboardData?.items) {
        for (const entry of Array.from(e.clipboardData.items)) {
          if (entry.type.startsWith('image/')) {
            const file = entry.getAsFile();
            if (file) files.push(file);
          }
        }
      }
      if (files.length > 0) {
        void addFiles(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addFiles]);

  const handleRemove = useCallback(
    (id: string) => {
      setItems((prev) => {
        const target = prev.find((i) => i.id === id);
        if (target) {
          URL.revokeObjectURL(target.originalUrl);
          URL.revokeObjectURL(target.thumbUrl);
          if (target.resultUrl) URL.revokeObjectURL(target.resultUrl);
          if (target.resultThumbUrl) URL.revokeObjectURL(target.resultThumbUrl);
        }
        const next = prev.filter((i) => i.id !== id);
        if (activeId === id) {
          setActiveId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [activeId]
  );

  const handleClearAll = useCallback(() => {
    // 基于 itemsRef（渲染期同步）：无依赖回调，供顶栏清空按钮与宿主桥 load-media 复用
    for (const item of itemsRef.current) {
      URL.revokeObjectURL(item.originalUrl);
      URL.revokeObjectURL(item.thumbUrl);
      if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
      if (item.resultThumbUrl) URL.revokeObjectURL(item.resultThumbUrl);
    }
    setItems([]);
    setActiveId(null);
  }, []);

  const handleDetectPixelSize = useCallback(async () => {
    if (!activeItem || !wasmReady) return;
    updateItem(activeItem.id, (prev) => ({ ...prev, status: 'processing', error: null }));
    try {
      const px = await detectPixelSizeFromBytes(activeItem.bytes);
      setParams((p) => ({ ...p, forcedPixelSize: px }));
      updateItem(activeItem.id, (prev) => ({
        ...prev,
        status: prev.resultBytes ? 'done' : 'idle',
        detectedPixelSize: px,
      }));
    } catch (err: unknown) {
      updateItem(activeItem.id, (prev) => ({
        ...prev,
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
      }));
    }
  }, [activeItem, wasmReady, updateItem]);

  const handleDetectGrid = useCallback(async () => {
    if (!activeItem || !wasmReady) return;
    updateItem(activeItem.id, (prev) => ({ ...prev, status: 'processing', error: null }));
    try {
      const info = await detectSpriteGridFromBytes(activeItem.bytes);
      setParams((p) => ({
        ...p,
        cols: Math.max(1, info.cols),
        rows: Math.max(1, info.rows),
        forcedPixelSize: info.pixel_size > 0 ? info.pixel_size : p.forcedPixelSize,
      }));
      updateItem(activeItem.id, (prev) => ({
        ...prev,
        status: prev.resultBytes ? 'done' : 'idle',
      }));
    } catch (err: unknown) {
      updateItem(activeItem.id, (prev) => ({
        ...prev,
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
      }));
    }
  }, [activeItem, wasmReady, updateItem]);

  const handleProcessCurrent = useCallback(() => {
    if (!activeItem || !wasmReady) return;
    void processSingle(activeItem, mode, params);
  }, [activeItem, wasmReady, mode, params, processSingle]);

  const handleProcessAll = useCallback(async () => {
    if (!wasmReady || items.length === 0) return;
    setIsBatchProcessing(true);
    try {
      for (const item of items) {
        await processSingle(item, mode, params);
      }
    } finally {
      setIsBatchProcessing(false);
    }
  }, [wasmReady, items, mode, params, processSingle]);

  const handleExportCurrent = useCallback(() => {
    if (!activeItem?.resultBytes) return;
    const suffix = mode === 'spritesheet' ? '_sheet' : '_snap';
    const copy = new Uint8Array(activeItem.resultBytes);
    downloadBlob(
      new Blob([copy.buffer], { type: 'image/png' }),
      `${stripExt(activeItem.name)}${suffix}.png`
    );
  }, [activeItem, mode]);

  const handleExportAll = useCallback(async () => {
    const ready = items.filter((i) => i.resultBytes);
    if (ready.length === 0) return;
    const suffix = mode === 'spritesheet' ? '_sheet' : '_snap';
    if (ready.length === 1 && ready[0].resultBytes) {
      const copy = new Uint8Array(ready[0].resultBytes);
      downloadBlob(
        new Blob([copy.buffer], { type: 'image/png' }),
        `${stripExt(ready[0].name)}${suffix}.png`
      );
      return;
    }
    const zip = new JSZip();
    const usedNames = new Set<string>();
    for (const item of ready) {
      if (!item.resultBytes) continue;
      let filename = `${stripExt(item.name)}${suffix}.png`;
      let idx = 2;
      while (usedNames.has(filename)) {
        filename = `${stripExt(item.name)}${suffix}_${idx++}.png`;
      }
      usedNames.add(filename);
      zip.file(filename, item.resultBytes);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(blob, mode === 'spritesheet' ? 'tachisnap_sheets.zip' : 'tachisnap_images.zip');
  }, [items, mode]);

  // ---------- 宿主桥（嵌入模式：画布节点 iframe；独立打开时全部停用） ----------

  /** 宿主注入上游输入：清空现有列表 → 整批导入为 items → 恢复上次的模式与参数 */
  const handleBridgeLoadMedia = useCallback(
    async (payload: { files: BridgeInputFile[]; state?: BridgeStateRestore }) => {
      const files = Array.isArray(payload?.files) ? payload.files : [];
      handleClearAll();
      if (payload?.state?.mode === 'image' || payload?.state?.mode === 'spritesheet') {
        setMode(payload.state.mode);
      }
      const restoreParams = payload?.state?.params;
      if (restoreParams && typeof restoreParams === 'object') {
        setParams((p) => ({ ...p, ...restoreParams }));
      }
      const fs: File[] = [];
      for (const f of files) {
        try {
          const blob = await (await fetch(f.dataUrl)).blob();
          fs.push(new File([blob], f.fileName || 'image.png', { type: blob.type || 'image/png' }));
        } catch {
          /* 单个文件解码失败则跳过 */
        }
      }
      if (fs.length > 0) await addFiles(fs);
    },
    [handleClearAll, addFiles]
  );

  /** 宿主导出指令：用当前模式/参数批量处理全部图片，结果转 dataUrl 回传 */
  const handleBridgeExportAll = useCallback(async (): Promise<TachiSnapExportResult> => {
    if (!wasmReady) return { images: [], error: 'WASM 尚未就绪，请稍候重试' };
    const currentItems = [...itemsRef.current];
    if (currentItems.length === 0) return { images: [], error: '没有可处理的图片' };
    setIsBatchProcessing(true);
    try {
      const suffix = mode === 'spritesheet' ? '_sheet' : '_snap';
      const images: TachiSnapExportResult['images'] = [];
      const usedNames = new Set<string>();
      for (const item of currentItems) {
        const res = await processSingle(item, mode, params);
        if (!res) continue; // 处理失败：item.error 已记录，跳过
        let filename = `${stripExt(item.name)}${suffix}.png`;
        let idx = 2;
        while (usedNames.has(filename)) {
          filename = `${stripExt(item.name)}${suffix}_${idx++}.png`;
        }
        usedNames.add(filename);
        images.push({ dataUrl: await pngBytesToDataUrl(res.bytes), fileName: filename });
      }
      if (images.length === 0) {
        return { images: [], error: '全部图片处理失败（详见编辑器内错误标记）' };
      }
      return { images };
    } finally {
      setIsBatchProcessing(false);
    }
  }, [wasmReady, mode, params, processSingle]);

  /** 持久化快照投影：只含模式/参数/素材身份（name/尺寸），不含图片数据 */
  const bridgeState = useMemo<TachiSnapBridgeState>(
    () => ({
      mode,
      params,
      items: items.map((i) => ({ name: i.name, width: i.originalWidth, height: i.originalHeight })),
    }),
    [mode, params, items]
  );

  useHostBridge({
    state: bridgeState,
    onLoadMedia: handleBridgeLoadMedia,
    exportAll: handleBridgeExportAll,
  });

  const stepZoom = (dir: 1 | -1) => {
    setZoom((prev) => {
      const current = prev === 'fit' ? 1 : prev;
      if (dir === 1) {
        const next = ZOOM_STEPS.find((z) => z > current);
        return next ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
      }
      const lower = [...ZOOM_STEPS].reverse().find((z) => z < current);
      return lower ?? ZOOM_STEPS[0];
    });
  };

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !activeItem) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      setZoom((prev) => {
        let base: number;
        if (prev === 'fit') {
          const frame = el.querySelector<HTMLElement>('.compare-frame');
          base =
            frame && activeItem.originalWidth > 0
              ? frame.getBoundingClientRect().width / activeItem.originalWidth
              : 1;
        } else {
          base = prev;
        }
        const next = Math.min(16, Math.max(0.25, base * factor));
        return Math.round(next * 100) / 100;
      });
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [activeItem]);

  return (
    <div className="app-shell">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) {
            void addFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <Grid3X3 size={14} />
          </div>
          {/* 品牌标志（TachiSnap / WASM 状态徽标）按宿主要求隐藏；仅保留 WASM 出错提示 */}
          {wasmError && (
            <span className="wasm-status">
              <span className="wasm-dot" />
              <span>WASM 错误</span>
            </span>
          )}
        </div>

        <div className="segmented">
          <button
            type="button"
            className={`segmented-btn ${mode === 'image' ? 'active' : ''}`}
            onClick={() => setMode('image')}
          >
            <ImageIcon size={13} />
            <span>图片</span>
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === 'spritesheet' ? 'active' : ''}`}
            onClick={() => setMode('spritesheet')}
          >
            <Grid3X3 size={13} />
            <span>精灵图</span>
          </button>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={13} />
            <span>导入图片</span>
          </button>

          {items.length > 0 && (
            <button
              type="button"
              className="btn btn-icon"
              onClick={handleClearAll}
              title="清空"
            >
              <Trash2 size={14} />
            </button>
          )}

          <button
            type="button"
            className="btn btn-icon"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            title={theme === 'light' ? '暗色模式' : '亮色模式'}
          >
            {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
          </button>
        </div>
      </header>

      <div className="workspace">
        <ThumbnailStrip
          items={items}
          activeId={activeId}
          onSelect={setActiveId}
          onRemove={handleRemove}
          onAddClick={() => fileInputRef.current?.click()}
        />

        <main className="main-column">
          <div className="stage-toolbar">
            <div className="stage-meta">
              {activeItem ? (
                <>
                  <span className="meta-name">{activeItem.name}</span>
                  <span className="meta-pill">
                    {activeItem.originalWidth}×{activeItem.originalHeight}
                  </span>
                  {activeItem.resultWidth && activeItem.resultHeight && (
                    <span className="meta-pill accent">
                      → {activeItem.resultWidth}×{activeItem.resultHeight}
                    </span>
                  )}
                  {activeItem.elapsedMs !== null && (
                    <span className="meta-pill">{activeItem.elapsedMs}ms</span>
                  )}
                </>
              ) : (
                <span>未选择图片</span>
              )}
            </div>

            <div className="stage-controls">
              <div className="segmented">
                <button
                  type="button"
                  className={`segmented-btn ${viewMode === 'original' ? 'active' : ''}`}
                  onClick={() => setViewMode('original')}
                >
                  原图
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${viewMode === 'compare' ? 'active' : ''}`}
                  onClick={() => setViewMode('compare')}
                >
                  对比
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${viewMode === 'result' ? 'active' : ''}`}
                  onClick={() => setViewMode('result')}
                >
                  结果
                </button>
              </div>

              <button
                type="button"
                className="btn btn-icon"
                onClick={() => stepZoom(-1)}
                title="缩小"
              >
                <ZoomOut size={13} />
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setZoom('fit')}
              >
                {zoom === 'fit' ? '适应' : `${Math.round(zoom * 100)}%`}
              </button>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => stepZoom(1)}
                title="放大"
              >
                <ZoomIn size={13} />
              </button>
            </div>
          </div>

          <div
            ref={viewportRef}
            className={`stage-viewport ${isDraggingFiles ? 'drag-over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFiles(true);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget === e.target) setIsDraggingFiles(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFiles(false);
              if (e.dataTransfer.files.length > 0) {
                void addFiles(e.dataTransfer.files);
              }
            }}
          >
            {activeItem ? (
              <CompareCanvas
                item={activeItem}
                mode={mode}
                params={params}
                viewMode={viewMode}
                zoom={zoom}
              />
            ) : (
              <div
                className="empty-dropzone"
                onClick={() => fileInputRef.current?.click()}
              >
                <div className="empty-icon">
                  <Upload size={22} />
                </div>
                <span className="empty-title">拖拽或点击导入多张图片</span>
              </div>
            )}
          </div>
        </main>

        <ControlSidebar
          mode={mode}
          params={params}
          activeItem={activeItem}
          itemCount={items.length}
          doneCount={doneCount}
          wasmReady={wasmReady}
          isBatchProcessing={isBatchProcessing}
          onChange={(patch) => setParams((p) => ({ ...p, ...patch }))}
          onDetectPixelSize={() => void handleDetectPixelSize()}
          onDetectGrid={() => void handleDetectGrid()}
          onProcessCurrent={handleProcessCurrent}
          onProcessAll={() => void handleProcessAll()}
          onExportCurrent={handleExportCurrent}
          onExportAll={() => void handleExportAll()}
        />
      </div>
    </div>
  );
}

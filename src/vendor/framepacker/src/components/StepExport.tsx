import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Boxes,
  ChevronDown,
  Download,
  FileArchive,
  Film,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  Link2,
  Pause,
  Play,
  Unlink2,
  Upload,
  Video,
} from 'lucide-react';
import { ExportConfig, ExportFormat, FrameItem, WorkspaceAsset } from '../types/FrameStudio';
import { calculateSpriteLayout } from '../utils/imageProcessing';
import {
  buildMergedZip,
  exportFramesBundle,
  blobToDataUrl,
  expandBundleForNode,
  loadImageFromUrl,
  triggerBlobDownload,
  MergedExportEntry,
  NodeExportFile,
} from '../utils/mediaEngine';
import { formatFileSize } from '../utils/timecode';

interface StepExportProps {
  /** 可导出素材列表（frames.length > 0），当前配置/预览随选中素材切换 */
  assets: WorkspaceAsset[];
  /** 当前选中的素材 id */
  activeAssetId: string;
  /** 点击缩略图切换当前素材 */
  onSelectAsset: (id: string) => void;
  /** 修改指定素材的导出配置 */
  onConfigChange: (assetId: string, config: ExportConfig) => void;
  onNotify: (message: string) => void;
  /** 宿主预设锁：导出格式不可改（立绘转台要求 PNG 序列）。 */
  formatLocked?: boolean;
}

type SingleExportMode = 'download' | 'node';
type ExportAction = 'file' | 'node' | 'all-file' | 'all-node';

const FORMAT_OPTIONS: Array<{
  id: ExportFormat | 'whole-spritesheet';
  label: string;
  ext: string;
  icon: React.ReactNode;
}> = [
  { id: 'png-zip', label: 'PNG 序列', ext: 'ZIP', icon: <FileArchive className="w-4 h-4" /> },
  { id: 'gif', label: 'GIF 动图', ext: 'GIF', icon: <ImageIcon className="w-4 h-4" /> },
  { id: 'spritesheet', label: '精灵图', ext: 'PNG', icon: <Grid2x2 className="w-4 h-4" /> },
  { id: 'whole-spritesheet', label: '整张精灵图', ext: 'PNG', icon: <Grid2x2 className="w-4 h-4" /> },
  { id: 'apng', label: 'APNG', ext: 'PNG', icon: <Layers className="w-4 h-4" /> },
  { id: 'webm', label: 'WebM', ext: 'ALPHA', icon: <Film className="w-4 h-4" /> },
  { id: 'mp4', label: 'MP4', ext: 'H.264', icon: <Video className="w-4 h-4" /> },
];

/** 合并导出的 zip 文件名：批量导出_时间戳.zip（避免多次导出同名） */
const buildMergedZipFilename = (): string => {
  const d = new Date();
  const p = (v: number) => String(v).padStart(2, '0');
  return `批量导出_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.zip`;
};

export function StepExport({
  assets,
  activeAssetId,
  onSelectAsset,
  onConfigChange,
  onNotify,
  formatLocked,
}: StepExportProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [wholeSheetSelected, setWholeSheetSelected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('导出中');
  const [progress, setProgress] = useState(0);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [lastExport, setLastExport] = useState<{
    filename: string;
    size: number;
    blob: Blob;
    durationMs: number;
  } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // 嵌入宿主画布（iframe）时才提供「导出到节点」
  const isEmbedded =
    typeof window !== 'undefined' && window.self !== window.top;

  const asset = useMemo(
    () => assets.find((a) => a.id === activeAssetId) ?? assets[0],
    [assets, activeAssetId]
  );

  const frames: FrameItem[] = asset?.frames ?? [];
  const config: ExportConfig = asset?.exportConfig ?? ({} as ExportConfig);
  const changeConfig = (next: ExportConfig) => {
    if (asset) onConfigChange(asset.id, next);
  };

  // 切换素材时重置预览帧序号
  useEffect(() => {
    setPreviewIndex(0);
  }, [asset?.id]);

  // 点击菜单外部 / Escape 关闭导出下拉菜单
  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      // 菜单打开时 Escape 只关菜单，不再冒泡到导出窗口的 Escape 关闭逻辑
      if (e.key === 'Escape') {
        e.stopPropagation();
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const hasMultipleAssets = assets.length > 1;
  const hasAnySelectedFrames = assets.some((a) => a.frames.some((f) => f.selected));
  const isWholeSheet = wholeSheetSelected && hasMultipleAssets && !formatLocked;
  const format = isWholeSheet ? 'spritesheet' : config.format;
  const isSprite = format === 'spritesheet';
  const targetFrames = useMemo(
    () => isWholeSheet ? assets.flatMap((a) => a.frames) : frames.filter((f) => f.selected),
    [assets, frames, isWholeSheet]
  );

  const baseW = targetFrames[0]?.width ?? frames[0]?.width ?? 480;
  const baseH = targetFrames[0]?.height ?? frames[0]?.height ?? 360;
  const outW = Math.max(16, Math.round(baseW * config.scaleX));
  const outH = Math.max(16, Math.round(baseH * config.scaleY));

  const spriteLayout = useMemo(
    () =>
      calculateSpriteLayout(
        targetFrames.length,
        outW,
        outH,
        config.columns,
        config.padding
      ),
    [targetFrames.length, outW, outH, config.columns, config.padding]
  );

  useEffect(() => {
    if (previewIndex >= targetFrames.length) {
      setPreviewIndex(0);
    }
  }, [targetFrames.length, previewIndex]);

  // Auto-play the export preview at the configured export FPS
  useEffect(() => {
    if (!previewPlaying) return;
    if (targetFrames.length <= 1 || isSprite) {
      setPreviewPlaying(false);
      return;
    }
    const intervalMs = Math.max(30, Math.round(1000 / Math.max(1, config.fps)));
    const id = window.setInterval(() => {
      setPreviewIndex((i) => (i + 1) % targetFrames.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [previewPlaying, targetFrames.length, config.fps, isSprite]);

  // Render export preview canvas (PRD S3-08)
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    if (targetFrames.length === 0) {
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    let cancelled = false;

    const renderPreview = async () => {
      const ctx = canvas.getContext('2d')!;
      if (isSprite) {
        const maxPreviewSize = 420;
        const scale = Math.min(
          1,
          maxPreviewSize / Math.max(spriteLayout.totalWidth, spriteLayout.totalHeight)
        );
        canvas.width = Math.max(1, Math.round(spriteLayout.totalWidth * scale));
        canvas.height = Math.max(1, Math.round(spriteLayout.totalHeight * scale));
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const limit = isWholeSheet ? targetFrames.length : Math.min(targetFrames.length, 36);
        for (let i = 0; i < limit; i++) {
          const f = targetFrames[i];
          const url = f.editedThumbUrl ?? f.originalThumbUrl;
          try {
            const img = await loadImageFromUrl(url);
            if (cancelled) return;
            const pos = spriteLayout.positions[i];
            const cellW = outW * scale;
            const cellH = outH * scale;
            const fit = Math.min(
              cellW / Math.max(1, img.naturalWidth),
              cellH / Math.max(1, img.naturalHeight)
            );
            const dw = img.naturalWidth * fit;
            const dh = img.naturalHeight * fit;
            ctx.drawImage(
              img,
              pos.x * scale + (cellW - dw) / 2,
              pos.y * scale + (cellH - dh) / 2,
              dw,
              dh
            );
          } catch {
            // Skip preview error
          }
        }
      } else {
        const f = targetFrames[previewIndex] ?? targetFrames[0];
        const url = f.editedUrl ?? f.originalUrl;
        try {
          const img = await loadImageFromUrl(url);
          if (cancelled) return;
          canvas.width = outW;
          canvas.height = outH;
          ctx.clearRect(0, 0, outW, outH);
          if (format === 'mp4') {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, outW, outH);
          }
          const fit = Math.min(
            outW / Math.max(1, img.naturalWidth),
            outH / Math.max(1, img.naturalHeight)
          );
          const dw = img.naturalWidth * fit;
          const dh = img.naturalHeight * fit;
          ctx.drawImage(img, (outW - dw) / 2, (outH - dh) / 2, dw, dh);
        } catch {
          // Ignore preview decode error
        }
      }
    };

    void renderPreview();
    return () => {
      cancelled = true;
    };
  }, [targetFrames, format, isSprite, isWholeSheet, previewIndex, outW, outH, spriteLayout]);

  const handleScaleChange = (axis: 'x' | 'y', pct: number) => {
    const ratio = Math.max(0.1, Math.min(2, pct / 100));
    if (config.lockAspect) {
      changeConfig({ ...config, scaleX: ratio, scaleY: ratio });
    } else if (axis === 'x') {
      changeConfig({ ...config, scaleX: ratio });
    } else {
      changeConfig({ ...config, scaleY: ratio });
    }
  };

  /** 导出单份产物（下载到本机 / 发送到画布节点） */
  const handleExport = async (
    mode: SingleExportMode,
    exportFrames: FrameItem[],
    exportConfig: ExportConfig
  ) => {
    if (exportFrames.length === 0) return;
    setBusy(true);
    setBusyLabel(mode === 'download' ? '导出中' : '发送中');
    setProgress(0);
    setBatchProgress(null);
    try {
      const res = await exportFramesBundle(exportFrames, exportConfig, setProgress);
      setLastExport({
        filename: res.filename,
        size: res.blob.size,
        blob: res.blob,
        durationMs: res.durationMs,
      });
      if (mode === 'download') {
        triggerBlobDownload(res.blob, res.filename);
        onNotify(`已导出 ${res.filename}`);
      } else {
        // 嵌入态：展开为节点可消费的文件（PNG 序列 zip → 逐张 PNG），单次 postMessage 发给宿主
        const nodeFiles = await expandBundleForNode({
          blob: res.blob,
          filename: res.filename,
        });
        const files: Array<{ name: string; mimeType: string; dataUrl: string }> = [];
        for (const f of nodeFiles) {
          files.push({
            name: f.name,
            mimeType: f.mimeType,
            dataUrl: await blobToDataUrl(f.blob),
          });
        }
        window.parent.postMessage(
          { type: 'framestudio:export-to-node', payload: { files } },
          window.location.origin
        );
        onNotify(
          files.length > 1
            ? `已发送 ${files.length} 个文件到画布节点`
            : `已发送到画布节点：${files[0].name}`
        );
      }
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : mode === 'download'
            ? '导出失败'
            : '发送到节点失败'
      );
    } finally {
      setBusy(false);
    }
  };

  /** 批量导出各素材的已选帧，统一使用当前对话框展示的导出设置。 */
  const handleExportAll = async (mode: SingleExportMode) => {
    const selectedAssets = assets.filter((a) => a.frames.some((f) => f.selected));
    if (busy || selectedAssets.length === 0) return;
    const total = selectedAssets.length;
    setBusy(true);
    setBusyLabel(mode === 'download' ? '打包中' : '发送中');
    setProgress(0);
    setBatchProgress({ done: 0, total });
    const collected: MergedExportEntry[] = [];
    const nodeFiles: NodeExportFile[] = [];
    const usedNames = new Set<string>();
    const dedupeName = (raw: string): string => {
      let name = raw;
      let n = 2;
      const dot = raw.lastIndexOf('.');
      const stem = dot > 0 ? raw.slice(0, dot) : raw;
      const ext = dot > 0 ? raw.slice(dot) : '';
      while (usedNames.has(name)) {
        name = `${stem}_${n++}${ext}`;
      }
      usedNames.add(name);
      return name;
    };
    let failed = 0;
    try {
      for (let i = 0; i < total; i++) {
        const a = selectedAssets[i];
        // 批量导出统一走「当前的导出设置」（格式/缩放/帧率等）；
        // 文件前缀保持每素材自己的（导入时已按素材名生成），避免合并 zip 里文件夹与文件名错位。
        const ownCfg = a.exportConfig;
        const prefix = !ownCfg.prefix || ownCfg.prefix === 'frame' ? a.name : ownCfg.prefix;
        try {
          const res = await exportFramesBundle(a.frames, { ...config, prefix, scope: 'selected' }, (pct) => {
            // 每素材打包占 0-85%，合成 zip / 转换 dataUrl 占 85-100%
            setProgress(Math.round(((i * 100 + pct) * 0.85) / total));
          });
          if (mode === 'download') {
            collected.push({ assetName: a.name, blob: res.blob, filename: res.filename });
          } else {
            for (const f of await expandBundleForNode({
              blob: res.blob,
              filename: res.filename,
            })) {
              nodeFiles.push({ ...f, name: dedupeName(f.name) });
            }
          }
        } catch {
          failed += 1; // 单素材失败跳过，继续其余
        }
        setBatchProgress({ done: i + 1, total });
      }

      if (mode === 'download') {
        if (collected.length === 0) {
          onNotify(failed > 0 ? '批量导出失败' : '没有可导出的素材');
          return;
        }

        // 合并为单个 zip：素材 A 的 PNG 序列 → A/xxx_0001.png；视频/GIF 等 → A/文件名
        const mergedBlob = await buildMergedZip(collected, (pct) => {
          setProgress(85 + Math.round(pct * 0.15));
        });
        const mergedName = buildMergedZipFilename();
        setLastExport({
          filename: mergedName,
          size: mergedBlob.size,
          blob: mergedBlob,
          durationMs: 0,
        });
        triggerBlobDownload(mergedBlob, mergedName);
        onNotify(
          failed > 0
            ? `已导出 ${collected.length} 个素材到 ${mergedName}（${failed} 个失败）`
            : `已导出 ${collected.length} 个素材到 ${mergedName}`
        );
      } else {
        if (nodeFiles.length === 0) {
          onNotify(failed > 0 ? '批量导出失败' : '没有可导出的素材');
          return;
        }

        // 发送到节点：不打包 zip，逐个文件单次 postMessage（宿主逐个上传）
        const assetCount = total - failed;
        const files: Array<{ name: string; mimeType: string; dataUrl: string }> = [];
        for (let j = 0; j < nodeFiles.length; j++) {
          const f = nodeFiles[j];
          files.push({
            name: f.name,
            mimeType: f.mimeType,
            dataUrl: await blobToDataUrl(f.blob),
          });
          setProgress(85 + Math.round(((j + 1) / nodeFiles.length) * 0.15 * 100));
        }
        window.parent.postMessage(
          { type: 'framestudio:export-to-node', payload: { files } },
          window.location.origin
        );
        const failedSuffix = failed > 0 ? `，${failed} 个失败` : '';
        onNotify(
          files.length > 1
            ? `已发送 ${files.length} 个文件到画布节点（${assetCount} 个素材${failedSuffix}）`
            : `已发送到画布节点：${files[0].name}`
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '批量导出失败');
    } finally {
      setBusy(false);
      setBatchProgress(null);
    }
  };

  const runExport = (action: ExportAction) => {
    if (busy) return;
    if (action === 'file' || action === 'node') {
      void handleExport(action === 'file' ? 'download' : 'node', targetFrames, {
        ...config,
        format,
        scope: 'all',
      });
    } else {
      void handleExportAll(action === 'all-file' ? 'download' : 'node');
    }
  };

  const needsFps = ['gif', 'apng', 'webm', 'mp4'].includes(format);
  const needsAlpha = ['gif', 'apng', 'webm'].includes(format);

  if (!asset) return null;

  const menuItems: Array<{
    action: ExportAction;
    label: string;
    icon: React.ReactNode;
    title: string;
    testid: string;
    divider?: boolean;
    disabled?: boolean;
  }> = [
    {
      action: 'file',
      label: '导出文件',
      icon: <Download className="w-4 h-4" />,
      title: isWholeSheet ? '下载整张精灵图到本机' : '打包当前素材的已选帧并下载到本机',
      testid: 'export-menu-file',
      disabled: targetFrames.length === 0,
    },
    ...(isEmbedded
      ? [
          {
            action: 'node' as ExportAction,
            label: '导出到节点',
            icon: <Upload className="w-4 h-4" />,
            title: isWholeSheet
              ? '发送整张精灵图到画布节点'
              : '发送当前素材的已选帧到画布节点（PNG 序列会展开为逐张图片）',
            testid: 'export-menu-node',
            disabled: targetFrames.length === 0,
          },
        ]
      : []),
    ...(hasMultipleAssets && !isWholeSheet
      ? [
          {
            action: 'all-file' as ExportAction,
            label: '全部导出文件',
            icon: <Boxes className="w-4 h-4" />,
            title: '打包各素材的已选帧，合并为一个 ZIP 下载到本机',
            testid: 'export-menu-all-file',
            divider: true,
            disabled: !hasAnySelectedFrames,
          },
          ...(isEmbedded
            ? [
                {
                  action: 'all-node' as ExportAction,
                  label: '全部导出到节点',
                  icon: <Boxes className="w-4 h-4" />,
                  title:
                    '逐个发送各素材的已选帧导出文件到画布节点（PNG 序列会展开为逐张图片）',
                  testid: 'export-menu-all-node',
                  disabled: !hasAnySelectedFrames,
                },
              ]
            : []),
        ]
      : []),
  ];

  return (
    <div className="pt-3 space-y-5">
      {/* 素材缩略图横向滚动列表：点击切换当前配置的素材 */}
      {hasMultipleAssets && (
        <div className="flex items-start gap-2.5">
          <span className="text-xs font-medium text-[#4A658C] whitespace-nowrap shrink-0 pt-1.5">
            素材
          </span>
          <div
            data-testid="export-asset-strip"
            className="flex-1 min-w-0 flex gap-2 overflow-x-auto pb-1"
          >
            {assets.map((a) => {
              const active = a.id === asset.id;
              const thumb =
                a.frames[0]?.editedThumbUrl ??
                a.frames[0]?.originalThumbUrl ??
                a.thumbUrl;
              return (
                <button
                  key={a.id}
                  type="button"
                  data-testid={`export-asset-${a.id}`}
                  title={a.name}
                  onClick={() => onSelectAsset(a.id)}
                  className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 w-[76px] shrink-0 transition-colors ${
                    active
                      ? 'border-[#2563EB] bg-[#F4F8FF]'
                      : 'border-[#D9E6FA] bg-white hover:bg-[#F8FAFF]'
                  }`}
                >
                  <span className="w-full h-11 rounded overflow-hidden checkerboard-bg flex items-center justify-center">
                    {thumb ? (
                      <img src={thumb} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-[10px] text-[#738EB5]">无预览</span>
                    )}
                  </span>
                  <span
                    className={`text-[10px] font-medium truncate w-full text-center ${
                      active ? 'text-[#1D4ED8]' : 'text-[#0F2140]'
                    }`}
                  >
                    {a.name}
                  </span>
                  <span className="text-[10px] font-mono text-[#738EB5] tabular-nums whitespace-nowrap">
                    {a.frames.length} 帧
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Format Selector Grid */}
      {formatLocked && (
        <div className="text-xs text-[#1D4ED8] pb-1">
          🔒 导出格式已由节点锁定（PNG 序列）
        </div>
      )}
      <div className={`grid grid-cols-2 sm:grid-cols-3 gap-2.5 ${hasMultipleAssets ? 'lg:grid-cols-7' : 'lg:grid-cols-6'}`}>
        {FORMAT_OPTIONS.filter((fmt) => hasMultipleAssets || fmt.id !== 'whole-spritesheet').map((fmt) => {
          const active = fmt.id === (isWholeSheet ? 'whole-spritesheet' : config.format);
          return (
            <button
              key={fmt.id}
              type="button"
              aria-pressed={active}
              disabled={formatLocked && !active}
              onClick={() => {
                setWholeSheetSelected(fmt.id === 'whole-spritesheet');
                if (fmt.id !== 'whole-spritesheet') changeConfig({ ...config, format: fmt.id });
              }}
              className={`flex flex-col items-start gap-1.5 p-3 rounded-xl border text-left transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                active
                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                  : 'bg-white text-[#0F2140] border-[#D9E6FA] hover:bg-[#F4F8FF] hover:border-[#93C5FD]'
              }`}
            >
              <div className="w-full flex items-center justify-between">
                <span className={active ? 'text-white' : 'text-[#2563EB]'}>{fmt.icon}</span>
                <span
                  className={`font-mono text-[10px] font-medium ${
                    active ? 'text-[#DBEAFE]' : 'text-[#738EB5]'
                  }`}
                >
                  {fmt.ext}
                </span>
              </div>
              <span className="text-xs font-semibold whitespace-nowrap">{fmt.label}</span>
            </button>
          );
        })}
      </div>

      {/* Config + Live Preview Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Parameters */}
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Filename Prefix */}
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[#4A658C]">文件前缀</span>
              <input
                type="text"
                aria-label="文件前缀"
                value={config.prefix}
                onChange={(e) => changeConfig({ ...config, prefix: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono text-[#0F2140] bg-[#FAFCFF] border border-[#D9E6FA] rounded-lg focus:outline-none focus:border-[#2563EB]"
              />
            </label>
          </div>

          {/* Scale & Output Resolution */}
          <div className="space-y-2.5 pt-2 border-t border-[#EDF3FC]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-[#0F2140]">输出尺寸</span>
                <button
                  type="button"
                  aria-label="锁定比例"
                  aria-pressed={config.lockAspect}
                  onClick={() =>
                    changeConfig({
                      ...config,
                      lockAspect: !config.lockAspect,
                      scaleY: !config.lockAspect ? config.scaleX : config.scaleY,
                    })
                  }
                  className={`p-1 rounded-md border transition-colors ${
                    config.lockAspect
                      ? 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]'
                      : 'bg-white text-[#738EB5] border-[#D9E6FA]'
                  }`}
                >
                  {config.lockAspect ? (
                    <Link2 className="w-3.5 h-3.5" />
                  ) : (
                    <Unlink2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <span
                data-testid="export-resolution"
                className="font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums"
              >
                {isSprite
                  ? `${spriteLayout.totalWidth}×${spriteLayout.totalHeight} (${outW}×${outH})`
                  : `${outW}×${outH}`}
              </span>
            </div>

            <div className={`grid gap-3 ${config.lockAspect ? 'grid-cols-1' : 'grid-cols-2'}`}>
              <div className="flex items-center gap-3">
                <span className="text-xs text-[#4A658C] w-10">
                  {config.lockAspect ? '缩放' : '缩放 X'}
                </span>
                <input
                  type="range"
                  aria-label="缩放 X"
                  min={10}
                  max={200}
                  value={Math.round(config.scaleX * 100)}
                  onChange={(e) => handleScaleChange('x', Number(e.target.value))}
                  className="fp-slider flex-1"
                />
                <span className="font-mono text-xs text-[#0F2140] w-10 text-right tabular-nums">
                  {Math.round(config.scaleX * 100)}%
                </span>
              </div>

              {!config.lockAspect && (
                <div className="flex items-center gap-3">
                  <span className="text-xs text-[#4A658C] w-10">缩放 Y</span>
                  <input
                    type="range"
                    aria-label="缩放 Y"
                    min={10}
                    max={200}
                    value={Math.round(config.scaleY * 100)}
                    onChange={(e) => handleScaleChange('y', Number(e.target.value))}
                    className="fp-slider flex-1"
                  />
                  <span className="font-mono text-xs text-[#0F2140] w-10 text-right tabular-nums">
                    {Math.round(config.scaleY * 100)}%
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Conditional Format Parameters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#EDF3FC]">
            {needsFps && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#4A658C]">导出帧率</span>
                  <span className="font-mono font-medium text-[#0F2140] tabular-nums">
                    {config.fps} FPS
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="导出帧率"
                  min={1}
                  max={60}
                  value={config.fps}
                  onChange={(e) =>
                    changeConfig({ ...config, fps: Number(e.target.value) })
                  }
                  className="fp-slider w-full"
                />
              </div>
            )}

            {needsAlpha && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#4A658C]">Alpha 阈值</span>
                  <span className="font-mono font-medium text-[#0F2140] tabular-nums">
                    {config.alphaThreshold}
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Alpha 阈值"
                  min={0}
                  max={255}
                  value={config.alphaThreshold}
                  onChange={(e) =>
                    changeConfig({ ...config, alphaThreshold: Number(e.target.value) })
                  }
                  className="fp-slider w-full"
                />
              </div>
            )}

            {isSprite && (
              <>
                <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#D9E6FA] bg-[#FAFCFF]">
                  <span className="text-xs text-[#4A658C]">列数</span>
                  <input
                    type="number"
                    aria-label="精灵图列数"
                    min={1}
                    max={Math.max(1, targetFrames.length)}
                    value={config.columns}
                    onChange={(e) =>
                      changeConfig({
                        ...config,
                        columns: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-16 text-right font-mono text-xs text-[#0F2140] bg-transparent focus:outline-none tabular-nums"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#D9E6FA] bg-[#FAFCFF]">
                  <span className="text-xs text-[#4A658C]">内边距 (px)</span>
                  <input
                    type="number"
                    aria-label="精灵图内边距"
                    min={0}
                    max={64}
                    value={config.padding}
                    onChange={(e) =>
                      changeConfig({
                        ...config,
                        padding: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-16 text-right font-mono text-xs text-[#0F2140] bg-transparent focus:outline-none tabular-nums"
                  />
                </label>
              </>
            )}
          </div>

          {/* Export Action + Progress */}
          <div className="pt-3 border-t border-[#EDF3FC] space-y-3">
            {busy && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-medium text-[#1D4ED8]">
                    {busyLabel}
                    {batchProgress ? ` ${batchProgress.done}/${batchProgress.total}` : ''}
                  </span>
                  <span className="font-mono text-[#4A658C]">{progress}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#E2ECFA] overflow-hidden">
                  <div
                    className="h-full bg-[#2563EB] transition-all duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-mono text-[#4A658C] tabular-nums">
                {lastExport ? (
                  <button
                    type="button"
                    onClick={() => triggerBlobDownload(lastExport.blob, lastExport.filename)}
                    className="text-[#1D4ED8] hover:underline"
                  >
                    {lastExport.filename} · {formatFileSize(lastExport.size)}
                  </button>
                ) : (
                  <span>
                    {isWholeSheet
                      ? `${assets.length} 个素材 · ${targetFrames.length} 帧`
                      : targetFrames.length > 0
                        ? `已选 ${targetFrames.length} 帧`
                        : '请先选中要导出的帧'}
                  </span>
                )}
              </div>

              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  data-testid="export-action-btn"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  disabled={busy || (targetFrames.length === 0 && !hasAnySelectedFrames)}
                  onClick={() => setMenuOpen((o) => !o)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap disabled:opacity-40"
                >
                  <Download className="w-4 h-4" />
                  {busy ? busyLabel : '导出'}
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${menuOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    aria-label="导出选项"
                    data-testid="export-action-menu"
                    className="absolute right-0 bottom-full mb-2 w-56 rounded-xl bg-white border border-[#D9E6FA] shadow-xl py-1.5 z-10"
                  >
                    {menuItems.map((item) => (
                      <React.Fragment key={item.action}>
                        {item.divider && (
                          <div className="my-1.5 border-t border-[#EDF3FC]" aria-hidden="true" />
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          data-testid={item.testid}
                          title={item.title}
                          disabled={busy || item.disabled}
                          onClick={() => {
                            setMenuOpen(false);
                            runExport(item.action);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-[#0F2140] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors text-left disabled:opacity-40"
                        >
                          <span className="text-[#2563EB] shrink-0">{item.icon}</span>
                          {item.label}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Live Preview Box */}
        <div className="lg:col-span-5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#0F2140]">导出预览</span>
          {!isSprite && targetFrames.length > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label={previewPlaying ? '暂停预览播放' : '播放预览'}
                aria-pressed={previewPlaying}
                title={previewPlaying ? '暂停预览播放' : '按导出帧率播放预览'}
                onClick={() => setPreviewPlaying((p) => !p)}
                className={`p-1.5 rounded-lg border transition-colors ${
                  previewPlaying
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'border-[#D9E6FA] bg-white text-[#1E3A8A] hover:bg-[#EFF6FF]'
                }`}
              >
                {previewPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <span className="font-mono text-[#4A658C] tabular-nums">
                #{String(previewIndex + 1).padStart(3, '0')} / {targetFrames.length}
              </span>
            </div>
          )}
          </div>

          <div className="rounded-xl border border-[#D9E6FA] checkerboard-bg aspect-[4/3] flex items-center justify-center p-3 overflow-hidden">
            <canvas
              ref={previewCanvasRef}
              data-testid="export-preview-canvas"
              className="max-w-full max-h-full object-contain"
            />
          </div>

          {!isSprite && targetFrames.length > 1 && (
            <input
              type="range"
              aria-label="预览帧序号"
              min={0}
              max={targetFrames.length - 1}
              value={previewIndex}
              onChange={(e) => setPreviewIndex(Number(e.target.value))}
              className="fp-slider w-full"
            />
          )}
        </div>
      </div>
    </div>
  );
}

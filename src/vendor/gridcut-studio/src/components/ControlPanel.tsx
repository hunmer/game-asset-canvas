import {
  Download,
  FileArchive,
  Film,
  Image as ImageIcon,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AspectPresetId,
  CropRect,
  GuideLine,
  GuideOrientation,
  ImageExportFormat,
  MediaAsset,
  VideoExportMode,
} from '../types/studio';

interface ControlPanelProps {
  media: MediaAsset | null;
  rows: number;
  cols: number;
  guides: GuideLine[];
  cropEnabled: boolean;
  cropRect: CropRect;
  aspectPreset: AspectPresetId;
  sliceCount: number;
  imageFormat: ImageExportFormat;
  videoExportMode: VideoExportMode;
  /** 裁切内边距：每个导出切片四边各内缩的像素数 */
  cellInset: number;
  isExporting: boolean;
  exportProgress: number;
  exportError: string | null;
  isGeneratingSampleVideo: boolean;
  /** 宿主 iframe 嵌入模式：导出按钮改为「导出到画布」（全部文件切片回传宿主） */
  isEmbedded?: boolean;
  /** 全部文件（tab）的切片总数，嵌入模式导出按钮计数用 */
  totalSliceCount?: number;
  onChangeRows: (rows: number) => void;
  onChangeCols: (cols: number) => void;
  onApplyGridPreset: (rows: number, cols: number) => void;
  onResetGridEven: () => void;
  onAddQuickGuide: (orientation: GuideOrientation) => void;
  onUpdateGuide: (id: string, position: number) => void;
  onRemoveGuide: (id: string) => void;
  onClearGuides: () => void;
  onToggleCrop: (enabled: boolean) => void;
  onSelectAspectPreset: (preset: AspectPresetId) => void;
  onUpdateCropField: (field: keyof CropRect, value: number) => void;
  onResetCrop: () => void;
  onChangeImageFormat: (fmt: ImageExportFormat) => void;
  onChangeVideoExportMode: (mode: VideoExportMode) => void;
  onChangeCellInset: (px: number) => void;
  onExportZip: () => void;
  /** 下载 ZIP 压缩包：全部文件切片打包成 zip 触发浏览器下载（独立/嵌入模式通用） */
  onDownloadZip?: () => void;
  onTriggerUpload: () => void;
  /** 替换当前文件（多文件模式下替换激活 tab，保留其余文件） */
  onReplaceMedia?: () => void;
  onClearMedia: () => void;
  onLoadSampleImage: () => void;
  onLoadSampleVideo: () => void;
}

const GRID_PRESETS: { label: string; r: number; c: number }[] = [
  { label: '2×2', r: 2, c: 2 },
  { label: '3×3', r: 3, c: 3 },
  { label: '1×3', r: 1, c: 3 },
  { label: '3×1', r: 3, c: 1 },
  { label: '4×4', r: 4, c: 4 },
];

const ASPECT_PRESETS: { id: AspectPresetId; label: string }[] = [
  { id: 'free', label: '自由' },
  { id: '1:1', label: '1:1' },
  { id: '4:3', label: '4:3' },
  { id: '16:9', label: '16:9' },
  { id: '3:4', label: '3:4' },
  { id: '9:16', label: '9:16' },
];

export function ControlPanel({
  media,
  rows,
  cols,
  guides,
  cropEnabled,
  cropRect,
  aspectPreset,
  sliceCount,
  imageFormat,
  videoExportMode,
  cellInset,
  isExporting,
  exportProgress,
  exportError,
  isGeneratingSampleVideo,
  isEmbedded = false,
  totalSliceCount = 0,
  onChangeRows,
  onChangeCols,
  onApplyGridPreset,
  onResetGridEven,
  onAddQuickGuide,
  onUpdateGuide,
  onRemoveGuide,
  onClearGuides,
  onToggleCrop,
  onSelectAspectPreset,
  onUpdateCropField,
  onResetCrop,
  onChangeImageFormat,
  onChangeVideoExportMode,
  onChangeCellInset,
  onExportZip,
  onDownloadZip,
  onTriggerUpload,
  onReplaceMedia,
  onClearMedia,
  onLoadSampleImage,
  onLoadSampleVideo,
}: ControlPanelProps) {
  const hCount = guides.filter((g) => g.orientation === 'h').length;
  const vCount = guides.filter((g) => g.orientation === 'v').length;

  return (
    <aside className="w-full md:w-[316px] shrink-0 bg-white dark:bg-slate-900 border-t md:border-t-0 md:border-l border-blue-100 dark:border-slate-800 flex flex-col min-h-0 select-none">
      <div className="flex-1 overflow-y-auto divide-y divide-blue-100/80 dark:divide-slate-800">
        {/* Media Section */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">媒体</h2>
            {media && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => (onReplaceMedia ? onReplaceMedia() : onTriggerUpload())}
                  aria-label="替换当前文件"
                  title="替换当前文件"
                  className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onClearMedia}
                  aria-label="清空媒体"
                  title="清空"
                  className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {media ? (
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                {media.kind === 'video' ? (
                  <Film className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                ) : (
                  <ImageIcon className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                )}
                <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                  {media.name}
                </span>
              </div>
              <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                {media.width} × {media.height}
              </span>
            </div>
          ) : isEmbedded ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              暂无文件。在画布节点的上传区添加文件，或点击顶部「上传文件」。
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onLoadSampleImage}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium border border-blue-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ImageIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>示例图片</span>
              </button>
              <button
                type="button"
                disabled={isGeneratingSampleVideo}
                onClick={onLoadSampleVideo}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium border border-blue-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Film className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>{isGeneratingSampleVideo ? '生成中' : '示例视频'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Grid Section */}
        <div className="p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">网格</h2>
            <button
              type="button"
              onClick={onResetGridEven}
              disabled={!media}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>均分</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Rows */}
            <div className="space-y-1.5">
              <label
                htmlFor="grid-rows-input"
                className="block text-[11px] font-medium text-slate-500 dark:text-slate-400"
              >
                行数
              </label>
              <div className="flex items-center border border-blue-100 dark:border-slate-700 rounded-md overflow-hidden bg-blue-50/30 dark:bg-slate-800/60">
                <button
                  type="button"
                  aria-label="减少行数"
                  onClick={() => onChangeRows(Math.max(1, rows - 1))}
                  className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-blue-100/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  id="grid-rows-input"
                  type="number"
                  min={1}
                  max={12}
                  value={rows}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    if (!Number.isNaN(n)) onChangeRows(Math.max(1, Math.min(12, n)));
                  }}
                  className="w-full h-8 text-center text-xs font-mono-num font-semibold bg-transparent text-slate-900 dark:text-white focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="增加行数"
                  onClick={() => onChangeRows(Math.min(12, rows + 1))}
                  className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-blue-100/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Cols */}
            <div className="space-y-1.5">
              <label
                htmlFor="grid-cols-input"
                className="block text-[11px] font-medium text-slate-500 dark:text-slate-400"
              >
                列数
              </label>
              <div className="flex items-center border border-blue-100 dark:border-slate-700 rounded-md overflow-hidden bg-blue-50/30 dark:bg-slate-800/60">
                <button
                  type="button"
                  aria-label="减少列数"
                  onClick={() => onChangeCols(Math.max(1, cols - 1))}
                  className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-blue-100/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  id="grid-cols-input"
                  type="number"
                  min={1}
                  max={12}
                  value={cols}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    if (!Number.isNaN(n)) onChangeCols(Math.max(1, Math.min(12, n)));
                  }}
                  className="w-full h-8 text-center text-xs font-mono-num font-semibold bg-transparent text-slate-900 dark:text-white focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="增加列数"
                  onClick={() => onChangeCols(Math.min(12, cols + 1))}
                  className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-blue-100/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {GRID_PRESETS.map((p) => {
              const active = rows === p.r && cols === p.c;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => onApplyGridPreset(p.r, p.c)}
                  className={`py-1.5 rounded text-[11px] font-mono-num font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'bg-blue-50/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-blue-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Cell inset slider：导出切片四边内缩，去掉素材自带网格线 */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="cell-inset-range"
                className="block text-[11px] font-medium text-slate-500 dark:text-slate-400"
              >
                裁切内边距
              </label>
              <span className="text-[11px] font-mono-num font-semibold text-blue-600 dark:text-blue-400">
                {cellInset} px
              </span>
            </div>
            <input
              id="cell-inset-range"
              type="range"
              min={0}
              max={40}
              step={1}
              value={cellInset}
              disabled={!media}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10);
                if (!Number.isNaN(n)) onChangeCellInset(n);
              }}
              className="w-full h-1.5 accent-blue-600 cursor-pointer disabled:opacity-40"
            />
            <p className="text-[10px] leading-4 text-slate-400 dark:text-slate-500">
              导出切片四边各内缩该像素数，用于清除素材自带的网格线；画布叠加层实时预览内缩范围。
            </p>
          </div>
        </div>

        {/* PS Guides Section */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">参考线</h2>
              <span className="text-[11px] font-mono-num text-slate-400 dark:text-slate-500">
                H {hCount} / V {vCount}
              </span>
            </div>
            <button
              type="button"
              onClick={onClearGuides}
              disabled={guides.length === 0}
              className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-35 cursor-pointer whitespace-nowrap"
            >
              清空
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!media}
              onClick={() => onAddQuickGuide('h')}
              className="py-1.5 px-2.5 rounded-md text-xs font-medium border border-blue-100 dark:border-slate-700 bg-blue-50/40 dark:bg-slate-800/70 text-blue-700 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-slate-700 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              + 横向线
            </button>
            <button
              type="button"
              disabled={!media}
              onClick={() => onAddQuickGuide('v')}
              className="py-1.5 px-2.5 rounded-md text-xs font-medium border border-blue-100 dark:border-slate-700 bg-blue-50/40 dark:bg-slate-800/70 text-blue-700 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-slate-700 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              + 纵向线
            </button>
          </div>

          {guides.length > 0 && (
            <div className="max-h-32 overflow-y-auto space-y-1.5 pr-0.5">
              {guides.map((g) => {
                const maxVal = media ? (g.orientation === 'h' ? media.height - 1 : media.width - 1) : 9999;
                return (
                  <div
                    key={g.id}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-blue-50/40 dark:bg-slate-800/60 border border-blue-100/70 dark:border-slate-700/70"
                  >
                    <span className="text-[11px] font-mono-num font-semibold text-sky-600 dark:text-sky-400 w-4">
                      {g.orientation === 'h' ? 'H' : 'V'}
                    </span>
                    <input
                      type="number"
                      aria-label={`${g.orientation === 'h' ? '横向' : '纵向'}参考线位置`}
                      min={1}
                      max={maxVal}
                      value={Math.round(g.position)}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!Number.isNaN(val)) {
                          onUpdateGuide(g.id, Math.max(1, Math.min(maxVal, val)));
                        }
                      }}
                      className="flex-1 min-w-0 bg-transparent text-xs font-mono-num text-slate-800 dark:text-slate-100 focus:outline-none"
                    />
                    <span className="text-[10px] font-mono-num text-slate-400">px</span>
                    <button
                      type="button"
                      onClick={() => onRemoveGuide(g.id)}
                      aria-label={`删除${g.orientation === 'h' ? '横向' : '纵向'}参考线 ${Math.round(g.position)}`}
                      className="p-0.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Crop Section */}
        <div className="p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">裁切</h2>
            <button
              type="button"
              role="switch"
              aria-checked={cropEnabled}
              aria-label="开启裁切"
              disabled={!media}
              onClick={() => onToggleCrop(!cropEnabled)}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                cropEnabled ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                  cropEnabled ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {cropEnabled && media && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-1.5">
                {ASPECT_PRESETS.map((p) => {
                  const active = aspectPreset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectAspectPreset(p.id)}
                      className={`py-1.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-blue-600 text-white'
                          : 'bg-blue-50/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-blue-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { key: 'x', label: 'X' },
                    { key: 'y', label: 'Y' },
                    { key: 'width', label: '宽' },
                    { key: 'height', label: '高' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-2 px-2.5 h-8 rounded-md border border-blue-100 dark:border-slate-700 bg-blue-50/30 dark:bg-slate-800/60"
                  >
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 w-3.5">
                      {item.label}
                    </span>
                    <input
                      type="number"
                      value={Math.round(cropRect[item.key])}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!Number.isNaN(val)) onUpdateCropField(item.key, val);
                      }}
                      className="w-full min-w-0 bg-transparent text-xs font-mono-num text-right text-slate-900 dark:text-white focus:outline-none"
                    />
                  </label>
                ))}
              </div>

              <button
                type="button"
                onClick={onResetCrop}
                className="w-full py-1.5 rounded-md text-xs font-medium border border-blue-100 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                重置裁切
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Export Footer */}
      <div className="p-4 border-t border-blue-100 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 shrink-0">
        {media?.kind === 'video' ? (
          isEmbedded ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              视频文件将通过 FFmpeg 画面裁切导出为视频切片（mp4，整段重编码，耗时随时长增加）
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-blue-50/80 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onChangeVideoExportMode('frame')}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                videoExportMode === 'frame'
                  ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-white ring-1 ring-blue-200/70 dark:ring-slate-600'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              当前帧 PNG
            </button>
            <button
              type="button"
              onClick={() => onChangeVideoExportMode('video')}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                videoExportMode === 'video'
                  ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-white ring-1 ring-blue-200/70 dark:ring-slate-600'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              视频 WEBM
            </button>
            </div>
          )
        ) : (
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-blue-50/80 dark:bg-slate-800">
            {(
              [
                { id: 'png', label: 'PNG' },
                { id: 'jpeg', label: 'JPG' },
                { id: 'webp', label: 'WEBP' },
              ] as const
            ).map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => onChangeImageFormat(fmt.id)}
                className={`py-1.5 text-xs font-mono-num font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  imageFormat === fmt.id
                    ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-white ring-1 ring-blue-200/70 dark:ring-slate-600'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {fmt.label}
              </button>
            ))}
          </div>
        )}

        {isExporting && (
          <div className="w-full h-1.5 rounded-full bg-blue-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-blue-600 dark:bg-blue-400 transition-all duration-150"
              style={{ width: `${exportProgress}%` }}
            />
          </div>
        )}

        {exportError && (
          <p className="text-[11px] text-red-600 dark:text-red-400">{exportError}</p>
        )}

        {isEmbedded && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            将导出全部文件的切片到画布节点输出，或下载 ZIP 压缩包（视频切片为 mp4）
          </p>
        )}

        <button
          type="button"
          disabled={!media || totalSliceCount === 0 || isExporting}
          onClick={onExportZip}
          className="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <Download className="w-4 h-4" />
          <span>
            {isExporting
              ? `导出中 ${exportProgress}%`
              : isEmbedded
                ? `导出到画布 (${totalSliceCount})`
                : `导出 ZIP (${totalSliceCount})`}
          </span>
        </button>

        {isEmbedded && (
          <button
            type="button"
            disabled={totalSliceCount === 0 || isExporting}
            onClick={onDownloadZip}
            className="w-full h-10 rounded-lg border border-blue-200 dark:border-blue-800/60 bg-white dark:bg-blue-950/30 hover:bg-blue-50 dark:hover:bg-blue-900/30 active:bg-blue-100 disabled:opacity-45 text-blue-700 dark:text-blue-300 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <FileArchive className="w-4 h-4" />
            <span>下载 ZIP 压缩包</span>
          </button>
        )}
      </div>
    </aside>
  );
}

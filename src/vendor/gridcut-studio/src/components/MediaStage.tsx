import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Upload,
} from 'lucide-react';
import type {
  CropHandle,
  CropRect,
  GuideLine,
  GuideOrientation,
  MediaAsset,
  SliceCell,
  ThemeMode,
} from '../types/studio';
import {
  computeActiveBounds,
  resizeCropRect,
  screenToMediaCoord,
  updateSplitAt,
} from '../utils/slicingMath';
import { RULER_THICKNESS, RulerBar } from './RulerBar';

interface MediaStageProps {
  media: MediaAsset | null;
  theme: ThemeMode;
  rowSplits: number[];
  colSplits: number[];
  guides: GuideLine[];
  cropEnabled: boolean;
  cropRect: CropRect;
  cropAspectRatio: number | null;
  slices: SliceCell[];
  /** 裁切内边距：在每条网格/参考线两侧及外边界内侧画半透明虚线，标示导出内裁切范围 */
  cellInset?: number;
  showGuidesAndGrid: boolean;
  onToggleShowGuidesAndGrid: () => void;
  onChangeRowSplits: (splits: number[]) => void;
  onChangeColSplits: (splits: number[]) => void;
  onAddGuide: (orientation: GuideOrientation, position: number) => void;
  onUpdateGuide: (id: string, position: number) => void;
  onRemoveGuide: (id: string) => void;
  onChangeCropRect: (rect: CropRect) => void;
  onDropFiles: (files: File[]) => void;
  onTriggerUpload: () => void;
  onLoadSampleImage: () => void;
  onLoadSampleVideo: () => void;
  isGeneratingSampleVideo: boolean;
  mediaElementRef: React.MutableRefObject<HTMLImageElement | HTMLVideoElement | null>;
  /** 宿主 iframe 嵌入模式：空态不展示示例按钮 */
  isEmbedded?: boolean;
}

interface StageLayout {
  viewportW: number;
  viewportH: number;
  mediaLeft: number;
  mediaTop: number;
  mediaW: number;
  mediaH: number;
}

type DragSession =
  | {
      type: 'grid';
      axis: 'row' | 'col';
      index: number;
      currentPx: number;
    }
  | {
      type: 'guide-move';
      id: string;
      orientation: GuideOrientation;
      currentPx: number;
      willDelete: boolean;
    }
  | {
      type: 'guide-create';
      orientation: GuideOrientation;
      stagePos: number;
      mediaPx: number;
      inBounds: boolean;
    }
  | {
      type: 'crop';
      handle: CropHandle;
      startClientX: number;
      startClientY: number;
      startRect: CropRect;
    };

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00.0';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const tenths = Math.floor((sec % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}`;
}

export function MediaStage({
  media,
  theme,
  rowSplits,
  colSplits,
  guides,
  cropEnabled,
  cropRect,
  cropAspectRatio,
  slices,
  cellInset = 0,
  showGuidesAndGrid,
  onToggleShowGuidesAndGrid,
  onChangeRowSplits,
  onChangeColSplits,
  onAddGuide,
  onUpdateGuide,
  onRemoveGuide,
  onChangeCropRect,
  onDropFiles,
  onTriggerUpload,
  onLoadSampleImage,
  onLoadSampleVideo,
  isGeneratingSampleVideo,
  mediaElementRef,
  isEmbedded = false,
}: MediaStageProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const mediaBoxRef = useRef<HTMLDivElement | null>(null);

  const [layout, setLayout] = useState<StageLayout>({
    viewportW: 0,
    viewportH: 0,
    mediaLeft: 0,
    mediaTop: 0,
    mediaW: 0,
    mediaH: 0,
  });
  const [cursorStage, setCursorStage] = useState<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<DragSession | null>(null);
  const [isDragOverFile, setIsDragOverFile] = useState(false);

  // Video state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const measureLayout = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const vpRect = vp.getBoundingClientRect();
    const mb = mediaBoxRef.current;
    if (!mb) {
      setLayout({
        viewportW: vpRect.width,
        viewportH: vpRect.height,
        mediaLeft: 0,
        mediaTop: 0,
        mediaW: 0,
        mediaH: 0,
      });
      return;
    }
    const mbRect = mb.getBoundingClientRect();
    setLayout({
      viewportW: vpRect.width,
      viewportH: vpRect.height,
      mediaLeft: mbRect.left - vpRect.left,
      mediaTop: mbRect.top - vpRect.top,
      mediaW: mbRect.width,
      mediaH: mbRect.height,
    });
  }, []);

  useLayoutEffect(() => {
    measureLayout();
    const vp = viewportRef.current;
    const mb = mediaBoxRef.current;
    const ro = new ResizeObserver(() => measureLayout());
    if (vp) ro.observe(vp);
    if (mb) ro.observe(mb);
    window.addEventListener('resize', measureLayout);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measureLayout);
    };
  }, [measureLayout, media?.id, media?.width, media?.height]);

  // Reset video playback state on media change
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(media?.duration ?? 0);
  }, [media?.id, media?.duration]);

  const activeBounds = useMemo(() => {
    if (!media) return { x: 0, y: 0, width: 0, height: 0 };
    return computeActiveBounds(media.width, media.height, cropEnabled, cropRect);
  }, [media, cropEnabled, cropRect]);

  // Convert activeBounds into display pixels relative to media box
  const scaleX = media && media.width > 0 ? layout.mediaW / media.width : 1;
  const scaleY = media && media.height > 0 ? layout.mediaH / media.height : 1;

  const boundsScreen = useMemo(
    () => ({
      left: activeBounds.x * scaleX,
      top: activeBounds.y * scaleY,
      width: activeBounds.width * scaleX,
      height: activeBounds.height * scaleY,
    }),
    [activeBounds, scaleX, scaleY]
  );

  // Global pointer tracking during active drag sessions
  useEffect(() => {
    if (!drag || !media) return;

    const handlePointerMove = (e: PointerEvent) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const vpRect = vp.getBoundingClientRect();
      const stageX = e.clientX - vpRect.left;
      const stageY = e.clientY - vpRect.top;
      setCursorStage({ x: stageX, y: stageY });

      if (drag.type === 'grid') {
        if (drag.axis === 'row') {
          const mediaY = screenToMediaCoord(stageY, layout.mediaTop, layout.mediaH, media.height);
          const norm = (mediaY - activeBounds.y) / Math.max(1, activeBounds.height);
          const nextSplits = updateSplitAt(rowSplits, drag.index, norm);
          onChangeRowSplits(nextSplits);
          setDrag({
            ...drag,
            currentPx: Math.round(activeBounds.y + nextSplits[drag.index] * activeBounds.height),
          });
        } else {
          const mediaX = screenToMediaCoord(stageX, layout.mediaLeft, layout.mediaW, media.width);
          const norm = (mediaX - activeBounds.x) / Math.max(1, activeBounds.width);
          const nextSplits = updateSplitAt(colSplits, drag.index, norm);
          onChangeColSplits(nextSplits);
          setDrag({
            ...drag,
            currentPx: Math.round(activeBounds.x + nextSplits[drag.index] * activeBounds.width),
          });
        }
      } else if (drag.type === 'guide-create') {
        if (drag.orientation === 'h') {
          const mediaY = screenToMediaCoord(stageY, layout.mediaTop, layout.mediaH, media.height);
          const inBounds = mediaY > 1 && mediaY < media.height - 1;
          setDrag({
            ...drag,
            stagePos: stageY,
            mediaPx: Math.round(Math.max(0, Math.min(media.height, mediaY))),
            inBounds,
          });
        } else {
          const mediaX = screenToMediaCoord(stageX, layout.mediaLeft, layout.mediaW, media.width);
          const inBounds = mediaX > 1 && mediaX < media.width - 1;
          setDrag({
            ...drag,
            stagePos: stageX,
            mediaPx: Math.round(Math.max(0, Math.min(media.width, mediaX))),
            inBounds,
          });
        }
      } else if (drag.type === 'guide-move') {
        if (drag.orientation === 'h') {
          const mediaY = screenToMediaCoord(stageY, layout.mediaTop, layout.mediaH, media.height);
          const willDelete = mediaY <= 1 || mediaY >= media.height - 1;
          const clamped = Math.round(Math.max(1, Math.min(media.height - 1, mediaY)));
          onUpdateGuide(drag.id, clamped);
          setDrag({ ...drag, currentPx: clamped, willDelete });
        } else {
          const mediaX = screenToMediaCoord(stageX, layout.mediaLeft, layout.mediaW, media.width);
          const willDelete = mediaX <= 1 || mediaX >= media.width - 1;
          const clamped = Math.round(Math.max(1, Math.min(media.width - 1, mediaX)));
          onUpdateGuide(drag.id, clamped);
          setDrag({ ...drag, currentPx: clamped, willDelete });
        }
      } else if (drag.type === 'crop') {
        const dxMedia = (e.clientX - drag.startClientX) / Math.max(0.001, scaleX);
        const dyMedia = (e.clientY - drag.startClientY) / Math.max(0.001, scaleY);
        const nextRect = resizeCropRect(
          drag.startRect,
          drag.handle,
          dxMedia,
          dyMedia,
          media.width,
          media.height,
          cropAspectRatio
        );
        onChangeCropRect(nextRect);
      }
    };

    const handlePointerUp = () => {
      if (drag.type === 'guide-create' && drag.inBounds) {
        onAddGuide(drag.orientation, drag.mediaPx);
      } else if (drag.type === 'guide-move' && drag.willDelete) {
        onRemoveGuide(drag.id);
      }
      setDrag(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [
    drag,
    media,
    layout,
    activeBounds,
    rowSplits,
    colSplits,
    scaleX,
    scaleY,
    cropAspectRatio,
    onChangeRowSplits,
    onChangeColSplits,
    onAddGuide,
    onUpdateGuide,
    onRemoveGuide,
    onChangeCropRect,
  ]);

  const handleStartCreateGuide = useCallback(
    (orientation: GuideOrientation, clientX: number, clientY: number) => {
      if (!media || !viewportRef.current) return;
      const vpRect = viewportRef.current.getBoundingClientRect();
      const stageX = clientX - vpRect.left;
      const stageY = clientY - vpRect.top;
      const mediaPx =
        orientation === 'h'
          ? Math.round(screenToMediaCoord(stageY, layout.mediaTop, layout.mediaH, media.height))
          : Math.round(screenToMediaCoord(stageX, layout.mediaLeft, layout.mediaW, media.width));
      setDrag({
        type: 'guide-create',
        orientation,
        stagePos: orientation === 'h' ? stageY : stageX,
        mediaPx,
        inBounds: false,
      });
    },
    [media, layout]
  );

  const handleTogglePlay = () => {
    const el = mediaElementRef.current;
    if (!el || !(el instanceof HTMLVideoElement)) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const handleSeek = (nextTime: number) => {
    const el = mediaElementRef.current;
    if (!el || !(el instanceof HTMLVideoElement)) return;
    const clamped = Math.max(0, Math.min(el.duration || duration || 0, nextTime));
    el.currentTime = clamped;
    setCurrentTime(clamped);
  };

  const handleStepFrame = (dir: -1 | 1) => {
    const el = mediaElementRef.current;
    if (!el || !(el instanceof HTMLVideoElement)) return;
    el.pause();
    handleSeek(el.currentTime + dir * (1 / 30));
  };

  const handleFileDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverFile(true);
  };

  const handleFileDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) {
      setIsDragOverFile(false);
    }
  };

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverFile(false);
    const files = Array.from(e.dataTransfer.files ?? []).filter(
      (f) => f.type.startsWith('image/') || f.type.startsWith('video/')
    );
    if (files.length > 0) {
      onDropFiles(files);
    }
  };

  const cropHandles: { id: CropHandle; className: string; cursor: string }[] = [
    { id: 'nw', className: '-top-1.5 -left-1.5', cursor: 'cursor-nwse-resize' },
    { id: 'n', className: '-top-1.5 left-1/2 -translate-x-1/2', cursor: 'cursor-ns-resize' },
    { id: 'ne', className: '-top-1.5 -right-1.5', cursor: 'cursor-nesw-resize' },
    { id: 'e', className: 'top-1/2 -right-1.5 -translate-y-1/2', cursor: 'cursor-ew-resize' },
    { id: 'se', className: '-bottom-1.5 -right-1.5', cursor: 'cursor-nwse-resize' },
    { id: 's', className: '-bottom-1.5 left-1/2 -translate-x-1/2', cursor: 'cursor-ns-resize' },
    { id: 'sw', className: '-bottom-1.5 -left-1.5', cursor: 'cursor-nesw-resize' },
    { id: 'w', className: 'top-1/2 -left-1.5 -translate-y-1/2', cursor: 'cursor-ew-resize' },
  ];

  return (
    <section
      className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#F4F7FC] dark:bg-[#0B1120] relative overflow-hidden select-none"
      onDragOver={handleFileDragOver}
      onDragLeave={handleFileDragLeave}
      onDrop={handleFileDrop}
    >
      {/* Top Ruler Row */}
      <div className="flex shrink-0" style={{ height: RULER_THICKNESS }}>
        <button
          type="button"
          onClick={onToggleShowGuidesAndGrid}
          aria-label={showGuidesAndGrid ? '隐藏辅助线' : '显示辅助线'}
          title={showGuidesAndGrid ? '隐藏辅助线' : '显示辅助线'}
          style={{ width: RULER_THICKNESS, height: RULER_THICKNESS }}
          className="shrink-0 flex items-center justify-center bg-white dark:bg-slate-900 border-r border-b border-blue-100 dark:border-slate-800 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          {showGuidesAndGrid ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
        </button>

        <div className="flex-1 min-w-0 overflow-hidden">
          <RulerBar
            orientation="h"
            length={layout.viewportW}
            mediaOffset={layout.mediaLeft}
            mediaDisplaySize={layout.mediaW}
            mediaNaturalSize={media?.width ?? 0}
            cursorPos={cursorStage?.x ?? null}
            theme={theme}
            disabled={!media}
            onStartCreateGuide={handleStartCreateGuide}
          />
        </div>
      </div>

      {/* Left Ruler + Stage Viewport */}
      <div className="flex-1 min-h-0 flex">
        <div className="shrink-0 overflow-hidden" style={{ width: RULER_THICKNESS }}>
          <RulerBar
            orientation="v"
            length={layout.viewportH}
            mediaOffset={layout.mediaTop}
            mediaDisplaySize={layout.mediaH}
            mediaNaturalSize={media?.height ?? 0}
            cursorPos={cursorStage?.y ?? null}
            theme={theme}
            disabled={!media}
            onStartCreateGuide={handleStartCreateGuide}
          />
        </div>

        <div
          ref={viewportRef}
          data-testid="media-viewport"
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setCursorStage({ x: e.clientX - rect.left, y: e.clientY - rect.top });
          }}
          onPointerLeave={() => {
            if (!drag) setCursorStage(null);
          }}
          className={`flex-1 min-w-0 min-h-0 relative flex flex-col items-center justify-center p-7 stage-grid-bg overflow-hidden ${
            isDragOverFile ? 'ring-2 ring-inset ring-blue-500 bg-blue-50/60 dark:bg-blue-950/30' : ''
          }`}
        >
          {!media ? (
            <div className="flex flex-col items-center gap-5 p-10 rounded-xl bg-white dark:bg-slate-900 border border-blue-100 dark:border-slate-800">
              <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Upload className="w-6 h-6" />
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onTriggerUpload}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  <span>选择图片或视频</span>
                </button>
                {!isEmbedded && (
                  <>
                    <button
                      type="button"
                      onClick={onLoadSampleImage}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium border border-blue-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <ImageIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>示例图片</span>
                    </button>
                    <button
                      type="button"
                      disabled={isGeneratingSampleVideo}
                      onClick={onLoadSampleVideo}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium border border-blue-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Film className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>{isGeneratingSampleVideo ? '生成中...' : '示例视频'}</span>
                    </button>
                  </>
                )}
              </div>
              {isEmbedded && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  在画布节点的上传区添加文件后，会在此处逐个打开为独立标签页
                </p>
              )}
            </div>
          ) : (
            <div
              ref={mediaBoxRef}
              data-testid="media-box"
              className="relative inline-flex items-center justify-center transparency-checker shadow-[0_8px_30px_rgba(15,23,42,0.08)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)] ring-1 ring-blue-200/80 dark:ring-slate-700"
              style={{
                maxWidth: '100%',
                maxHeight: media.kind === 'video' ? 'calc(100% - 56px)' : '100%',
                aspectRatio: `${media.width} / ${media.height}`,
              }}
            >
              {media.kind === 'image' ? (
                <img
                  key={media.id}
                  ref={(el) => {
                    mediaElementRef.current = el;
                  }}
                  src={media.url}
                  alt={media.name}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  onLoad={measureLayout}
                  className="block max-w-full max-h-full w-full h-full object-contain pointer-events-none"
                />
              ) : (
                <video
                  key={media.id}
                  ref={(el) => {
                    mediaElementRef.current = el;
                  }}
                  src={media.url}
                  playsInline
                  muted
                  loop
                  onLoadedMetadata={(e) => {
                    setDuration(e.currentTarget.duration || 0);
                    measureLayout();
                  }}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  className="block max-w-full max-h-full w-full h-full object-contain pointer-events-none"
                />
              )}

              {/* Interactive Overlay Layer */}
              {layout.mediaW > 0 && layout.mediaH > 0 && (
                <div className="absolute inset-0">
                  {/* Subtle slice tile index markers */}
                  {showGuidesAndGrid &&
                    slices.length > 1 &&
                    slices.map((cell) => (
                      <div
                        key={`${cell.row}-${cell.col}`}
                        className="absolute pointer-events-none"
                        style={{
                          left: cell.x * scaleX,
                          top: cell.y * scaleY,
                          width: cell.width * scaleX,
                          height: cell.height * scaleY,
                        }}
                      >
                        <span className="inline-block m-1.5 px-1.5 py-0.5 text-[10px] leading-none font-mono-num font-semibold rounded bg-slate-950/55 text-white">
                          {cell.index}
                        </span>
                      </div>
                    ))}

                  {/* 裁切内边距范围虚线：每条切线（网格/参考线/外边界）两侧各一条半透明虚线 */}
                  {showGuidesAndGrid &&
                    cellInset > 0 &&
                    layout.mediaW > 0 &&
                    layout.mediaH > 0 && (
                      <div className="absolute inset-0 z-10 pointer-events-none">
                        {(() => {
                          const insetX = cellInset * scaleX;
                          const insetY = cellInset * scaleY;
                          const hCuts: number[] = [
                            boundsScreen.top,
                            ...rowSplits.map((t) => boundsScreen.top + t * boundsScreen.height),
                            ...guides.filter((g) => g.orientation === 'h').map((g) => g.position * scaleY),
                            boundsScreen.top + boundsScreen.height,
                          ];
                          const vCuts: number[] = [
                            boundsScreen.left,
                            ...colSplits.map((t) => boundsScreen.left + t * boundsScreen.width),
                            ...guides.filter((g) => g.orientation === 'v').map((g) => g.position * scaleX),
                            boundsScreen.left + boundsScreen.width,
                          ];
                          const lines: import('react').JSX.Element[] = [];
                          hCuts.forEach((y) => {
                            for (const dir of [-1, 1] as const) {
                              const top = y + dir * insetY;
                              if (top > boundsScreen.top && top < boundsScreen.top + boundsScreen.height) {
                                lines.push(
                                  <div
                                    key={`inset-h-${Math.round(y * 2)}-${dir}`}
                                    className="absolute border-t border-dashed border-blue-500/45 dark:border-blue-300/40"
                                    style={{
                                      left: boundsScreen.left,
                                      width: boundsScreen.width,
                                      top,
                                    }}
                                  />
                                );
                              }
                            }
                          });
                          vCuts.forEach((x) => {
                            for (const dir of [-1, 1] as const) {
                              const left = x + dir * insetX;
                              if (left > boundsScreen.left && left < boundsScreen.left + boundsScreen.width) {
                                lines.push(
                                  <div
                                    key={`inset-v-${Math.round(x * 2)}-${dir}`}
                                    className="absolute border-l border-dashed border-blue-500/45 dark:border-blue-300/40"
                                    style={{
                                      top: boundsScreen.top,
                                      height: boundsScreen.height,
                                      left,
                                    }}
                                  />
                                );
                              }
                            }
                          });
                          return lines;
                        })()}
                      </div>
                    )}

                  {/* Crop Scrim & Interactive Handles */}
                  {cropEnabled && (
                    <>
                      {/* 4 exterior dark scrim bands */}
                      <div
                        className="absolute left-0 right-0 top-0 bg-slate-950/55 pointer-events-none"
                        style={{ height: boundsScreen.top }}
                      />
                      <div
                        className="absolute left-0 right-0 bottom-0 bg-slate-950/55 pointer-events-none"
                        style={{ top: boundsScreen.top + boundsScreen.height }}
                      />
                      <div
                        className="absolute left-0 bg-slate-950/55 pointer-events-none"
                        style={{
                          top: boundsScreen.top,
                          height: boundsScreen.height,
                          width: boundsScreen.left,
                        }}
                      />
                      <div
                        className="absolute right-0 bg-slate-950/55 pointer-events-none"
                        style={{
                          top: boundsScreen.top,
                          height: boundsScreen.height,
                          left: boundsScreen.left + boundsScreen.width,
                        }}
                      />

                      {/* Draggable Crop Box */}
                      <div
                        data-testid="crop-box"
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.stopPropagation();
                          setDrag({
                            type: 'crop',
                            handle: 'move',
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            startRect: activeBounds,
                          });
                        }}
                        className="absolute border-2 border-blue-500 dark:border-blue-400 shadow-[0_0_0_1px_rgba(255,255,255,0.65)] cursor-move z-10"
                        style={{
                          left: boundsScreen.left,
                          top: boundsScreen.top,
                          width: boundsScreen.width,
                          height: boundsScreen.height,
                        }}
                      >
                        {cropHandles.map((h) => (
                          <div
                            key={h.id}
                            data-testid={`crop-handle-${h.id}`}
                            onPointerDown={(e) => {
                              if (e.button !== 0) return;
                              e.stopPropagation();
                              setDrag({
                                type: 'crop',
                                handle: h.id,
                                startClientX: e.clientX,
                                startClientY: e.clientY,
                                startRect: activeBounds,
                              });
                            }}
                            className={`absolute w-3 h-3 rounded-xs bg-white border-2 border-blue-600 shadow-xs z-20 ${h.className} ${h.cursor}`}
                          />
                        ))}
                      </div>
                    </>
                  )}

                  {/* Draggable Grid Lines (Rows & Columns) */}
                  {showGuidesAndGrid &&
                    rowSplits.map((t, idx) => {
                      const yPos = boundsScreen.top + t * boundsScreen.height;
                      const isDraggingThis =
                        drag?.type === 'grid' && drag.axis === 'row' && drag.index === idx;
                      return (
                        <div
                          key={`row-${idx}`}
                          data-testid={`grid-row-${idx}`}
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            e.stopPropagation();
                            setDrag({
                              type: 'grid',
                              axis: 'row',
                              index: idx,
                              currentPx: Math.round(activeBounds.y + t * activeBounds.height),
                            });
                          }}
                          className="absolute h-3.5 -translate-y-1/2 cursor-row-resize flex items-center group z-20"
                          style={{
                            left: boundsScreen.left,
                            width: boundsScreen.width,
                            top: yPos,
                          }}
                        >
                          <div
                            className={`w-full transition-colors ${
                              isDraggingThis
                                ? 'h-[2px] bg-blue-500 shadow-[0_0_0_1px_rgba(255,255,255,0.9)]'
                                : 'h-[1.5px] bg-blue-600/90 dark:bg-blue-400/95 shadow-[0_0_0_1px_rgba(255,255,255,0.7)] group-hover:h-[2px] group-hover:bg-blue-500'
                            }`}
                          />
                          {isDraggingThis && (
                            <span className="absolute right-2 -top-6 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-mono-num font-medium whitespace-nowrap shadow">
                              Y {drag.currentPx}px
                            </span>
                          )}
                        </div>
                      );
                    })}

                  {showGuidesAndGrid &&
                    colSplits.map((t, idx) => {
                      const xPos = boundsScreen.left + t * boundsScreen.width;
                      const isDraggingThis =
                        drag?.type === 'grid' && drag.axis === 'col' && drag.index === idx;
                      return (
                        <div
                          key={`col-${idx}`}
                          data-testid={`grid-col-${idx}`}
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            e.stopPropagation();
                            setDrag({
                              type: 'grid',
                              axis: 'col',
                              index: idx,
                              currentPx: Math.round(activeBounds.x + t * activeBounds.width),
                            });
                          }}
                          className="absolute w-3.5 -translate-x-1/2 cursor-col-resize flex justify-center group z-20"
                          style={{
                            top: boundsScreen.top,
                            height: boundsScreen.height,
                            left: xPos,
                          }}
                        >
                          <div
                            className={`h-full transition-colors ${
                              isDraggingThis
                                ? 'w-[2px] bg-blue-500 shadow-[0_0_0_1px_rgba(255,255,255,0.9)]'
                                : 'w-[1.5px] bg-blue-600/90 dark:bg-blue-400/95 shadow-[0_0_0_1px_rgba(255,255,255,0.7)] group-hover:w-[2px] group-hover:bg-blue-500'
                            }`}
                          />
                          {isDraggingThis && (
                            <span className="absolute top-2 left-3 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-mono-num font-medium whitespace-nowrap shadow">
                              X {drag.currentPx}px
                            </span>
                          )}
                        </div>
                      );
                    })}

                  {/* Draggable PS Ruler Guides */}
                  {showGuidesAndGrid &&
                    guides.map((g) => {
                      const isDraggingThis = drag?.type === 'guide-move' && drag.id === g.id;
                      const willDelete = isDraggingThis && drag.willDelete;
                      if (g.orientation === 'h') {
                        const top = g.position * scaleY;
                        return (
                          <div
                            key={g.id}
                            data-testid={`guide-line-${g.id}`}
                            onPointerDown={(e) => {
                              if (e.button !== 0) return;
                              e.stopPropagation();
                              setDrag({
                                type: 'guide-move',
                                id: g.id,
                                orientation: 'h',
                                currentPx: Math.round(g.position),
                                willDelete: false,
                              });
                            }}
                            onDoubleClick={() => onRemoveGuide(g.id)}
                            className="absolute left-0 right-0 h-3.5 -translate-y-1/2 cursor-row-resize flex items-center group z-30"
                            style={{ top }}
                          >
                            <div
                              className="w-full h-[1.5px]"
                              style={{
                                backgroundImage: willDelete
                                  ? 'repeating-linear-gradient(to right, #EF4444 0 6px, transparent 6px 10px)'
                                  : 'repeating-linear-gradient(to right, #0EA5E9 0 7px, transparent 7px 11px)',
                                filter: 'drop-shadow(0 0 1px rgba(15, 23, 42, 0.85))',
                              }}
                            />
                            {isDraggingThis && (
                              <span
                                className={`absolute left-2 -top-6 px-1.5 py-0.5 rounded text-white text-[10px] font-mono-num font-medium whitespace-nowrap shadow ${
                                  willDelete ? 'bg-red-600' : 'bg-sky-600'
                                }`}
                              >
                                {willDelete ? '移除' : `H ${drag.currentPx}px`}
                              </span>
                            )}
                          </div>
                        );
                      }

                      const left = g.position * scaleX;
                      return (
                        <div
                          key={g.id}
                          data-testid={`guide-line-${g.id}`}
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            e.stopPropagation();
                            setDrag({
                              type: 'guide-move',
                              id: g.id,
                              orientation: 'v',
                              currentPx: Math.round(g.position),
                              willDelete: false,
                            });
                          }}
                          onDoubleClick={() => onRemoveGuide(g.id)}
                          className="absolute top-0 bottom-0 w-3.5 -translate-x-1/2 cursor-col-resize flex justify-center group z-30"
                          style={{ left }}
                        >
                          <div
                            className="h-full w-[1.5px]"
                            style={{
                              backgroundImage: willDelete
                                ? 'repeating-linear-gradient(to bottom, #EF4444 0 6px, transparent 6px 10px)'
                                : 'repeating-linear-gradient(to bottom, #0EA5E9 0 7px, transparent 7px 11px)',
                              filter: 'drop-shadow(0 0 1px rgba(15, 23, 42, 0.85))',
                            }}
                          />
                          {isDraggingThis && (
                            <span
                              className={`absolute top-2 left-3 px-1.5 py-0.5 rounded text-white text-[10px] font-mono-num font-medium whitespace-nowrap shadow ${
                                willDelete ? 'bg-red-600' : 'bg-sky-600'
                              }`}
                            >
                              {willDelete ? '移除' : `V ${drag.currentPx}px`}
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* Live PS Guide Draft Preview while pulling from rulers */}
          {drag?.type === 'guide-create' && (
            <div className="absolute inset-0 pointer-events-none z-40">
              {drag.orientation === 'h' ? (
                <div
                  className="absolute left-0 right-0 border-t-2 border-dashed border-sky-500 dark:border-sky-300"
                  style={{ top: drag.stagePos }}
                >
                  <span
                    className={`absolute left-3 -top-6 px-1.5 py-0.5 rounded text-[10px] font-mono-num font-medium text-white shadow ${
                      drag.inBounds ? 'bg-sky-600' : 'bg-slate-600'
                    }`}
                  >
                    H {drag.mediaPx}px
                  </span>
                </div>
              ) : (
                <div
                  className="absolute top-0 bottom-0 border-l-2 border-dashed border-sky-500 dark:border-sky-300"
                  style={{ left: drag.stagePos }}
                >
                  <span
                    className={`absolute top-3 left-2 px-1.5 py-0.5 rounded text-[10px] font-mono-num font-medium text-white shadow ${
                      drag.inBounds ? 'bg-sky-600' : 'bg-slate-600'
                    }`}
                  >
                    V {drag.mediaPx}px
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Video Playback Bar */}
          {media?.kind === 'video' && (
            <div className="mt-4 w-full max-w-xl px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-blue-100 dark:border-slate-800 flex items-center gap-3 z-20">
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? '暂停' : '播放'}
                className="w-7 h-7 rounded-md bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
              </button>

              <button
                type="button"
                onClick={() => handleStepFrame(-1)}
                aria-label="上一帧"
                className="w-7 h-7 rounded-md hover:bg-blue-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>

              <input
                type="range"
                aria-label="视频进度"
                min={0}
                max={duration || 1}
                step={0.01}
                value={currentTime}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="flex-1 accent-blue-600 cursor-pointer h-1.5"
              />

              <button
                type="button"
                onClick={() => handleStepFrame(1)}
                aria-label="下一帧"
                className="w-7 h-7 rounded-md hover:bg-blue-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>

              <span className="text-[11px] font-mono-num text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

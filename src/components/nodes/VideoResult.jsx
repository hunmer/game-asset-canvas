import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize, Pause, Play, Tooltip, TooltipContent, TooltipTrigger, Volume2, VolumeX } from '@flow-spaces/ui';

import { useCanvasVideo } from '../../hooks/useViewportActivation';

function formatTime(value) {
  if (!Number.isFinite(value) || value <= 0) return '0:00';
  const m = Math.floor(value / 60);
  return `${m}:${String(Math.floor(value % 60)).padStart(2, '0')}`;
}

/** 从视频地址提取文件名：去掉 query/hash 后取最后一段并解码；blob:/data: 与无扩展名的 id 视为无文件名 */
function fileNameFromUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const clean = url.split('#')[0].split('?')[0];
  if (/^(blob:|data:)/i.test(clean)) return '';
  const last = clean.slice(clean.lastIndexOf('/') + 1);
  if (!last || !last.includes('.')) return '';
  try { return decodeURIComponent(last); } catch { return last; }
}

/**
 * 统一视频播放/预览组件：节点产出（NodeShell/NodeOutput）、历史记录、分镜卡片、
 * 对话框等所有「视频展示」场景共用，代替散落的裸 <video controls>。
 *
 * props:
 * - videos             视频地址数组；多于一个时控制条尾部出现左右切换 + 序号
 * - compact            紧凑模式：控制条只保留 播放/暂停 + 进度条（时间/静音/全屏/切换隐藏），
 *                      用于窄容器（如动作表每行动作缩略图）
 * - videoRef           可选外部 ref，直通内部 <video> 元素（裁剪等需要读/写 currentTime 的调用方）
 * - onLoadedMetadata   可选回调，附加在内部 onLoadedMetadata 之后透传事件
 * - fileName           可选视频文件名，显式指定时优先展示；缺省从当前视频地址推导（推导不出则不显示）
 */
export default function VideoResult({ videos = [], compact = false, videoRef, onLoadedMetadata, fileName }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const fallbackRef = useRef(null);
  const ref = videoRef || fallbackRef;
  const current = videos[index] || videos[0];
  useCanvasVideo(ref, current);
  const displayName = fileName || fileNameFromUrl(current);
  useEffect(() => { setIndex((value) => Math.min(value, Math.max(0, videos.length - 1))); }, [videos.length]);
  useEffect(() => { setPlaying(false); setProgress(0); setDuration(0); }, [current]);
  if (!current) return null;
  const togglePlay = () => { const video = ref.current; if (!video) return; if (video.paused) video.play().catch(() => {}); else video.pause(); };
  return (
    <div className="relative overflow-hidden rounded-lg border border-border bg-black">
      <video ref={ref} src={current} className="block max-h-[420px] w-full object-contain" preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onLoadedMetadata={(e) => { setDuration(e.currentTarget.duration || 0); onLoadedMetadata?.(e); }} onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime / (e.currentTarget.duration || 1))} muted={muted} draggable={false} />
      {displayName && (
        <Tooltip delay={250}>
          <TooltipTrigger
            className="nodrag absolute left-2 top-2 rounded-full bg-background/85 px-3 py-0.5 text-left text-[10px] text-muted-foreground shadow backdrop-blur-sm"
            style={{ maxWidth: '70%' }}
          >
            <span className="block truncate">{displayName}</span>
          </TooltipTrigger>
          <TooltipContent side="bottom" align="start">
            <span style={{ overflowWrap: 'anywhere' }}>{displayName}</span>
          </TooltipContent>
        </Tooltip>
      )}
      <div className="absolute bottom-2 left-2 right-2 flex items-center gap-1.5 rounded-full bg-background/85 px-1.5 py-1 shadow backdrop-blur-sm">
        <button type="button" aria-label={playing ? '暂停' : '播放'} onClick={togglePlay} className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">{playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}</button>
        <input type="range" min="0" max="1" step="0.001" value={progress} onChange={(e) => { const value = Number(e.target.value); setProgress(value); if (ref.current && duration) ref.current.currentTime = value * duration; }} className="min-w-0 flex-1" aria-label="视频进度" />
        {!compact && (<>
          <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">{formatTime(progress * duration)} / {formatTime(duration)}</span>
          <button type="button" aria-label={muted ? '取消静音' : '静音'} onClick={() => setMuted((value) => !value)} className="flex h-6 w-6 items-center justify-center text-muted-foreground">{muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}</button>
          <button type="button" aria-label="全屏" onClick={() => ref.current?.requestFullscreen?.()} className="flex h-6 w-6 items-center justify-center text-muted-foreground"><Maximize className="h-3.5 w-3.5" /></button>
          {videos.length > 1 && <><button type="button" onClick={() => setIndex((value) => (value - 1 + videos.length) % videos.length)}><ChevronLeft className="h-3.5 w-3.5" /></button><span className="text-[10px] text-muted-foreground">{index + 1}/{videos.length}</span><button type="button" onClick={() => setIndex((value) => (value + 1) % videos.length)}><ChevronRight className="h-3.5 w-3.5" /></button></>}
        </>)}
      </div>
    </div>
  );
}

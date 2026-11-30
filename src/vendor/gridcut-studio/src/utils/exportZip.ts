import JSZip from 'jszip';
import type { FileEditState, ImageExportFormat, MediaAsset, SliceCell } from '../types/studio';
import { computeSliceRects } from './slicingMath';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas encoding failed'));
      },
      mimeType,
      quality
    );
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('blobToDataUrl failed'));
    reader.readAsDataURL(blob);
  });
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function sanitizeBaseName(name: string): string {
  const stripped = name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g, '_');
  return stripped || 'gridcut';
}

function formatMime(format: ImageExportFormat): string {
  return format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
}

function formatExt(format: ImageExportFormat): string {
  return format === 'jpeg' ? 'jpg' : format;
}

/** 把一个切片 cell 从源媒体画到离屏 canvas 并编码为 Blob（图片/视频当前帧通用） */
async function renderCellToBlob(
  source: HTMLImageElement | HTMLVideoElement,
  cell: SliceCell,
  format: ImageExportFormat
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  canvas.width = Math.max(1, Math.round(cell.width));
  canvas.height = Math.max(1, Math.round(cell.height));
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (format === 'jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(
    source,
    cell.x,
    cell.y,
    cell.width,
    cell.height,
    0,
    0,
    canvas.width,
    canvas.height
  );
  const quality = format === 'png' ? undefined : 0.92;
  return canvasToBlob(canvas, formatMime(format), quality);
}

export async function exportCanvasSourceZip(params: {
  source: HTMLImageElement | HTMLVideoElement;
  cells: SliceCell[];
  format: ImageExportFormat;
  baseName: string;
  onProgress?: (percent: number) => void;
}): Promise<number> {
  const { source, cells, format, baseName, onProgress } = params;
  if (cells.length === 0) return 0;

  const zip = new JSZip();
  const ext = formatExt(format);
  const cleanName = sanitizeBaseName(baseName);

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const blob = await renderCellToBlob(source, cell, format);
    const filename = `${cleanName}_r${pad2(cell.row)}_c${pad2(cell.col)}.${ext}`;
    zip.file(filename, blob);
    onProgress?.(Math.round(((i + 1) / cells.length) * 85));
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' }, (meta) => {
    onProgress?.(85 + Math.round(meta.percent * 0.15));
  });

  triggerDownload(zipBlob, `${cleanName}_slices_${cells.length}.zip`);
  onProgress?.(100);
  return cells.length;
}

function pickSupportedWebmMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return '';
}

export async function exportVideoSlicesZip(params: {
  videoUrl: string;
  cells: SliceCell[];
  baseName: string;
  onProgress?: (percent: number) => void;
}): Promise<number> {
  const { videoUrl, cells, baseName, onProgress } = params;
  if (cells.length === 0) return 0;

  const cleanName = sanitizeBaseName(baseName);
  const zip = new JSZip();
  await recordVideoCellSlices({
    videoUrl,
    cells,
    baseName: cleanName,
    addFile: (base, ext, blob) => zip.file(`${base}.${ext}`, blob),
    onProgress,
  });

  const zipBlob = await zip.generateAsync({ type: 'blob' }, (meta) => {
    onProgress?.(82 + Math.round(meta.percent * 0.18));
  });

  triggerDownload(zipBlob, `${cleanName}_video_slices_${cells.length}.zip`);
  onProgress?.(100);
  return cells.length;
}

/**
 * MediaRecorder 逐 cell 录制视频切片核心（exportVideoSlicesZip 与 exportAllTabsZip 共用）：
 * 创建源 video 元件整段播放，每 cell 一个 captureStream 画布同步裁切录制，产物经 addFile 落位。
 */
async function recordVideoCellSlices(params: {
  videoUrl: string;
  cells: SliceCell[];
  baseName: string;
  addFile: (base: string, ext: string, blob: Blob) => void;
  onProgress?: (percent: number) => void;
}): Promise<void> {
  const { videoUrl, cells, baseName, addFile, onProgress } = params;

  const mime = pickSupportedWebmMime();
  if (!mime) {
    throw new Error('Browser does not support WebM video recording');
  }

  const video = document.createElement('video');
  video.src = videoUrl;
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('Video load failed'));
  });

  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 3;

  const tilePipelines = cells.map((cell) => {
    const canvas = document.createElement('canvas');
    // Ensure even dimensions for cleaner video encoding
    const w = Math.max(2, Math.round(cell.width) & ~1);
    const h = Math.max(2, Math.round(cell.height) & ~1);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: 2_500_000,
    });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    const stopped = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
    });
    return { cell, canvas, ctx, recorder, stopped };
  });

  let rafId = 0;
  let running = true;

  const drawFrame = () => {
    if (!running) return;
    for (const p of tilePipelines) {
      if (p.ctx) {
        p.ctx.drawImage(
          video,
          p.cell.x,
          p.cell.y,
          p.cell.width,
          p.cell.height,
          0,
          0,
          p.canvas.width,
          p.canvas.height
        );
      }
    }
    const pct = Math.min(82, Math.round((video.currentTime / duration) * 82));
    onProgress?.(pct);
    if (!video.paused && !video.ended) {
      rafId = window.requestAnimationFrame(drawFrame);
    }
  };

  video.currentTime = 0;
  await new Promise<void>((resolve) => {
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked);
  });

  for (const p of tilePipelines) {
    p.recorder.start();
  }

  await new Promise<void>((resolve, reject) => {
    video.onended = () => resolve();
    video.onerror = () => reject(new Error('Video playback interrupted'));
    video
      .play()
      .then(() => {
        rafId = window.requestAnimationFrame(drawFrame);
      })
      .catch(reject);
  });

  running = false;
  window.cancelAnimationFrame(rafId);

  for (const p of tilePipelines) {
    if (p.recorder.state !== 'inactive') {
      p.recorder.stop();
    }
  }

  const blobs = await Promise.all(tilePipelines.map((p) => p.stopped));
  tilePipelines.forEach((p, idx) => {
    addFile(`${baseName}_r${pad2(p.cell.row)}_c${pad2(p.cell.col)}`, 'webm', blobs[idx]);
  });
}

/**
 * Generates a lightweight 2.4s blue-and-white geometric motion sample video in-browser
 * so users can immediately test video slicing without external files.
 */
export async function generateDemoVideoBlob(): Promise<Blob | null> {
  const mime = pickSupportedWebmMime();
  if (!mime) return null;

  const width = 960;
  const height = 540;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: 3_000_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
  });

  recorder.start();

  const totalFrames = 60;
  for (let f = 0; f < totalFrames; f++) {
    const t = f / totalFrames;
    // Crisp architectural blue-white motion study
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#0F172A');
    grad.addColorStop(0.55, '#1D4ED8');
    grad.addColorStop(1, '#EFF6FF');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle geometric grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= width; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Moving white & cobalt architectural blocks
    const offset = Math.sin(t * Math.PI * 2) * 140;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(140 + offset, 110, 220, 320);

    ctx.fillStyle = '#2563EB';
    ctx.fillRect(420 - offset * 0.6, 150, 260, 240);

    ctx.fillStyle = '#93C5FD';
    ctx.beginPath();
    ctx.arc(width / 2 + Math.cos(t * Math.PI * 2) * 200, height / 2 + Math.sin(t * Math.PI * 2) * 90, 56, 0, Math.PI * 2);
    ctx.fill();

    // Clean frame indicator
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 22px monospace';
    ctx.fillText(`00:${pad2(Math.floor((f / 30) % 60))}:${pad2(f % 30)}`, 164 + offset, 154);

    await new Promise((r) => window.setTimeout(r, 28));
  }

  recorder.stop();
  return done;
}

/** dataUrl → File（宿主桥注入输入用） */
export async function dataUrlToFile(dataUrl: string, fileName: string): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], fileName, { type: blob.type || 'application/octet-stream' });
}

/** 按某 tab 的编辑态计算切片 cell 列表（导出/计数/画布叠加层共用口径，含裁切内边距） */
export function computeTabCells(tab: MediaAsset, st: FileEditState): SliceCell[] {
  return computeSliceRects({
    mediaW: tab.width,
    mediaH: tab.height,
    cropEnabled: st.cropEnabled,
    cropRect: st.cropRect,
    rowSplits: st.rowSplits,
    colSplits: st.colSplits,
    guides: st.guides,
    includeGuides: true,
    cellInset: st.cellInset,
  });
}

/**
 * 视频裁切矩形钳制：libx264/yuv420p 要求宽高为偶数，ffmpeg crop 要求 x+w≤媒体宽、y+h≤媒体高。
 */
export function clampCellForVideoCrop(
  cell: SliceCell,
  mediaW: number,
  mediaH: number
): { x: number; y: number; width: number; height: number } {
  const w = Math.max(2, Math.floor(cell.width / 2) * 2);
  const h = Math.max(2, Math.floor(cell.height / 2) * 2);
  const x = Math.max(0, Math.min(Math.round(cell.x), Math.max(0, mediaW - w)));
  const y = Math.max(0, Math.min(Math.round(cell.y), Math.max(0, mediaH - h)));
  return { x, y, width: w, height: h };
}

/** tab 源文件 → dataUrl（本地 tab 导出视频切片时随请求携带给父页） */
export async function mediaAssetToDataUrl(tab: MediaAsset): Promise<string> {
  const res = await fetch(tab.url);
  if (!res.ok) throw new Error(`文件读取失败：${tab.name}`);
  return blobToDataUrl(await res.blob());
}

/**
 * 为某个 tab 离屏加载可绘制的源媒体元素。
 * 图片直接 new Image；视频加载 metadata 后 seek 到 0.1s（或时长内）取稳定首帧。
 */
export async function loadOffscreenSource(tab: MediaAsset): Promise<HTMLImageElement | HTMLVideoElement> {
  if (tab.kind === 'video') {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = tab.url;
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error(`视频加载失败：${tab.name}`));
    });
    const seekTarget = Number.isFinite(video.duration) && video.duration > 0
      ? Math.min(0.1, video.duration)
      : 0;
    if (seekTarget > 0) {
      await new Promise<void>((resolve) => {
        const onDone = () => {
          video.removeEventListener('seeked', onDone);
          resolve();
        };
        video.addEventListener('seeked', onDone);
        video.currentTime = seekTarget;
        window.setTimeout(onDone, 1500);
      });
    }
    return video;
  }
  const img = new Image();
  img.decoding = 'async';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(`图片加载失败：${tab.name}`));
    img.src = tab.url;
  });
  return img;
}

/**
 * 批量导出多个文件（tab）的全部切片为 dataUrl 列表（宿主桥导出用）。
 * 每个文件使用各自的编辑状态（网格/参考线/裁切/格式），视频取首帧 PNG。
 */
export async function exportSlicesToDataUrls(params: {
  tabs: MediaAsset[];
  states: Record<string, FileEditState>;
  defaultState: FileEditState;
  onProgress?: (percent: number, label: string) => void;
}): Promise<{ dataUrl: string; fileName: string }[]> {
  const { tabs, states, defaultState, onProgress } = params;
  const out: { dataUrl: string; fileName: string }[] = [];
  if (tabs.length === 0) return out;

  const totalSlices = tabs.reduce((sum, tab) => {
    const st = states[tab.id] ?? defaultState;
    return sum + computeTabCells(tab, st).length;
  }, 0);
  if (totalSlices === 0) return out;

  let done = 0;
  for (const tab of tabs) {
    const st = states[tab.id] ?? defaultState;
    const cells = computeTabCells(tab, st);
    if (cells.length === 0) continue;
    const source = await loadOffscreenSource(tab);
    const format: ImageExportFormat = tab.kind === 'video' ? 'png' : st.imageFormat;
    const cleanName = sanitizeBaseName(tab.name);
    const ext = formatExt(format);
    for (const cell of cells) {
      const blob = await renderCellToBlob(source, cell, format);
      out.push({
        dataUrl: await blobToDataUrl(blob),
        fileName: `${cleanName}_r${pad2(cell.row)}_c${pad2(cell.col)}.${ext}`,
      });
      done += 1;
      onProgress?.(Math.round((done / totalSlices) * 100), tab.name);
    }
  }
  return out;
}

/**
 * 全部文件（tab）打包成一个 ZIP 并触发浏览器下载（编辑器「下载 ZIP 压缩包」按钮，独立/嵌入模式通用）。
 *
 * 命名规则与导出到画布一致：`{文件名去扩展}_r{行}_c{列}.{ext}`（1 起始补零），
 * 跨文件同名条目自动加 `-2/-3` 后缀。图片 tab 按各自格式渲染切片；视频 tab 按
 * 各自 videoExportMode：'video' 走 MediaRecorder 整段录制切片（webm），'frame'
 * 取首帧 PNG（激活 tab 可传当前媒体元素，保留「暂停到指定帧再导出」能力）。
 */
export async function exportAllTabsZip(params: {
  tabs: MediaAsset[];
  states: Record<string, FileEditState>;
  defaultState: FileEditState;
  activeElementFor?: (tab: MediaAsset) => HTMLImageElement | HTMLVideoElement | null;
  onProgress?: (percent: number) => void;
}): Promise<number> {
  const { tabs, states, defaultState, activeElementFor, onProgress } = params;

  const jobs = tabs
    .map((tab) => {
      const st = states[tab.id] ?? defaultState;
      return { tab, st, cells: computeTabCells(tab, st) };
    })
    .filter((job) => job.cells.length > 0);
  if (jobs.length === 0) throw new Error('没有可导出的切片（请先调整网格/裁切）');

  const totalCells = jobs.reduce((sum, job) => sum + job.cells.length, 0);
  const zip = new JSZip();
  const used = new Set<string>();
  const addEntry = (base: string, ext: string, blob: Blob) => {
    let name = `${base}.${ext}`;
    if (used.has(name)) {
      let n = 2;
      while (used.has(`${base}-${n}.${ext}`)) n += 1;
      name = `${base}-${n}.${ext}`;
    }
    used.add(name);
    zip.file(name, blob);
  };

  let done = 0;
  for (const { tab, st, cells } of jobs) {
    const base = sanitizeBaseName(tab.name);
    if (tab.kind === 'video' && st.videoExportMode === 'video') {
      const before = done;
      await recordVideoCellSlices({
        videoUrl: tab.url,
        cells,
        baseName: base,
        addFile: addEntry,
        // 该视频内部进度（0-82 录制段）映射到全局已导出 cell 数
        onProgress: (pct) => onProgress?.(Math.round(((before + (pct / 100) * cells.length) / totalCells) * 90)),
      });
      done += cells.length;
      onProgress?.(Math.round((done / totalCells) * 90));
      continue;
    }
    const source = activeElementFor?.(tab) ?? (await loadOffscreenSource(tab));
    const format: ImageExportFormat = tab.kind === 'video' ? 'png' : st.imageFormat;
    const ext = formatExt(format);
    for (const cell of cells) {
      const blob = await renderCellToBlob(source, cell, format);
      addEntry(`${base}_r${pad2(cell.row)}_c${pad2(cell.col)}`, ext, blob);
      done += 1;
      onProgress?.(Math.round((done / totalCells) * 90));
    }
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' }, (meta) => {
    onProgress?.(90 + Math.round(meta.percent * 0.1));
  });
  triggerDownload(zipBlob, `网格拆分切片_${totalCells}.zip`);
  onProgress?.(100);
  return totalCells;
}

/**
 * 把「导出到画布」产物（图片 dataUrl + 视频 ffmpeg mp4 URL）打包成 zip 触发浏览器下载。
 * 嵌入模式「下载 ZIP 压缩包」专用：视频切片为 mp4，与导出到画布走完全相同的 ffmpeg
 * 画面裁切链路（URL 由父页回传，跨域 fetch 在画布页已验证可过）；独立模式仍走
 * exportAllTabsZip（本地 MediaRecorder 录制 webm）。
 */
export async function downloadExportResultZip(params: {
  images: { dataUrl: string; fileName: string }[];
  videos: { url: string; fileName: string }[];
  onProgress?: (percent: number) => void;
}): Promise<number> {
  const { images, videos, onProgress } = params;
  const total = images.length + videos.length;
  if (total === 0) throw new Error('没有可导出的切片（请先调整网格/裁切）');

  const zip = new JSZip();
  const used = new Set<string>();
  const addEntry = (fileName: string, blob: Blob) => {
    let name = fileName;
    if (used.has(name)) {
      const dot = name.lastIndexOf('.');
      const base = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot + 1) : '';
      let n = 2;
      while (used.has(ext ? `${base}-${n}.${ext}` : `${base}-${n}`)) n += 1;
      name = ext ? `${base}-${n}.${ext}` : `${base}-${n}`;
    }
    used.add(name);
    zip.file(name, blob);
  };

  // 抓取阶段 0-80%（图片 dataUrl 本地解析；视频 ffmpeg 产物跨域 fetch）
  let done = 0;
  const report = () => onProgress?.(Math.round((done / total) * 80));
  for (const img of images) {
    const blob = await (await fetch(img.dataUrl)).blob();
    addEntry(img.fileName, blob);
    done += 1;
    report();
  }
  for (const v of videos) {
    let blob: Blob;
    try {
      const res = await fetch(v.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      blob = await res.blob();
    } catch (err) {
      throw new Error(`视频切片下载失败 → ${v.fileName}（${err instanceof Error ? err.message : String(err)}）`);
    }
    if (blob.size === 0) throw new Error(`视频切片下载失败 → ${v.fileName}（空文件）`);
    addEntry(v.fileName, blob);
    done += 1;
    report();
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' }, (meta) => {
    onProgress?.(80 + Math.round(meta.percent * 0.2));
  });
  triggerDownload(zipBlob, `网格拆分切片_${total}.zip`);
  onProgress?.(100);
  return total;
}

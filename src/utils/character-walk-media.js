import { buildPixellabAnimUrl } from './pixellab-anim.js';
import { extractFrameEditorVideo } from './frame-editor-storage.js';
import {
  buildGridStitchStudioUrl, cropEditorVideo, readGridStitchVideos, uploadEditorMedia, uploadPixellabActions,
} from './editor-media';
import { computeSliceRects, createEvenSplits } from '../vendor/gridcut-studio/src/utils/slicingMath.ts';
import { applyPixelAdjustments, calculateSpriteLayout } from '../vendor/framepacker/src/utils/imageProcessing.ts';
import { DEFAULT_EDIT_PARAMS } from '../vendor/framepacker/src/types/FrameStudio.ts';

const EDITOR_TIMEOUT_MS = 120_000;
const SPRITE_FPS = 8;

// Keep a laid-out, same-origin iframe for canvas recording, without exposing its editor UI.
function runEditor(url, signal, messages, resultType) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(EDITOR_TIMEOUT_MS)]);
  deadline.throwIfAborted();
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.title = '画布自动媒体处理';
    iframe.tabIndex = -1;
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText = 'position:fixed;top:0;left:0;width:min(100vw,900px);height:min(100vh,720px);opacity:0;pointer-events:none;border:0';
    const origin = window.location.origin;
    const finish = (error, result) => {
      window.removeEventListener('message', onMessage);
      deadline.removeEventListener('abort', onAbort);
      iframe.remove();
      if (error) reject(error);
      else resolve(result);
    };
    const onAbort = () => finish(signal.aborted ? signal.reason : new Error('编辑器未在 120 秒内完成'));
    const onMessage = (event) => {
      if (event.source !== iframe.contentWindow || event.origin !== origin) return;
      const { type, payload } = event.data || {};
      if (type === resultType || (Object.hasOwn(messages, type) && payload?.error)) {
        finish(payload?.error ? new Error(payload.error) : null, payload);
      } else if (Object.hasOwn(messages, type)) {
        event.source.postMessage(messages[type], origin);
      }
    };
    deadline.addEventListener('abort', onAbort, { once: true });
    window.addEventListener('message', onMessage);
    iframe.onerror = () => finish(new Error('无法加载媒体编辑器'));
    iframe.src = url;
    document.body.append(iframe);
  });
}

async function renderActions(walk, signal) {
  const result = await runEditor(buildPixellabAnimUrl(walk.animState), signal, {
    'pixellab-anim:ready': {
      type: 'pixellab-anim:export-action-table', payload: { queue: walk.animQueue, loops: 4 },
    },
  }, 'pixellab-anim:export');
  if (result?.kind !== 'action-table' || result.files?.length !== walk.animQueue.items.length) {
    throw new Error('动作模板预览未返回完整的九向动作');
  }
  return uploadPixellabActions(result.files, { host: window.AgentSpaces, signal });
}

async function stitchActions(actions, grid, signal) {
  const videos = await readGridStitchVideos(actions.map(({ video }) => video), signal);
  const result = await runEditor(buildGridStitchStudioUrl(), signal, {
    'gridstitch:ready': { type: 'gridstitch:load-videos', payload: { videos, grid, exportOnLoad: true } },
  }, 'gridstitch:video-exported');
  const video = result?.video;
  if (!video?.fileName) throw new Error('动作表未返回参考视频');
  const url = await uploadEditorMedia(window.AgentSpaces, video.blob, video.fileName, 'video/mp4');
  return { url, slots: result.slots };
}

function readVideoMetadata(url, signal) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(30_000)]);
  deadline.throwIfAborted();
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const close = () => {
      deadline.removeEventListener('abort', abort);
      video.onloadedmetadata = video.onerror = null;
      video.removeAttribute('src');
      video.load();
    };
    const abort = () => { close(); reject(deadline.reason); };
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const { videoWidth: width, videoHeight: height, duration } = video;
      close();
      if (!width || !height || !Number.isFinite(duration) || duration <= 0) reject(new Error('无法读取生成视频的尺寸或时长'));
      else resolve({ width, height, duration });
    };
    video.onerror = () => { close(); reject(new Error('无法读取生成视频')); };
    deadline.addEventListener('abort', abort, { once: true });
    video.src = url;
  });
}

async function splitGrid(video, grid, inset, signal) {
  const { width, height, duration } = await readVideoMetadata(video, signal);
  const cells = computeSliceRects({
    mediaW: width, mediaH: height, cropEnabled: false, guides: [],
    rowSplits: createEvenSplits(grid.rows), colSplits: createEvenSplits(grid.columns), cellInset: inset,
  });
  if (cells.length !== grid.rows * grid.columns) throw new Error('视频尺寸不足以拆分九宫格');
  const videos = [];
  for (const cell of cells) {
    signal.throwIfAborted();
    videos.push(await cropEditorVideo(window.AgentSpaces, video, cell, signal));
  }
  return { videos, duration };
}

// Estimate the key from green pixels near the cropped cell borders, where the prompt leaves background.
export function estimateWalkGreen({ data, width, height }) {
  const channels = [[], [], []];
  for (let index = 1; index < 12; index += 1) {
    const x = Math.round((width - 1) * index / 12);
    const y = Math.round((height - 1) * index / 12);
    for (const pixel of [x, (height - 1) * width + x, y * width, y * width + width - 1]) {
      const offset = pixel * 4;
      const [red, green, blue] = data.subarray(offset, offset + 3);
      if (green >= 80 && green >= Math.max(red, blue) + 40) {
        channels[0].push(red);
        channels[1].push(green);
        channels[2].push(blue);
      }
    }
  }
  if (!channels[0].length) return '#00ff00';
  return '#' + channels.map((channel) => channel.sort((a, b) => a - b)[Math.floor(channel.length / 2)].toString(16).padStart(2, '0')).join('');
}

async function createSheet(frames, signal) {
  const sheet = document.createElement('canvas');
  const cell = document.createElement('canvas');
  const cellContext = cell.getContext('2d', { willReadFrequently: true });
  const sheetContext = sheet.getContext('2d');
  if (!cellContext || !sheetContext) throw new Error('无法创建精灵图画布');
  let layout;
  const edits = { ...DEFAULT_EDIT_PARAMS, chromaEnabled: true, chromaTolerance: 20 };
  for (let index = 0; index < frames.length; index += 1) {
    signal.throwIfAborted();
    const response = await fetch(frames[index], { signal });
    if (!response.ok) throw new Error(`读取第 ${index + 1} 帧失败（${response.status}）`);
    const bitmap = await createImageBitmap(await response.blob());
    try {
      if (!layout) {
        cell.width = bitmap.width;
        cell.height = bitmap.height;
        layout = calculateSpriteLayout(frames.length, cell.width, cell.height, 8, 2);
        sheet.width = layout.totalWidth;
        sheet.height = layout.totalHeight;
      }
      cellContext.clearRect(0, 0, cell.width, cell.height);
      cellContext.drawImage(bitmap, 0, 0);
      const pixels = cellContext.getImageData(0, 0, cell.width, cell.height);
      if (!index) edits.chromaColor = estimateWalkGreen(pixels);
      applyPixelAdjustments(pixels.data, cell.width, cell.height, edits);
      cellContext.putImageData(pixels, 0, 0);
      const { x, y } = layout.positions[index];
      sheetContext.drawImage(cell, x, y);
    } finally {
      bitmap.close();
    }
  }
  const blob = await new Promise((resolve, reject) => sheet.toBlob((value) => {
    if (value) resolve(value);
    else reject(new Error('无法编码精灵图 PNG'));
  }, 'image/png'));
  return { blob, layout };
}

async function exportSheets({ videos, duration }, grid, signal, progress) {
  const files = [];
  const host = window.AgentSpaces;
  const count = Math.max(1, Math.round(duration * SPRITE_FPS));
  for (const [index, video] of videos.entries()) {
    signal.throwIfAborted();
    const { frames } = await extractFrameEditorVideo(host, { source: { httpUrl: video }, start: 0, end: duration, count }, signal);
    const { blob, layout } = await createSheet(frames, signal);
    signal.throwIfAborted();
    const row = Math.floor(index / grid.columns) + 1;
    const col = index % grid.columns + 1;
    const name = `walk-r${row}c${col}-${layout.columns}x${layout.rows}.png`;
    const url = await uploadEditorMedia(host, blob, name, 'image/png');
    files.push({ name, url, size: blob.size });
    progress(files.length, videos.length);
  }
  return files;
}

export const characterWalkMedia = { renderActions, stitchActions, splitGrid, exportSheets };

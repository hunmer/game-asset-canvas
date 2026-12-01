import type { FrameItem, VideoSourceMeta } from '../types/FrameStudio';
import {
  createFrameFromImageBlob,
  extractFramesFromVideoUrl,
  revokeFrameUrls,
} from './mediaEngine';
import { buildTargetTimestamps } from './timecode';
import { getSourceHttpUrl, registerBlobOrigin, registerSourceHttpUrl } from './workspaceState';

type ExtractionOptions = Parameters<typeof extractFramesFromVideoUrl> extends [string, ...infer Rest]
  ? Rest
  : never;
export type VideoFrameExtractor = (
  source: VideoSourceMeta,
  ...options: ExtractionOptions
) => ReturnType<typeof extractFramesFromVideoUrl>;

interface HostFrames {
  frames: string[];
  sourceUrl: string;
}

interface HostExtractionRequest {
  source: { httpUrl: string } | { blob: Blob };
  name: string;
  start: number;
  end: number;
  count: number;
  fps?: number;
}

function requestHostFrames(
  payload: HostExtractionRequest,
  signal: AbortSignal
): Promise<HostFrames> {
  signal.throwIfAborted();
  const id = crypto.randomUUID();
  const origin = window.location.origin;
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      signal.removeEventListener('abort', onAbort);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== window.parent) return;
      const data = event.data;
      if (data?.type !== 'framestudio:video-frames' || data.id !== id) return;
      cleanup();
      if (data.error) reject(new Error(data.error));
      else resolve(data.payload);
    };
    const onAbort = () => {
      cleanup();
      window.parent.postMessage({ type: 'framestudio:cancel-extraction', id }, origin);
      reject(signal.reason);
    };
    window.addEventListener('message', onMessage);
    signal.addEventListener('abort', onAbort, { once: true });
    try {
      window.parent.postMessage({ type: 'framestudio:extract-video', id, payload }, origin);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

export async function extractVideoFrames(
  useHost: boolean,
  source: VideoSourceMeta,
  ...options: ExtractionOptions
): ReturnType<VideoFrameExtractor> {
  const [start, end, fps, signal, onProgress, frameCount] = options;
  const timestamps = buildTargetTimestamps(start, end, fps, frameCount);
  if (!useHost || timestamps.length === 0) return extractFramesFromVideoUrl(source.url, ...options);

  const startedAt = performance.now();
  const frames: FrameItem[] = [];
  try {
    onProgress({ stage: 'parsing', current: 0, total: timestamps.length });
    const httpUrl = getSourceHttpUrl(source);
    const sourceRef = httpUrl ? { httpUrl } : { blob: await (await fetch(source.url, { signal })).blob() };
    const result = await requestHostFrames({
      source: sourceRef,
      name: source.name,
      start,
      end,
      count: timestamps.length,
      fps: frameCount === undefined ? Math.max(1, Math.min(60, Math.round(fps))) : undefined,
    }, signal);
    if (result.frames.length !== timestamps.length) throw new Error('FFmpeg 返回的帧数不足');
    registerSourceHttpUrl(source, result.sourceUrl);
    for (const [index, url] of result.frames.entries()) {
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error(`无法读取 FFmpeg 帧（HTTP ${response.status}）`);
      const blob = await response.blob();
      const frame = await createFrameFromImageBlob(blob, index, timestamps[index]);
      registerBlobOrigin(blob, url);
      frames.push(frame);
      onProgress({ stage: 'extracting', current: frames.length, total: timestamps.length });
    }
    return {
      frames,
      stats: { path: 'ffmpeg', durationMs: Math.round(performance.now() - startedAt), frameCount: frames.length, skippedFrames: 0 },
    };
  } catch (error) {
    if (signal.aborted) {
      return {
        frames,
        stats: { path: 'ffmpeg', durationMs: Math.round(performance.now() - startedAt), frameCount: frames.length, skippedFrames: 0 },
      };
    }
    revokeFrameUrls(frames);
    console.warn('[FrameStudio] FFmpeg 抽帧失败，切换到浏览器抽帧', error);
    return extractFramesFromVideoUrl(source.url, ...options);
  }
}

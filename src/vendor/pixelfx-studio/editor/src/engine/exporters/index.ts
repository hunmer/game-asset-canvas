import { GIFEncoder, quantize, applyPalette } from "gifenc";
import { zipSync } from "fflate";
import { actTiming } from "@fx/core/index.js";
import { inCanvasHost, postExportToCanvasHost } from "../canvasBridge";
import type { FxEntry, RenderSequence } from "../types";

export function upscaleRgba(rgba: Uint8ClampedArray, w: number, h: number, k: number): Uint8ClampedArray {
  if (k <= 1) return rgba;
  const out = new Uint8ClampedArray(w * k * h * k * 4);
  const src = new Uint32Array(rgba.buffer, rgba.byteOffset, w * h);
  const dst = new Uint32Array(out.buffer);
  const kw = w * k;
  const kh = h * k;
  for (let y = 0; y < kh; y++) {
    const sy = Math.floor(y / k) * w;
    const dy = y * kw;
    for (let x = 0; x < kw; x++) {
      dst[dy + x] = src[sy + Math.floor(x / k)];
    }
  }
  return out;
}

export interface GifExportOptions {
  scale: number;
  fps: number;
  from: number;
  to: number;
  transparent: boolean;
  loops: number;
}

export function exportGif(seq: RenderSequence, opts: GifExportOptions): Blob {
  const scale = Math.max(1, Math.min(8, Math.round(opts.scale)));
  const from = Math.max(0, Math.min(seq.frames.length - 1, opts.from));
  const to = Math.max(from, Math.min(seq.frames.length - 1, opts.to));
  const slice = seq.frames.slice(from, to + 1);
  const w = seq.w * scale;
  const h = seq.h * scale;
  const delay = Math.max(20, Math.round(1000 / Math.max(1, opts.fps)));

  const gif = GIFEncoder();
  for (let i = 0; i < slice.length; i++) {
    const src = opts.transparent ? slice[i].clear : slice[i].rgba;
    const data = upscaleRgba(src, seq.w, seq.h, scale);
    const format = opts.transparent ? "rgba4444" : "rgb565";
    const palette = quantize(data, 256, { format, oneBitAlpha: opts.transparent });
    const index = applyPalette(data, palette, format);
    let transparentIndex = -1;
    if (opts.transparent) {
      transparentIndex = palette.findIndex((p) => p[3] === 0);
      if (transparentIndex === -1 && palette.length < 256) {
        transparentIndex = palette.length;
        palette.push([0, 0, 0, 0]);
      }
    }
    gif.writeFrame(index, w, h, {
      palette,
      delay,
      transparent: opts.transparent && transparentIndex >= 0,
      transparentIndex: transparentIndex >= 0 ? transparentIndex : 0,
      dispose: opts.transparent ? 2 : 1,
      repeat: i === 0 ? opts.loops : undefined,
    });
  }
  gif.finish();
  const bytes = gif.bytes();
  return new Blob([new Uint8Array(bytes)], { type: "image/gif" });
}

export interface SheetExportOptions {
  scale: number;
  cols: number;
  padding: number;
  from: number;
  to: number;
  transparent: boolean;
}

export async function exportSpriteSheet(
  fx: FxEntry,
  seq: RenderSequence,
  name: string,
  opts: SheetExportOptions
): Promise<{ png: Blob; json: string; width: number; height: number; cols: number; rows: number; count: number }> {
  const scale = Math.max(1, Math.min(8, Math.round(opts.scale)));
  const from = Math.max(0, Math.min(seq.frames.length - 1, opts.from));
  const to = Math.max(from, Math.min(seq.frames.length - 1, opts.to));
  const slice = seq.frames.slice(from, to + 1);
  const n = slice.length;
  const fw = seq.w * scale;
  const fh = seq.h * scale;
  const pad = Math.max(0, Math.round(opts.padding));
  const cols = opts.cols > 0 ? Math.min(n, opts.cols) : Math.min(n, Math.max(1, Math.ceil(Math.sqrt((n * fh) / fw))));
  const rows = Math.ceil(n / cols);
  const totalW = cols * fw + Math.max(0, cols - 1) * pad;
  const totalH = rows * fh + Math.max(0, rows - 1) * pad;

  const cv = document.createElement("canvas");
  cv.width = totalW;
  cv.height = totalH;
  const ctx = cv.getContext("2d")!;
  ctx.clearRect(0, 0, totalW, totalH);

  const safeName = sanitizeName(name);
  const framesMeta: Array<Record<string, unknown>> = [];

  for (let i = 0; i < n; i++) {
    const src = opts.transparent ? slice[i].clear : slice[i].rgba;
    const up = upscaleRgba(src, seq.w, seq.h, scale);
    const img = new ImageData(new Uint8ClampedArray(up), fw, fh);
    const x = (i % cols) * (fw + pad);
    const y = Math.floor(i / cols) * (fh + pad);
    ctx.putImageData(img, x, y);
    framesMeta.push({
      filename: `${safeName} ${i}`,
      frame: { x, y, w: fw, h: fh },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: fw, h: fh },
      sourceSize: { w: fw, h: fh },
      duration: Math.round(1000 / seq.fps),
    });
  }

  const jsonObj = {
    frames: framesMeta,
    meta: {
      app: "pixelfx-editor",
      version: "1",
      image: `${safeName}.png`,
      format: "RGBA8888",
      size: { w: totalW, h: totalH },
      scale: String(scale),
      frameTags: [{ name: safeName, from: 0, to: n - 1, direction: "forward" }],
      pixelfx: {
        id: fx.id,
        name,
        fps: seq.fps,
        loop: fx.meta.loop,
        frames: n,
        frameSize: [fw, fh],
        pivot: [seq.pivot[0] * scale, seq.pivot[1] * scale],
        columns: cols,
        ...(fx.mod.act ? { act: actTiming(fx.mod) } : {}),
      },
    },
  };

  const png = await new Promise<Blob>((resolve, reject) =>
    cv.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG 编码失败"))), "image/png")
  );
  return { png, json: JSON.stringify(jsonObj, null, 2), width: totalW, height: totalH, cols, rows, count: n };
}

export interface ZipExportOptions {
  scale: number;
  from: number;
  to: number;
  transparent: boolean;
}

export async function exportPngZip(seq: RenderSequence, name: string, opts: ZipExportOptions): Promise<Blob> {
  const scale = Math.max(1, Math.min(8, Math.round(opts.scale)));
  const from = Math.max(0, Math.min(seq.frames.length - 1, opts.from));
  const to = Math.max(from, Math.min(seq.frames.length - 1, opts.to));
  const slice = seq.frames.slice(from, to + 1);
  const fw = seq.w * scale;
  const fh = seq.h * scale;
  const cv = document.createElement("canvas");
  cv.width = fw;
  cv.height = fh;
  const ctx = cv.getContext("2d")!;

  const safeName = sanitizeName(name);
  const files: Record<string, Uint8Array> = {};
  for (let i = 0; i < slice.length; i++) {
    const src = opts.transparent ? slice[i].clear : slice[i].rgba;
    const up = upscaleRgba(src, seq.w, seq.h, scale);
    ctx.putImageData(new ImageData(new Uint8ClampedArray(up), fw, fh), 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) =>
      cv.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG 编码失败"))), "image/png")
    );
    const buf = new Uint8Array(await blob.arrayBuffer());
    files[`${safeName}_${String(i).padStart(3, "0")}.png`] = buf;
  }

  const zipped = zipSync(files, { level: 6 });
  return new Blob([new Uint8Array(zipped)], { type: "application/zip" });
}

export interface WebmExportOptions {
  scale: number;
  fps: number;
  from: number;
  to: number;
  loops: number;
}

export async function exportWebm(seq: RenderSequence, opts: WebmExportOptions): Promise<Blob> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("当前浏览器不支持 MediaRecorder WebM 导出");
  }
  const scale = Math.max(1, Math.min(8, Math.round(opts.scale)));
  const from = Math.max(0, Math.min(seq.frames.length - 1, opts.from));
  const to = Math.max(from, Math.min(seq.frames.length - 1, opts.to));
  const slice = seq.frames.slice(from, to + 1);
  const loops = Math.max(1, Math.min(10, Math.round(opts.loops)));
  const fw = seq.w * scale;
  const fh = seq.h * scale;

  const cv = document.createElement("canvas");
  cv.width = fw + (fw % 2);
  cv.height = fh + (fh % 2);
  const ctx = cv.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
    ? "video/webm;codecs=vp8"
    : "video/webm";

  const stream = cv.captureStream(opts.fps);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
  });

  recorder.start();
  const frameMs = 1000 / Math.max(1, opts.fps);
  for (let l = 0; l < loops; l++) {
    for (const f of slice) {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(f.canvas, 0, 0, fw, fh);
      await new Promise((r) => setTimeout(r, frameMs));
    }
  }
  recorder.stop();
  return done;
}

export function sanitizeName(name: string): string {
  const cleaned = name.trim().replace(/[\\/:*?"<>|\s]+/g, "-").replace(/^-+|-+$/g, "");
  return cleaned || "pixelfx-effect";
}

export function downloadBlob(blob: Blob, filename: string) {
  // 画布嵌入模式：导出文件转发给宿主页面（不本地下载）
  if (inCanvasHost()) {
    postExportToCanvasHost(blob, filename);
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

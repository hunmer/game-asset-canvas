import {
  createFrame,
  clearFrame,
  createFx,
  createAct,
  actBounds,
  composite,
  backdrop,
  drawActor,
  painterFor,
  stockActor,
  actorAlphaOf,
  hex,
  type FxFrame,
} from "@fx/core/index.js";
import type { FxEntry, GlobalParams, StageConfig, RenderedFrame, RenderSequence } from "./types";

function shiftedRgba(rgba: Uint8ClampedArray, w: number, h: number, sx: number, sy: number): Uint8ClampedArray {
  if (!sx && !sy) return rgba;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const X = Math.max(0, Math.min(w - 1, x - sx));
      const Y = Math.max(0, Math.min(h - 1, y - sy));
      const d = (y * w + x) * 4;
      const s = (Y * w + X) * 4;
      out[d] = rgba[s];
      out[d + 1] = rgba[s + 1];
      out[d + 2] = rgba[s + 2];
      out[d + 3] = rgba[s + 3];
    }
  }
  return out;
}

function edgeFade(f: FxFrame, E = 8) {
  const { w, h, light: L } = f;
  for (let y = 0; y < h; y++) {
    const ey = Math.min(y, h - 1 - y);
    for (let x = 0; x < w; x++) {
      const e = Math.min(ey, x, w - 1 - x);
      if (e >= E) {
        x = w - 1 - E;
        continue;
      }
      const i = y * w + x;
      const l = L[i];
      if (!(l & 0xffffff)) continue;
      const u = (e + 0.5) / E;
      const k = u * u * (3 - 2 * u);
      L[i] =
        (l & 0xff000000) |
        Math.round((l & 255) * k) |
        (Math.round(((l >>> 8) & 255) * k) << 8) |
        (Math.round(((l >>> 16) & 255) * k) << 16);
    }
  }
}

export function resolveBackdrop(stage: StageConfig, w: number, h: number, groundY: number): number | Uint32Array | null {
  if (stage.bg === "none") return null;
  if (stage.bg === "custom") return hex(stage.customBg || "#15131d");
  return backdrop(stage.bg, w, h, groundY);
}

export function buildEffectOptions(
  params: Record<string, unknown>,
  global: GlobalParams,
  x: number,
  y: number
): Record<string, unknown> {
  const colorAdjust =
    global.hue || global.sat || global.light || global.contrast
      ? { hue: global.hue, sat: global.sat, light: global.light, contrast: global.contrast }
      : undefined;
  return {
    ...params,
    x: x + Math.round(global.offsetX),
    y: y + Math.round(global.offsetY),
    flip: global.flip,
    angle: (global.angle * Math.PI) / 180,
    light: global.lightK,
    ...(colorAdjust ? { colorAdjust } : {}),
  };
}

function rgbaToCanvas(rgba: Uint8ClampedArray, w: number, h: number): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d")!;
  const img = new ImageData(new Uint8ClampedArray(rgba), w, h);
  ctx.putImageData(img, 0, 0);
  return cv;
}

export interface RenderPlan {
  w: number;
  h: number;
  ox: number;
  oy: number;
  fps: number;
  n: number;
  acted: boolean;
}

export function computeRenderPlan(fx: FxEntry, global: GlobalParams, stage: StageConfig): RenderPlan {
  const m = fx.meta;
  const acted = fx.hasAct && stage.acted && stage.actor;
  const fps = global.fps > 0 ? global.fps : m.fps;
  const pad = fx.isScreen ? 0 : Math.max(0, Math.round(stage.pad));

  if (acted) {
    const b = actBounds(fx.mod);
    const w = Math.max(16, b.x1 - b.x0 + pad * 2);
    const h = Math.max(16, b.y1 - b.y0 + pad * 2);
    const ox = pad - b.x0;
    const oy = pad - b.y0;
    const maxSec = m.loop ? m.duration : 10;
    const n = Math.max(1, Math.round(maxSec * fps));
    return { w, h, ox, oy, fps, n, acted: true };
  }

  const [mw, mh] = m.size;
  const [mox, moy] = m.origin;
  const w = mw + pad * 2;
  const h = mh + pad * 2;
  const ox = mox + pad;
  const oy = moy + pad;
  const n = Math.max(1, Math.round(m.duration * fps) + (m.loop ? 0 : 1));
  return { w, h, ox, oy, fps, n, acted: false };
}

/**
 * Render an effect's full frame sequence with chunked async fallback so heavy effects never stall the UI.
 * Calls `onProgress` when chunks complete and returns a cancel handle.
 */
export function renderSequenceAsync(
  fx: FxEntry,
  params: Record<string, unknown>,
  global: GlobalParams,
  stage: StageConfig,
  onUpdate: (seq: RenderSequence) => void
): () => void {
  let cancelled = false;
  const t0 = performance.now();
  const plan = computeRenderPlan(fx, global, stage);
  const { w, h, ox, oy, fps, acted } = plan;
  const m = fx.meta;
  const bg = resolveBackdrop(stage, w, h, oy);
  const opts = buildEffectOptions(params, global, ox, oy);
  const step = 1 / fps;

  const frames: RenderedFrame[] = [];

  if (acted) {
    const frame = createFrame(w, h);
    const act = createAct(fx.mod, opts);
    const maxFrames = Math.min(300, Math.round((m.loop ? m.duration : 10) * fps));
    const holdFrames = m.loop ? 0 : Math.round(fps * 0.25);
    let idx = 0;
    let holding = 0;
    let done = false;

    const renderStep = () => {
      if (cancelled) return;
      const chunkStart = performance.now();
      while (!done) {
        if (idx > 0) act.update(step);
        clearFrame(frame);
        act.draw(frame, { body: stage.actor, target: true });
        const [sx, sy] = act.shake;
        const rgbaRaw = composite(frame, new Uint8ClampedArray(w * h * 4), bg);
        const clearRaw = composite(frame, new Uint8ClampedArray(w * h * 4), null);
        const rgba = shiftedRgba(rgbaRaw, w, h, sx, sy);
        const clear = shiftedRgba(clearRaw, w, h, sx, sy);
        frames.push({
          index: idx,
          t: idx * step,
          rgba,
          clear,
          canvas: rgbaToCanvas(rgba, w, h),
        });
        idx++;
        if (m.loop) {
          if (idx >= maxFrames) done = true;
        } else if (act.done()) {
          holding++;
          if (holding > holdFrames) done = true;
        } else if (idx >= maxFrames) {
          done = true;
        }
        if (performance.now() - chunkStart > 35 && !done) {
          onUpdate({
            fxId: fx.id,
            w,
            h,
            fps,
            n: frames.length,
            pivot: [ox, oy],
            acted: true,
            frames: frames.slice(),
            complete: false,
            renderMs: performance.now() - t0,
          });
          requestAnimationFrame(renderStep);
          return;
        }
      }
      if (!cancelled) {
        onUpdate({
          fxId: fx.id,
          w,
          h,
          fps,
          n: frames.length,
          pivot: [ox, oy],
          acted: true,
          frames,
          complete: true,
          renderMs: performance.now() - t0,
        });
      }
    };
    renderStep();
    return () => {
      cancelled = true;
    };
  }

  // Regular effect (non-act)
  const shown = createFrame(w, h);
  const bare = createFrame(w, h);
  const inst = createFx(fx.mod, opts);
  const actor = m.actor && stage.actor ? (inst.options.actor ?? stockActor(m.actor === 2 ? 2 : 1)) : null;
  const doFade = !fx.isScreen && stage.pad === 0;
  let i = 0;

  const renderStep = () => {
    if (cancelled) return;
    const chunkStart = performance.now();
    while (i < plan.n) {
      if (i > 0) inst.update(step);
      clearFrame(shown);
      clearFrame(bare);
      inst.draw(bare);
      inst.draw(shown, "back");
      if (actor) {
        const tt = m.loop ? inst.t % m.duration : Math.min(inst.t, m.duration);
        drawActor(
          painterFor(shown).place(ox + Math.round(global.offsetX), oy + Math.round(global.offsetY), global.flip),
          actor,
          actorAlphaOf(fx.mod, tt, inst.options)
        );
      }
      inst.draw(shown, "front");
      if (doFade) {
        edgeFade(bare);
        edgeFade(shown);
      }
      const rgba = composite(shown, new Uint8ClampedArray(w * h * 4), bg);
      const clear = composite(bare, new Uint8ClampedArray(w * h * 4), null);
      frames.push({
        index: i,
        t: i * step,
        rgba,
        clear,
        canvas: rgbaToCanvas(rgba, w, h),
      });
      i++;
      if (performance.now() - chunkStart > 35 && i < plan.n) {
        onUpdate({
          fxId: fx.id,
          w,
          h,
          fps,
          n: plan.n,
          pivot: [ox, oy],
          acted: false,
          frames: frames.slice(),
          complete: false,
          renderMs: performance.now() - t0,
        });
        requestAnimationFrame(renderStep);
        return;
      }
    }
    if (!cancelled) {
      onUpdate({
        fxId: fx.id,
        w,
        h,
        fps,
        n: frames.length,
        pivot: [ox, oy],
        acted: false,
        frames,
        complete: true,
        renderMs: performance.now() - t0,
      });
    }
  };
  renderStep();
  return () => {
    cancelled = true;
  };
}

/**
 * Render a single static key frame (~40% of duration) into a target canvas for sidebar thumbnails.
 */
export function renderThumbnailToCanvas(
  fx: FxEntry,
  canvas: HTMLCanvasElement,
  params: Record<string, unknown> = {},
  global: Partial<GlobalParams> = {}
) {
  const aspect = fx.isScreen ? 16 / 9 : 6 / 5;
  const pad = fx.isScreen ? 1 : 1.25;
  const acted = fx.hasAct;
  const b = acted ? { ...actBounds(fx.mod) } : null;
  if (b) b.y1 = Math.min(b.y1, 22);
  const [fw, fh] = acted && b ? [b.x1 - b.x0, b.y1 - b.y0] : fx.meta.size;
  const [fox, foy] = acted && b ? [-b.x0, -b.y0] : fx.meta.origin;
  const p = acted ? Math.min(pad, 1.1) : pad;
  const W = Math.ceil(Math.max(fw * p, fh * p * aspect));
  const H = Math.ceil(W / aspect);
  const x = Math.floor((W - fw) / 2) + fox;
  const y = acted && b ? Math.max(foy + 2, H - b.y1 - 2) : Math.floor((H - fh) / 2) + foy;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const frame = createFrame(W, H);
  const img = ctx.createImageData(W, H);
  const bgBuf = backdrop(fx.meta.bg, W, H, y);

  const g: GlobalParams = { ...{ hue: 0, sat: 0, light: 0, contrast: 0, angle: 0, flip: false, offsetX: 0, offsetY: 0, lightK: 1, fps: 0 }, ...global };
  const opts = buildEffectOptions(params, g, x, y);

  const targetT = fx.meta.duration * 0.42;
  const step = 1 / fx.meta.fps;

  if (acted) {
    const inst = createAct(fx.mod, opts);
    // step to ~40% of effect
    let elapsed = 0;
    const total = Math.max(0.2, targetT - inst.t);
    while (elapsed < total && !inst.done()) {
      inst.update(step);
      elapsed += step;
    }
    clearFrame(frame);
    inst.draw(frame);
    composite(frame, img.data, bgBuf);
    ctx.putImageData(img, 0, 0);
  } else {
    const inst = createFx(fx.mod, opts);
    inst.update(targetT);
    clearFrame(frame);
    inst.draw(frame, "back");
    if (fx.meta.actor) {
      const tt = fx.meta.loop ? inst.t % fx.meta.duration : Math.min(inst.t, fx.meta.duration);
      drawActor(painterFor(frame).place(x, y, g.flip), inst.options.actor ?? stockActor(fx.meta.actor === 2 ? 2 : 1), actorAlphaOf(fx.mod, tt, inst.options));
    }
    inst.draw(frame, "front");
    composite(frame, img.data, bgBuf);
    ctx.putImageData(img, 0, 0);
  }
}

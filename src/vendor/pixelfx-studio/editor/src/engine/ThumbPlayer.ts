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
  type FxFrame,
  type FxInstance,
  type ActInstance,
} from "@fx/core/index.js";
import type { FxEntry, GlobalParams } from "./types";
import { buildEffectOptions } from "./FxRenderer";

/**
 * Single shared hover player for sidebar thumbnails: only ONE thumbnail animates at a time.
 */
class SharedThumbPlayer {
  private raf = 0;
  private last = 0;
  private acc = 0;
  private wait = 0;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private fx: FxEntry | null = null;
  private params: Record<string, unknown> = {};
  private global: Partial<GlobalParams> = {};
  private frame: FxFrame | null = null;
  private img: ImageData | null = null;
  private bgBuf: Uint32Array | null = null;
  private inst: FxInstance | ActInstance | null = null;
  private acted = false;
  private W = 0;
  private H = 0;
  private x = 0;
  private y = 0;
  private flip = false;

  start(
    fx: FxEntry,
    canvas: HTMLCanvasElement,
    params: Record<string, unknown> = {},
    global: Partial<GlobalParams> = {}
  ) {
    this.stop();
    this.fx = fx;
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    if (!this.ctx) return;
    this.params = params;
    this.global = global;
    this.acted = fx.hasAct;

    const aspect = fx.isScreen ? 16 / 9 : 6 / 5;
    const pad = fx.isScreen ? 1 : 1.25;
    const b = this.acted ? { ...actBounds(fx.mod) } : null;
    if (b) b.y1 = Math.min(b.y1, 22);
    const [fw, fh] = this.acted && b ? [b.x1 - b.x0, b.y1 - b.y0] : fx.meta.size;
    const [fox, foy] = this.acted && b ? [-b.x0, -b.y0] : fx.meta.origin;
    const p = this.acted ? Math.min(pad, 1.1) : pad;
    this.W = Math.ceil(Math.max(fw * p, fh * p * aspect));
    this.H = Math.ceil(this.W / aspect);
    this.x = Math.floor((this.W - fw) / 2) + fox;
    this.y = this.acted && b ? Math.max(foy + 2, this.H - b.y1 - 2) : Math.floor((this.H - fh) / 2) + foy;
    this.flip = !!global.flip;

    canvas.width = this.W;
    canvas.height = this.H;
    this.frame = createFrame(this.W, this.H);
    this.img = this.ctx!.createImageData(this.W, this.H);
    this.bgBuf = backdrop(fx.meta.bg, this.W, this.H, this.y);

    this.restart();
    this.render();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  private restart() {
    if (!this.fx) return;
    const g: GlobalParams = {
      hue: 0, sat: 0, light: 0, contrast: 0, angle: 0, flip: false, offsetX: 0, offsetY: 0, lightK: 1, fps: 0,
      ...this.global,
    };
    const opts = buildEffectOptions(this.params, g, this.x, this.y);
    this.inst = this.acted ? createAct(this.fx.mod, opts) : createFx(this.fx.mod, opts);
    this.acc = 0;
    this.wait = 0;
  }

  private loop = (now: number) => {
    if (!this.fx || !this.inst) return;
    const dt = Math.max(0, Math.min(0.1, (now - this.last) / 1000));
    this.last = now;
    const m = this.fx.meta;
    const step = 1 / m.fps;
    this.acc = Math.min(this.acc + dt, 0.25);
    let moved = false;
    while (this.acc >= step) {
      this.acc -= step;
      if (!m.loop && (this.acted ? this.inst.done() : this.inst.t >= m.duration)) {
        this.wait += step;
        if (this.wait > 0.35) this.restart();
      } else {
        this.inst.update(step);
      }
      moved = true;
    }
    if (moved) this.render();
    this.raf = requestAnimationFrame(this.loop);
  };

  private render() {
    if (!this.fx || !this.inst || !this.frame || !this.img || !this.ctx) return;
    const f = clearFrame(this.frame);
    if (this.acted) {
      const act = this.inst as ActInstance;
      act.draw(f);
      composite(f, this.img.data, this.bgBuf);
      const [sx, sy] = act.shake;
      if (sx || sy) this.ctx.clearRect(0, 0, this.W, this.H);
      this.ctx.putImageData(this.img, sx, sy);
    } else {
      const fxInst = this.inst as FxInstance;
      const m = this.fx.meta;
      fxInst.draw(f, "back");
      if (m.actor) {
        const tt = m.loop ? fxInst.t % m.duration : Math.min(fxInst.t, m.duration);
        drawActor(
          painterFor(f).place(this.x, this.y, this.flip),
          fxInst.options.actor ?? stockActor(m.actor === 2 ? 2 : 1),
          actorAlphaOf(this.fx.mod, tt, fxInst.options)
        );
      }
      fxInst.draw(f, "front");
      composite(f, this.img.data, this.bgBuf);
      this.ctx.putImageData(this.img, 0, 0);
    }
  }

  stop(canvas?: HTMLCanvasElement) {
    if (canvas && this.canvas !== canvas) return;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.fx = null;
    this.canvas = null;
    this.inst = null;
  }
}

export const thumbPlayer = new SharedThumbPlayer();

// 燃焰之刃 — a blade set alight at the hilt: the flame runs along the steel to the point, rings of fire wind
// round the blade and a rolling fire breaks off the tip and sheds sparks; then it all tears into scraps that
// blow away and only the gold blade is left, to fade. Faces right (point at +x); flip it for the other way.
// The tongue, puff, lick, smoke, ember and spark recipes are adapted from Sprite Fusion's open-source fire
// (https://www.spritefusion.com/pixel-art-vfx/fire), MIT License, Copyright (c) 2026 Hugo Duprez.

import { fit, ramp, clamp, lerp, seg, noise, rand, rng, TAU, WHITE, hex, mix, SMOKE_RAMP, createFrame, Painter, flare } from "../../core/index.js";

export const meta = {
  name: "燃焰之刃",
  desc: "剑柄处轰然点燃，火焰沿剑身向剑尖蔓延，焰环缠绕剑身，剑尖外翻滚出火云并洒下火星；随后火焰撕成碎片飞散熄灭，只剩一柄淡金色的剑渐渐隐去。",
  tags: ["fire", "melee", "sword", "blade", "weapon", "enchant"],
  size: [112, 64],
  origin: [18, 34],
  duration: 2.4,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#5a0f08", "#9c1f0c", "#d83a10", "#f2621a", "#ff8f26", "#ffbf38", "#ffe25c", "#fff4a8", "#ffffff"],
    reach: 26,
    rings: 1,
    embers: 1,
    seed: 7,
  },
  schema: {
    reach: { label: "焰尾长度", group: "火焰", min: 8, max: 40, step: 1, unit: "px" },
    rings: { label: "焰环", group: "火焰", min: 0, max: 1, step: 0.05 },
    embers: { label: "火星", group: "火焰", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", group: "随机", type: "integer", min: 0, max: 99, step: 1 },
  },
};

const D = meta.duration;
// Timeline: lit, the flame spreads, it roars at full length, tears, embers, the blade fades.
const T_IGN = 0.1, T_SPREAD = 0.85, T_BREAK = 1.34, T_FADE = 2.08;
// Geometry: the blade lies on y = 0, point to the right, the anchor at the guard.
const X_HILT = -9, X_TIP = 42;

const GOLD = ramp(["#c8861c", "#e8b040", "#ffe080", "#fff8d0", "#ffffff"]);
const GRIP = ramp(["#3a1a12", "#63301c", "#8a4426"]);
const GEM = hex("#ff6a2a"), STEEL = hex("#fff8d0"), STEEL2 = hex("#fff4c0"), STEEL3 = hex("#ffe8a0");
const SMOKE1 = hex("#5b5566");

// ---- Hugo's fire recipes, inlined so the effect stands on its own -----------------------------------------

/** Noise for a one-shot: N(tt, rate, seed, off) wobbles about `rate` times a second. */
const noiseFor = () => (tt, rate, seed = 0, off = 0) => noise(tt * rate + off, seed);
/** Hugo's flicker, 0.74 to 1: a slow breath and a fast crackle. */
const flicker = (N, s = 0) => 0.74 + 0.16 * N(7.3, 1 + s) + 0.1 * N(19, 2 + s);
/** A fire ramp hot-first (H[0] white .. H[8] smouldering) from a palette dark to bright. */
const hotFirst = (F) => [...F].reverse();
/** Tongue layers [width share, height share, step of the hot-first ramp]: red rim, orange, yellow, white heart. */
const LAYERS = [[1, 1, 6], [0.76, 0.86, 4], [0.54, 0.68, 2], [0.3, 0.42, 0]];
/** Layers for big tongues: more orange and a smaller white heart, so the light doesn't wash them out. */
const BIG_LAYERS = [[1, 1, 6], [0.8, 0.9, 5], [0.62, 0.78, 4], [0.44, 0.6, 3], [0.26, 0.4, 1], [0.12, 0.22, 0]];
const NL = noiseFor();

/** A flame tongue lying along (ux, uy) from its root (x, y): len long, w its half-width at the root, bend sweeps
 *  its tip sideways (to the left of the direction). N(rate, seed, off) is this frame's noise; n seeds the tongue. */
function flameBlade(p, x, y, ux, uy, len, w, bend, N, n, H, layers = LAYERS, jit = 0.5, wob = 1.1) {
  if (len < 1) return;
  const nx = -uy, ny = ux;
  for (const [lw, lh, ri] of layers) {
    const L = len * lh, c = H[ri];
    for (let r = 0; r <= L; r += 0.5) {
      const u = r / Math.max(1, L);
      const half = w * lw * Math.pow(1 - u, 0.85) * Math.min(1, (r + 1.5) / 3.5) + N(9, n, r * 0.45) * jit;
      if (half < 0.3) continue;
      const off = bend * u * u * lh + N(4, n + 7, r * 0.2) * u * wob, cx = x + ux * r + nx * off, cy = y + uy * r + ny * off;
      for (let q = -half; q <= half; q += 0.5) p.px(cx + nx * q, cy + ny * q, c);
    }
  }
}

/** A solid disc drawn straight in screen space. */
function solid(p, x, y, r, c) {
  if (r < 0.6) return p.px(x, y, c);
  const cx = p.toX(x, y), cy = p.toY(x, y), r2 = r * r;
  for (let sy = Math.floor(cy - r); sy <= Math.ceil(cy + r); sy++) {
    const dy = sy + 0.5 - cy, s2 = r2 - dy * dy;
    if (s2 < 0) continue;
    const s = Math.sqrt(s2);
    for (let sx = Math.ceil(cx - s - 0.5); sx <= Math.floor(cx + s - 0.5); sx++) p.put(sx, sy, c, 1);
  }
}

/** A translucent disc in screen space: smoke and haze. */
function soft(p, x, y, r, c, a) {
  if (a <= 0.004) return;
  if (r < 0.5) return p.blend(x, y, c, a);
  const cx = p.toX(x, y), cy = p.toY(x, y), r2 = r * r;
  for (let sy = Math.floor(cy - r); sy <= Math.ceil(cy + r); sy++) {
    const dy = sy + 0.5 - cy, s2 = r2 - dy * dy;
    if (s2 < 0) continue;
    const s = Math.sqrt(s2);
    for (let sx = Math.ceil(cx - s - 0.5); sx <= Math.floor(cx + s - 0.5); sx++) p.blendPx(sx, sy, c, a);
  }
}

/** A ball of flame with life left k (1 new, 0 gone) cooling down the hot-first ramp H as it ages, with its light. */
function firePuff(p, x, y, k, size, frac, H, glowK = 0.18, tx = 0, ty = -1) {
  const age = 1 - k, n = H.length, heat = Math.min(0.999, Math.pow(age, 0.62) + frac * 0.1);
  const idx = Math.min(n - 2, Math.floor(heat * (n - 1)));
  const r = size * (0.55 + 0.45 * Math.min(1, age * 7)) * (1 - age * 0.55), c = H[idx];
  if (idx >= n - 2) return soft(p, x, y, r, c, Math.min(1, k * 3) * 0.85);
  solid(p, x, y, r, H[Math.min(n - 1, idx + 2)]);
  if (r > 1.6 && ty > -0.99) solid(p, x + tx * r * 1.5, y + ty * r * 1.5, r * 0.3, H[Math.min(n - 1, idx + 1)]);
  solid(p, x - r * 0.16, y - r * 0.22, r * 0.78, c);
  if (r > 1.6) solid(p, x + tx * r * 0.9, y + ty * r * 0.9, r * 0.42, c);
  if (idx <= 3 && r > 1.8) solid(p, x - r * 0.28, y - r * 0.34, r * 0.36, H[Math.max(0, idx - 1)]);
  if (idx < 6) p.glow(x, y, r * 2.4 + 2, c, glowK * k);
}

/** A lick: a blob of flame torn off a tongue's tip, a red rim round a yellow heart, shrinking as it rises. */
function lick(p, x, y, k, s, H) {
  const r = s * (0.4 + 0.6 * k);
  solid(p, x, y, r + 0.6, k > 0.5 ? H[5] : H[6]);
  if (k > 0.35) solid(p, x, y - 0.3, r * 0.6, k > 0.7 ? H[2] : H[4]);
}

const rampAt = (r, t) => r[Math.min(r.length - 1, Math.max(0, Math.floor(t * r.length)))];

/** A puff of smoke with life left k: three soft discs swelling and thinning. col tints it. */
function smokePuff(p, x, y, k, size, col, aMul = 1) {
  const age = 1 - k;
  const r = size * (0.65 + Math.min(1, age * 2.5) * 0.45 + age * 0.4);
  const a = Math.min(1, age * 12) * Math.min(1, k * 2.4) * 0.58 * aMul;
  const c = mix(col, rampAt(SMOKE_RAMP, age), age);
  soft(p, x, y, r, c, a * 0.45);
  soft(p, x + r * 0.05, y + r * 0.06, r * 0.74, c, a * 0.62);
  if (age < 0.5) soft(p, x - r * 0.22, y - r * 0.3, r * 0.5, mix(c, WHITE, 0.12), a * 0.4 * (1 - age * 2));
}

/** An ember with life left k cooling through cols [hot, warm, cool, rim], flickering out near the end. */
function ember(p, x, y, k, size, cols, ph) {
  if (k < 0.25 && Math.sin(ph) < 0) return;
  const c = k > 0.6 ? cols[0] : k > 0.3 ? cols[1] : cols[2];
  if (size >= 2) {
    const rim = k > 0.45 ? cols[2] : cols[3];
    p.px(x - 1, y, rim), p.px(x + 1, y, rim), p.px(x, y - 1, rim), p.px(x, y + 1, rim);
    p.px(x, y, c);
    p.glow(x, y, 8, c, 0.4 * k);
    return;
  }
  p.px(x, y, c);
  if (size > 1.4) p.px(x, y + 1, cols[3]);
  p.glow(x, y, 3 + size, c, 0.35 * k);
}

/** A spark: a streak stretched along its velocity, a hot head and a cooler tail, and a point of light. */
function spark(p, x, y, vx, vy, k, cols) {
  const sp = Math.hypot(vx, vy) || 1, ux = vx / sp, uy = vy / sp, len = Math.min(9, 1 + sp * 0.022);
  const head = k > 0.6 ? cols[0] : k > 0.3 ? cols[1] : cols[2];
  p.line(x - ux * len, y - uy * len, x - ux * len * 0.4, y - uy * len * 0.4, k > 0.5 ? head : cols[cols.length - 1]);
  p.line(x - ux * len * 0.45, y - uy * len * 0.45, x, y, head);
  p.glow(x, y, 3, head, 0.45 * k);
}

function along(x, v, a, k, t) {
  if (k <= 0) return [x + v * t + 0.5 * a * t * t, v + a * t];
  const e = Math.exp(-k * t), vt = a / k;
  return [x + vt * t + ((v - vt) * (1 - e)) / k, vt + (v - vt) * e];
}

/** Where a body is t seconds after launch from (x, y) at (vx, vy) under acceleration (ax, ay) and drag (kx, ky). */
function drift(x, y, vx, vy, t, ax, ay, kx, ky) {
  const X = along(x, vx, ax, kx, t), Y = along(y, vy, ay, ky, t);
  return [X[0], Y[0], X[1], Y[1]];
}

// ---- The blade -----------------------------------------------------------------------------------------------

/** A scratch layer to build the sword in, then stamp it pixel by pixel (clipped to where the flame has reached). */
class Layer {
  constructor(w, h) {
    this.f = createFrame(w, h);
    this.q = new Painter(this.f);
  }
  begin(x0, y0) {
    const f = this.f;
    f.ox = Math.floor(x0), f.oy = Math.floor(y0), f.color.fill(0), f.light.fill(0);
    return this.q.reset().place(0, 0);
  }
  /** Stamp at alpha a, only the pixels with x0 <= x < x1. */
  draw(p, a, x0, x1) {
    const f = this.f, C = f.color;
    for (let k = 0; k < C.length; k++) {
      if (!C[k]) continue;
      const x = (k % f.w) + f.ox;
      if (x < x0 || x >= x1) continue;
      p.dot(x, Math.floor(k / f.w) + f.oy, C[k], a);
    }
  }
}
const BLADE = new Layer(64, 10);

/** The sword, point to +x, lying on y = 0 (its centre line at -0.5): a gold pommel, a leather grip, a winged guard
 *  with a gem, a pale blade four pixels thick that tapers over six. */
function buildSword() {
  const q = BLADE.begin(-16, -5);
  // pommel
  q.px(-13, -2, GOLD[2]), q.px(-13, -1, GOLD[3]), q.px(-13, 0, GOLD[3]), q.px(-13, 1, GOLD[1]);
  q.px(-12, -2, GOLD[2]), q.px(-12, -1, GOLD[4]), q.px(-12, 0, GOLD[4]), q.px(-12, 1, GOLD[1]);
  // grip, ringed
  for (let x = -11; x <= -7; x++) q.px(x, -1, GRIP[x & 1 ? 1 : 2]), q.px(x, 0, GRIP[x & 1 ? 0 : 1]);
  // guard: two wings swept back towards the pommel, a gem at the heart
  q.px(-7, -4, GOLD[3]), q.px(-7, 3, GOLD[1]);
  for (let y = -4; y <= 3; y++) q.px(-6, y, y === -1 || y === 0 ? GOLD[3] : Math.abs(y + 0.5) > 2.5 ? GOLD[1] : GOLD[2]);
  for (let y = -3; y <= 2; y++) q.px(-5, y, y === -1 || y === 0 ? GEM : Math.abs(y + 0.5) > 1.5 ? GOLD[1] : GOLD[2]);
  // blade: a white top edge, a pale face, a gold underside
  for (let x = -4; x <= 36; x++) q.px(x, -2, WHITE), q.px(x, -1, STEEL), q.px(x, 0, STEEL), q.px(x, 1, GOLD[2]);
  // the point
  q.px(37, -2, WHITE), q.px(37, -1, STEEL), q.px(37, 0, STEEL), q.px(37, 1, GOLD[1]);
  q.px(38, -1, STEEL), q.px(38, 0, STEEL), q.px(38, 1, GOLD[1]);
  q.px(39, -1, STEEL2), q.px(39, 0, STEEL2), q.px(39, 1, GOLD[1]);
  q.px(40, 0, STEEL3), q.px(40, 1, GOLD[0]);
  q.px(41, 0, GOLD[2]);
  q.px(42, 0, GOLD[1]);
}

// ---- The flame's schedule ------------------------------------------------------------------------------------

/** When the flame front reaches x: quickly off the hilt, slowing as it nears the end (ease.outQuad, inverted). */
function arriveAt(x, X_FAR) {
  const v = clamp((x - X_HILT) / (X_FAR - X_HILT));
  return T_IGN + (T_SPREAD - T_IGN) * (1 - Math.sqrt(1 - v));
}

/** Where the flame front is. */
function front(t, X_FAR) {
  const u = seg(t, T_IGN, T_SPREAD);
  return X_HILT + (X_FAR - X_HILT) * (1 - (1 - u) * (1 - u));
}

/** How hard the flame burns at x: 70 ms to full, then a slow decay to 0.58 while it roars; torn out when it breaks. */
function heat(x, t, X_FAR) {
  const a = t - arriveAt(x, X_FAR);
  if (a <= 0) return 0;
  return clamp(a / 0.07) * (0.58 + 0.42 * clamp(1 - (a - 0.07) / 0.85)) * (1 - seg(t, T_BREAK, T_BREAK + 0.18));
}

/** A ring of fire wound round the blade: the near half of a tall ellipse in front of the steel, the far half
 *  behind it, two pixels thick and leaning (skew: px the top sits left of the bottom). ph is where along the ring
 *  its brightest point sits, so the ring seems to turn. */
function ringArc(p, cx, rx, ry, C, k, front, ph, skew = 0) {
  const n = 14, a0 = front ? 0 : Math.PI;
  for (const rr of [ry, ry - 1]) {
    const pts = [];
    for (let j = 0; j <= n; j++) {
      const a = a0 + (j / n) * Math.PI, sa = Math.sin(a);
      pts.push([cx + Math.cos(a) * rx * (rr / ry) + sa * skew, sa * rr, Math.cos(a - ph)]);
    }
    for (let j = 0; j < n; j++) {
      const A = pts[j], B = pts[j + 1], lit = (A[2] + B[2]) * 0.5;
      p.line(A[0], A[1], B[0], B[1], lit > 0.5 ? C[0] : lit > -0.2 ? C[1] : C[2], k * (0.55 + 0.35 * Math.max(0, lit)));
    }
  }
}

function setup(t, o) {
  const F = fit(o.palette, 9), H = hotFirst(F), S = o.seed | 0;
  const X_FAR = X_TIP + (o.reach ?? meta.options.reach);
  const N = (rate, seed = 0, off = 0) => NL(t, rate, S + seed, off);
  // Flames on the steel stay a step cooler (no white heart) so the pale blade still reads through them.
  const COOL = [H[2], H[3], H[4], H[5], H[6], H[7], H[8], H[8], H[8]];
  return {
    H, S, X_FAR, N, COOL, xf: front(t, X_FAR),
    ringK: o.rings ?? 1, embK: o.embers ?? 1,
    EMB: [H[1], H[2], H[4], H[6]], SPK: [H[0], H[2], H[4], H[6]], SMOKE: mix(SMOKE1, H[6], 0.25),
  };
}

function rings(p, t, g, front) {
  const { H, X_FAR, ringK } = g;
  if (ringK <= 0) return;
  for (let i = 0; i < 6; i++) {
    const x = -2 + i * 8, ap = arriveAt(x, X_FAR) + 0.04;
    const k = clamp((t - ap) / 0.15) * (1 - seg(t, T_BREAK, T_BREAK + 0.2)) * ringK * (front ? 1 : 0.8);
    if (k <= 0.02) continue;
    const ph = t * 7 + i * 1.3;
    ringArc(p, x + (t - ap) * 5 + Math.sin(ph) * 1.5, 2.6 + 0.6 * Math.sin(ph * 0.7), 7.5 + Math.sin(ph), front ? [H[0], H[1], H[4]] : [H[3], H[4], H[6]], k, front, ph, 2.5);
  }
}

/** What flies off the flame: sparks where the front passes, embers off the fireball, scraps when it tears, smoke after. */
function flyers(p, t, g) {
  const { H, S, X_FAR, N, embK, EMB, SPK, SMOKE } = g;
  // sparks, two at every step of the front's run: they stream off and float up (the blade hangs in the air)
  const nSpk = Math.round(20 * embK);
  for (let i = 0; i < nSpk; i++) {
    const x0 = lerp(X_HILT + 2, X_FAR - 8, i / Math.max(1, nSpk - 1)), t0 = arriveAt(x0, X_FAR) + 0.02;
    for (let s = 0; s < 2; s++) {
      const r = rng(S, 500 + i * 2 + s), life = 0.4 + r.next() * 0.25, age = t - t0, k = 1 - age / life;
      if (k <= 0 || k >= 1) continue;
      const [x, y, vx, vy] = drift(x0, s ? 1.5 : -2.5, 6 + r.next() * 24, -25 - r.next() * 35, age, 0, -40, 1.8, 1.8);
      spark(p, x, y, vx, vy, k, SPK);
    }
  }
  // embers rising off the fireball while it roars
  const nEmb = Math.round(12 * embK);
  for (let i = 0; i < nEmb; i++) {
    const r = rng(S, 700 + i), born = T_IGN + 0.15 + r.next() * 1.1, life = 0.7 + r.next() * 0.4, age = t - born, k = 1 - age / life;
    if (k <= 0 || k >= 1) continue;
    const [x, y] = drift(front(born, X_FAR) - r.next() * 10, r.range(-2, 2), r.range(-8, 14), -18 - r.next() * 20, age, 0, -30, 1.6, 1.6);
    ember(p, x, y, k, r.next() < 0.3 ? 2 : 1, EMB, t * 20 + i);
  }
  // scraps of flame when it tears: little tongues stretched along their flight, streaming off towards the
  // point and up, with sparks among them
  const nScr = Math.round(28 * (0.5 + embK * 0.5));
  for (let i = 0; i < nScr; i++) {
    const r = rng(S, 1000 + i), born = T_BREAK + r.next() * 0.22, life = 0.35 + r.next() * 0.3, age = t - born, k = 1 - age / life;
    if (k <= 0 || k >= 1) continue;
    const [x, y, vx, vy] = drift(lerp(X_HILT + 4, X_FAR - 2, r.next()), r.range(-4, 4), 12 + r.next() * 34, -8 - r.next() * 40, age, 0, -30, 1.6, 1.6);
    if (r.next() < 0.6) {
      const sp = Math.hypot(vx, vy) || 1;
      flameBlade(p, x, y, vx / sp, vy / sp, (5 + 4 * k) * (0.7 + 0.3 * Math.sin(t * 30 + i)), 1.3, 1.5, N, i, H, LAYERS, 0.4, 0.8);
    } else spark(p, x, y, vx, vy, k, SPK);
  }
  // smoke off the steel once the flame is gone
  for (let i = 0; i < 4; i++) {
    const r = rng(S, 900 + i), x0 = -4 + i * 11 + r.range(-2, 2), life = 0.75, age = t - (T_BREAK + 0.12 + i * 0.07), k = 1 - age / life;
    if (k <= 0 || k >= 1) continue;
    const [x, y] = drift(x0, 0, r.range(-5, 5), -12, age, 0, -16, 1.6, 1.2);
    smokePuff(p, x, y, k, 2.4, SMOKE, 0.75);
  }
}

// ---- The effect ----------------------------------------------------------------------------------------------

export function draw(p, t, o) {
  const g = setup(t, o), { H, N, COOL, X_FAR, xf, embK } = g;
  const swordA = 1 - seg(t, T_FADE, D - 0.04);
  if (swordA <= 0) return;
  const cloudK = seg(t, T_IGN, T_IGN + 0.22) * (1 - seg(t, T_BREAK, T_BREAK + 0.28));

  flyers(p, t, g);

  // the sword: lit forward with the flame, dithered at the front
  buildSword();
  BLADE.draw(p, swordA, -99, xf - 1);
  BLADE.draw(p, swordA * 0.5, xf - 1, xf + 3);

  // flame on the steel and out along the tail: tongues above (tall, the heat goes up) and below (short), and
  // puffs rolling along it, from the hilt to just short of the fireball
  const nT = Math.ceil((X_FAR - 12 - X_HILT) / 4.5), nP = Math.ceil((X_FAR - 10 - X_HILT) / 4.8);
  for (let i = 0; i < nT; i++) {
    const x = -7 + i * 4.5, hx = heat(x, t, X_FAR);
    if (hx > 0.02)
      flameBlade(p, x, -2, 0.25, -0.97, (12 + 6 * rand(300 + i)) * hx * flicker(N, i), 2, 2.5 + N(2, 310 + i) * 1.5, N, 300 + i, COOL, LAYERS, 0.5, 1.4);
    const x2 = x + 2, hx2 = heat(x2, t, X_FAR);
    if (hx2 > 0.02)
      flameBlade(p, x2, 1, 0.3, 0.95, (6 + 3 * rand(400 + i)) * hx2 * flicker(N, i + 50), 1.6, 2 + N(2, 410 + i) * 1.5, N, 400 + i, COOL, LAYERS, 0.5, 1.2);
  }
  for (let j = 0; j < nP; j++) {
    const x = -6 + j * 4.8, ap = arriveAt(x, X_FAR), hx = heat(x, t, X_FAR);
    if (hx <= 0.02) continue;
    const ph = ((t - ap) / 0.3 + j * 0.37) % 1;
    firePuff(p, x + N(4, 50 + j) * 1.5, -1.5 + (j & 1 ? 1.5 : -1.5) + Math.abs(N(3, 60 + j)) * 1.5, 1 - ph, 3.5 + 1.6 * rand(70 + j), 0.3, COOL, 0.14 * hx, 0.4, j & 1 ? 0.8 : -0.8);
  }

  // the fireball at the front, sitting a little above the steel: puffs rolling back from the head make its body,
  // a few tongues lick out of it, a white heart and its light
  if (cloudK > 0) {
    const cx = xf, cy = -3;
    flameBlade(p, cx - 2, cy + 2, 0.25, -0.97, 18 * cloudK, 2.6, 3, N, 205, H, BIG_LAYERS);
    flameBlade(p, cx - 1, cy + 1, 0.55, -0.84, 15 * cloudK, 2.4, 3, N, 203, H, BIG_LAYERS);
    flameBlade(p, cx, cy, 0.95, 0.3, 12 * cloudK, 2.2, 3, N, 202, H, BIG_LAYERS);
    flameBlade(p, cx - 1, cy + 2, 0.6, 0.8, 8 * cloudK, 2, 2, N, 204, H, BIG_LAYERS);
    for (let j = 0; j < 14; j++) {
      const ph = ((t - T_IGN) / 0.22 + j * 0.37) % 1, col = j % 3, up = j & 1 ? 1 : -1;
      firePuff(p, cx - 1 - col * 3 + N(4, 210 + j) * 2.2, cy + up * (1 + col * 1.2 + Math.abs(N(3, 220 + j)) * 2) * cloudK, 1 - ph, (3.6 + 1.6 * rand(230 + j)) * cloudK, 0.5, H, 0.18 * cloudK, 0.5, up * 0.7);
    }
    solid(p, cx, cy, 1.8 * cloudK, H[0]);
    solid(p, cx + 1.5, cy - 1, 1.3 * cloudK, H[1]);
    p.glow(cx, cy, 16 + 8 * cloudK, H[5], 0.4 * cloudK);
  }

  rings(p, t, g, true);

  // lit: a white flash at the hilt and the first tongue
  const ig = 1 - seg(t, 0, T_IGN);
  if (ig > 0) {
    flare(p, X_HILT + 1, -1, 9, ig, [H[4], H[6], H[7], H[8]]);
    solid(p, X_HILT, -1, 4 * ig, H[0]);
    p.glow(X_HILT, -1, 20, H[6], 0.5 * ig);
    flameBlade(p, X_HILT - 1, -2, 0.2, -0.98, 12 * seg(t, 0, 0.03), 2, 2, N, 10, H, LAYERS);
  }
  // the bare blade's own light once the flame is off it
  const bl = seg(t, T_BREAK + 0.2, T_BREAK + 0.5) * swordA;
  if (bl > 0) for (let x = 2; x <= 36; x += 12) p.glow(x, 0, 7, STEEL2, 0.22 * bl);
}

export function drawBack(p, t, o) {
  if (t >= D) return;
  rings(p, t, setup(t, o), false);
}

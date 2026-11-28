// A rainbow beam fired out of a staff's ring. Original design (after a concept sheet by Benjamin Adam), but the
// banded body built across in columns with an ordered-dither edge follows Sprite Fusion's open-source energy beam
// (https://www.spritefusion.com/pixel-art-vfx/energy), MIT License, Copyright (c) 2026 Hugo Duprez.
import { fit, clamp, lerp, seg, smooth, bump, ease, noise, rand, TAU, WHITE, hex, flare, sparkle } from "../../core/index.js";

// charge runs to T_FIRE; the front reaches full reach by T_FULL; the jet thins to a beam by T_THIN; from T_OFF the
// root tears off the ring and the whole thing runs off the right edge by T_GONE
const D = 2.4, T_FIRE = 0.45, T_FULL = 0.95, T_THIN = 1.3, T_OFF = 2.0, T_GONE = 2.36;
const SX = -22, SY = 0, NX = -2, HEAD = 10, REACH = 92; // ring centre, nozzle (the magenta point), head length, max reach

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const bayer = (x, y) => BAYER[((Math.floor(y) & 3) << 2) | (Math.floor(x) & 3)];

// the bands, read from the centre line outward: white heart, then yellow/green, then pink/cyan, then magenta/blue
const UP = ["#ff3cb8", "#ff8ad8", "#ffe860"].map(hex), DOWN = ["#3888ff", "#48d0ff", "#58e890"].map(hex);
const VIOLET = hex("#a060ff"), RING = ["#2a2a2a", "#4c4c4c", "#767676"].map(hex), GOLD = ["#8a6a2a", "#c0a050", "#f0d880"].map(hex);

export const meta = {
  name: "Prism beam",
  desc: "A staff's ring charges with a star of light, then fires a rainbow jet in bands of magenta, yellow, white and cyan that thins to a crackling beam and flies off.",
  tags: ["arcane", "beam", "laser", "rainbow", "prism", "staff", "magic", "directional", "one-shot"],
  size: [128, 56],
  origin: [36, 28],
  duration: D,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#3a0028", "#6a0050", "#a00078", "#d818a8", "#ff40c0", "#ff80d8", "#ffc0e8"],
    reach: REACH, width: 7, sparkles: 1, seed: 5,
  },
  schema: {
    reach: { label: "射程", group: "光束", min: 30, max: REACH, step: 1, unit: "px" },
    width: { label: "喷射宽度", group: "光束", min: 4, max: 12, step: 0.5, unit: "px" },
    sparkles: { label: "碎片", group: "光束", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", group: "随机", type: "integer", min: 0, max: 99, step: 1 },
  },
};

// the ring: a thin dark hoop with eight beads, drawn on from the bottom while charging, lit through the shot,
// wiped off from the bottom again as the beam leaves
function ring(p, t, k, C) {
  const grow = ease.outCubic(seg(t, 0, 0.26)), die = seg(t, T_OFF, T_GONE - 0.04);
  if (grow <= 0 || die >= 1) return;
  const rx = 4, ry = 10, a0 = Math.PI / 2, steps = 60;
  const hk = (t >= T_FIRE && t < T_FIRE + 0.12) ? 1 - seg(t, T_FIRE + 0.04, T_FIRE + 0.12) : 0;
  for (let i = 0; i < steps; i++) {
    const u = i / steps;
    if (u > grow || u < die) continue;
    const a = a0 + u * TAU, ca = Math.cos(a), sa = Math.sin(a);
    const x = Math.round(SX + ca * rx), y = Math.round(SY + sa * ry);
    // the hoop itself stays dark metal; only its lit side warms with the charge, and it flashes white on the hero frame
    const c = hk > 0.5 ? WHITE : ca > 0 ? (k > 0.6 ? RING[2] : RING[1]) : RING[1];
    p.px(x, y, c);
    if (ca > 0.3 || ca < -0.3) p.px(x, y + (sa > 0 ? 1 : -1), ca > 0 ? c : RING[0]);
  }
  for (let i = 0; i < 8; i++) {
    const u = (i + 0.5) / 8;
    if (u > grow || u < die) continue;
    const a = a0 + u * TAU, x = Math.round(SX + Math.cos(a) * (rx + 1)), y = Math.round(SY + Math.sin(a) * (ry + 1));
    const tOn = 0.08 + u * 0.3, fl = bump(t, tOn, tOn + 0.07), on = t >= tOn;
    const c = hk > 0.5 || fl > 0.5 ? WHITE : on ? GOLD[2] : GOLD[1];
    p.px(x, y, c);
    p.glow(x, y, 3, GOLD[2], Math.max(fl, hk) * 0.5 + (on ? 0.2 : 0));
  }
  // the gem at the heart, dark until the charge reaches it
  const g = clamp(k * 1.3), gc = hk > 0.5 ? WHITE : g > 0.6 ? C[5] : g > 0.12 ? C[3] : RING[1];
  p.px(SX, SY, gc);
  p.px(SX + 1, SY, gc);
  p.px(SX, SY - 1, gc);
  p.px(SX + 1, SY - 1, gc);
  if (g > 0.12) p.glow(SX + 0.5, SY - 0.5, 4 + 5 * g, C[5], 0.3 * g * (1 - die));
}

// the star of light that grows at the heart through the charge and goes out with the shot
function star(p, t, C) {
  const k = ease.outCubic(seg(t, 0.04, T_FIRE)), off = 1 - seg(t, T_FIRE, T_FIRE + 0.12);
  if (k <= 0 || off <= 0) return;
  const arm = (1.5 + 5 * k) * off, r = (0.8 + 2.6 * k) * off;
  sparkle(p, SX + 0.5, SY - 0.5, arm, C[4], WHITE, 0.5 * off);
  p.circle(SX + 0.5, SY - 0.5, r, WHITE);
  p.glow(SX + 0.5, SY - 0.5, 7 + 9 * k, C[5], 0.4 * off);
}

// violet wisps drawn off the ring's shoulder while it charges
function wisps(p, t) {
  const k = seg(t, 0.05, 0.3) * (1 - seg(t, T_FIRE - 0.06, T_FIRE + 0.08));
  if (k <= 0) return;
  for (let i = 0; i < 3; i++) {
    const pts = [], x0 = SX + 3, y0 = -4 - i * 2, dx = 9 + i * 4, dy = -11 - i * 4;
    for (let s = 0; s <= 8; s++) {
      const u = s / 8, w = Math.sin(u * 6 + t * 9 + i * 2) * 1.6 * u;
      pts.push([x0 + dx * u + w, y0 + dy * u - w * 0.5]);
    }
    p.polyline(pts, VIOLET, 0.75 * k * (1 - i * 0.22));
  }
}

// the body: built across in columns from the nozzle to the front. The first HEAD px are the magenta point; behind
// it the column opens into bands. It thins from a fat jet to a beam, and its root tears off and runs away at the end.
function jet(p, t, o, C) {
  const L = o.reach;
  const front = NX + L * ease.outCubic(seg(t, T_FIRE, T_FULL));
  const root = NX + (L + 1) * ease.inQuad(seg(t, T_OFF, T_GONE));
  if (front <= root) return null;
  const taper = smooth(T_FULL, T_THIN, t), hBase = lerp(o.width, 2.5, taper);
  const x0 = Math.max(root, NX), x1 = Math.min(front, NX + L);
  for (let x = Math.floor(x0); x <= x1; x++) {
    const u = clamp((Math.max(x, x0) - NX) / L);
    let h = hBase * lerp(1.18, 1, u); // widest just behind the head, easing off toward the far end
    h *= 1 + 0.1 * noise(x * 0.22 - t * 9, 3);
    if (taper > 0.5) h += noise(x * 0.55 - t * 14, 5) * 2.6 * (taper - 0.5);
    const inHead = x < NX + HEAD;
    if (inHead) h = hBase * 1.1 * clamp((x - NX) / HEAD + 0.12);
    h *= smooth(0, 5, front - x);
    h *= smooth(0, 4, x - x0 + 0.5);
    if (h < 0.5) continue;
    const hi = Math.ceil(h);
    for (let y = -hi; y <= hi; y++) {
      const q = Math.abs(y + 0.5) / h;
      if (q > 1) continue;
      if (q > 0.84 && bayer(x, y) > (1 - q) / 0.16) continue;
      let c;
      if (inHead) c = q < 0.16 ? WHITE : q < 0.5 ? C[5] : C[4];
      else {
        const band = y < 0 ? UP : DOWN;
        c = q < 0.28 ? WHITE : q < 0.52 ? band[2] : q < 0.76 ? band[1] : band[0];
        if (q >= 0.52 && q < 0.76 && noise(x * 1.3 + y * 0.7, t * 20 + 7) > 0.7) c = WHITE;
      }
      p.px(x, y, c);
    }
    if ((x & 7) === 0 && x <= NX + L - 8) {
      p.glow(x, -h, 5, UP[0], 0.16);
      p.glow(x, h, 5, DOWN[1], 0.16);
      p.glow(x, 0, 6, WHITE, 0.12);
      p.light(x, 0, C[5], 0.12);
    }
  }
  return { front, root, hBase };
}

// chips of colour shed off the flanks while the jet is fat: little triangles flying out and fading
function shards(p, t, o, C, S, j) {
  if (o.sparkles <= 0 || !j || t < T_FIRE || t > T_GONE) return;
  const n = Math.round(14 * o.sparkles), taper = smooth(T_FULL, T_THIN, t);
  for (let i = 0; i < n; i++) {
    const per = 0.36 + 0.2 * rand(i, 40 + S), off = rand(i, 41 + S), cyc = (t - T_FIRE) / per + off;
    const ph = cyc - Math.floor(cyc), tb = T_FIRE + (Math.floor(cyc) - off) * per;
    if (tb > T_OFF - 0.1 || ph < 0 || ph >= 1) continue;
    const age = ph * per;
    const bx = NX + HEAD + 2 + rand(i, 42 + S) * Math.max(4, j.front - NX - HEAD - 4);
    if (bx > j.front - 2 || bx < j.root) continue;
    const side = i % 2 ? 1 : -1, by = side * j.hBase * lerp(1.18, 1, (bx - NX) / o.reach);
    const vy = side * (10 + 26 * rand(i, 43 + S)), vx = 14 + 30 * rand(i, 44 + S);
    const x = Math.round(bx + vx * age), y = Math.round(by + vy * age * (1 - age * 1.2));
    if (x > NX + o.reach - 1 || y <= -27 || y >= 27) continue;
    const k = (1 - ph) * (1 - 0.75 * taper);
    if (k <= 0.05) continue;
    const c = side < 0 ? (i % 3 ? UP[0] : UP[2]) : (i % 3 ? DOWN[1] : DOWN[2]);
    p.px(x, y, c);
    p.px(x + 1, y, c);
    p.px(x, y - side, c);
    p.glow(x, y, 3, c, 0.35 * k);
  }
}

export function draw(p, t, o) {
  const C = fit(o.palette, 7), S = o.seed;
  const k = clamp(seg(t, 0, T_FIRE)); // charge
  ring(p, t, k, C);
  wisps(p, t);
  const j = jet(p, t, o, C);
  shards(p, t, o, C, S, j);
  star(p, t, C);
  // the hero frame: the ring flashes white and rays burst from the nozzle
  if (t >= T_FIRE && t < T_FIRE + 0.12) {
    const hk = 1 - seg(t, T_FIRE + 0.04, T_FIRE + 0.12);
    p.glow(SX, SY, 18, C[6], 0.6 * hk);
    p.glow(NX + 4, 0, 10, WHITE, 0.5 * hk);
    flare(p, NX + 4, 0, 10, 0.8 * hk, [C[3], C[4], C[5], C[6], WHITE]);
  }
}

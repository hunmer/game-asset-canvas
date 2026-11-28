// 爆气 (aura burst) — the hero crouches as light gathers at the feet, then a pillar of magenta force erupts round
// them: a halo burns on the floor, black spikes tear out of it, bubbles rise through the climbing column and rings
// ripple outward; then the column collapses and only the fading halo is left. Floor-band and flare conventions
// adapted from Sprite Fusion's open-source holy pillar (https://www.spritefusion.com/pixel-art-vfx/holy-pillar),
// MIT License, Copyright (c) 2026 Hugo Duprez.
import { fit, clamp, lerp, seg, smooth, ease, noise, noise2, rand, TAU, WHITE, hex, mix, band, flare, READY } from "../../core/index.js";

export const meta = {
  name: "Aura burst",
  desc: "Power-up: the hero crouches as light gathers at the feet, then a pillar of magenta force erupts round them with a burning halo, black spikes, bubbles and ripples, then collapses.",
  tags: ["arcane", "aura", "power-up", "ki", "charge", "pillar", "magenta", "actor", "one-shot"],
  size: [144, 240],
  origin: [72, 226],
  duration: 3,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#14030f", "#36072a", "#64093f", "#9c1060", "#d41470", "#f62f94", "#ff74c0", "#ffb8de", "#ffffff"],
    height: 214, width: 26, bubbles: 1, ripples: 1, seed: 11,
  },
  schema: {
    height: { label: "光柱高度", group: "光柱", min: 120, max: 214, step: 2, unit: "px" },
    width: { label: "光柱宽度", group: "光柱", min: 16, max: 36, step: 1, unit: "px" },
    bubbles: { label: "气泡", group: "光柱", min: 0, max: 2, step: 0.1 },
    ripples: { label: "涟漪", group: "地面", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", group: "随机", type: "integer", min: 0, max: 99, step: 1 },
  },
};

// the wind-up runs to BURST; the front climbs for RISE; the column stands until STEND, collapses for COLL; all gone by the end
const BURST = 0.38, RISE = 0.3, STEND = 2.1, COLL = 0.4;
const FAR = (g) => Math.sin(g) < 0, NEAR = (g) => Math.sin(g) >= 0;
const SMOKE = hex("#5b5566");

// the body: crouch and gather, snap upright with the arms thrown wide, settle, relax
const CROUCH = { ...READY, crouch: 9, lean: 4, fx: 7, fy: -13, bx: 5, by: -13, ffx: 5, fbx: -5 };
const POWER = { turn: 1.1, y: -1, crouch: 0, lean: -3, fx: -14, fy: -31, bx: 15, by: -31, ffx: -3, ffy: -6, fbx: 3, fby: -6 };
export const act = {
  poses: [
    [-0.5, READY], [-0.25, CROUCH], [0.27, { ...CROUCH, crouch: 11, lean: 6 }],
    [BURST, POWER, "snap"],
    [BURST + 0.3, { ...POWER, y: 0, fy: -28, by: -28, ffy: -5, fby: -5 }],
    [STEND, { ...POWER, y: 0, fy: -28, by: -28, crouch: 1 }],
    [STEND + 0.5, READY],
  ],
  hits: [{ t: BURST, stop: 0.12, shake: 0.22, amp: 2 }],
  dust: [{ t: BURST, x: 13, n: 6, dir: 1 }, { t: BURST, x: -13, n: 6, dir: -1 }],
};

function setup(o, t) {
  const C = fit(o.palette, 9), H = clamp(o.height, 60, 214), W = clamp(o.width, 10, 36), S = o.seed | 0;
  const rise = ease.outCubic(seg(t, BURST, BURST + RISE)), coll = ease.inQuad(seg(t, STEND, STEND + COLL));
  return {
    C, H, W, S, t, coll, NB: Math.round(7 * clamp(o.bubbles, 0, 2)), NR: clamp(o.ripples, 0, 2),
    top: H * rise * (1 - coll), surge: rise * (1 - coll),
    chargeK: ease.inQuad(seg(t, 0.02, BURST)) * (1 - seg(t, BURST - 0.03, BURST + 0.05)),
    haloK: ease.outBack(seg(t, BURST, BURST + 0.16), 1.4) * (1 - smooth(STEND + COLL - 0.1, 2.95, t)),
    spikeK: ease.outBack(seg(t, BURST, BURST + 0.14), 1.8) * (1 - seg(t, STEND + 0.05, STEND + COLL)),
  };
}

// the column: scanned a row at a time from the floor up. A hot foot (white-pink) cools to violet going up; the
// core fades into a dark rind whose outline is torn by slow noise, the rind itself split into plates with gaps,
// and the crown closes in shreds. Everything lands on hard colour steps; the motion is all slow noise, no speckle.
function pillar(p, { H, W, top, t, S, C }) {
  const wob = 1 + 0.06 * noise(t * 4, 3 + S) + 0.04 * noise(t * 9, 5 + S);
  const atTop = top >= H - 0.5, yTop = Math.floor(top);
  for (let y = -1; y >= -yTop; y--) {
    const dy = -y - 0.5, v = dy / H;
    let hw = W * (1.02 - 0.1 * v) * wob
      * (1 + 0.2 * noise(dy * 0.06 - t * 2.2, 7) + 0.1 * noise(dy * 0.17 + t * 3.5, 11) + 0.08 * noise(dy * 0.025, 13));
    if (v > 0.92) hw *= 1 - ((v - 0.92) / 0.08) * (0.3 + 0.4 * noise(dy * 0.3 + t, 29));
    const hwIn = hw * 0.74;
    const hgt = v < 0.3 ? 1 - 0.3 * (v / 0.3) : 0.7 * (1 - (v - 0.3) / 0.45) + 0.05;
    const front = atTop ? 1 : smooth(top - 9, top, dy);
    const x1 = Math.ceil(hw);
    for (let x = -x1; x <= x1; x++) {
      const ax = Math.abs(x + 0.5);
      if (ax > hw) continue;
      const u = ax / hwIn;
      const edge = smooth(0.6, 1, u), rind = smooth(0.9, 1.1, u);
      let idx;
      if (rind > 0.4) {
        // plates of the rind: slow noise picks violet ones, dark ones, and gaps
        const plate = noise2(x * 0.14, dy * 0.09 - t * 1.2, 19 + S);
        if (plate < -0.66) continue;
        idx = plate > 0.12 ? 2 : plate > -0.4 ? 1 : 0;
      } else {
        // the churn: faint at the hot foot, broad slow rolls of magenta higher up
        const boil = noise2(x * 0.12, dy * 0.08 - t * 1.8, 17 + S) * (0.1 + 0.2 * v);
        idx = Math.round(clamp(hgt * Math.pow(1 - edge, 1.2) + boil) * 8);
      }
      const c = C[idx];
      if (front < 1) p.dot(x, y, c, front); else p.px(x, y, c);
      if (idx >= 5) p.light(x, y, C[7], 0.12 * (idx - 4) / 4 * front);
    }
  }
}

// bubbles of force rising up the column, swelling as they go: dark silhouettes against the hot foot, lit higher
// up, each with a crescent of light on its upper left. They rush up as the column collapses.
function bubbles(p, { H, W, top, t, S, C, NB, coll }) {
  if (top < 20) return;
  for (let i = 0; i < NB; i++) {
    const per = 1.1 + 0.6 * rand(i, 40 + S), off = rand(i, 41 + S) * per;
    const ph = (((t - BURST) / per) * (1 + coll * 3) + off) % 1;
    const dy = 10 + ph * (H - 24);
    if (dy > top - 4) continue;
    const y = -dy, r = (2.5 + 3 * rand(i, 42 + S)) * (0.6 + 0.7 * ph);
    const x = (rand(i, 43 + S) - 0.5) * 2 * Math.max(0, W * 0.55 - r) + Math.sin(t * 2.2 + i * 1.7) * 2;
    const v = dy / H, body = v < 0.3 ? C[1] : v < 0.5 ? C[2] : C[3], rim = v < 0.3 ? C[0] : C[2], hi = C[5];
    p.circle(x, y, r, body);
    p.ring(x, y, r, 1, rim);
    p.arc(x, y, r - 0.6, 0.9, Math.PI * 1.05, Math.PI * 1.55, hi);
    if (r > 3.5) p.dot(x - r * 0.35, y - r * 0.5, WHITE);
  }
}

// black spikes tearing out of the halo, a magenta edge on each, flung wide on the burst and drawn back in at the end
function spikes(p, k, S, C) {
  if (k <= 0) return;
  for (let i = 0; i < 12; i++) {
    const g = Math.PI + ((i + 0.5) * Math.PI) / 12;
    const r0 = 30 + rand(i, 60 + S) * 3, len = (12 + 10 * rand(i, 61 + S)) * k;
    const bx = Math.cos(g) * r0, by = Math.sin(g) * r0 * 0.27 - 1;
    // spikes lean out of the halo but curl upward, like claws
    let dx = Math.cos(g) * 0.6, dy = Math.sin(g) * 0.27 * 0.6 - 0.8;
    const dl = Math.hypot(dx, dy); dx /= dl; dy /= dl;
    const tx = bx + dx * len, ty = by + dy * len;
    const nx = -Math.sin(g) * 2.5, ny = Math.cos(g) * 0.27 * 2.5;
    p.tri(bx - nx, by - ny, bx + nx, by + ny, tx, ty, C[0]);
    p.line(bx + nx * 0.5, by + ny * 0.5, lerp(bx, tx, 0.7), lerp(by, ty, 0.7), C[2], 0.9);
  }
}

// the halo burning on the floor: a small charge glow while gathering, then the full disc; far half behind the feet
function halo(p, back, k, t, C, chargeK) {
  const kk = Math.max(k, chargeK * 0.75);
  if (kk <= 0) return;
  const rx = (30 * k + 10 * chargeK) * (1 + 0.05 * Math.sin(t * 11)), ry = rx * 0.27;
  p.ellipse(0, 0, rx, ry, (d) => (d < 0.3 ? C[7] : d < 0.62 ? C[5] : d < 0.9 ? C[3] : C[2]), (d, ang) => ((back ? FAR : NEAR)(ang) ? kk : 0));
  if (!back) {
    for (let i = -2; i <= 2; i++) p.glow(i * rx * 0.4, -1, 14, C[5], (0.3 - Math.abs(i) * 0.05) * k);
    p.glow(0, -1, 10, C[7], 0.28 * k);
    p.glow(0, -6, 8 + 10 * chargeK, C[5], 0.3 * chargeK);
  }
}

// white rings rippling out over the floor, one every 0.42 s while the column stands
function ripples(p, back, C, t, NR) {
  const keep = back ? FAR : NEAR, n = Math.min(Math.round(4 * NR), Math.ceil((STEND - BURST) / 0.42));
  for (let i = 0; i < n; i++) {
    const age = t - BURST - i * 0.42;
    if (age <= 0 || age >= 1.25) continue;
    const k = age / 1.25, r = 30 + 36 * ease.outQuad(k), th = Math.max(0.4, 2.2 * (1 - k)), a = Math.pow(1 - k, 1.4) * 0.8;
    band(p, 0, 0, r, 0.2, th, a, [C[6], C[7], C[8], WHITE], keep, k < 0.18);
  }
}

// wind-up: sparks stream in from all round, closing on the feet faster and faster
function gather(p, t, S, C) {
  const u = seg(t, 0, BURST);
  for (let i = 0; i < 18; i++) {
    const g = rand(i, 80 + S) * TAU, r0 = 28 + rand(i, 81 + S) * 22, lag = rand(i, 82 + S) * 0.45;
    const k = ease.inQuad(clamp((u - lag) / (1 - lag)));
    if (k <= 0 || k >= 1) continue;
    const sy = Math.sin(g), r = r0 * (1 - k), fy = sy * (sy > 0 ? 0.2 : 0.55);
    const x = Math.cos(g) * r, y = fy * r - 3 - k * 8;
    p.line(Math.cos(g) * (r - 5), fy * (r - 5) - 3 - k * 8, x, y, (u) => (u > 0.6 ? C[7] : C[5]), 1);
    if (i % 2 === 0) p.glow(x, y, 4, C[5], 0.4 * k);
  }
}

// the column's near veil: the hero goes to a dark silhouette inside the burning foot, rimmed with magenta
function veil(p, top, surge, C) {
  const h = Math.min(top, 40);
  p.shade(-12, -h, 12, 0, (x, y, out) => {
    const f = 1 - Math.pow(Math.abs(x + 0.5) / 13, 3);
    out.c = C[1]; out.a = 0.4 * surge * f;
    out.l = C[5]; out.k = 0.08 * surge * f;
  });
}

// sparks lifting off the halo up the flanks of the column
function risers(p, t, surge, W, S, C) {
  if (surge <= 0) return;
  for (let i = 0; i < 16; i++) {
    const per = 0.8 + 0.5 * rand(i, 90 + S), ph = ((t - BURST) / per + rand(i, 91 + S)) % 1;
    const x = (i % 2 ? 1 : -1) * (W + 4 + rand(i, 92 + S) * 12) + Math.sin(t * 5 + i) * 1.5;
    const y = -2 - ph * (60 + rand(i, 93 + S) * 60), k = (1 - ph) * surge;
    if (k <= 0.05) continue;
    p.line(x, y + 3 + 5 * k, x, y, C[7], k);
    p.px(x, y, C[8]);
    p.glow(x, y, 4, C[6], 0.35 * k);
  }
}

// the haze that settles over the floor once it is over
function haze(p, t, S, C) {
  const k = seg(t, STEND + COLL - 0.15, 2.96);
  if (k <= 0 || k >= 1) return;
  const c = mix(C[2], SMOKE, 0.55), a = Math.sin(Math.PI * k);
  for (let i = 0; i < 5; i++) {
    const ph = clamp(k * 1.2 - i * 0.06), x = (rand(i, 70 + S) - 0.5) * 40 + ph * (rand(i, 71 + S) - 0.5) * 16;
    const y = -4 - ph * (16 + rand(i, 72 + S) * 14), r = 4 + 5 * ph;
    p.circle(x, y, r, c, (d) => 0.3 * (1 - d * d) * a);
  }
}

export function drawBack(p, t, o) {
  const s = setup(o, t), { C } = s;
  ripples(p, true, C, t, s.NR);
  halo(p, true, s.haloK, t, C, s.chargeK);
  if (s.top > 0.5) {
    pillar(p, s);
    bubbles(p, s);
    p.glow(0, -Math.min(s.top, 90) * 0.45, Math.min(34, s.top * 0.5), C[4], 0.16 * s.surge);
    p.glow(0, -6, 26, C[5], 0.3 * s.surge);
  }
}

export function draw(p, t, o) {
  const s = setup(o, t), { C, S } = s;
  if (t < BURST + 0.05) gather(p, t, S, C);
  if (s.surge > 0) veil(p, s.top, s.surge, C);
  halo(p, false, s.haloK, t, C, s.chargeK);
  ripples(p, false, C, t, s.NR);
  spikes(p, s.spikeK, S, C);
  risers(p, t, s.surge, s.W, S, C);
  haze(p, t, S, C);
  // the hero frame: a white flash and rays thrown from the body
  if (t >= BURST && t < BURST + 0.13) {
    const k = 1 - seg(t, BURST + 0.05, BURST + 0.13);
    p.glow(0, -38, 46, C[7], 0.6 * k);
    p.glow(0, -2, 14, WHITE, 0.5 * k);
    flare(p, 0, -24, 22, 0.8 * k, [C[4], C[5], C[6], C[7], C[8]]);
  }
}

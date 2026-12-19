import { fit, TAU, seg, noise, rand } from "../../core/index.js";

export const meta = {
  name: "赤涡爆发",
  desc: "赤黑焰流盘旋内收，凝成炽热球核。白光迸裂，环形火浪沿地面撕开熔痕，碎火升腾消散。",
  tags: ["fire", "burst", "vortex", "shockwave", "爆发", "蓄力"],
  size: [320, 192], origin: [160, 100], duration: 3.6, fps: 30, loop: false, bg: "dark",
  options: {
    palette: ["#100812", "#430719", "#a80722", "#ef1022", "#ff4824", "#ff963a", "#ffdf89", "#fffefa"],
    charge: 2, streams: 8, sparks: 1, seed: 23,
  },
  schema: {
    charge: { label: "蓄力时间", group: "节奏", min: 0.6, max: 2, step: 0.1, unit: "s" },
    streams: { label: "焰流数量", group: "形态", min: 3, max: 12, step: 1, type: "integer" },
    sparks: { label: "火星密度", group: "粒子", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", group: "随机", min: 0, max: 99, step: 1, type: "integer" },
  },
};

const { cos, sin, pow } = Math;
const depth = 0.51;

function gather(p, u, o, c) {
  const pull = seg(u, 0.44, 0.85);
  const lit = seg(u, 0, 0.22);
  const fade = 1 - seg(u, 0.8, 0.97);
  // Sample the same inward spiral at successively earlier times for the tail.
  for (let i = 0; i < o.streams && fade > 0; i++) {
    const phase = TAU * i / o.streams;
    const start = 0.28 + 0.16 * rand(o.seed, i);
    const q = (u - start) / (0.8 - start);
    if (q <= 0) continue;
    const alpha = fade * seg(q, 0, 0.23);
    const reach = i % 2 ? 109 : 141;
    const trail = [];
    for (let j = 180; j >= 0; j--) {
      const v = j / 180, h = q - v * 0.55;
      if (h < 0) continue;
      const r = reach * (1 - seg(h, 0, 1) ** 1.55);
      const a = phase - h * 3.4 + 0.12 * sin(5 * h + i);
      const x = r * cos(a), y = depth * r * sin(a) - 10 * (1 - r / reach);
      const w = (1 - v) * (2.9 + noise(h * 23, i)) * (i % 2 ? 0.78 : 1);
      if (w < 0.25) continue;
      trail.push({ x, y, w, v, j });
      p.circle(x, y, w + 0.8, c[0], alpha);
    }
    for (const { x, y, w, v, j } of trail) {
      p.circle(x, y, w, c[v > 0.55 ? 1 : v > 0.28 ? 2 : 3], alpha);
      if (v < 0.32) p.circle(x, y, w * (1 - v * 3), c[v < 0.08 ? 6 : 4], alpha);
      if (j % 8 === 0) p.glow(x, y, 14, c[3], alpha * (1 - v) ** 4 * 0.54);
    }
  }
  for (let i = 0; i < 90 * o.sparks; i++) {
    const h = (u * 2 + rand(o.seed, i)) % 1;
    const a = i * 2.4 - h * 1.8, r = (1 - h) * (22 + 108 * fade * seg(u, 0.23, 0.46));
    const x = cos(a) * r, y = sin(a) * r * depth - 10;
    p.line(x, y, x - sin(a) * 2, y + cos(a), c[4 + i % 3], lit * sin(h * Math.PI));
  }
  const R = 3 * lit + 7 * pull + 14 * seg(u, 0.92, 1) ** 2;
  p.glow(0, 0, 45 + 3 * R, c[3], lit * (0.55 + pull));
  for (let i = 0; i < 130; i++) {
    const a = i * TAU / 130, r = R * (1.28 + 0.25 * noise(i / 7 + u * 18, o.seed));
    p.circle(cos(a) * r, sin(a) * r - 10, R * 0.24, c[i % 7 ? 0 : 2], lit * 0.75);
  }
  p.circle(0, -10, R, c[3], lit);
  p.ring(0, -10, R, 1.5, c[6], lit);
  p.glowRing(0, -10, R, 6, c[4], lit);
  p.glow(0, -10, R * 0.94, c[6], lit * 1.6);
}

function blast(p, t, o, c) {
  const flash = 1 - seg(t, 0.035, 0.21);
  const wave = 1 - seg(t, 0.2, 0.8);
  const radius = 26 + 105 * (1 - pow(1 - seg(t, 0, 0.38), 4));
  // A torn front and a slower, thinner second ridge on the ground plane.
  for (let i = 0; i < 960 && wave > 0; i++) {
    const a = TAU * i / 960, dx = cos(a), dy = sin(a) * depth;
    const n = noise(i / 19, o.seed) + 0.38 * noise(i / 4, o.seed);
    const r = radius * (1 + n * 0.1);
    const heat = 1 - seg(t, 0.09, 0.48);
    const inner = r * (0.32 + 0.44 * seg(t, 0, 0.55) + n * 0.08);
    const end = r * (0.88 + 0.1 * noise(i / 3, 8));
    p.line(0, 0, dx * end, dy * end, c[n > 0.35 ? 1 : 0], wave * 0.64);
    p.line(dx * end, dy * end, dx * r, dy * r, c[n > 0 ? 3 : 2], wave * heat);
    p.circle(dx * r, dy * r, 0.65 + heat * (2 + n), c[n > 0.6 ? 5 : 3], wave);
    p.dot(dx * inner, dy * inner, c[3], wave);
    if (i % 5 === 0) p.glow(dx * r, dy * r, 11, c[3], heat * 0.56);
  }
  for (let i = 0; i < 54; i++) {
    const a = i * 2.4, dx = cos(a), dy = sin(a) * depth;
    const r = radius * (0.42 + 0.56 * rand(o.seed, i));
    const life = 1 - seg(t, 0.17, 0.45 + rand(i, 2) * 0.7);
    if (!life) continue;
    let x = 0, y = 0;
    for (let j = 1; j <= 12; j++) {
      const d = r * j / 12, bend = noise(j * 0.78, i) * 7;
      const X = dx * d - dy * bend, Y = dy * d + dx * bend * depth;
      p.beam(x, y, X, Y, 3, c[0], life);
      p.line(x, y, X, Y, c[j < 5 ? 4 : 3], life * life);
      x = X; y = Y;
    }
    if (flash) p.tri(-dy * 14, dx * 7, dy * 14, -dx * 7, dx * r, dy * r, c[i % 3 + 3], flash);
  }
  for (let i = 0; i < 280 * o.sparks; i++) {
    const h = t / (0.32 + rand(o.seed, i, 1) * 0.98);
    if (h >= 1) continue;
    const a = i * 2.4, r = (1 - (1 - h) ** 3) * (14 + 124 * rand(o.seed, i));
    const x = cos(a) * r, y = sin(a) * r * depth - 4 * h * (1 - h) * (12 + 63 * rand(i, 4)) * (1 - r / 190);
    const k = 0.14 * (1 - h) ** 4;
    p.line(x, y, x * (1 - k), y * (1 - k), c[i % 4 ? 4 + i % 3 : 0], 1 - h ** 2);
    if (i % 4 === 0) p.circle(x, y, 2 * (1 - h), c[0]);
    else p.glow(x, y, 5, c[4], 0.6 * (1 - h));
  }
  const coal = 1 - seg(t, 0.42, 1.56);
  p.glow(0, 0, 56, c[3], coal);
  for (let i = 0; i < 30; i++) {
    const x = (i - 15) * coal, y = sin(i * 3) * 3 * coal;
    const h = (12 + 11 * noise(i + t * 16, o.seed)) * coal ** 2;
    p.tri(x - 3, y, x + 3, y, x + sin(i) * 4, y - h, c[i % 3 + 3], coal);
  }
  p.ellipse(0, 0, 14 * coal, 4 * coal, c[5], coal);
  p.glow(0, -4, 28, c[5], coal * 1.6);
  if (flash) {
    p.glow(0, -10, 95, c[4], flash * 2.5);
    p.glow(0, -10, 65, c[7], flash * 2);
    p.glowLine(-110 * flash, -10, 110 * flash, -10, 6, c[6], flash);
  }
}

export function draw(p, t, o) {
  if (t <= 0 || t >= o.charge + 1.56) return;
  const c = fit(o.palette, 8);
  if (t < o.charge) gather(p, t / o.charge, o, c);
  else blast(p, t - o.charge, o, c);
}

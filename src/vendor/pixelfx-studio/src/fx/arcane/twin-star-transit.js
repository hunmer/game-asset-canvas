import { fit, mix, TAU, seg, smooth, rand, noise } from "../../core/index.js";

export const meta = {
  name: "双星跃迁",
  desc: "双星凝为暗核，化光升空后轰落目标。青蓝星轨盘旋收紧，转紫合相，绽开星穹与星座余辉。",
  tags: ["arcane", "orbit", "stars", "beam", "dome", "双星", "爆发"],
  size: [384, 208], origin: [80, 156], duration: 8.4, fps: 30, loop: false, bg: "dark",
  options: {
    palette: ["#060a1b", "#323db0", "#347fff", "#20cfec", "#88fff6", "#a05bff", "#fa9fff", "#ffda83", "#ffffff"],
    reach: 198, rise: 39, spin: 1, debris: 1, seed: 33,
  },
  schema: {
    reach: { label: "落点水平距离", group: "落点", min: 16, max: 204, step: 1, unit: "px" },
    rise: { label: "落点上移", group: "落点", min: 12, max: 46, step: 1, unit: "px" },
    spin: { label: "公转速度", group: "星轨", min: 0.5, max: 2, step: 0.1 },
    debris: { label: "碎石密度", group: "星轨", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", group: "随机", type: "integer", min: 0, max: 99, step: 1 },
  },
};

const { sin, cos, sqrt } = Math;
const gate = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));

function star(p, x, y, r, color, white, k) {
  p.glow(x, y, 2 * r, color, 1.6 * k);
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4, dx = cos(a), dy = sin(a);
    p.tri(x - dy * r * 0.16, y + dx * r * 0.16, x + dy * r * 0.16, y - dx * r * 0.16,
      x + dx * r, y + dy * r, white, k);
    p.glowLine(x, y, x + dx * r, y + dy * r, 3, color, k);
  }
}

// Tilt the orbit in opposite directions at launch and impact.
function orbit(p, x, y, r, tilt, phase, color, white, k) {
  for (let side = 0; side < 2; side++) {
    for (let i = 100; i >= 0; i--) {
      const u = i / 100, a = phase + side * Math.PI - u * 2.75;
      const d = r + u * (2 + noise(a * 12, side) * 2);
      const X = x + d * cos(a), Y = y + d * (0.54 * sin(a) + tilt * cos(a));
      p.blend(X, Y, white, k * (1 - u));
      if (i % 4 === 0) p.glow(X, Y, 6, color, 0.55 * k * (1 - u));
      if (i % 7 === 0) p.dot(X + sin(i) * 4, Y + cos(i) * 4, white, k * (1 - u));
      if (!i) {
        p.disc(X, Y, 4, white, k);
        p.glow(X, Y, 16, color, 1.8 * k);
      }
    }
  }
}

function halo(p, x, y, r, tilt, phase, color, k) {
  if (k <= 0) return;
  for (let i = 0; i < 540; i++) {
    const a = TAU * i / 540, dx = cos(a), dy = 0.56 * sin(a) + tilt * dx;
    const shine = (0.5 + 0.5 * sin(3 * a - phase)) ** 4;
    const X = x + r * dx, Y = y + r * dy;
    p.blend(X, Y, color, k * (0.22 + 0.78 * shine));
    const d = 4 * sin(2 * a - phase * 0.6);
    p.blend(X + dx * d, Y + dy * d, color, 0.28 * k);
    if (i % 4 === 0) p.glow(X, Y, 8, color, k * (0.08 + 0.42 * shine));
  }
}

function ray(p, x, y, top, slope, c, k) {
  const X = x + (y - top) * slope;
  p.glowLine(x, y, X, top, 11, c[3], 1.35 * k);
  p.beam(x, y, X, top, 2, c[8], k);
  for (let i = 0; i < 3; i++) {
    const d = (i - 1) * 5;
    p.line(x + d, y, X + 2 * d, top, i === 1 ? c[8] : c[4], 0.65 * k);
  }
}

function cast(p, t, c) {
  const k = gate(t, 0, 0.32, 5.17, 5.48);
  p.glowRing(0, 0, 10, 5, c[7], k * 0.5);
  for (let i = 0; i < 64; i++) {
    const a = TAU * i / 64;
    p.blend(10 * cos(a), 10 * sin(a), c[7], k * (0.65 + 0.33 * sin(a * 6 + t * 6)));
  }
  if (t > 1.45) return;
  const u = smooth(0.26, 0.66, t), lit = gate(t, 0.06, 0.36, 0.62, 0.74);
  halo(p, -6, -22, 59 - u * 48, -0.23, 18 * t, c[4], lit);
  orbit(p, -6, -22, 53 * (1 - u), -0.23, 11 * t, c[3], c[8], lit);
  p.glow(-6, -22, 32, c[3], lit * 1.6);
  p.glowRing(-6, -22, 10, 6, c[2], lit);
  const dark = gate(t, 0.67, 0.78, 0.96, 1.04);
  p.glowLine(-36, -22, 24, -22, 2, c[2], dark);
  p.glow(-6, -22, 29, c[3], dark * 0.68);
  p.disc(-6, -22, 8, c[0], dark);
  const launch = gate(t, 0.98, 1.07, 1.14, 1.44);
  if (launch) {
    ray(p, -6, -22, -22 - 121 * seg(t, 0.98, 1.1), -0.27, c, launch);
    halo(p, -6, -22, 41 * seg(t, 0.98, 1.19), -0.2, t * 14, c[4], launch);
    star(p, -6, -22, 16, c[3], c[8], launch);
  }
}

function dome(p, x, y, t, c, seed) {
  const k = gate(t, 5.48, 5.68, 5.74, 6.48);
  if (k) {
    const r = 76 * (1 - (1 - seg(t, 5.47, 6.09)) ** 3);
    p.disc(x, y, r, c[4], (d, a) => k * (0.055 + 0.72 * d ** 10) * (1 - smooth(-0.2, 0.26, sin(a))));
    for (let i = 0; i <= 90; i++) {
      const a = Math.PI * i / 90;
      p.glow(x + r * cos(a), y - r * sin(a), 7, c[3], k * 0.46);
    }
    halo(p, x, y + 9, r, 0.12, t * 8, c[3], k);
  }
  const fade = gate(t, 5.68, 5.9, 6.34, 7.65);
  for (let i = 0; i < 4 && fade; i++) {
    let X = x + [-10, -31, 34, 52][i], Y = y + [-54, 4, -28, 21][i] - (t - 5.8) * 7;
    for (let j = 0; j < 6; j++) {
      const dx = (rand(seed, i, j) - 0.4) * 15, dy = 4 + 5 * rand(i, j);
      p.line(X, Y, X + dx, Y + dy, c[2], fade * 0.52);
      p.glow(X, Y, 5, c[2], fade);
      p.dot(X, Y, c[8], fade);
      X += dx; Y += dy;
    }
  }
}

export function draw(p, t, o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette, 9), x = o.reach, y = -o.rise;
  if (t < 5.48) cast(p, t, c);
  if (t < 1.7) return;
  if (t < 2.12) {
    ray(p, x, y - 99 * (1 - seg(t, 1.7, 1.85)), y - 99, 0.16, c, gate(t, 1.7, 1.8, 1.87, 2.12));
    star(p, x, y, 32, c[4], c[8], gate(t, 1.8, 1.86, 1.9, 2.1));
  }
  const u = seg(t, 1.85, 5.44), phase = o.spin * (u * 13 + u ** 3 * 18);
  const field = gate(t, 1.82, 2, 5.56, 6.04);
  const color = mix(c[3], c[5], smooth(3.4, 5, t));
  const radius = 69 * (1 - (1 - seg(t, 1.82, 2.14)) ** 3);
  halo(p, x, y + 10, radius, 0.13, phase, color, field);
  halo(p, x, y + 10, radius * 1.05, 0.13, phase + 2, c[4], field * 0.52);
  p.glow(x, y, 62 - 32 * u, color, field * (0.52 + u));
  const blast = seg(t, 5.58, 6.38);
  for (let i = 0; i < 46 * o.debris && t < 6.4; i++) {
    const a = i * 2.4 + 1.6 * t, d = radius + 7 * rand(i, o.seed) + 17 * blast;
    const X = x + cos(a) * d, Y = y + 9 + (sin(a) * 0.55 + cos(a) * 0.13) * d - 27 * blast * (1 - blast) * 4;
    const s = 0.8 + rand(o.seed, i) * 2.3;
    p.tri(X - s, Y, X + s, Y + sin(a) * s, X, Y - s, c[8], 0.72 * (1 - blast) * seg(t, 1.88, 2.12));
  }
  if (t < 5.48) orbit(p, x, y, (45 - 31 * u) * (1 - smooth(5.27, 5.45, t)), 0.14, phase,
    mix(c[4], c[6], smooth(3.35, 5, t)), c[8], gate(t, 1.92, 2.13, 5.4, 5.48));
  if (t < 5.37) return;
  dome(p, x, y, t, c, o.seed);
  const flare = gate(t, 5.37, 5.45, 5.5, 5.82);
  if (flare) {
    star(p, x, y, 50 * flare, c[6], c[8], flare);
    ray(p, x, y, y - 94, 0.1, c, gate(t, 5.5, 5.6, 5.66, 5.8));
  }
  star(p, x, y, 13 - 8 * blast, c[3], c[8], gate(t, 5.55, 5.68, 6.32, 6.94));
  for (let i = 0; i < 68; i++) {
    const a = i * 2.4 + 0.37 * t, h = seg(t, 5.6, 6.3 + rand(i, o.seed) * 2.1);
    const d = (i % 4 ? 76 : 16) * sqrt(h) * rand(i, 8);
    const X = x + d * cos(a), Y = y + d * sin(a) - h * 19;
    const k = sin(h * Math.PI) * (0.7 + 0.3 * sin(i + 13 * t));
    p.glow(X, Y, 5, c[2], k);
    p.blend(X, Y, i % 5 ? c[4] : c[7], k);
  }
}

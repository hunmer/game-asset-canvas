import { fit, seg, smooth, rand, noise, TAU } from "../../core/index.js";

export const meta = {
  name: "虹光终闪",
  desc: "金色瞄准线升温转红，星芒骤缩后迸发粉蓝双束，留下焦痕与浮尘。",
  tags: ["lux", "arcane", "beam", "laser", "directional", "one-shot", "激光", "虹光"],
  size: [384, 216], origin: [54, 43], fps: 30, duration: 3.9, loop: false, bg: "dark",
  options: {
    palette: ["#090714", "#796966", "#7252ff", "#9ce7ff", "#ff3299", "#ff6839", "#ffce62", "#fffafa"],
    width: 1, sparks: 1, seed: 11,
  },
  schema: {
    width: { label: "双束宽度", min: 0.5, max: 1.35, step: 0.05 },
    sparks: { label: "流星密度", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", type: "integer", min: 0, max: 99, step: 1 },
  },
};

const { sin, cos, abs } = Math;
const slope = 0.41, length = 300;

function scorch(p, c, t, o) {
  const k = smooth(0.95, 1.2, t) * (1 - smooth(2.6, 3.87, t));
  const dust = 1 - smooth(1.19, 1.92, t);
  for (let x = 0; x < length; x++) {
    const y = x * slope + 6 + noise(x / 7, o.seed) * 1.6;
    const r = (4 + noise(x / 5, o.seed + 3) * 2.5) * sin(Math.PI * x / length) ** 0.45;
    p.line(x, y - r, x, y + r, c[0], k * 0.89);
    if (x % 4 === 0) {
      const h = noise(x, o.seed) * 6 - (t - 1) * 15;
      p.glow(x, y + h, 14 + 5 * noise(x), c[1], dust * k * 0.25);
      p.glow(x, y - r, 6, c[1], k * 0.18);
    }
  }
}

function burst(p, c, t, o) {
  const split = smooth(0.91, 0.97, t) * (1 - smooth(1.04, 1.15, t));
  const k = 1 - smooth(1.11, 1.26, t);
  for (let x = 0; x < length; x++) {
    const u = x / length;
    const taper = smooth(0, 0.06, u) * (1 - smooth(0.96, 1, u));
    const r = (1.3 + split * (3.6 + 3 * u)) * o.width * taper;
    for (const side of [-1, 1]) {
      const y = x * slope + side * r * 1.28;
      const outer = c[side < 0 ? 4 : 2], inner = c[side < 0 ? 5 : 3];
      if (x % 4 === 0) {
        p.glow(x, y + side * r, 12 + 15 * split, outer, k * 0.41 * taper);
        p.glow(x, y, 7 + r, inner, k * 0.73 * taper);
      }
      if (r > 0.2) {
        p.line(x, y - r, x, y + r, inner, k);
        p.line(x, y - r * 0.71, x, y + r * 0.71, c[7], k);
      }
    }
  }
}

export function draw(p, t, o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette, 8);
  if (t > 0.95) scorch(p, c, t, o);
  if (t > 1.78) return;
  const rise = smooth(0, 0.32, t), hot = smooth(0.32, 0.78, t);
  const flash = Math.max(0, 1 - abs(t - 0.8) / 0.13);
  const charge = rise * (1 - smooth(0.8, 0.96, t));
  if (t < 0.9 || t > 1.14) {
    const k = t < 0.9 ? smooth(0, 0.12, t) * (1 - smooth(0.8, 0.9, t)) : 1 - smooth(1.22, 1.51, t);
    const heat = t < 0.8 ? hot : 0;
    const color = t > 0.76 && t < 0.9 ? c[3] : c[6];
    p.line(0, 0, length, length * slope, color, k);
    p.glowLine(0, 0, length, length * slope, 4, c[7], k * rise);
    p.glowLine(0, 0, length, length * slope, 17, color, k * (0.32 - 0.2 * heat));
    p.glowLine(0, 0, length, length * slope, 20, c[5], k * heat * 0.92);
  }
  if (t > 0.9 && t < 1.26) burst(p, c, t, o);
  if (charge > 0) {
    const r = 5 + 17 * flash;
    p.glow(0, 0, 28 + 25 * flash, c[5], charge + flash);
    p.glow(0, 0, 11 + 16 * flash, c[7], charge * 2);
    for (let i = 0; i < 4; i++) {
      const a = TAU * i / 4;
      p.tri(3 * sin(a), 3 * cos(a), -3 * sin(a), -3 * cos(a), r * cos(a), r * sin(a), c[7], charge);
    }
    for (let i = 0; i < 36; i++) {
      const a = i * TAU / 36 + t * 9;
      p.dot(6 * cos(a) + 2 * sin(a), 8 * sin(a), c[5 + i % 3], charge);
    }
  }
  if (t < 0.94) return;
  for (let i = 0; i < 92 * o.sparks; i++) {
    const u = (t - 0.94) / (0.18 + 0.65 * rand(o.seed, i));
    if (u >= 1) continue;
    const x = rand(i, o.seed) * 225 + 71 * u;
    const y = slope * x + (rand(i, 3, o.seed) - 0.5) * (28 + 22 * u);
    const d = 12 * (1 - u) ** 3;
    p.line(x, y, x + d, y + d * slope, c[3 + i % 5], 1 - u);
    p.glow(x, y, 6, c[4 + i % 4], 1 - u);
  }
}

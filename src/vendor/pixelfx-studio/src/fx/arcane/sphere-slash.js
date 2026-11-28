// Spherical blade trails. Several thick slashes sweep around one ball: white at the
// leading edge, violet as the tail thins, with a few gems caught inside.
import { fit, clamp, ease, rand, WHITE, TAU } from "../../core/index.js";

export const meta = {
  name: "Sphere slash",
  desc: "Thick blade trails wrap most of the way around a sphere, white at the leading edge and violet as the tail thins, with gems caught inside.",
  tags: ["arcane", "slash", "trail", "sphere", "violet", "magic", "one-shot"],
  size: [156, 168],
  origin: [78, 124],
  duration: 1.5,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#6a1878", "#d030c0", "#ff58e4", "#ff90ee", "#ffc4f8", "#ffe8ff", "#ffffff", "#ffffff"],
    seed: 4,
  },
};

const GONE = 1.42;
const RINGS = [
  { rx: 48, ry: 20, rot: 0.1, spin: 1.8, span: 5.0, phase: 0.2 },
  { rx: 40, ry: 46, rot: 0.9, spin: -1.5, span: 5.4, phase: 1.2 },
  { rx: 22, ry: 50, rot: 0.25, spin: 1.6, span: 4.6, phase: 2.4 },
  { rx: 46, ry: 34, rot: 1.9, spin: -1.4, span: 5.2, phase: 0.6 },
  { rx: 30, ry: 44, rot: 1.35, spin: 1.3, span: 4.8, phase: 3.3 },
];

function project(a, q) {
  const x0 = Math.cos(a) * q.rx, y0 = Math.sin(a) * q.ry;
  const c = Math.cos(q.rot), s = Math.sin(q.rot);
  return [x0 * c - y0 * s * 0.22, -32 + x0 * s * 0.55 + y0 * c];
}

function trail(p, head, q, C, k) {
  const samples = Math.max(24, Math.ceil(q.span * Math.max(q.rx, q.ry) * 1.15));
  for (let i = 0; i <= samples; i++) {
    const v = i / samples;
    const a = head - v * q.span;
    const [x, y] = project(a, q);
    const [x2, y2] = project(a + 0.05, q);
    const tx = x2 - x, ty = y2 - y, len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len, ny = tx / len;
    const w = (3.2 * Math.pow(1 - v, 0.55) + 0.6) * k;
    const body = v < 0.12 ? WHITE : v < 0.3 ? C[6] : v < 0.6 ? C[4] : C[2];
    const n = Math.max(0, Math.round(w));
    for (let o = -n; o <= n; o++) {
      if (v > 0.78 && ((i + o) & 1)) continue;
      const edge = Math.abs(o) >= n - 0.5 && v < 0.45;
      p.px(x + nx * o, y + ny * o, edge ? WHITE : body);
    }
    if (v < 0.2) p.glow(x, y, 7, C[5], 0.28 * k * (1 - v));
  }
}

function gem(p, x, y, C) {
  p.px(x, y - 3, WHITE);
  p.px(x - 1, y - 1, C[6]);
  p.px(x, y - 1, WHITE);
  p.px(x + 1, y - 1, C[5]);
  p.px(x - 2, y, C[3]);
  p.px(x, y, C[6]);
  p.px(x + 2, y, C[3]);
  p.px(x, y + 2, C[4]);
}

export function draw(p, t, o) {
  if (t >= GONE) return;
  const C = fit(o.palette, 8), seed = o.seed ?? 1;
  const open = ease.outCubic(clamp(t / 0.22));
  const live = t < 1.05 ? 1 : 1 - ease.inQuad(clamp((t - 1.05) / 0.32));
  if (live <= 0.02 || open <= 0.04) return;
  p.glow(0, -32, 30, C[2], 0.28 * live * open);

  for (const q of RINGS) {
    const scaled = { ...q, rx: q.rx * open, ry: q.ry * open };
    const head = q.phase + t * q.spin;
    trail(p, head, scaled, C, live);
  }

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + t * 0.7;
    const rad = (10 + rand(i, seed, 1) * 18) * open;
    const x = Math.cos(a) * rad, y = -32 + Math.sin(a) * rad * 0.55;
    if (i % 2) gem(p, x, y, C);
    else {
      p.px(x, y, WHITE);
      p.px(x - 2, y, C[6]);
      p.px(x + 2, y, C[6]);
      p.px(x, y - 2, C[5]);
      p.px(x, y + 2, C[5]);
      p.glow(x, y, 5, C[4], 0.25 * live);
    }
  }
  for (let i = 0; i < 14; i++) {
    const a = rand(i, seed, 2) * TAU + t * (0.4 + rand(i, seed, 3));
    const rad = (6 + rand(i, seed, 4) * 36) * open;
    const x = Math.cos(a) * rad, y = -32 + Math.sin(a) * rad * 0.6;
    const tw = 0.4 + 0.6 * Math.max(0, Math.sin(t * 5 + i));
    p.dot(x, y, i % 3 === 0 ? WHITE : C[5], live * tw);
  }
}

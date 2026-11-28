// A violet dome. Three ribbons of light chase around a sphere over the target, with
// diamonds and stars turning inside.
import { fit, clamp, ease, rand, WHITE, TAU } from "../../core/index.js";

export const meta = {
  name: "Violet dome",
  desc: "Ribbons of violet light chase around a dome, with diamonds, stars and a cloud of particles turning inside, then the dome folds away.",
  tags: ["arcane", "magic", "dome", "ring", "violet", "spell", "one-shot"],
  size: [150, 132],
  origin: [75, 116],
  duration: 1.7,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#5a1468", "#c030b8", "#ff58e0", "#ff90ee", "#ffc4f6", "#ffe8ff", "#ffffff", "#ffffff"],
    seed: 3,
  },
};

const GONE = 1.62;

const RIBBONS = [
  { rx: 42, ry: 13, rot: 0.05, phase: 0.0, spin: 0.6 },
  { rx: 36, ry: 12, rot: 1.05, phase: 0.22, spin: -0.45 },
  { rx: 16, ry: 40, rot: 0.15, phase: 0.4, spin: 0.7 },
  { rx: 15, ry: 38, rot: 1.25, phase: 0.62, spin: -0.5 },
  { rx: 18, ry: 36, rot: 2.15, phase: 0.12, spin: 0.38 },
];

function ribbon(p, t, q, C, k) {
  const head = (((q.phase + t * q.spin) % 1) + 1) % 1;
  const tail = 0.46;
  const steps = 56;
  let prev = null;
  let prevB = null;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = u * TAU;
    const x0 = Math.cos(a) * q.rx, y0 = Math.sin(a) * q.ry;
    const c = Math.cos(q.rot), s = Math.sin(q.rot);
    const x = x0 * c - y0 * s * 0.2;
    const y = -34 + x0 * s * 0.55 + y0 * c;
    let d = (head - u + 1) % 1;
    const hot = d <= tail;
    const along = hot ? 1 - d / tail : 0;
    const col = hot ? (along > 0.82 ? WHITE : along > 0.4 ? C[6] : C[4]) : C[1];
    if (prev) p.line(prev[0], prev[1], x, y, col, 1);
    if (hot && along > 0.55 && prevB) p.line(prevB[0], prevB[1], x + 1, y, col, 1);
    if (along > 0.86) p.glow(x, y, 6, C[5], 0.3 * k);
    prev = [x, y];
    prevB = hot ? [x, y] : null;
  }
}

function gem(p, x, y, C) {
  p.px(x, y - 3, WHITE);
  p.px(x - 1, y - 1, C[6]);
  p.px(x, y - 1, WHITE);
  p.px(x + 1, y - 1, C[5]);
  p.px(x - 2, y, C[4]);
  p.px(x - 1, y, C[6]);
  p.px(x, y, C[5]);
  p.px(x + 1, y, C[6]);
  p.px(x + 2, y, C[3]);
  p.px(x, y + 2, C[4]);
  p.px(x - 1, y + 1, C[5]);
  p.px(x + 1, y + 1, C[4]);
}

export function draw(p, t, o) {
  if (t >= GONE) return;
  const C = fit(o.palette, 8), seed = o.seed ?? 1;
  const open = ease.outCubic(clamp(t / 0.28));
  const live = t < 1.15 ? 1 : 1 - ease.inQuad(clamp((t - 1.15) / 0.42));
  if (live <= 0.02 || open <= 0.02) return;
  p.glow(0, -32, 28, C[3], 0.28 * live * open);

  for (const q of RIBBONS) {
    ribbon(p, t, { ...q, rx: q.rx * open, ry: q.ry * open }, C, live);
  }

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + t * 0.8;
    const rad = (14 + rand(i, seed, 1) * 18) * open;
    const x = Math.cos(a) * rad, y = -34 + Math.sin(a) * rad * 0.62;
    if (i % 2) gem(p, x, y, C);
    else {
      p.px(x, y, WHITE);
      p.px(x - 2, y, C[6]);
      p.px(x + 2, y, C[6]);
      p.px(x, y - 2, C[5]);
      p.px(x, y + 2, C[5]);
      p.glow(x, y, 5, C[5], 0.3 * live);
    }
  }
  for (let i = 0; i < 28; i++) {
    const spin = 0.25 + rand(i, seed, 3) * 0.7;
    const a = rand(i, seed, 4) * TAU + t * spin * (i % 2 ? 1 : -1);
    const rad = (4 + rand(i, seed, 5) * 38) * open;
    const x = Math.cos(a) * rad;
    const y = -34 + Math.sin(a) * rad * (0.4 + rand(i, seed, 6) * 0.45);
    const tw = 0.4 + 0.6 * Math.max(0, Math.sin(t * 5 + i * 1.3));
    const k = live * tw;
    if (i % 6 === 0) p.ring(x, y, 2, 1, i % 2 ? WHITE : C[5], k);
    else if (i % 6 === 1) diamond(p, x, y, k > 0.5 ? WHITE : C[5]);
    else {
      p.dot(x, y, i % 3 === 0 ? WHITE : C[6], k);
      if (i % 3 === 2) p.dot(x + 1, y - 1, C[4], k * 0.75);
    }
  }
  for (let i = 0; i < 10; i++) {
    const u = (t * 0.4 + rand(i, seed, 9)) % 1;
    const x = (rand(i, seed, 10) - 0.5) * 36 * open;
    const y = -6 - u * 58 * open;
    p.dot(x, y, i % 2 ? C[6] : WHITE, live * Math.sin(u * Math.PI));
  }
}

function diamond(p, x, y, c) {
  p.px(x, y - 2, c);
  p.px(x - 1, y, c);
  p.px(x + 1, y, c);
  p.px(x, y + 2, c);
}

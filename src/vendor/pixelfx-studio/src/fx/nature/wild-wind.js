// An irregular gale. Green ribbons whip around a broken spiral, each one a different
// width and pitch, bright white where they cross.
import { fit, cycle, WHITE, TAU } from "../../core/index.js";

const D = 1.2;
const CY = -54;

export const meta = {
  name: "Wild wind",
  desc: "Irregular green ribbons whip around in a broken spiral, white where they catch the light, with a glow on the ground.",
  tags: ["nature", "wind", "spiral", "gale", "green", "loop"],
  size: [168, 172],
  origin: [84, 150],
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#0c3a28", "#14784c", "#2aaa72", "#6ee0a8", "#c8ffe4", "#ffffff", "#ffffff", "#ffffff"],
    seed: 5,
  },
};

// r radius, y height, amp vertical wander, depth front-back, span visible arc, turns per loop
const RIBBONS = [
  { r: 30, y: -86, ox: -4, amp: 12, depth: 5, pitch: 0.8, span: 3.4, turns: 2, phase: 0.4, w: 4.4, k1: 2, k2: 5, p1: 0.6, p2: 1.4 },
  { r: 38, y: -70, ox: 6, amp: 16, depth: 8, pitch: 1.3, span: 2.5, turns: 3, phase: 1.7, w: 5.6, k1: 3, k2: 1, p1: 2.2, p2: 0.3 },
  { r: 18, y: -60, ox: -8, amp: 20, depth: 4, pitch: 0.45, span: 4.2, turns: 2, phase: 2.8, w: 3.2, k1: 1, k2: 4, p1: 1.1, p2: 2.6 },
  { r: 42, y: -48, ox: 2, amp: 10, depth: 9, pitch: 1.7, span: 2.1, turns: 1, phase: 0.9, w: 6.2, k1: 2, k2: 3, p1: 3.4, p2: 0.8 },
  { r: 16, y: -40, ox: 10, amp: 14, depth: 3, pitch: 2.4, span: 3.1, turns: 3, phase: 4.2, w: 2.8, k1: 4, k2: 2, p1: 0.2, p2: 1.9 },
  { r: 34, y: -28, ox: -6, amp: 12, depth: 7, pitch: 0.6, span: 2.8, turns: 2, phase: 5.1, w: 4.8, k1: 1, k2: 3, p1: 2.8, p2: 0.5 },
  { r: 24, y: -74, ox: 4, amp: 18, depth: 6, pitch: 1.1, span: 1.7, turns: 4, phase: 3.3, w: 3.6, k1: 3, k2: 5, p1: 1.6, p2: 2.9 },
  { r: 12, y: -56, ox: -2, amp: 22, depth: 2, pitch: 0.35, span: 3.6, turns: 2, phase: 0.2, w: 3.4, k1: 2, k2: 1, p1: 0.9, p2: 2.1 },
  { r: 26, y: -36, ox: 0, amp: 8, depth: 5, pitch: 2.1, span: 2.4, turns: 3, phase: 2.4, w: 4.2, k1: 5, k2: 2, p1: 1.3, p2: 0.4 },
  { r: 20, y: -64, ox: 8, amp: 9, depth: 4, pitch: 1.5, span: 2.9, turns: 1, phase: 5.4, w: 5, k1: 1, k2: 4, p1: 2.5, p2: 1.2 },
];

function at(q, head, s) {
  const a = head - s;
  const wob = 1 + 0.24 * Math.sin(a * q.k1 + q.p1) + 0.12 * Math.sin(a * q.k2 + q.p2);
  const r = q.r * wob;
  const y = q.y + Math.sin(a * q.pitch + q.p1) * q.amp + Math.sin(a * 2.4 + q.p2) * q.amp * 0.4;
  return [q.ox + Math.cos(a) * r, y + Math.sin(a) * q.depth];
}

function ribbon(p, head, q, C) {
  const samples = Math.max(24, Math.ceil(q.span * Math.max(q.r, q.amp) * 1.35));
  for (let i = 0; i <= samples; i++) {
    const v = i / samples;
    const s = v * q.span;
    const [x, y] = at(q, head, s);
    const [x2, y2] = at(q, head, s + 0.05);
    const tx = x2 - x, ty = y2 - y, len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len, ny = tx / len;
    const bulge = 0.45 + 0.55 * Math.max(0, Math.sin(s * 2.2 + q.p1));
    const n = Math.max(0, Math.round(q.w * Math.pow(1 - v, 0.65) * bulge));
    const body = v < 0.14 ? WHITE : v < 0.4 ? C[5] : v < 0.7 ? C[4] : C[2];
    for (let o = -n; o <= n; o++) {
      const px = x + nx * o, py = y + ny * o;
      if (Math.abs(px) > 76 || py < -140 || py > 8) continue;
      const edge = n > 1 && Math.abs(o) === n && v < 0.35;
      p.px(px, py, edge ? WHITE : body);
    }
    if (v < 0.18) p.glow(x, y, 5, C[4], 0.16);
  }
}

function motes(p, t, C, seed) {
  cycle(t, D, 18, seed, (g) => g.range(0.55, 1.05), (age, life, r) => {
    const u = age / life;
    const spin = r.range(1.5, 4.2) * r.sign();
    const a = r.range(0, TAU) + u * spin;
    const rad = r.range(6, 36) * (0.7 + 0.3 * Math.sin(u * 5 + r.range(0, 4)));
    const x = Math.cos(a) * rad + Math.sin(u * 7 + r.range(0, 5)) * r.range(3, 8);
    const y = -6 - u * r.range(40, 88) + Math.sin(a * 1.4) * 6;
    if (Math.abs(x) > 72 || y < -132 || y > 4) return;
    const k = Math.min(1, u * 5) * (1 - Math.max(0, (u - 0.8) / 0.2));
    if (k < 0.08) return;
    p.dot(x, y, u < 0.15 ? WHITE : r.chance(0.5) ? C[4] : C[5], k > 0.4 ? 1 : k);
    if (r.chance(0.3)) p.glow(x, y, 3, C[3], 0.18 * k);
  });
}

export function drawBack(p, t, o) {
  const C = fit(o.palette, 8);
  p.ellipse(0, -1, 24, 5, (d) => (d < 0.4 ? C[5] : d < 0.75 ? C[3] : null));
  p.glow(0, -2, 16, C[3], 0.3);
  void t;
}

export function draw(p, t, o) {
  const C = fit(o.palette, 8), seed = o.seed ?? 1;
  const spin = (t / D) * TAU;
  for (const q of RIBBONS) ribbon(p, q.phase + spin * q.turns, q, C);
  p.glow(0, CY, 16, C[4], 0.28);
  motes(p, t, C, seed);
}

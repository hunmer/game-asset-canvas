// Irregular ice lines curve inward and gather on one bright point.
import { fit, ease, clamp, WHITE } from "../../core/index.js";

const D = 1.25;
const GONE = 1.14;
const FX = 0;
const FY = -34;

export const meta = {
  name: "Ice rune",
  desc: "Irregular pale lines curve in from every side and gather on one bright point, then the light fades.",
  tags: ["ice", "rune", "line", "gather", "magic", "one-shot"],
  size: [168, 168],
  origin: [84, 140],
  duration: D,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#0c1430", "#162c5c", "#1f4f94", "#2f7fcc", "#58b4ec", "#9bdcff", "#d8f4ff", "#ffffff"],
    seed: 3,
  },
};

// x0,y0 where the line starts. bow bends it off the straight path. wob adds a second kink.
const LINES = [
  { x0: -64, y0: -118, bow: 26, wob: 7, k: 2.2, delay: 0, life: 0.58, w: 3.4 },
  { x0: -36, y0: -124, bow: -20, wob: 9, k: 3.1, delay: 0.05, life: 0.52, w: 2.4 },
  { x0: 8, y0: -126, bow: 18, wob: 6, k: 1.7, delay: 0.08, life: 0.5, w: 3.6 },
  { x0: 46, y0: -116, bow: -28, wob: 8, k: 2.6, delay: 0.02, life: 0.56, w: 2.8 },
  { x0: 68, y0: -82, bow: 14, wob: 10, k: 1.9, delay: 0.1, life: 0.48, w: 2.2 },
  { x0: -68, y0: -74, bow: -22, wob: 7, k: 2.8, delay: 0.06, life: 0.54, w: 3.1 },
  { x0: 28, y0: -96, bow: 12, wob: 11, k: 3.4, delay: 0.12, life: 0.46, w: 2 },
  { x0: -18, y0: -108, bow: -14, wob: 8, k: 2.1, delay: 0.14, life: 0.44, w: 2.6 },
  { x0: 58, y0: -48, bow: -16, wob: 6, k: 1.5, delay: 0.04, life: 0.5, w: 2.3 },
  { x0: -52, y0: -46, bow: 18, wob: 5, k: 2.4, delay: 0.16, life: 0.42, w: 1.8 },
];

function at(q, u) {
  const x = q.x0 + (FX - q.x0) * u;
  const y = q.y0 + (FY - q.y0) * u;
  const dx = FX - q.x0, dy = FY - q.y0, len = Math.hypot(dx, dy) || 1;
  const bow = Math.sin(u * Math.PI) * q.bow + Math.sin(u * q.k * Math.PI) * q.wob;
  return [x + (-dy / len) * bow, y + (dx / len) * bow];
}

function strand(p, q, t, C, live) {
  const age = t - q.delay;
  if (age <= 0 || live < 0.04) return;
  const u = ease.outCubic(clamp(age / q.life));
  if (u <= 0.02) return;
  const span = 0.42 + 0.2 * (1 - u);
  const length = Math.hypot(q.x0 - FX, q.y0 - FY);
  const samples = Math.max(32, Math.ceil(span * length * 1.4));
  for (let i = 0; i <= samples; i++) {
    const v = i / samples;
    const s = Math.max(0, u - span * (1 - v));
    const [x, y] = at(q, s);
    const [x2, y2] = at(q, Math.min(1, s + 0.04));
    const tx = x2 - x, ty = y2 - y, len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len, ny = tx / len;
    const n = Math.max(0, Math.round(q.w * Math.pow(v, 0.7) * live));
    const body = v > 0.82 ? WHITE : v > 0.55 ? C[6] : v > 0.28 ? C[4] : C[2];
    for (let o = -n; o <= n; o++) {
      const px = x + nx * o, py = y + ny * o;
      if (Math.abs(px) > 76 || py < -130 || py > 8) continue;
      const edge = n > 1 && Math.abs(o) === n && v > 0.6;
      p.px(px, py, edge ? WHITE : body);
    }
  }
  const [hx, hy] = at(q, u);
  if (u < 0.96) {
    p.dot(hx, hy, WHITE, 1);
    p.glow(hx, hy, 5, C[5], 0.22 * live);
  }
}

export function draw(p, t, o) {
  if (t >= GONE) return;
  const C = fit(o.palette, 8);
  const live = t < 0.78 ? 1 : 1 - ease.inQuad(clamp((t - 0.78) / 0.32));
  if (live < 0.03) return;
  for (const q of LINES) strand(p, q, t, C, live);
  const arrived = clamp((t - 0.34) / 0.28);
  if (arrived > 0) {
    const flash = arrived < 0.35 ? 1 : 1 - (arrived - 0.35) / 0.65;
    if (t < 0.5) p.circle(FX, FY, 4 + 3 * flash, WHITE);
    else p.circle(FX, FY, 3 * live, C[6]);
    p.glow(FX, FY, 18, C[5], 0.45 * live);
    p.glow(FX, 0, 16, C[4], 0.22 * live);
  }
}

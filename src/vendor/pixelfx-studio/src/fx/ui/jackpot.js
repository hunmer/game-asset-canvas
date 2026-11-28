// Violet particles. They burst out of one point in every direction and thin away.
import { fit, clamp, ease, rand, WHITE, TAU } from "../../core/index.js";

export const meta = {
  name: "Violet pop",
  desc: "Purple particles burst out of a point in every direction, near ones and far ones together, then thin away.",
  tags: ["ui", "violet", "particle", "burst", "magic", "sparkle", "one-shot"],
  size: [140, 128],
  origin: [70, 112],
  duration: 1.4,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#2a0848", "#5a18a0", "#9040e0", "#c070ff", "#e8b0ff", "#f8e4ff", "#ffffff", "#ffffff"],
    seed: 5,
  },
};

const CY = -46, GONE = 1.32, N = 32;

export function draw(p, t, o) {
  if (t >= GONE) return;
  const C = fit(o.palette, 8), seed = o.seed ?? 1;
  const live = t < 0.85 ? 1 : 1 - ease.inQuad(clamp((t - 0.85) / 0.42));
  if (live <= 0.02) return;

  if (t < 0.06) p.disc(0, CY, 5, WHITE, 1);
  else if (t < 0.14) p.disc(0, CY, 3, C[4], 1);
  p.glow(0, CY, 14, C[3], 0.22 * live);

  for (let i = 0; i < N; i++) {
    const delay = (i % 4) * 0.02;
    const age = t - delay;
    if (age <= 0) continue;
    const life = 0.45 + rand(i, seed, 1) * 0.4;
    if (age >= life) continue;
    const u = age / life;
    // even steps around the circle, plus a little jitter, so the spray covers 360
    const a = (i / N) * TAU + (rand(i, seed, 2) - 0.5) * 0.35;
    const reach = 10 + rand(i, seed, 3) * 44;
    const dist = reach * ease.outCubic(u);
    const c = Math.cos(a), s = Math.sin(a);
    const x = c * dist;
    const y = CY + s * dist;
    if (Math.abs(x) > 62 || y < -104 || y > 8) continue;
    const k = (1 - ease.inQuad(u)) * live;
    if (k < 0.06) continue;
    const col = u < 0.08 ? WHITE : u < 0.3 ? C[4] : C[2];
    const tail = 3 + rand(i, seed, 4) * 6;
    p.line(x - c * tail * (1 - u * 0.5), y - s * tail * (1 - u * 0.5), x, y, col, k > 0.45 ? 1 : k);
    p.dot(x, y, u < 0.12 ? WHITE : C[3], 1);
    if (i % 6 === 0) p.glow(x, y, 4, C[3], 0.2 * k);
  }
}

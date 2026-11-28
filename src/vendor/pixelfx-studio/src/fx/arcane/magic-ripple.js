// A magical beam ripple. A white-hot ring blows outward from a bright core, then
// two more follow, each thinning from white on the inside to violet on the outside.
import { fit, clamp, ease, rand, WHITE, TAU } from "../../core/index.js";

export const meta = {
  name: "Magic ripple",
  desc: "A white-hot ring of pink light blows outward from a bright core. Two more ripples follow, then they thin and fade.",
  tags: ["arcane", "ripple", "ring", "beam", "magic", "violet", "one-shot"],
  size: [180, 180],
  origin: [90, 132],
  duration: 1.2,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#3a1468", "#7a28c0", "#c040e8", "#ff68e8", "#ffb0f0", "#fff0ff", "#ffffff", "#ffffff"],
    seed: 4,
  },
};

const CY = -36;
const GONE = 1.08;
const WAVES = [
  { delay: 0, life: 0.72, r0: 8, r1: 72, thick: 10, lead: true },
  { delay: 0.16, life: 0.64, r0: 6, r1: 56, thick: 5, lead: false },
  { delay: 0.34, life: 0.5, r0: 10, r1: 40, thick: 3.5, lead: false },
];

function wave(p, t, q, C) {
  const age = t - q.delay;
  if (age <= 0 || age >= q.life) return;
  const u = age / q.life;
  const rad = q.r0 + (q.r1 - q.r0) * ease.outCubic(u);
  const w = Math.max(1.4, q.thick * (1 - u * (q.lead ? 0.5 : 0.7)));
  const k = u < 0.62 ? 1 : 1 - ease.inQuad((u - 0.62) / 0.38);
  if (k < 0.05) return;
  p.ring(0, CY, rad, w, (v, ang) => {
    const hot = Math.cos(ang - 2.3) > 0.2 && u < 0.35;
    if (q.lead && (v < 0.16 || (hot && v < 0.42))) return WHITE;
    if (v < 0.38) return C[5];
    if (v < 0.66) return C[3];
    if (v < 0.84) return C[2];
    return C[1];
  }, (v, ang) => {
    if (k < 0.2 && ((Math.floor(ang * 11) + Math.floor(v * 4)) & 1)) return 0;
    if (v > 0.82 && ((Math.floor(ang * 13) + Math.floor(rad)) & 1)) return 0;
    return 1;
  });
  p.glowRing(0, CY, rad - w * 0.35, Math.max(4, w * 0.7), C[4], 0.32 * k);
}

function core(p, t, C, live) {
  const u = clamp(t / 0.72);
  if (t < 0.1) p.circle(0, CY, 10 * (1 - t / 0.1) + 3, WHITE);
  else if (t < 0.7) p.circle(0, CY, 4 * (1 - (t - 0.1) / 0.6), t < 0.22 ? WHITE : C[5]);
  p.glow(0, CY, 28 * (1 - u * 0.45), C[3], 0.5 * live);
  if (t >= 0.75) return;
  for (let i = 0; i < 4; i++) {
    const a0 = i * 1.7 + t * (5 + i);
    const span = 1.35 + (i % 2) * 0.55;
    const r = 9 + i * 4 + u * 16;
    const w = Math.max(1, (3.2 - i * 0.35) * (1 - u * 0.7));
    p.arc(0, CY, r, w, a0, a0 + span, (along, v) => (v < 0.3 || along < 0.12 ? WHITE : along < 0.5 ? C[5] : C[3]));
  }
}

export function draw(p, t, o) {
  if (t >= GONE) return;
  const C = fit(o.palette, 8), seed = o.seed ?? 1;
  const live = t < 0.78 ? 1 : 1 - ease.inQuad(clamp((t - 0.78) / 0.26));
  if (live <= 0.02) return;

  core(p, t, C, live);
  for (const q of WAVES) wave(p, t, q, C);

  for (let i = 0; i < 16; i++) {
    const delay = (i % 4) * 0.03;
    const age = t - delay;
    const life = 0.4 + rand(i, seed, 1) * 0.28;
    if (age <= 0 || age >= life) continue;
    const u = age / life;
    const a = rand(i, seed, 2) * TAU;
    const dist = (8 + rand(i, seed, 3) * 58) * ease.outCubic(u);
    const x = Math.cos(a) * dist;
    const y = CY + Math.sin(a) * dist;
    if (Math.abs(x) > 82 || y < -122 || y > 40) continue;
    const k = (1 - ease.inQuad(u)) * live;
    if (k < 0.08) continue;
    p.dot(x, y, u < 0.12 ? WHITE : C[4], k > 0.45 ? 1 : k);
    if (i % 5 === 0) p.glow(x, y, 4, C[3], 0.2 * k);
  }
}

// A gold lance. Lines spiral around the column as it drops, then the impact throws
// a wide burst of sparks.
import { fit, clamp, ease, rand, WHITE } from "../../core/index.js";

export const meta = {
  name: "Light lance",
  desc: "A gold column drops from the sky with lines spiraling around it, then bursts into a wide spray of sparks where it hits the ground.",
  tags: ["holy", "light", "beam", "pillar", "gold", "spiral", "strike", "one-shot"],
  size: [148, 160],
  origin: [74, 146],
  duration: 1.15,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#a86810", "#e8a028", "#ffd048", "#ffe478", "#fff2b8", "#fffbe6", "#ffffff", "#ffffff"],
    seed: 2,
  },
};

const TOP = -128, GONE = 1.08;

// One winding strand. `front` draws the near half, the far half is drawn first so the column covers it.
function helix(p, head, tip, phase, rad, C, front) {
  let prev = null;
  for (let y = Math.round(head); y <= tip; y++) {
    const a = phase + y * 0.2;
    const near = Math.sin(a) > 0;
    if (near !== front) {
      prev = null;
      continue;
    }
    const x = Math.cos(a) * rad;
    const col = near ? (Math.sin(a) > 0.55 ? WHITE : C[6]) : C[3];
    if (prev) p.line(prev[0], prev[1], x, y, col, 1);
    if (near && Math.sin(a) > 0.35) p.px(x + (x > 0 ? 1 : -1), y, C[5]);
    prev = [x, y];
  }
}

export function draw(p, t, o) {
  if (t >= GONE) return;
  const C = fit(o.palette, 8), seed = o.seed ?? 1;
  const grow = ease.outExpo(clamp(t / 0.14));
  const live = t < 0.62 ? 1 : 1 - ease.inQuad(clamp((t - 0.62) / 0.42));
  if (live <= 0.02) return;
  const tip = -6;
  const head = TOP + (tip - TOP) * (1 - grow);
  const spin = t * 5;

  for (let s = 0; s < 2; s++) helix(p, head, tip, spin + s * Math.PI, s ? 12 : 8, C, false);

  for (let y = Math.round(head); y <= tip; y++) {
    const u = (y - TOP) / (tip - TOP);
    p.px(-1, y, u > 0.75 ? C[6] : C[5]);
    p.px(0, y, u > 0.55 || t < 0.08 ? WHITE : C[6]);
    p.px(1, y, u > 0.75 ? C[6] : C[5]);
  }
  p.glowLine(0, head, 0, tip, 5, C[5], 0.26 * live);

  for (let s = 0; s < 2; s++) helix(p, head, tip, spin + s * Math.PI, s ? 12 : 8, C, true);
  p.glow(0, (head + tip) / 2, 12, C[4], 0.1 * live);

  if (grow < 0.72) return;
  const bu = clamp((t - 0.1) / 0.5);
  const bk = (1 - ease.inQuad(clamp((t - 0.1) / 0.7))) * live;
  if (bk <= 0.02) return;

  if (t < 0.18) p.disc(0, -8, 14, WHITE, 1);
  else p.disc(0, -8, 8 * bk + 3, C[6], 1);
  p.glow(0, -10, 36, C[5], 0.5 * bk);

  for (let i = 0; i < 40; i++) {
    const delay = rand(i, seed, 1) * 0.06;
    const age = t - 0.1 - delay;
    if (age <= 0) continue;
    const life = 0.5 + rand(i, seed, 2) * 0.34;
    if (age >= life) continue;
    const u = age / life;
    const a = -Math.PI * rand(i, seed, 3);
    const dist = (22 + rand(i, seed, 4) * 48) * ease.outQuart(u);
    const lift = Math.sin(Math.min(1, u * 1.15) * Math.PI) * (14 + rand(i, seed, 5) * 36);
    const c = Math.cos(a), s = Math.sin(a);
    const x = c * dist;
    const y = -6 + s * dist * 0.72 - lift * 0.45;
    if (y > 1 || Math.abs(x) > 66 || y < -96) continue;
    const k = (1 - ease.inQuad(u)) * bk;
    if (k < 0.06) continue;
    const tail = 8 + rand(i, seed, 6) * 12;
    const col = u < 0.08 ? WHITE : u < 0.28 ? C[6] : C[4];
    p.line(x - c * tail * (1 - u * 0.4), y - s * tail * 0.4, x, y, col, k > 0.35 ? 1 : k);
    p.dot(x, y, u < 0.1 ? WHITE : C[6], 1);
    if (i % 3 === 0) p.dot(x + (x > 0 ? 1 : -1), y, C[5], 1);
    if (i % 4 === 0) p.glow(x, y, 7, C[5], 0.32 * k);
  }

  const gw = Math.round((12 + 26 * ease.outQuad(clamp(bu / 0.35))) * (0.45 + 0.55 * bk));
  for (let x = -gw; x <= gw; x++) {
    if (Math.abs(x) > 64) continue;
    const u = Math.abs(x) / Math.max(1, gw);
    p.px(x, 0, u < 0.25 ? WHITE : C[6]);
    if (u < 0.45) p.px(x, -1, C[5]);
  }
  p.glow(0, 0, Math.min(36, gw * 0.55), C[5], 0.4 * bk);
}

// Multi-hit damage. Each number in `hits` punches out of the same impact, white for a
// frame, then drifts up and apart and fades. The last hit lands a size bigger.
import { fit, clamp, smooth, ease, rand, scale, WHITE } from "../../core/index.js";
import { spell, drawWord } from "./_lib.js";

export const meta = {
  name: "Multi damage",
  desc: "Damage numbers pop out of one hit in sequence, each white for a frame, then rise apart and fade. The last hit lands bigger. `hits` is the list of amounts.",
  tags: ["ui", "damage", "number", "multi", "combo", "combat", "text", "one-shot"],
  size: [120, 128],
  origin: [60, 108],
  duration: 1.7,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#1a0508", "#4a0b12", "#8c1420", "#d42a2e", "#ff5a4a", "#ff9a86", "#ffd8cc", "#ffffff"],
    hits: [12, 18, 27, 36],
    seed: 3,
  },
};

const LIFE = 0.7, RISE = 44, GONE = 1.66;

function amounts(hits) {
  const raw = Array.isArray(hits) ? hits : String(hits ?? "").split(/[^0-9]+/);
  const nums = [];
  for (const v of raw) {
    const n = Math.round(Number(v));
    if (n > 0 && n < 100000) nums.push(n);
    if (nums.length === 8) break;
  }
  return nums.length ? nums : [12, 18, 27, 36];
}

export function draw(p, t, o) {
  if (t >= GONE) return;
  const C = fit(o.palette, 8), seed = o.seed ?? 1;
  const list = amounts(o.hits);
  const n = list.length;
  const stagger = n <= 1 ? 0 : Math.min(0.16, 0.92 / (n - 1));
  const SHADOW = scale(C[0], 0.5);

  for (let i = 0; i < n; i++) {
    const age = t - i * stagger;
    if (age < 0) continue;
    const last = i === n - 1 && n > 1;
    const life = last ? LIFE + 0.08 : LIFE;
    if (age >= life) continue;
    const side = i % 2 ? 1 : -1;
    const slot = side * (6 + (i % 3) * 7 + rand(i, seed, 1) * 4);
    const k = ease.outQuad(clamp(age / 0.22));
    const x = slot * k;
    const y = -6 - RISE * ease.outSine(clamp(age / 0.62));
    const a = 1 - smooth(life - 0.22, life - 0.02, age);
    if (a <= 0.02) continue;
    const flash = age < 0.045 ? 1 : age < 0.09 ? 0.45 : 0;
    const base = last ? 2.5 : 2;
    const sc = Math.min(base, 40 / Math.max(1, spell(String(list[i])).w)) * (age < 0.05 ? 1.3 : 1);
    const word = spell(String(list[i]));
    const W = word.w * sc, H = word.h * sc;
    const x0 = x - W / 2, y0 = y - H;
    const items = [];
    for (const L of word.letters) if (L.g) items.push({ g: L.g, x: x0 + L.x * sc, y: y0, sx: sc, sy: sc, a, flash });
    drawWord(p, items, {
      fill: last ? [C[4], C[5], C[6], C[7]] : [C[3], C[4], C[5], C[6]],
      edge: WHITE,
      under: C[2],
      outline: C[0],
      ow: 1,
      shadow: SHADOW,
    });
    p.glow(x, y0 + H / 2, last ? 16 : 12, C[4], (0.16 + (flash ? 0.28 : 0)) * a);

    // a short burst of sparks as this hit's number leaves the impact
    if (age < 0.22) {
      const u = age / 0.22, fade = (1 - u) * (1 - u);
      for (let s = 0; s < 4; s++) {
        const ang = -Math.PI / 2 + (rand(i, seed, s + 2) - 0.5) * 1.5;
        const d = (6 + rand(i, seed, s + 6) * 10) * ease.outQuad(u);
        const sx = x * 0.4 + Math.cos(ang) * d * 0.55;
        const sy = -6 + Math.sin(ang) * d;
        p.dot(sx, sy, u < 0.35 ? WHITE : C[5], fade);
      }
      if (u < 0.45) p.glow(x * 0.3, -6, 8, C[5], 0.3 * (1 - u / 0.45));
    }
  }
}

// A volley of sky bolts. Each one cracks down from a violet crown, hits white, and blows
// a cyan ring and a spray of sparks across the ground.
import { Rng, fit, clamp, ease, rand, WHITE, TAU } from "../../core/index.js";
import { zigzag, stroke, VOLT } from "./_lib.js";

export const meta = {
  name: "Sky bolts",
  desc: "Three bolts crack down from violet crowns in the sky. Each hits white, then a cyan ring and sparks blow across the ground.",
  tags: ["lightning", "storm", "bolt", "strike", "sky", "combat", "one-shot"],
  size: [220, 200],
  origin: [110, 156],
  duration: 1.2,
  loop: false,
  fps: 30,
  bg: "dark",
  options: { palette: VOLT, seed: 4 },
};

const STRIKES = [
  { t: 0.04, x: -48 },
  { t: 0.18, x: 4 },
  { t: 0.3, x: 46 },
];
const TOP = -118, LIFE = 0.58, GONE = 1.12;
const VIOLET = ["#3a1058", "#6820a0", "#a050d8", "#c880f0", "#e4b8ff", "#f6e4ff", "#ffffff", "#ffffff"];

function bolt(seed, x) {
  return zigzag(new Rng(seed), x + rand(seed, 1) * 8 - 4, TOP, x, -1, 0.16, 0.42, 1);
}
function crown(seed, x) {
  const R = new Rng(seed + 90), paths = [];
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.48;
    const L = 16 + (i % 2) * 12;
    paths.push(...zigzag(R, x, TOP + 6, x + Math.cos(a) * L, TOP + 6 + Math.sin(a) * L * 0.85, 0.38, 0.55, 0.65).paths);
  }
  return { paths };
}

function impact(p, x, age, C) {
  const u = clamp(age / 0.42), k = 1 - u;
  if (k <= 0.04) return;
  const rad = 5 + ease.outCubic(clamp(u / 0.45)) * 18;
  if (u < 0.55) p.ring(x, -1, rad, 1.3, u < 0.12 ? WHITE : C[6], 1);
  if (u < 0.28) {
    p.disc(x, -3, 5, WHITE, 1);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU, L = 5 + (1 - u / 0.28) * 7;
      const yy = -2 + Math.sin(a) * L * 0.4;
      if (yy > 1) continue;
      p.line(x, -2, x + Math.cos(a) * L, yy, i % 2 ? WHITE : C[6], 1);
    }
  }
  p.glow(x, -4, 16, C[5], 0.4 * k);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.2, d = 3 + ease.outQuad(u) * (8 + rand(i, x, 2) * 16);
    const yy = -2 + Math.sin(a) * d * 0.35;
    if (yy > 1) continue;
    p.dot(x + Math.cos(a) * d, yy, i % 3 ? C[6] : WHITE, k);
  }
}

export function draw(p, t, o) {
  if (t >= GONE) return;
  const C = fit(o.palette, 8), V = fit(VIOLET, 8), seed = o.seed ?? 1;
  for (let i = 0; i < STRIKES.length; i++) {
    const s = STRIKES[i], age = t - s.t;
    if (age <= 0 || age >= LIFE) continue;
    const grow = ease.outQuad(clamp(age / 0.07));
    const k = age < 0.22 ? 1 : 1 - ease.inQuad(clamp((age - 0.22) / 0.32));
    const hero = age < 0.055;
    stroke(p, crown(seed + i * 17, s.x), k * 0.85, V, 1, { light: 0.22, a: k });
    stroke(p, bolt(seed + i * 17, s.x), k, C, 1, { hero, upTo: grow, light: hero ? 0.45 : 0.22, core: hero ? 1.4 : 0 });
    if (grow > 0.92) impact(p, s.x, age - 0.06, C);
  }
}

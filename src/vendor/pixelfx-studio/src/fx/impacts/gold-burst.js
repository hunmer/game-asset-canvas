// A blow that throws gold light. A white core and a ring slam open, then uneven rays
// shoot out in every direction, hold, and pull back to nothing.
import { fit, clamp, ease, rand, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Gold burst",
  desc: "A strike flashes white and throws uneven gold rays out in every direction. A ring opens with them, then the rays pull back and the light dies.",
  tags: ["impact", "hit", "gold", "light", "rays", "burst", "combat", "one-shot"],
  size: [140, 128],
  origin: [52, 100],
  duration: 0.7,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: ["#a86818", "#e09a28", "#ffc840", "#ffe070", "#fff0a8", "#fff8d4", "#fffdf2", "#ffffff"],
    seed: 3,
  },
};

const HX = 16, HY = -22, GONE = 0.64;
const STAND = { crouch: 2, fx: 10, fy: -21, bx: 8, by: -21, ffx: 6, fbx: -6 };
const COCK = { crouch: 3, lean: -4, fx: -4, fy: -18, bx: 10, by: -26, ffx: 8, fbx: -7 };
const HIT = { crouch: 2, lean: 5, fx: 14, fy: -21, bx: -2, by: -22, ffx: 11, fbx: -8, toeB: true };
export const act = {
  target: { x: 48 },
  poses: [
    [-0.28, STAND],
    [-0.1, COCK],
    [0, HIT, "snap"],
    [0.1, HIT],
    [0.4, { ...HIT, lean: 2, fx: 12, fy: -21 }],
    [0.7, STAND],
  ],
  hits: [{ t: 0.02, stop: 0.1, shake: 0.16, amp: 2.4, push: 3.2, straw: 16, y: -22 }],
};

function raysOf(seed) {
  const rays = [];
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (rand(i, seed, 1) - 0.5) * 0.42;
    const long = rand(i, seed, 2) > 0.4;
    rays.push({
      a,
      L: long ? 30 + rand(i, seed, 3) * 16 : 8 + rand(i, seed, 4) * 10,
    });
  }
  return rays;
}

function ray(p, a, L, C, hot) {
  const c = Math.cos(a), s = Math.sin(a);
  const inner = 4;
  for (let d = inner; d <= L; d++) {
    const y = HY + s * d;
    if (y > 1) break;
    const u = (d - inner) / Math.max(1, L - inner);
    const col = hot || u < 0.14 ? WHITE : u < 0.4 ? C[6] : u < 0.7 ? C[5] : C[4];
    const x = HX + c * d;
    p.px(x, y, col);
    if (u < 0.18) p.px(x - s, y + c, WHITE);
  }
}

export function draw(p, t, o) {
  if (t >= GONE) return;
  const C = fit(o.palette, 8), seed = o.seed ?? 1;
  const reach = ease.outExpo(clamp(t / 0.09));
  const live = t < 0.16 ? 1 : 1 - ease.inQuad(clamp((t - 0.16) / 0.44));
  if (live <= 0.02) return;
  const hot = t < 0.05;

  const rays = raysOf(seed);
  for (const r of rays) {
    const len = r.L * reach * (0.2 + 0.8 * live);
    if (len < 4) continue;
    ray(p, r.a, len, C, hot);
    if (r.L > 24 && live > 0.45) {
      const c = Math.cos(r.a), s = Math.sin(r.a);
      let tip = len * 0.8;
      if (s > 0.05) tip = Math.min(tip, (1 - HY) / s);
      if (tip > 8) p.glowLine(HX + c * 5, HY + s * 5, HX + c * tip, HY + s * tip, 3, C[5], 0.14 * live);
    }
  }

  const rr = 8 + ease.outCubic(clamp(t / 0.16)) * 14;
  if (t < 0.14) p.ring(HX, HY, rr, 1, t < 0.06 ? WHITE : C[5], 1);
  p.glow(HX, HY, 16 + reach * 14, hot ? WHITE : C[6], (hot ? 0.5 : 0.28) * live);

  const cr = hot ? 6 : 3.2 * live;
  if (cr > 1) {
    p.disc(HX, HY, cr, hot ? WHITE : C[6], 1);
    p.disc(HX, HY, Math.max(1, cr * 0.45), WHITE, 1);
  }
  p.glow(HX, HY, 12, WHITE, (hot ? 0.4 : 0.18) * live);

  // light on the floor, solid pixels, not a dithered disc
  const gw = Math.round((6 + reach * 16) * (0.35 + 0.65 * live));
  p.glow(HX, 0, gw * 0.7, C[6], 0.4 * live);
  for (let x = -gw; x <= gw; x++) {
    const u = Math.abs(x) / Math.max(1, gw);
    p.px(HX + x, 0, u < 0.35 ? WHITE : C[6]);
    if (u < 0.55) p.px(HX + x, -1, u < 0.25 ? WHITE : C[5]);
  }

  // a few specks racing out along the long rays
  for (let i = 0; i < rays.length; i += 2) {
    const age = t - rand(i, seed, 5) * 0.04;
    if (age <= 0 || age > 0.32) continue;
    const u = age / 0.32;
    const d = 8 + rays[i].L * ease.outQuad(u) * 0.85;
    const a = rays[i].a;
    const y = HY + Math.sin(a) * d;
    if (y > 1) continue;
    p.dot(HX + Math.cos(a) * d, y, u < 0.25 ? WHITE : C[6], 1 - u);
  }
}

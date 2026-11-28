// A gold crescent bursts up from the ground. Both feet leave the ring and sweep
// to a crown, while orbs and sparks rise and the light fades.
import { fit, cycle, ease, clamp, WHITE, TAU } from "../../core/index.js";
import { GOLD } from "./_lib.js";

const D = 1.4;
const GONE = 1.26;
const CY = -48;
const A0 = 1.85;
const A1 = TAU + 1.25;
const MID = (A0 + A1) / 2;

export const meta = {
  name: "Luminescence",
  desc: "A gold crescent bursts up from a glittering ring on the ground, both ends sweeping to a crown. Orbs and sparks rise with it, then the light fades.",
  tags: ["holy", "gold", "ring", "crescent", "burst", "light", "sparkle", "one-shot"],
  size: [164, 168],
  origin: [82, 142],
  duration: D,
  loop: false,
  fps: 30,
  bg: "dark",
  options: { palette: GOLD, seed: 4 },
};

function liveAt(t) {
  if (t >= GONE) return 0;
  return t < 0.9 ? 1 : 1 - ease.inQuad(clamp((t - 0.9) / 0.32));
}

function crescent(p, C, t, live) {
  const grow = ease.outExpo(clamp(t / 0.42));
  if (grow < 0.03) return;
  const left = A0 + (MID - A0) * grow;
  const right = A1 - (A1 - MID) * grow;
  const foot = (u, v, head) => {
    if (head || v < 0.22) return WHITE;
    if (v < 0.5) return C[6];
    if (v < 0.75) return C[4];
    return C[2];
  };
  p.arc(0, CY, 50, (u) => (1.3 + 4.4 * u) * live, A0, left, (u, v) => foot(u, v, u > 0.72));
  p.arc(0, CY, 50, (u) => (1.3 + 4.4 * (1 - u)) * live, right, A1, (u, v) => foot(u, v, u < 0.28));
  for (const a of [left, right]) {
    const x = Math.cos(a) * 50, y = CY + Math.sin(a) * 50;
    p.circle(x, y, 2.2, WHITE);
    p.glow(x, y, 8, C[5], 0.4 * live);
  }
  if (grow > 0.35) p.glow(0, CY - 36 * grow, 12, C[4], 0.18 * live);
}

function groundRing(p, C, t, live) {
  const RX = 56, SY = 0.28, ry = RX * SY;
  const travel = (t / D) * 14;
  const twinkle = (t / D) * TAU * 2;
  p.shade(-RX - 2, -ry - 2, RX + 2, ry + 2, (x, y, o) => {
    const nx = x / RX, ny = y / ry, d = Math.hypot(nx, ny);
    if (Math.abs(d - 1) > 0.038) return;
    const ang = Math.atan2(ny, nx);
    if (Math.floor(ang * 24 + travel) % 7 === 0) return;
    if (live < 0.65 && ((Math.floor(ang * 8) + Math.floor(x)) & 1)) return;
    const tw = Math.sin(ang * 18 + twinkle);
    o.c = tw > 0.3 ? WHITE : tw > -0.25 ? C[6] : C[4];
  });
  p.glow(0, 1, 22, C[4], 0.3 * live);
  if (t < 0.1) {
    p.circle(0, 2, 7 * (1 - t / 0.1) + 2, WHITE);
    p.glow(0, 2, 16, C[5], 0.55);
  }
}

function motes(p, t, C, seed, live) {
  cycle(t, D, 32, seed, (g) => g.range(0.7, 1.25), (age, life, r) => {
    const u = age / life;
    const x0 = r.range(-52, 52);
    const sway = r.range(4, 12);
    const freq = r.range(1.1, 2.8);
    const phase = r.range(0, TAU);
    const x = x0 + Math.sin(u * freq * Math.PI + phase) * sway;
    const y = r.range(-18, 4) - u * r.range(30, 96) + Math.sin(u * 4 + phase) * r.range(2, 5);
    if (Math.abs(x) > 74 || y < -128 || y > 10) return;
    const k = Math.min(1, u * 4) * (1 - Math.max(0, (u - 0.78) / 0.22)) * live;
    if (k < 0.08) return;
    const kind = r.int(0, 4);
    const c = r.chance(0.28) ? C[3] : r.chance(0.45) ? WHITE : C[5];
    if (kind <= 1) {
      p.circle(x, y, kind === 0 ? 2.1 : 1.3, c);
      p.glow(x, y, 4, C[4], 0.2 * k);
    } else if (kind === 2) {
      p.px(x, y, WHITE);
      p.px(x - 2, y, C[5]);
      p.px(x + 2, y, C[5]);
      p.px(x, y - 2, C[6]);
      p.px(x, y + 2, C[4]);
      p.glow(x, y, 4, C[4], 0.18 * k);
    } else if (kind === 3) {
      const x2 = x - Math.cos(phase) * 4, y2 = y + 3;
      p.line(x2, y2, x, y, c, k > 0.4 ? 1 : k);
      p.dot(x, y, WHITE, 1);
    } else {
      p.dot(x, y, c, k > 0.35 ? 1 : k);
    }
  });
}

export function drawBack(p, t, o) {
  const live = liveAt(t);
  if (live <= 0) return;
  groundRing(p, fit(o.palette, 8), t, live);
}

export function draw(p, t, o) {
  const live = liveAt(t);
  if (live <= 0) return;
  const C = fit(o.palette, 8);
  crescent(p, C, t, live);
  motes(p, t, C, o.seed ?? 1, live);
}

// LEVEL UP! rising into place: the whole word flies up from below trailing ghost copies and speed
// lines, slams to a stop with a squash and a flash, holds with a wrapping glow while a shine band
// sweeps it, blinks hard off and on four times, then flares white and bursts into big flying stars.
import { fit, clamp, seg, smooth, ease, rand, scale, TAU, WHITE } from "../../core/index.js";
import { spell, drawWord } from "./_lib.js";

export const meta = {
  name: "Level up rise",
  desc: "LEVEL UP! flies up from below on speed lines, slams to a stop with a squash and flash, holds through a shine, blinks off and on four times, then flares and bursts into sparkles.",
  tags: ["ui", "level", "reward", "text", "rise", "one-shot"],
  size: [176, 108],
  origin: [88, 74],
  duration: 3,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#2a1405", "#5c3008", "#9a5a0e", "#d48e18", "#f5b92c", "#ffde5e", "#fff4bc", "#ffffff"],
    text: "LEVEL UP!",
    seed: 3,
  },
};

// rise done, shine sweep, blink phase, blink over (white flare), burst span
const RISE = 0.7, SHINE = 1.08, BLINK = 1.66, POP = 2.3, PER = 0.16, BURST = 0.6;
const BASE = -32; // the word's baseline at rest
const SC = 3; // px per font pixel

function sparkle(p, x, y, arm, c, tip, k) {
  if (arm <= 0.3 || k <= 0.12) return; // below this a star is just a dirty pixel
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 1; j <= arm; j++) p.dot(x + ca * j, y + sa * j, j > arm * 0.6 ? c : tip, k * (1 - j / (arm + 1)));
    if (arm > 2) p.dot(x + ca * arm, y + sa * arm, c, k);
  }
  p.dot(x, y, tip, k);
}

// where the word's baseline sits and how it is stretched at time t
function wordAt(t) {
  const k = clamp(t / RISE), rise = Math.pow(1 - k, 1.8); // slow to leave the foot of the canvas
  let y = BASE + 34 * rise, sx = SC, sy = SC, flash = 0;
  if (t < RISE) {
    // flying up: smeared tall and thin, the whole trip readable
    sy = SC * (1 + 0.28 * rise);
    sx = SC * (1 - 0.11 * rise);
  } else {
    // landed: a squash that springs back
    const sq = Math.exp(-(t - RISE) * 9);
    sx = SC * (1 + 0.2 * sq);
    sy = SC * (1 - 0.2 * sq);
    if (t - RISE < 0.07) flash = 1 - (t - RISE) / 0.07;
  }
  return { y, sx, sy, flash, flying: t < RISE, a: clamp(t / 0.05) };
}

// the blink schedule: hard on/off, four beats, a white flare to end
function blinkAlpha(t) {
  if (t < BLINK) return { a: 1, flash: 0 };
  if (t >= POP - 0.06) return { a: 1, flash: 1 };
  const u = t - BLINK, ph = (u % PER) / PER;
  if (ph < 0.55) return { a: 1, flash: Math.max(0, 1 - ph * 5) * 0.5 };
  return { a: 0, flash: 0 }; // gone for a snap: a clean blink, not a dissolve
}

// vertical speed lines chasing the word up, clustered and swaying
function lines(p, C, t, wHalf) {
  const k = clamp(t / RISE);
  if (t > RISE + 0.16) return;
  const fade = 1 - Math.max(0, (t - RISE) / 0.16), lift = 1 - Math.pow(1 - k, 1.8);
  for (let i = 0; i < 11; i++) {
    const x = (Math.pow(rand(i, 1), 1.4) - 0.5) * 2 * (wHalf + 6) + Math.sin(t * 24 + i * 2.1) * 1.2;
    const yTop = BASE + 34 - 34 * lift + 3 + rand(i, 3) * 10; // hangs below the flying word
    const len = 11 + rand(i, 2) * 9;
    const a = (0.35 + 0.55 * rand(i, 4)) * clamp(k * 4) * fade;
    p.line(x, yTop + len, x, yTop, (u) => (u < 0.25 ? C[6] : u < 0.65 ? C[5] : C[4]), (u) => a * (u < 0.15 ? u / 0.15 : Math.pow(1 - (u - 0.15) / 0.85, 0.7)));
  }
}

export function draw(p, t, o) {
  const C = fit(o.palette, 8), word = spell(o.text), SHADOW = scale(C[0], 0.5);
  const X0 = (-word.w * SC) / 2, right = X0 + word.w * SC, TY = BASE - word.h * SC;
  const W = wordAt(t), B = blinkAlpha(t);
  const alive = t < POP && W.a > 0;

  const st = () => ({ fill: [C[3], C[4], C[5], C[6]], edge: WHITE, under: C[2], outline: C[0], ow: 2, shadow: SHADOW, shineY: TY, glint: C[6] });
  const items = (Wv, aMul, flash) => {
    const arr = [];
    for (const L of word.letters) {
      if (!L.g) continue;
      const w = L.w * Wv.sx;
      arr.push({ g: L.g, x: X0 + L.x * SC + (L.w * SC - w) / 2, y: Wv.y - word.h * Wv.sy, sx: Wv.sx, sy: Wv.sy, a: Wv.a * aMul, flash });
    }
    return arr;
  };

  // a wrapping glow that breathes round the held word
  const hold = smooth(RISE + 0.08, RISE + 0.25, t) * (1 - smooth(POP - 0.35, POP, t));
  if (hold > 0 && alive && B.a > 0) {
    p.glow(0, TY + 10, 30, C[5], (0.13 + 0.1 * Math.sin((t - RISE) * 7)) * hold);
    p.glow(0, TY + 9, 20, C[6], (0.09 + 0.07 * Math.sin((t - RISE) * 7 + 1)) * hold);
  }

  if (alive && B.a > 0) {
    // ghost trails while the word is still flying up
    if (W.flying) {
      for (const [dt, ga] of [[0.13, 0.12], [0.08, 0.2], [0.04, 0.32]]) {
        const G = wordAt(Math.max(0, t - dt));
        if (!G.flying && t - dt < RISE) continue;
        drawWord(p, items(G, ga, 0), { ...st(), fill: [C[3], C[3], C[4], C[4]] });
      }
    }
    const sh = seg(t, SHINE, SHINE + 0.38), shine = sh > 0 && sh < 1 ? X0 - 14 + (right - X0 + 30) * ease.inOutSine(sh) : null;
    // the word reads a touch brighter just after the band has swept past
    const swept = t > SHINE + 0.38 && t < SHINE + 0.6 ? 0.35 * (1 - (t - SHINE - 0.38) / 0.22) : 0;
    drawWord(p, items(W, B.a, Math.max(W.flash, B.flash, swept)), { ...st(), shine });
    if (shine !== null && shine > X0 - 6 && shine < right + 6) {
      p.glowLine(shine, TY, shine + 8.4, BASE, 13, C[6], 0.4);
      p.line(shine - 5, BASE + 3, shine + 4, TY - 3, () => WHITE, (u) => 0.3 * Math.sin(Math.min(Math.max(u, 0.001), 0.999) * Math.PI));
    }
    // a glint where the band leaves the word
    const g = (t - SHINE - 0.32) / 0.28;
    if (g > 0 && g < 1 && t < BLINK) sparkle(p, right - 2, TY + 1, 7 * Math.sin(g * Math.PI), C[6], WHITE, 0.7);
  }

  lines(p, C, t, right - X0 > 0 ? (right - X0) / 2 : 40);

  // twinkle stars round the held word
  for (let i = 0; i < 7; i++) {
    const t0 = RISE + 0.2 + rand(i, 11) * 0.85;
    const u = (t - t0) / 0.5;
    if (u > 0 && u < 1 && t < POP - 0.3 && B.a > 0)
      sparkle(p, (rand(i, 12) - 0.5) * 2 * (right - X0) * 0.6, TY + rand(i, 13) * 24 - 3, 2 + rand(i, 14) * 3.5, C[6], WHITE, Math.sin(u * Math.PI) * 0.95);
  }

  if (t >= POP) {
    // the burst: a big star on every letter, a spray of sparks with tails, a lingering glow
    const u = (t - POP) / BURST;
    if (u < 1) {
      const fly = ease.outQuad(u) * BURST;
      word.letters.forEach((L, i) => {
        if (!L.g) return;
        const cx = X0 + (L.x + L.w / 2) * SC, cy = BASE - word.h * SC / 2 + (rand(i, 20) - 0.5) * 10;
        const arm = (12 + rand(i, 21) * 3) * Math.pow(1 - u, 1.05);
        sparkle(p, cx, cy, arm, C[6], WHITE, 1 - u * 0.35);
        p.glow(cx, cy, arm * 1.4, C[5], 0.3 * (1 - u)); // a halo round each big star
        const an = rand(i, 25) * TAU, sp = 20 + rand(i, 26) * 26;
        const dx = Math.cos(an) * sp * fly, dy = clamp(Math.sin(an) * sp * fly * 0.5 - 10 * u * u, -14, 18);
        sparkle(p, cx + dx, cy + dy, (3 + rand(i, 27) * 2) * Math.pow(1 - u, 1.1), C[5], C[7], 1 - u);
        if (u > 0.15) sparkle(p, cx + dx * 0.72, cy + dy * 0.72 - 2, (2 + rand(i, 28) * 1.5) * Math.pow(1 - u, 1.3), C[4], C[6], 0.45 * (1 - u)); // tail
      });
      for (let i = 0; i < 8; i++) {
        const an = rand(i, 30) * TAU, sp = 30 + rand(i, 31) * 44;
        const x0 = Math.cos(an) * (right - X0) * 0.42, y0 = BASE - word.h * SC / 2 + Math.sin(an) * 11;
        const dx = Math.cos(an) * sp * fly, dy = clamp(Math.sin(an) * sp * fly * 0.5 - 12 * u * u, -14, 18);
        sparkle(p, x0 + dx, y0 + dy, (2 + rand(i, 32) * 3) * Math.pow(1 - u, 1.05), C[5], C[7], 1 - u);
        if (u > 0.15 && u < 0.75) p.dot(x0 + dx * 0.7, y0 + dy * 0.7, C[4], 0.35 * (1 - u)); // tail
      }
      p.glow(0, BASE - 10, 40 * Math.pow(1 - u, 0.7), C[5], 0.4 * (1 - u));
    }
  } else if (t >= POP - 0.06) {
    // the white flare frame
    p.glow(0, BASE - 10, 52, C[6], 0.55);
  }
}

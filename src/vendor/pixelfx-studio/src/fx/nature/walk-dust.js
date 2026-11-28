// Walk dust. Two footsteps a loop: each plant kicks a soft sand puff and a few grit
// specks back along the ground. The puff swells, rolls behind the heel and thins out.
import { fit, clamp, ease, rand, wrap, fly } from "../../core/index.js";

export const meta = {
  name: "Walk dust",
  desc: "Footsteps kick sand puffs and grit back along the ground. Two steps a loop, trailing behind a character walking right.",
  tags: ["nature", "dust", "walk", "footstep", "ground", "sand", "loop"],
  size: [96, 56],
  origin: [62, 40],
  duration: 0.8,
  loop: true,
  fps: 30,
  bg: "ground",
  options: {
    palette: ["#8a6848", "#c4a078", "#e4c4a0", "#f6dcc0", "#ffe8d0", "#fff4e8", "#fffaf4", "#ffffff"],
    seed: 4,
  },
};

const D = meta.duration;
// a short walk: plant, pass, plant, pass. Hands stay near the body so the arms don't stretch.
const WALK = { turn: 0.2, lean: 2 };
const C1 = { ...WALK, crouch: 1, ffx: 8, ffy: 0, fbx: -10, fby: -2, toeB: true, fx: 6, fy: -21, bx: 10, by: -20 };
const P1 = { ...WALK, crouch: 2, ffx: 2, ffy: 0, fbx: 1, fby: -8, fx: 8, fy: -21, bx: 8, by: -21 };
const C2 = { ...WALK, crouch: 1, ffx: -10, ffy: -2, toeF: true, fbx: 8, fby: 0, fx: 10, fy: -20, bx: 6, by: -21 };
const P2 = { ...WALK, crouch: 2, ffx: 1, ffy: -8, fbx: 2, fby: 0, fx: 8, fy: -21, bx: 8, by: -21 };
export const act = {
  poses: [[0, C1], [0.2, P1], [0.4, C2], [0.6, P2], [0.8, C1]],
};

// where each foot plants, in local px. Dust is left on the ground and the walk moves on.
const STEPS = [
  { t: 0, x: 7 },
  { t: 0.4, x: 9 },
];

// Stay the light sand color while fading: drop pixels instead of turning them translucent grey.
const soft = (k) => (d, ang) => {
  const cover = d < 0.45 ? 1 : Math.max(0, (1 - d) / 0.55);
  const gate = k * cover;
  if (gate > 0.55) return 0.94;
  if (gate > 0.22 && ((Math.floor(d * 8) + Math.floor((ang + 4) * 2)) & 1) === 0) return 0.9;
  return 0;
};

function ageOf(ph, born) {
  return wrap(ph - born, D);
}

// a lumpy low cloud: dark belly on the floor, lit crest up-left, not one smooth ball
function cloud(p, x, y, rad, C, k) {
  if (k < 0.04 || rad < 0.7) return;
  const blobs = [
    [0.05, 0.4, 1.2, 3, 0.92],
    [-0.55, 0.16, 0.95, 4, 0.95],
    [0.42, -0.18, 0.72, 5, 0.9],
    [-0.08, -0.48, 0.48, 6, 0.8],
  ];
  for (const [ox, oy, s, ci, a] of blobs) p.disc(x + ox * rad, y + oy * rad, Math.max(0.8, rad * s), C[ci], soft(k * a));
}

function stepDust(p, ph, C, seed, front) {
  for (let i = 0; i < STEPS.length; i++) {
    const step = STEPS[i];
    const age = ageOf(ph, step.t);
    const life = 0.52;
    if (age >= life) continue;
    const u = age / life;
    const young = u < 0.34;
    if (young === front) {
      const grow = ease.outCubic(clamp(u / 0.36));
      const fade = u < 0.48 ? 1 : 1 - ease.inQuad((u - 0.48) / 0.4);
      const x = step.x - 1 - ease.outCubic(u) * (20 + rand(i, seed, 1) * 8);
      const rise = ease.outQuart(clamp(u / 0.28)) * (1 - ease.inQuad(clamp((u - 0.28) / 0.72)));
      const y = -1.6 - rise * 7;
      const rad = (3.4 + grow * 4.6) * (0.7 + 0.3 * fade);
      const k = fade * Math.min(1, age * 22);
      cloud(p, x, y, rad, C, k);
      if (age < 0.07) p.disc(x, y - rad * 0.2, rad * 0.4, C[7], soft(k * 0.85));
      if (k > 0.2) {
        p.dot(x, -1, C[6], k);
        p.dot(x - 2, -1, C[5], k * 0.9);
        p.dot(x + 2, -2, C[7], k * 0.75);
      }
    }
    if (!front) {
      const tail = ageOf(ph, step.t + 0.04);
      if (tail < 0.4) {
        const s = tail / 0.4;
        const fade = s < 0.5 ? 1 : 1 - ease.inQuad((s - 0.5) / 0.5);
        cloud(p, step.x - ease.outQuad(s) * 14, -1.3 - s * 2, (2.4 + s * 2.6) * (0.75 + 0.25 * fade), C, fade);
      }
    }
  }
}

function grit(p, ph, C, seed) {
  for (let i = 0; i < STEPS.length; i++) {
    const step = STEPS[i];
    for (let s = 0; s < 12; s++) {
      const life = 0.2 + rand(i, seed, s + 4) * 0.22;
      const age = ageOf(ph, step.t);
      if (age < 0.015 || age >= life) continue;
      const vx = -(28 + rand(i, seed, s + 9) * 70);
      const vy = -(40 + rand(i, seed, s + 15) * 110);
      const x0 = step.x + (rand(i, seed, s + 20) - 0.35) * 5;
      const [x, y] = fly(x0, -1, vx, vy, age, 420, 1.8);
      if (y > -0.2) continue;
      const a = Math.pow(1 - age / life, 0.6);
      const c = age < 0.04 ? C[7] : a > 0.4 ? C[6] : C[5];
      p.dot(x, y, c, a);
      if (s % 3 === 0) p.dot(x - 1, y, C[4], a * 0.8);
    }
  }
}

function scuff(p, ph, C) {
  for (let i = 0; i < STEPS.length; i++) {
    const age = ageOf(ph, STEPS[i].t);
    if (age > 0.16) continue;
    const k = (1 - age / 0.16) * 0.8;
    const x0 = STEPS[i].x - 1;
    p.dot(x0, -1, C[5], k);
    p.dot(x0 - 2, -1, C[4], k * 0.85);
    p.dot(x0 - 5, -1, C[6], k * 0.55);
  }
}

export function drawBack(p, t, o) {
  const C = fit(o.palette, 8), ph = wrap(t, D);
  scuff(p, ph, C);
  stepDust(p, ph, C, o.seed ?? 1, false);
}

export function draw(p, t, o) {
  const C = fit(o.palette, 8), ph = wrap(t, D), seed = o.seed ?? 1;
  stepDust(p, ph, C, seed, true);
  grit(p, ph, C, seed);
}

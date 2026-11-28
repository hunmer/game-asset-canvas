import { Particles, Lights, P, Rng, fit, hex, clamp, smooth, ease, TAU, WHITE, READY } from "../../core/index.js";
import { cracks, star, sliver } from "./_lib.js";

export const meta = {
  name: "Monk flurry",
  desc: "A furious martial-artist flurry of glowing ki strikes finishes with a devastating one-inch dragon punch and shockwave.",
  tags: ["melee", "monk", "punch", "combo", "ki", "flurry", "impact", "shockwave", "combat"],
  size: [240, 130],
  origin: [50, 98],
  duration: 2.2,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#2a1005", "#5c1d06", "#a8430e", "#eb861a", "#ffd13b", "#fff396", "#ffffff"],
    outline: "#1a0805",
    sparks: ["#ffffff", "#fff396", "#ffd13b", "#eb861a"],
    seed: 42,
  },
};

const BASE = { ...READY, weapon: undefined, offWeapon: undefined, crouch: 4, lean: 2, ffx: 10, fbx: -8, fx: 11, fy: -24, bx: 7, by: -26 };
const PUNCH_R = (fx, fy, o = {}) => ({ ...BASE, fx, fy, bx: 2, by: -25, ...o });
const PUNCH_L = (bx, by, o = {}) => ({ ...BASE, bx, by, fx: 3, fy: -24, ...o });

export const act = {
  target: { x: 50 },
  poses: [
    [-0.35, { ...BASE, crouch: 2, lean: 0 }],
    [-0.1, { ...BASE, crouch: 5, lean: 3, fx: 9, fy: -22, bx: 6, by: -24 }],
    // 7-hit flurry sequence
    [0.0, PUNCH_R(19, -26, { lean: 4, x: 2, ghost: 1 }), "snap"],
    [0.09, PUNCH_L(18, -31, { lean: 3, x: 3 }), "snap"],
    [0.18, PUNCH_R(20, -22, { lean: 4, x: 3 }), "snap"],
    [0.27, PUNCH_L(19, -27, { lean: 3, x: 4 }), "snap"],
    [0.36, PUNCH_R(20, -29, { lean: 4, x: 4 }), "snap"],
    [0.45, PUNCH_L(18, -33, { lean: 3, x: 5 }), "snap"],
    [0.54, PUNCH_R(21, -26, { lean: 5, x: 5, ghost: 1 }), "snap"],
    [0.68, { ...BASE, x: 4, lean: 2, crouch: 4, fx: 12, fy: -25, bx: 8, by: -26 }],
    // Coil back and gather ki (dramatic pause)
    [0.85, { ...BASE, x: 1, lean: -1, crouch: 5, fx: 7, fy: -23, bx: 0, by: -22 }],
    [1.05, { ...BASE, x: -2, lean: -3, crouch: 7, fx: 4, fy: -21, bx: -6, by: -20, fbx: -9, ffx: 8 }],
    // Mega Dragon Strike snap forward
    [1.16, { ...BASE, x: 10, lean: 6, crouch: 5, fx: 22, fy: -25, bx: -7, by: -24, ffx: 13, fbx: -10, toeB: true, ghost: 1 }, "snap"],
    [1.45, { ...BASE, x: 10, lean: 5, crouch: 5, fx: 21, fy: -25, bx: -6, by: -24, ffx: 12, fbx: -9, toeB: true }],
    [1.75, { ...BASE, x: 6, lean: 2, crouch: 3, fx: 14, fy: -24, bx: 4, by: -25 }],
    [2.15, { ...BASE, x: 0, lean: 0, crouch: 1, fx: 9, fy: -25, bx: 7, by: -26 }],
  ],
  hits: [
    { t: 0.02, stop: 0.02, push: 0.5, straw: 3, flash: 0.02 },
    { t: 0.11, stop: 0.02, push: -0.3, straw: 3, flash: 0.02 },
    { t: 0.20, stop: 0.02, push: 0.5, straw: 3, flash: 0.02 },
    { t: 0.29, stop: 0.02, push: -0.3, straw: 3, flash: 0.02 },
    { t: 0.38, stop: 0.02, push: 0.5, straw: 3, flash: 0.02 },
    { t: 0.47, stop: 0.02, push: -0.3, straw: 3, flash: 0.02 },
    { t: 0.56, stop: 0.04, push: 0.8, straw: 6, flash: 0.03 },
    // Grand finisher hit
    { t: 1.16, stop: 0.16, shake: 0.35, amp: 4, push: -6.5, straw: 26, y: -25, flash: 0.06 },
  ],
  dust: [
    { t: 0.0, x: -2, n: 3, dir: -1 },
    { t: 0.54, x: 8, n: 4, dir: 1 },
    { t: 1.16, x: 22, n: 8, dir: 1 },
    { t: 1.17, x: -6, n: 4, dir: -1 },
  ],
};

const FLURRY_TIMES = [0.0, 0.09, 0.18, 0.27, 0.36, 0.45, 0.54];
const FLURRY_TARGETS = [
  { x: 48, y: -26, dir: 0 },
  { x: 49, y: -31, dir: 0.3 },
  { x: 47, y: -22, dir: -0.2 },
  { x: 50, y: -27, dir: 0.1 },
  { x: 48, y: -29, dir: -0.1 },
  { x: 49, y: -33, dir: 0.2 },
  { x: 51, y: -26, dir: 0 },
];

export function create(o) {
  const C = fit(o.palette, 7);
  const INK = hex(o.outline);
  const Rg = new Rng(o.seed);
  const ps = new Particles({ rng: Rg, ground: () => 0, sparks: o.sparks });
  const lights = new Lights();

  const floorCracks = cracks(Rg, 18, 5, 32, 6, 0.5);

  const finishSpikes = Array.from({ length: 12 }, (_, i) => ({
    a: (i / 12) * TAU + Rg.range(-0.08, 0.08),
    len: (i % 2 === 0 ? 18 : 10) + Rg.range(0, 4),
    w: i % 2 === 0 ? 3.5 : 2.2,
  }));

  const miniSpikes = Array.from({ length: 6 }, (_, i) => ({
    a: (i / 6) * TAU + Rg.range(-0.15, 0.15),
    len: 6 + Rg.range(0, 2),
    w: 1.8,
  }));

  let t = 0;
  const flurryTriggered = new Array(FLURRY_TIMES.length).fill(false);
  let finishTriggered = false;

  return {
    update(dt) {
      t += dt;

      // Ki gathering aura particles
      if (t > 0.8 && t < 1.15 && Rg.chance(0.6)) {
        const ang = Rg.range(0, TAU);
        const rad = Rg.range(18, 36);
        const kx = 10 + Math.cos(ang) * rad;
        const ky = -22 + Math.sin(ang) * rad;
        // Inward suction velocity
        const vx = (10 - kx) * 3.5;
        const vy = (-22 - ky) * 3.5;
        ps.spawn(P.SPARK, kx, ky, vx, vy, Rg.range(0.15, 0.25));
      }

      // Check flurry strikes
      for (let i = 0; i < FLURRY_TIMES.length; i++) {
        if (!flurryTriggered[i] && t >= FLURRY_TIMES[i]) {
          flurryTriggered[i] = true;
          const trg = FLURRY_TARGETS[i];
          lights.add(trg.x, trg.y, 35, C[4], 0.4, 0.1);
          lights.add(trg.x, trg.y, 14, WHITE, 0.6, 0.05);

          // Impact sparks toward right
          for (let j = 0; j < 7; j++) {
            const a = trg.dir + Rg.range(-0.8, 0.8);
            const sp = Rg.range(80, 200);
            ps.spawn(P.SPARK, trg.x, trg.y, Math.cos(a) * sp, Math.sin(a) * sp, Rg.range(0.12, 0.28));
          }
        }
      }

      // Check grand finish
      if (!finishTriggered && t >= 1.16) {
        finishTriggered = true;
        const fx = 50, fy = -25;
        lights.add(fx, fy, 80, C[4], 0.85, 0.45);
        lights.add(fx, fy, 28, WHITE, 0.95, 0.12);

        // Ground dust and flying rock debris
        for (let i = 0; i < 8; i++) {
          ps.spawn(P.DUST, 18 + Rg.range(-6, 8), -1, Rg.range(-40, 60), -Rg.range(10, 30), Rg.range(0.35, 0.6), "#554b60", Rg.range(1.6, 2.8));
        }
        for (let i = 0; i < 4; i++) {
          ps.spawn(P.ROCK, 20 + Rg.range(-4, 6), -2, Rg.range(-20, 50), -Rg.range(40, 80), Rg.range(0.4, 0.7), "#2a2228", Rg.range(1.4, 2.2));
        }

        // Violent spark burst forward
        for (let i = 0; i < 28; i++) {
          const a = Rg.range(-0.9, 0.9);
          const sp = Rg.range(140, 360);
          ps.spawn(P.SPARK, fx, fy, Math.cos(a) * sp, Math.sin(a) * sp, Rg.range(0.2, 0.55));
        }

        // Golden stars
        for (let i = 0; i < 8; i++) {
          const a = Rg.range(-1.2, 1.2);
          const sp = Rg.range(50, 160);
          ps.spawn(P.STAR, fx, fy, Math.cos(a) * sp, Math.sin(a) * sp - 20, Rg.range(0.3, 0.6), Rg.chance(0.5) ? C[5] : WHITE, Rg.range(1.5, 3.0), Rg.range(0.05, 0.2));
        }
      }

      ps.update(dt);
      lights.update(dt);
    },

    draw(p) {
      // 1. Gather ki glow & vortex before strike (0.85 ~ 1.15)
      if (t >= 0.85 && t < 1.16) {
        const u = (t - 0.85) / 0.31;
        const fistX = 2, fistY = -21;
        const rad = 10 * (1 - u * 0.6);
        p.glow(fistX, fistY, 22 * u, C[4], 0.5 * u);
        p.circle(fistX, fistY, rad, C[3]);
        p.circle(fistX, fistY, Math.max(1, rad - 2), WHITE);

        // Implosion light rays
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + u * 6;
          const dist = 16 * (1 - u);
          const rx = fistX + Math.cos(a) * dist;
          const ry = fistY + Math.sin(a) * dist;
          p.dot(rx, ry, WHITE, 0.8);
          p.dot(rx + Math.cos(a) * 1.5, ry + Math.sin(a) * 1.5, C[4], 0.6);
        }
      }

      // 2. Flurry strikes visuals (0.0 ~ 0.75)
      for (let i = 0; i < FLURRY_TIMES.length; i++) {
        const ft = FLURRY_TIMES[i];
        const age = t - ft;
        if (age >= 0 && age < 0.14) {
          const trg = FLURRY_TARGETS[i];
          const k = age / 0.14;
          const punchStartX = 16 + (i % 2 === 0 ? 2 : -2);
          const punchStartY = trg.y + (i % 2 === 0 ? 1 : -1);

          // Fast thrust streak / shock cone
          const len = trg.x - punchStartX;
          for (let step = 0; step <= len; step += 1.5) {
            const frac = step / len;
            const px = punchStartX + step;
            const py = punchStartY + (trg.y - punchStartY) * frac;
            const thick = (1 - Math.abs(frac - 0.5) * 1.5) * 2.2 * (1 - k);
            for (let dy = -thick; dy <= thick; dy += 0.8) {
              const col = Math.abs(dy) < 0.8 ? WHITE : C[4];
              p.dot(px, py + dy, col, (1 - k) * 0.9);
            }
          }

          // Mini impact burst star at target
          if (age < 0.08) {
            const sc = (1 - age / 0.08) * 1.2;
            star(p, trg.x, trg.y, miniSpikes, sc, 0.8, WHITE, C[5], C[4], INK);
            p.glow(trg.x, trg.y, 22, C[4], 0.4 * (1 - k));
          }
        }
      }

      // 3. Grand Finisher Strike: Sonic Shockwave Cone & Mega Impact Star (1.16 ~ 1.75)
      const finAge = t - 1.16;
      if (finAge >= 0 && finAge < 0.55) {
        const fx = 50, fy = -25;
        const progress = finAge / 0.55;
        const fade = 1 - smooth(0.2, 0.55, finAge);

        // A. Mega Impact Star
        if (finAge < 0.28) {
          const starAge = finAge / 0.28;
          const pop = ease.outBack(clamp(starAge / 0.2), 2.0);
          const sc = pop * (1 - starAge * 0.85);
          if (sc > 0.05) {
            star(p, fx, fy, finishSpikes, sc * 1.4, 1.1, WHITE, C[6], C[4], INK);
          }
          p.glow(fx, fy, 45, C[4], 0.65 * (1 - starAge));
        }

        // B. Mach Shockwave Cone blasting forward to the right
        const coneLen = ease.outQuad(clamp(finAge / 0.25)) * 95;
        const coneStartX = 32;
        const halfAngle = 0.42;

        if (coneLen > 4) {
          for (let dx = 4; dx <= coneLen; dx += 2) {
            const w = dx * Math.tan(halfAngle);
            const intensity = (1 - dx / coneLen) * fade;
            const cx = coneStartX + dx;

            // Outer shock boundary
            p.dot(cx, fy - w, C[4], intensity * 0.7);
            p.dot(cx, fy + w, C[4], intensity * 0.7);
            p.dot(cx, fy - w * 0.8, C[5], intensity * 0.8);
            p.dot(cx, fy + w * 0.8, C[5], intensity * 0.8);

            // Center piercing core
            p.dot(cx, fy, dx < coneLen * 0.6 ? WHITE : C[5], intensity * 0.95);
            p.dot(cx, fy - 1, C[4], intensity * 0.6);
            p.dot(cx, fy + 1, C[4], intensity * 0.6);
          }

          // Expanding shock rings
          for (let rOffset of [12, 34, 60]) {
            const ringR = (coneLen - rOffset) * 0.45;
            if (ringR > 2 && ringR < 28) {
              sliver(p, coneStartX + rOffset, fy, 0, ringR, 1.8, C[4], fade * 0.6);
              sliver(p, coneStartX + rOffset, fy, 0, ringR * 0.85, 1.5, WHITE, fade * 0.7);
            }
          }
        }

        // C. Ground Cracks from stomp (at x = 20)
        if (finAge < 0.45) {
          const crackFade = 1 - smooth(0.25, 0.45, finAge);
          for (const c of floorCracks) {
            const reach = c.pts.length * clamp(finAge / 0.08);
            for (let j = 1; j < reach; j++) {
              const [x0, y0] = c.pts[j - 1];
              const [x1, y1] = c.pts[j];
              p.line(x0, y0, x1, y1, INK, crackFade);
              p.dot(x1, y1 - 1, C[3], crackFade * 0.5);
            }
          }
        }
      }
    },
  };
}

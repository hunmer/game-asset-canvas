import { Particles, Bits, Lights, P, B, Rng, fit, hex, clamp, smooth, ease, TAU, WHITE, READY } from "../../core/index.js";
import { cracks, star, sliver } from "./_lib.js";

export const meta = {
  name: "Dragon claw",
  desc: "A soaring wyvern swoop tears open the air with four flaming dragon talons, blazing with dragonflame, shockwaves and molten sparks.",
  tags: ["melee", "dragon", "claw", "slash", "wyvern", "fire", "talon", "impact", "combat"],
  size: [240, 140],
  origin: [60, 105],
  duration: 2.0,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#1c0708", "#440e10", "#841a18", "#c83818", "#f27418", "#f7b538", "#ffea78", "#ffffff"],
    outline: "#150406",
    sparks: ["#ffffff", "#ffea78", "#f7b538", "#c83818", "#841a18"],
    seed: 88,
  },
};

const BASE = { ...READY, weapon: "claw", offWeapon: "claw", sa: -0.4, sb: -0.9, crouch: 4, lean: 2, fx: 12, fy: -22, bx: 8, by: -24, ffx: 9, fbx: -8 };
const AIR_COIL = { ...BASE, x: -4, y: -16, crouch: -2, lean: 4, fx: 14, fy: -38, sa: -1.2, bx: -8, by: -32, sb: -0.6, ffx: 8, ffy: -6, fbx: -6, fby: -6, ghost: 1 };
const STRIKE_DOWN = { ...BASE, x: 8, y: 0, crouch: 7, lean: 7, fx: 24, fy: -14, sa: 1.1, bx: -8, by: -22, sb: -1.8, ffx: 13, fbx: -10, toeB: true };

export const act = {
  target: { x: 52 },
  poses: [
    [-0.38, { ...BASE, x: -6, crouch: 6, lean: -1, fx: 6, fy: -18, bx: 4, by: -20 }],
    [-0.18, AIR_COIL, "snap"],
    [-0.04, { ...AIR_COIL, y: -20, fx: 16, fy: -42 }],
    // Swoop down like a hunting wyvern
    [0.05, { ...BASE, x: 2, y: -8, crouch: 2, lean: 6, fx: 22, fy: -32, sa: 0.2, bx: -8, by: -26, ghost: 1 }, "snap"],
    [0.12, STRIKE_DOWN, "snap"],
    [0.45, { ...STRIKE_DOWN, x: 8, lean: 6, crouch: 6, fx: 23, fy: -15 }],
    [0.85, { ...BASE, x: 6, crouch: 5, lean: 3, fx: 18, fy: -21, bx: 2, by: -23 }],
    [1.3, { ...BASE, x: 2, crouch: 3, lean: 1, fx: 14, fy: -23, bx: 6, by: -24 }],
    [1.85, { ...BASE, x: 0 }],
  ],
  hits: [
    { t: 0.08, stop: 0.03, push: 0.8, straw: 5, y: -34, flash: 0.03 },
    { t: 0.13, stop: 0.16, shake: 0.32, amp: 3.5, push: -4.5, straw: 22, y: -24, flash: 0.06 },
  ],
  dust: [
    { t: -0.18, x: -6, n: 4, dir: -1 },
    { t: 0.12, x: 18, n: 8, dir: 1 },
    { t: 0.13, x: -4, n: 4, dir: -1 },
  ],
};

// 4 talons tearing through space
const TALONS = [
  { x0: 16, y0: -56, x1: 52, y1: -22, delay: 0.0 },
  { x0: 24, y0: -60, x1: 64, y1: -25, delay: 0.015 },
  { x0: 32, y0: -63, x1: 76, y1: -27, delay: 0.03 },
  { x0: 40, y0: -66, x1: 88, y1: -29, delay: 0.045 },
];

export function create(o) {
  const C = fit(o.palette, 8);
  const INK = hex(o.outline);
  const Rg = new Rng(o.seed);
  const floor = () => 0;
  const ps = new Particles({ rng: Rg, ground: floor, sparks: o.sparks });
  const drips = new Bits({ ground: floor });
  const lights = new Lights();

  const floorCracks = cracks(Rg, 24, 4, 30, 6, 0.6);

  const impactSpikes = Array.from({ length: 10 }, (_, i) => ({
    a: (i / 10) * TAU + Rg.range(-0.1, 0.1),
    len: (i % 2 === 0 ? 16 : 9) + Rg.range(0, 3),
    w: i % 2 === 0 ? 3.0 : 2.0,
  }));

  let t = 0;
  let struck = false;

  return {
    update(dt) {
      t += dt;

      // Leap wind & embers before impact
      if (t >= -0.15 && t < 0.1 && Rg.chance(0.5)) {
        ps.spawn(P.MOTE, -4 + Rg.range(-10, 10), -20 + Rg.range(-15, 5), Rg.range(-20, 20), Rg.range(-40, -10), Rg.range(0.2, 0.4), C[5], 0.6);
      }

      // Dragon Talon Strike impact burst
      if (!struck && t >= 0.13) {
        struck = true;
        const hx = 62, hy = -26;
        lights.add(hx, hy, 75, C[5], 0.85, 0.45);
        lights.add(hx, hy, 25, WHITE, 0.95, 0.12);

        // Ground shattered dust & rocks
        for (let i = 0; i < 8; i++) {
          ps.spawn(P.DUST, 22 + Rg.range(-6, 8), -1, Rg.range(-30, 50), -Rg.range(12, 35), Rg.range(0.35, 0.6), "#553a3a", Rg.range(1.6, 2.8));
        }
        for (let i = 0; i < 4; i++) {
          ps.spawn(P.ROCK, 24 + Rg.range(-4, 6), -2, Rg.range(-20, 45), -Rg.range(35, 75), Rg.range(0.4, 0.7), "#2e1616", Rg.range(1.4, 2.2));
        }

        // Violent dragonflame sparks along the slash direction (down-right)
        for (let i = 0; i < 24; i++) {
          const a = 0.55 + Rg.range(-0.8, 0.8);
          const sp = Rg.range(120, 320);
          ps.spawn(P.SPARK, hx + Rg.range(-10, 10), hy + Rg.range(-8, 8), Math.cos(a) * sp, Math.sin(a) * sp, Rg.range(0.18, 0.5));
        }

        // Molten drips bleeding from space tears
        for (let i = 0; i < 5; i++) {
          drips.add({ kind: B.DRIP, x: 45 + i * 8, y: -28 + i * 2, vx: Rg.range(-10, 15), vy: Rg.range(15, 45), g: 0.6, life: 1.0, c: C[4] });
        }
      }

      // Sustained dragonflame embers sizzling along tears
      if (t >= 0.15 && t < 0.75 && Rg.chance(0.65)) {
        const tal = TALONS[Rg.int(0, TALONS.length - 1)];
        const frac = Rg.range(0.2, 0.9);
        const ex = tal.x0 + (tal.x1 - tal.x0) * frac;
        const ey = tal.y0 + (tal.y1 - tal.y0) * frac;
        ps.spawn(P.MOTE, ex + Rg.range(-2, 2), ey + Rg.range(-2, 2), Rg.range(-15, 25), -Rg.range(15, 45), Rg.range(0.2, 0.45), Rg.chance(0.5) ? C[6] : C[4], 0.7);
      }

      ps.update(dt);
      drips.update(dt);
      lights.update(dt);
    },

    draw(p) {
      // 1. Wyvern Phantom Wing-Gust Smear (0.05 ~ 0.22)
      if (t >= 0.05 && t < 0.24) {
        const wt = (t - 0.05) / 0.19;
        const wingFade = 1 - smooth(0.08, 0.19, t - 0.05);
        // Wing arc 1 & 2
        sliver(p, 10, -32, -0.6 + wt * 0.4, 38, 1.4, C[4], wingFade * 0.45);
        sliver(p, 16, -28, -0.5 + wt * 0.4, 48, 1.6, C[3], wingFade * 0.35);
      }

      // 2. The Four Flaming Dragon Talon Tears (0.08 ~ 1.1)
      for (let i = 0; i < TALONS.length; i++) {
        const tal = TALONS[i];
        const age = t - (0.08 + tal.delay);
        if (age < 0 || age > 0.95) continue;

        // Opening phase vs burning/cooling phase
        const openFrac = clamp(age / 0.06);
        const heat = 1 - smooth(0.12, 0.85, age);

        const curX1 = tal.x0 + (tal.x1 - tal.x0) * openFrac;
        const curY1 = tal.y0 + (tal.y1 - tal.y0) * openFrac;

        // Draw tear beam with fiery thickness
        const dx = curX1 - tal.x0;
        const dy = curY1 - tal.y0;
        const dist = Math.hypot(dx, dy);
        const nx = -dy / dist;
        const ny = dx / dist;

        const maxThick = 2.4 * Math.sin(openFrac * Math.PI) + 1.2 * heat;

        for (let s = 0; s <= dist; s += 1.2) {
          const frac = s / dist;
          const px = tal.x0 + (dx / dist) * s;
          const py = tal.y0 + (dy / dist) * s;
          const taper = Math.sin(frac * Math.PI);
          const w = maxThick * taper;

          // Multi-layer fire tear
          for (let o = -w; o <= w; o += 0.75) {
            const absO = Math.abs(o);
            let col = C[2];
            if (absO < 0.75 && heat > 0.4) {
              col = heat > 0.7 ? WHITE : C[6];
            } else if (absO < 1.4) {
              col = heat > 0.5 ? C[5] : C[4];
            }
            p.dot(px + nx * o, py + ny * o, col, heat * 0.95);
          }
        }

        // Hot scar residue along the tear
        if (age > 0.25 && age < 0.95) {
          const scarFade = 1 - (age - 0.25) / 0.7;
          for (let s = 2; s < dist - 2; s += 2.5) {
            const px = tal.x0 + (dx / dist) * s;
            const py = tal.y0 + (dy / dist) * s;
            p.dot(px, py, C[2], scarFade * 0.55);
            if (s % 5 < 2) p.dot(px + nx * 0.8, py + ny * 0.8, INK, scarFade * 0.7);
          }
        }
      }

      // 3. Central Talon Strike Impact Burst (0.13 ~ 0.55)
      const hitAge = t - 0.13;
      if (hitAge >= 0 && hitAge < 0.45) {
        const hx = 62, hy = -26;
        const fade = 1 - smooth(0.18, 0.45, hitAge);

        // Comic dragonflame impact star
        if (hitAge < 0.24) {
          const starAge = hitAge / 0.24;
          const pop = ease.outBack(clamp(starAge / 0.18), 1.8);
          const sc = pop * (1 - starAge * 0.8);
          if (sc > 0.05) {
            star(p, hx, hy, impactSpikes, sc * 1.3, 1.0, WHITE, C[7], C[5], INK);
          }
          p.glow(hx, hy, 42, C[5], 0.65 * (1 - starAge));
        }

        // Dragon Shockwave slivers expanding forward
        const ringR = ease.outQuad(clamp(hitAge / 0.25)) * 46;
        if (ringR > 3) {
          sliver(p, hx - 8, hy, 0.5, ringR, 1.9, C[5], fade * 0.75);
          sliver(p, hx - 8, hy, 0.5, ringR * 0.85, 1.6, WHITE, fade * 0.8);
        }

        // Floor Cracks from claw slam (at x = 24)
        if (hitAge < 0.4) {
          const crackFade = 1 - smooth(0.2, 0.4, hitAge);
          for (const c of floorCracks) {
            const reach = c.pts.length * clamp(hitAge / 0.08);
            for (let j = 1; j < reach; j++) {
              const [x0, y0] = c.pts[j - 1];
              const [x1, y1] = c.pts[j];
              p.line(x0, y0, x1, y1, INK, crackFade);
              p.dot(x1, y1 - 1, C[4], crackFade * 0.6);
            }
          }
        }
      }
    },
  };
}

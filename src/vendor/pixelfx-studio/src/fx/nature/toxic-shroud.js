import { Particles, Bits, Lights, P, B, Rng, fit, hex, clamp, smooth, ease, TAU, WHITE, READY } from "../../core/index.js";
import { sliver } from "../melee/_lib.js";

export const meta = {
  name: "Toxic shroud",
  desc: "A noxious flask explodes into a billowing miasma, trapping the victim in dense bubbling toxic clouds, swirling vapors and suffocating green smog.",
  tags: ["nature", "poison", "toxic", "gas", "cloud", "miasma", "flask", "debuff", "combat"],
  size: [240, 140],
  origin: [60, 105],
  duration: 2.8,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#100b1a", "#1a2e18", "#275c1c", "#3e8c1e", "#6fc726", "#a6ef32", "#e2ff6e", "#ffffff"],
    outline: "#0c0814",
    sparks: ["#ffffff", "#e2ff6e", "#a6ef32", "#6fc726", "#3e8c1e"],
    seed: 63,
  },
};

const BASE = { ...READY, weapon: undefined, offWeapon: undefined, crouch: 3, lean: 1, fx: 10, fy: -22, bx: 6, by: -24, ffx: 9, fbx: -8 };
const THROW_WINDUP = { ...BASE, x: -4, crouch: 5, lean: -3, fx: -4, fy: -26, bx: 2, by: -20, fbx: -9, ffx: 8 };
const THROW_RELEASE = { ...BASE, x: 4, crouch: 4, lean: 5, fx: 18, fy: -28, bx: -6, by: -22, ffx: 12, fbx: -9, ghost: 1 };
const CAST_STANCE = { ...BASE, x: 2, crouch: 2, lean: 2, fx: 12, fy: -24, bx: 4, by: -24 };

export const act = {
  target: { x: 52 },
  poses: [
    [-0.4, THROW_WINDUP],
    [-0.15, { ...THROW_WINDUP, fx: -6, fy: -24 }],
    [0.0, THROW_RELEASE, "snap"],
    [0.35, CAST_STANCE],
    [1.8, CAST_STANCE],
    [2.3, { ...BASE, x: 1 }],
    [2.7, BASE],
  ],
  hits: [
    // Initial flask shatter impact
    { t: 0.02, stop: 0.12, shake: 0.25, amp: 3.0, push: -1.5, straw: 14, y: -26, flash: 0.04 },
    // Continuous choking damage ticks
    { t: 0.6, stop: 0.02, shake: 0.1, amp: 1.5, push: 0.4, straw: 4, y: -28 },
    { t: 1.1, stop: 0.02, shake: 0.1, amp: 1.5, push: -0.4, straw: 4, y: -24 },
    { t: 1.6, stop: 0.02, shake: 0.1, amp: 1.5, push: 0.4, straw: 4, y: -26 },
    { t: 2.1, stop: 0.02, shake: 0.1, amp: 1.5, push: -0.3, straw: 4, y: -25 },
  ],
  dust: [
    { t: 0.0, x: 8, n: 3, dir: 1 },
    { t: 0.02, x: 52, n: 6, dir: 1 },
  ],
};

export function create(o) {
  const C = fit(o.palette, 8);
  const INK = hex(o.outline);
  const Rg = new Rng(o.seed);
  const floor = () => 0;
  const ps = new Particles({ rng: Rg, ground: floor, sparks: o.sparks });
  const drips = new Bits({ ground: floor });
  const lights = new Lights();

  const cloudCenter = { x: 52, y: -24 };

  // Smoke cloud puffs: each puff orbits or swells
  const puffs = Array.from({ length: 16 }, (_, i) => ({
    ox: Rg.range(-16, 16),
    oy: Rg.range(-18, 14),
    rBase: Rg.range(12, 22),
    speed: Rg.range(1.2, 2.5),
    phase: (i / 16) * TAU,
    wobble: Rg.range(0.8, 1.4),
  }));

  // Poison bubbles rising from ground
  const bubbles = Array.from({ length: 10 }, (_, i) => ({
    x: cloudCenter.x + Rg.range(-20, 20),
    speed: Rg.range(15, 35),
    r: Rg.range(1.5, 3.2),
    spawnT: 0.1 + (i / 10) * 1.8 + Rg.range(0, 0.15),
    life: Rg.range(0.4, 0.75),
    popped: false,
  }));

  let t = 0;
  let shattered = false;

  return {
    update(dt) {
      t += dt;

      // Shatter flask & burst of noxious fumes (t = 0.02)
      if (!shattered && t >= 0.02) {
        shattered = true;
        lights.add(cloudCenter.x, cloudCenter.y, 65, C[5], 0.8, 0.4);
        lights.add(cloudCenter.x, -4, 30, WHITE, 0.9, 0.1);

        // Toxic splash drops
        for (let i = 0; i < 14; i++) {
          const a = -Math.PI / 2 + Rg.range(-1.2, 1.2);
          const sp = Rg.range(80, 220);
          ps.spawn(P.SPARK, cloudCenter.x, -2, Math.cos(a) * sp, Math.sin(a) * sp, Rg.range(0.2, 0.45));
        }

        // Toxic liquid beads flying
        for (let i = 0; i < 8; i++) {
          drips.add({
            kind: B.DRIP,
            x: cloudCenter.x + Rg.range(-4, 4),
            y: -2,
            vx: Rg.range(-35, 35),
            vy: -Rg.range(30, 75),
            g: 0.5,
            life: 1.2,
            c: C[4],
          });
        }
      }

      // Spores and miasma motes churning inside cloud (0.05 ~ 2.4)
      if (t >= 0.05 && t < 2.4 && Rg.chance(0.7)) {
        const ang = Rg.range(0, TAU);
        const rad = Rg.range(4, 26);
        const mx = cloudCenter.x + Math.cos(ang) * rad;
        const my = cloudCenter.y + Math.sin(ang) * (rad * 0.75);
        ps.spawn(P.MOTE, mx, my, Rg.range(-12, 12), -Rg.range(10, 30), Rg.range(0.3, 0.6), Rg.chance(0.5) ? C[6] : C[4], 0.75);
      }

      // Handle rising bubbles popping
      for (const b of bubbles) {
        if (t >= b.spawnT && t < b.spawnT + b.life) {
          const bAge = t - b.spawnT;
          const by = -2 - bAge * b.speed;
          if (bAge >= b.life - 0.05 && !b.popped) {
            b.popped = true;
            // Pop droplets
            for (let j = 0; j < 4; j++) {
              const pa = Rg.range(0, TAU);
              ps.spawn(P.SPARK, b.x, by, Math.cos(pa) * 40, Math.sin(pa) * 40, Rg.range(0.1, 0.2));
            }
          }
        }
      }

      ps.update(dt);
      drips.update(dt);
      lights.update(dt);
    },

    draw(p) {
      // 1. Poison flask projectile in flight (-0.15 ~ 0.02)
      if (t >= -0.15 && t < 0.02) {
        const u = (t + 0.15) / 0.17;
        const fx = 20 + u * 32;
        const fy = -26 + ease.inQuad(u) * 24;
        p.circle(fx, fy, 2.5, C[5]);
        p.dot(fx, fy - 2, WHITE, 0.9);
        p.dot(fx, fy + 2, C[3], 0.8);
      }

      // 2. Ground puddle / pool of corrosive sludge (0.02 ~ 2.6)
      if (t >= 0.02 && t < 2.6) {
        const pudAge = t - 0.02;
        const pudGrow = ease.outQuad(clamp(pudAge / 0.2));
        const pudFade = 1 - smooth(2.0, 2.6, pudAge);
        const rx = 24 * pudGrow;
        const ry = 6 * pudGrow;

        for (let dy = -ry; dy <= ry; dy += 0.8) {
          const xw = rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2));
          for (let dx = -xw; dx <= xw; dx += 1.2) {
            const px = cloudCenter.x + dx;
            const py = -1 + dy * 0.45;
            const distFrac = Math.hypot(dx / rx, dy / ry);
            const col = distFrac < 0.4 ? C[5] : distFrac < 0.75 ? C[3] : C[1];
            p.dot(px, py, col, pudFade * 0.8);
          }
        }
      }

      // 3. Dense Billowing Toxic Cloud Enveloping Victim (0.04 ~ 2.5)
      if (t >= 0.04 && t < 2.5) {
        const cloudAge = t - 0.04;
        const swell = ease.outCubic(clamp(cloudAge / 0.35));
        const fade = (1 - smooth(1.7, 2.5, cloudAge)) * swell;

        // Draw overlapping cloudy lobes
        for (const pf of puffs) {
          const timeOffset = cloudAge * pf.speed + pf.phase;
          const cx = cloudCenter.x + pf.ox * swell + Math.cos(timeOffset) * 4;
          const cy = cloudCenter.y + pf.oy * swell + Math.sin(timeOffset * 0.8) * 3;
          const r = pf.rBase * swell * (0.85 + 0.15 * Math.sin(timeOffset));

          if (r > 2) {
            // Soft gas lobe
            for (let dy = -r; dy <= r; dy += 1.5) {
              const xw = r * Math.sqrt(Math.max(0, 1 - (dy / r) ** 2));
              for (let dx = -xw; dx <= xw; dx += 1.5) {
                const px = cx + dx;
                const py = cy + dy * 0.88;
                const distFrac = Math.hypot(dx / r, dy / r);

                let col = C[2];
                if (distFrac < 0.35) {
                  col = C[5];
                } else if (distFrac < 0.7) {
                  col = C[4];
                } else if (distFrac < 0.9) {
                  col = C[3];
                }

                // Dithered organic fog edge
                const density = (1 - distFrac) * fade * 0.55;
                if (density > 0.08) {
                  p.dot(px, py, col, density);
                }
              }
            }
          }
        }

        // Inner glowing core of miasma
        p.glow(cloudCenter.x, cloudCenter.y, 48 * swell, C[4], 0.4 * fade);
        p.glow(cloudCenter.x, cloudCenter.y, 22 * swell, C[6], 0.5 * fade);

        // Toxic vapor tendrils / slivers twisting around the victim
        const rot = cloudAge * 1.8;
        sliver(p, cloudCenter.x, cloudCenter.y, rot, 28 * swell, 1.8, C[5], fade * 0.5);
        sliver(p, cloudCenter.x, cloudCenter.y, rot + Math.PI, 24 * swell, 1.6, C[6], fade * 0.6);
      }

      // 4. Bubbles rising through the smog (0.1 ~ 2.2)
      for (const b of bubbles) {
        if (t >= b.spawnT && t < b.spawnT + b.life && !b.popped) {
          const bAge = t - b.spawnT;
          const by = -2 - bAge * b.speed;
          const bFade = 1 - (bAge / b.life) * 0.3;
          p.circle(b.x, by, b.r, C[4]);
          p.dot(b.x - 0.5, by - 0.5, WHITE, bFade * 0.9);
          p.dot(b.x + 0.5, by + 0.5, C[2], bFade * 0.7);
        }
      }
    },
  };
}

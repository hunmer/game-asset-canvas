import { Particles, Bits, Lights, P, B, Rng, fit, hex, clamp, smooth, ease, TAU, WHITE, READY } from "../../core/index.js";
import { cracks, star, sliver } from "./_lib.js";

export const meta = {
  name: "Greatblade cleave",
  desc: "A massive two-handed greatblade cleaves from overhead into the earth, sundering a jagged chasm with flying boulders, shockwaves and spark bursts.",
  tags: ["melee", "greatsword", "blade", "cleave", "slash", "heavy", "earth", "ground", "shockwave", "combat"],
  size: [256, 140],
  origin: [64, 106],
  duration: 2.2,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#141a24", "#243247", "#3d5373", "#5c7ca8", "#8aaed4", "#c4e0ff", "#ffffff"],
    outline: "#0a0d14",
    sparks: ["#ffffff", "#ffe078", "#ff9d26", "#e0481c"],
    seed: 55,
  },
};

const BASE = { ...READY, weapon: "greatsword", two: true, sa: -1.0, crouch: 4, lean: 2, fx: 11, fy: -22, bx: 7, by: -24, ffx: 9, fbx: -8 };
const DRAG = { ...BASE, x: -6, crouch: 6, lean: -3, fx: 2, fy: -16, sa: -0.4, bx: -6, by: -18, fbx: -9, ffx: 8 };
const OVERHEAD = { ...BASE, x: -2, y: -2, crouch: 1, lean: 0, fx: 2, fy: -41, sa: -2.45, bx: -2, by: -39, ghost: 1 };
const SLAM = { ...BASE, x: 8, crouch: 7, lean: 7, fx: 24, fy: -14, sa: 0.95, bx: -6, by: -22, ffx: 14, fbx: -10, toeB: true };

export const act = {
  target: { x: 56 },
  poses: [
    [-0.4, DRAG],
    [-0.15, { ...DRAG, fx: 3, fy: -18 }],
    [0.05, OVERHEAD, "snap"],
    [0.24, { ...OVERHEAD, crouch: 2, fx: 3, fy: -42, sa: -2.5 }],
    [0.34, { ...BASE, x: 4, crouch: 3, lean: 4, fx: 18, fy: -34, sa: -0.6, ghost: 1 }, "snap"],
    [0.38, SLAM, "snap"],
    [0.85, { ...SLAM, crouch: 6, lean: 6, fx: 23, fy: -15 }],
    [1.3, { ...BASE, x: 4, crouch: 4, lean: 3, fx: 16, fy: -22, sa: 0.2 }],
    [1.8, { ...BASE, x: 0, crouch: 2, lean: 1 }],
    [2.15, BASE],
  ],
  hits: [
    { t: 0.38, stop: 0.22, shake: 0.38, amp: 4.5, push: -5.5, straw: 26, y: -16, flash: 0.08 },
  ],
  dust: [
    { t: -0.3, x: -8, n: 3, dir: -1 },
    { t: 0.38, x: 28, n: 10, dir: 1 },
    { t: 0.38, x: -6, n: 5, dir: -1 },
  ],
};

export function create(o) {
  const C = fit(o.palette, 7);
  const INK = hex(o.outline);
  const Rg = new Rng(o.seed);
  const floor = () => 0;
  const ps = new Particles({ rng: Rg, ground: floor, sparks: o.sparks });
  const bits = new Bits({ ground: floor });
  const lights = new Lights();

  // Deep ground fissure running forward from impact point (x = 32 to x = 110)
  const floorCracks = cracks(Rg, 30, 5, 55, 8, 0.7);

  // Large impact star on hit
  const impactSpikes = Array.from({ length: 12 }, (_, i) => ({
    a: (i / 12) * TAU + Rg.range(-0.06, 0.06),
    len: (i % 2 === 0 ? 22 : 12) + Rg.range(0, 4),
    w: i % 2 === 0 ? 3.6 : 2.2,
  }));

  let t = 0;
  let struck = false;

  return {
    update(dt) {
      t += dt;

      // 1. Floor scraping sparks during drag (-0.4 ~ -0.1)
      if (t >= -0.35 && t < -0.05 && Rg.chance(0.6)) {
        ps.spawn(P.SPARK, -4 + Rg.range(-2, 4), -1, -Rg.range(40, 110), -Rg.range(15, 60), Rg.range(0.12, 0.25));
      }

      // 2. Heavy Cleave Slam impact burst (t = 0.38)
      if (!struck && t >= 0.38) {
        struck = true;
        const hx = 48, hy = -12;
        lights.add(hx, hy, 85, C[4], 0.9, 0.5);
        lights.add(hx, hy, 30, WHITE, 1.0, 0.15);

        // Heavy ground dust & rolling smoke
        for (let i = 0; i < 12; i++) {
          ps.spawn(P.DUST, 28 + Rg.range(-8, 14), -1, Rg.range(-50, 70), -Rg.range(12, 45), Rg.range(0.4, 0.7), "#4a5568", Rg.range(1.8, 3.2));
        }

        // Flying heavy boulders and rock chunks thrown upward
        for (let i = 0; i < 6; i++) {
          ps.spawn(P.ROCK, 32 + Rg.range(-6, 20), -2, Rg.range(-25, 65), -Rg.range(50, 105), Rg.range(0.5, 0.85), "#282c37", Rg.range(1.8, 2.8));
        }

        // Violent spark burst along the cleave line
        for (let i = 0; i < 30; i++) {
          const a = Rg.range(-1.2, 0.8);
          const sp = Rg.range(140, 380);
          ps.spawn(P.SPARK, hx + Rg.range(-8, 8), hy + Rg.range(-6, 6), Math.cos(a) * sp, Math.sin(a) * sp, Rg.range(0.2, 0.6));
        }

        // Heavy steel shavings
        for (let i = 0; i < 6; i++) {
          bits.add({ kind: B.DRIP, x: hx + Rg.range(-6, 6), y: hy + Rg.range(-4, 4), vx: Rg.range(-30, 50), vy: -Rg.range(30, 80), g: 0.8, life: 1.0, c: WHITE });
        }
      }

      ps.update(dt);
      bits.update(dt);
      lights.update(dt);
    },

    draw(p) {
      // A. Overhead blade glint right before the swing (0.24 ~ 0.34)
      if (t >= 0.24 && t < 0.34) {
        const glintAge = (t - 0.24) / 0.1;
        const gx = 12, gy = -52;
        const r = Math.sin(glintAge * Math.PI) * 12;
        p.glow(gx, gy, 20, C[4], 0.6);
        p.line(gx - r, gy, gx + r, gy, WHITE, 0.9);
        p.line(gx, gy - r, gx, gy + r, WHITE, 0.9);
      }

      // B. Giant Cleave Smear (0.33 ~ 0.58)
      if (t >= 0.33 && t < 0.62) {
        const u = (t - 0.33) / 0.29;
        const smearFade = 1 - smooth(0.12, 0.29, t - 0.33);

        // Huge sweeping arc from top-left overhead down into front ground
        const cx = 10, cy = -16;
        const R = 44;
        const aStart = -2.3;
        const aEnd = 0.85;
        const sweepProgress = ease.outQuad(clamp(u / 0.45));
        const curA = aStart + (aEnd - aStart) * sweepProgress;
        const tailA = aStart + (aEnd - aStart) * ease.outQuad(clamp((u - 0.12) / 0.45));

        const wMax = 16 * smearFade;

        // Draw broad steel & air blade smear
        for (let a = tailA; a <= curA; a += 0.04) {
          const frac = (a - tailA) / Math.max(0.01, curA - tailA);
          const w = wMax * Math.sin(frac * Math.PI);
          const cosA = Math.cos(a), sinA = Math.sin(a);

          for (let dr = -w; dr <= w; dr += 0.8) {
            const rad = R + dr;
            const px = cx + cosA * rad;
            const py = cy + sinA * rad * 0.92;
            const absDr = Math.abs(dr);

            let col = C[2];
            if (absDr < 1.2 && frac > 0.4) {
              col = frac > 0.7 ? WHITE : C[5];
            } else if (absDr < w * 0.6) {
              col = frac > 0.5 ? C[4] : C[3];
            }
            p.dot(px, py, col, smearFade * frac * 0.9);
          }
        }
      }

      // C. Heavy Impact Slam, Chasm & Ground Shockwave (0.38 ~ 0.95)
      const slamAge = t - 0.38;
      if (slamAge >= 0 && slamAge < 0.58) {
        const hx = 48, hy = -12;
        const fade = 1 - smooth(0.22, 0.58, slamAge);

        // 1. Comic Impact Star
        if (slamAge < 0.28) {
          const starAge = slamAge / 0.28;
          const pop = ease.outBack(clamp(starAge / 0.2), 2.0);
          const sc = pop * (1 - starAge * 0.85);
          if (sc > 0.05) {
            star(p, hx, hy, impactSpikes, sc * 1.45, 1.1, WHITE, C[6], C[4], INK);
          }
          p.glow(hx, hy, 48, C[4], 0.7 * (1 - starAge));
        }

        // 2. Ground Cleave Shockwave surging forward along the floor (x = 40 to x = 120)
        const waveX = 40 + ease.outQuad(clamp(slamAge / 0.35)) * 80;
        const waveH = (1 - clamp(slamAge / 0.45)) * 26;

        if (waveH > 2) {
          // Sharp vertical crescent blade skimming the ground
          for (let dy = -waveH; dy <= 0; dy += 1) {
            const taper = 1 - Math.abs(dy / waveH);
            const w = taper * 4.5;
            for (let dx = -w; dx <= w; dx += 1) {
              const col = Math.abs(dx) < 1.5 ? WHITE : dy > -waveH * 0.5 ? C[4] : C[3];
              p.dot(waveX + dx, dy, col, fade * 0.9);
            }
          }
          // Air slivers trailing the wave
          sliver(p, waveX - 10, -waveH * 0.5, 0, waveH * 0.8, 1.6, C[4], fade * 0.65);
        }

        // 3. Deep Sundering Chasm on the floor
        if (slamAge < 0.55) {
          const crackFade = 1 - smooth(0.3, 0.55, slamAge);
          for (const c of floorCracks) {
            const reach = c.pts.length * clamp(slamAge / 0.1);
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

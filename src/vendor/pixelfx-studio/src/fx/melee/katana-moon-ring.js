import { Particles, Lights, P, Rng, fit, hex, clamp, smooth, ease, TAU, WHITE, READY } from "../../core/index.js";
import { star, sliver } from "./_lib.js";

export const meta = {
  name: "Katana moon ring",
  desc: "An iaido master draws in a blur, casting an ethereal closed-moon ring slash that traps the foe before detonating upon sheathing.",
  tags: ["melee", "katana", "samurai", "iaido", "moon", "slash", "ring", "combat", "finisher"],
  size: [240, 140],
  origin: [60, 102],
  duration: 2.2,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#0f1424", "#1b2844", "#2c4570", "#4870aa", "#7ba6e0", "#cbe0ff", "#ffffff"],
    outline: "#0a0c16",
    sparks: ["#ffffff", "#cbe0ff", "#7ba6e0", "#4870aa"],
    seed: 77,
  },
};

const BASE = { ...READY, weapon: "sword", sa: -0.4, crouch: 4, lean: 2, fx: 10, fy: -22, bx: 6, by: -24, ffx: 9, fbx: -8 };
const IAIDO_WAIT = { ...BASE, x: -4, crouch: 6, lean: 1, fx: 3, fy: -20, sa: -0.1, bx: -3, by: -22, sb: -0.2, fbx: -9, ffx: 8 };
const SLASH_DRAW = { ...BASE, x: 6, crouch: 4, lean: 6, fx: 22, fy: -26, sa: 0.85, bx: -6, by: -24, ffx: 13, fbx: -10, toeB: true, ghost: 1 };
const NOTO_START = { ...BASE, x: 4, crouch: 4, lean: 2, fx: 12, fy: -23, sa: -0.2, bx: 2, by: -21, sb: -0.1 };
const NOTO_SNAP = { ...BASE, x: 2, crouch: 3, lean: 1, fx: 5, fy: -21, sa: -0.1, bx: 0, by: -21, sb: -0.1 };

export const act = {
  target: { x: 54 },
  poses: [
    [-0.4, IAIDO_WAIT],
    [-0.08, { ...IAIDO_WAIT, crouch: 7, fx: 4, fy: -19 }],
    // Instant draw slash
    [0.02, SLASH_DRAW, "snap"],
    [0.18, { ...SLASH_DRAW, x: 6, crouch: 5, lean: 4, fx: 19, fy: -20, sa: 1.2 }],
    // Zanshin (residual mind) & Sheathing
    [0.42, NOTO_START],
    [0.72, NOTO_SNAP, "snap"], // Noto click!
    [1.1, { ...BASE, x: 1, crouch: 2, lean: 0 }],
    [1.8, BASE],
  ],
  hits: [
    // Multi-hit inside the moon ring
    { t: 0.04, stop: 0.03, push: 0.5, straw: 4, y: -26, flash: 0.03 },
    { t: 0.22, stop: 0.02, push: -0.3, straw: 3, y: -30, flash: 0.02 },
    { t: 0.38, stop: 0.02, push: 0.4, straw: 3, y: -22, flash: 0.02 },
    { t: 0.52, stop: 0.02, push: -0.3, straw: 3, y: -28, flash: 0.02 },
    // Grand finisher hit upon sheathing (Noto)
    { t: 0.72, stop: 0.18, shake: 0.35, amp: 4, push: -5.5, straw: 26, y: -26, flash: 0.08 },
  ],
  dust: [
    { t: -0.08, x: -4, n: 3, dir: -1 },
    { t: 0.02, x: 16, n: 7, dir: 1 },
    { t: 0.72, x: 2, n: 5, dir: 1 },
  ],
};

export function create(o) {
  const C = fit(o.palette, 7);
  const INK = hex(o.outline);
  const Rg = new Rng(o.seed);
  const floor = () => 0;
  const ps = new Particles({ rng: Rg, ground: floor, sparks: o.sparks });
  const lights = new Lights();

  const moonSpikes = Array.from({ length: 12 }, (_, i) => ({
    a: (i / 12) * TAU + Rg.range(-0.06, 0.06),
    len: (i % 2 === 0 ? 20 : 11) + Rg.range(0, 3),
    w: i % 2 === 0 ? 3.2 : 2.0,
  }));

  const ringCenter = { x: 54, y: -26, R: 30 };
  let t = 0;
  let drawHit = false;
  let notoExplosion = false;

  return {
    update(dt) {
      t += dt;

      // 1. Initial draw strike flash (t = 0.02)
      if (!drawHit && t >= 0.02) {
        drawHit = true;
        lights.add(ringCenter.x, ringCenter.y, 65, C[4], 0.7, 0.3);
        lights.add(ringCenter.x, ringCenter.y, 22, WHITE, 0.9, 0.1);

        // Sparks swirling along circle rim
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * TAU + Rg.range(-0.1, 0.1);
          const sp = Rg.range(60, 160);
          ps.spawn(P.SPARK, ringCenter.x + Math.cos(a) * ringCenter.R, ringCenter.y + Math.sin(a) * ringCenter.R * 0.88, -Math.sin(a) * sp * 0.8, Math.cos(a) * sp * 0.8, Rg.range(0.18, 0.4));
        }
      }

      // 2. Trapped moon particles & petals drifting inside the ring (0.1 ~ 0.7)
      if (t >= 0.1 && t < 0.72 && Rg.chance(0.55)) {
        const a = Rg.range(0, TAU);
        const rad = Rg.range(6, ringCenter.R - 4);
        const px = ringCenter.x + Math.cos(a) * rad;
        const py = ringCenter.y + Math.sin(a) * rad * 0.85;
        ps.spawn(P.MOTE, px, py, Rg.range(-15, 15), Rg.range(-20, 10), Rg.range(0.25, 0.5), Rg.chance(0.6) ? C[5] : WHITE, 0.6);
      }

      // 3. Noto sheathing detonation (t = 0.72)
      if (!notoExplosion && t >= 0.72) {
        notoExplosion = true;
        lights.add(ringCenter.x, ringCenter.y, 85, C[4], 0.85, 0.45);
        lights.add(ringCenter.x, ringCenter.y, 30, WHITE, 1.0, 0.15);

        // Burst of moon sparks expanding outward radially
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * TAU + Rg.range(-0.1, 0.1);
          const sp = Rg.range(120, 320);
          ps.spawn(P.SPARK, ringCenter.x, ringCenter.y, Math.cos(a) * sp, Math.sin(a) * sp * 0.9, Rg.range(0.2, 0.55));
        }

        // Brilliant moon stars
        for (let i = 0; i < 8; i++) {
          const a = Rg.range(0, TAU);
          const sp = Rg.range(40, 140);
          ps.spawn(P.STAR, ringCenter.x, ringCenter.y, Math.cos(a) * sp, Math.sin(a) * sp - 15, Rg.range(0.35, 0.65), Rg.chance(0.5) ? C[5] : WHITE, Rg.range(1.5, 3.0), Rg.range(0.06, 0.2));
        }

        // Ground dust beneath the moon ring
        for (let i = 0; i < 6; i++) {
          ps.spawn(P.DUST, ringCenter.x + Rg.range(-18, 18), -1, Rg.range(-35, 35), -Rg.range(10, 25), Rg.range(0.35, 0.6), "#404c66", Rg.range(1.5, 2.6));
        }
      }

      ps.update(dt);
      lights.update(dt);
    },

    draw(p) {
      // A. The Closed Moon Ring Slash (0.02 ~ 0.85)
      if (t >= 0.02 && t < 0.9) {
        const ringAge = t - 0.02;
        const progress = clamp(ringAge / 0.15);
        const fade = t < 0.72 ? 1 : 1 - smooth(0.72, 0.9, t);

        const currentSpan = TAU * ease.outQuad(progress);
        const R = ringCenter.R;
        const sy = 0.88; // isometric tilt

        // Outer Moon Ring
        const numPts = 72;
        for (let i = 0; i <= numPts; i++) {
          const u = (i / numPts) * currentSpan;
          const a = u - Math.PI / 2;
          const px = ringCenter.x + Math.cos(a) * R;
          const py = ringCenter.y + Math.sin(a) * R * sy;

          const edgeThick = t < 0.72 ? 1.8 : 1.8 * (1 - (t - 0.72) / 0.18);
          p.dot(px, py, WHITE, fade * 0.95);
          p.dot(px + Math.cos(a) * edgeThick, py + Math.sin(a) * edgeThick, C[4], fade * 0.7);
          p.dot(px - Math.cos(a) * edgeThick, py - Math.sin(a) * edgeThick, C[3], fade * 0.5);
        }

        // Lunar Eclipse Core: gentle dark dimming inside the ring
        if (progress >= 0.9 && t < 0.72) {
          p.glow(ringCenter.x, ringCenter.y, R * 0.8, C[4], 0.25);
        }
      }

      // B. Crossing Lunar Cuts appearing inside ring (0.2 ~ 0.7)
      if (t >= 0.2 && t < 0.72) {
        const cuts = [
          { t0: 0.22, x0: ringCenter.x - 20, y0: ringCenter.y - 14, x1: ringCenter.x + 20, y1: ringCenter.y + 14 },
          { t0: 0.38, x0: ringCenter.x + 18, y0: ringCenter.y - 16, x1: ringCenter.x - 18, y1: ringCenter.y + 16 },
          { t0: 0.52, x0: ringCenter.x - 22, y0: ringCenter.y + 4, x1: ringCenter.x + 22, y1: ringCenter.y - 6 },
        ];

        for (const cut of cuts) {
          const age = t - cut.t0;
          if (age >= 0 && age < 0.14) {
            const cutFade = 1 - age / 0.14;
            p.line(cut.x0, cut.y0, cut.x1, cut.y1, WHITE, cutFade * 0.95);
            p.line(cut.x0, cut.y0 + 1, cut.x1, cut.y1 + 1, C[4], cutFade * 0.6);
            p.line(cut.x0, cut.y0 - 1, cut.x1, cut.y1 - 1, C[4], cutFade * 0.6);
          }
        }
      }

      // C. Noto Detonation: Moon Star & Ring Shatter (0.72 ~ 1.25)
      const notoAge = t - 0.72;
      if (notoAge >= 0 && notoAge < 0.5) {
        const fade = 1 - smooth(0.18, 0.5, notoAge);

        // Central Super Moon Star
        if (notoAge < 0.26) {
          const starAge = notoAge / 0.26;
          const pop = ease.outBack(clamp(starAge / 0.18), 1.9);
          const sc = pop * (1 - starAge * 0.85);
          if (sc > 0.05) {
            star(p, ringCenter.x, ringCenter.y, moonSpikes, sc * 1.4, 1.1, WHITE, C[5], C[3], INK);
          }
          p.glow(ringCenter.x, ringCenter.y, 45, C[4], 0.7 * (1 - starAge));
        }

        // Moon ring expanding and shattering into slivers
        const expandR = ringCenter.R + ease.outQuad(clamp(notoAge / 0.3)) * 32;
        sliver(p, ringCenter.x, ringCenter.y, 0, expandR, TAU, C[4], fade * 0.5);
        sliver(p, ringCenter.x, ringCenter.y, 0, expandR * 0.9, TAU, WHITE, fade * 0.65);
      }
    },
  };
}

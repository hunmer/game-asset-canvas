// Corpse explosion (尸爆恶咒): A tactical RPG necromancer ultimate;
// the necromancer channels dark energy into fallen remains, causing them to swell with spectral fire before detonating into bone shrapnel, toxic fumes and screaming ghost motes.
import {
  Particles,
  Bits,
  Lights,
  B,
  P,
  Rng,
  fit,
  sparkle,
  clamp,
  smooth,
  seg,
  lerp,
  ease,
  TAU,
  WHITE,
  READY,
} from "../../core/index.js";
import { VOID } from "./_lib.js";

export const meta = {
  name: "Corpse explosion",
  desc: "The necromancer channels soul flame into fallen remains, which swell and violently detonate into a 3x3 blast of jagged bone shards, toxic miasma and wailing souls.",
  tags: ["shadow", "necromancer", "corpse", "explosion", "poison", "bone", "tactical", "aoe", "one-shot"],
  size: [216, 140],
  origin: [68, 110],
  duration: 2.6,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#0a140d", "#122a18", "#1c4d25", "#2a7836", "#44b04e", "#76f06a", "#c4ff98", "#ffffff"],
    bone: ["#1c1612", "#3a3024", "#665640", "#a28e6c", "#d8c49e", "#faeed4"],
    seed: 3,
  },
};

const TX = 42; // Corpse position
const CASTER_X = -24;

const STAND = { weapon: "handle", crouch: 2, fx: 10, fy: -18, sa: 0.2, bx: 4, by: -16 };
const CHANTRY = { weapon: "handle", two: true, crouch: 4, lean: -2, fx: 4, fy: -26, bx: 6, by: -26, sa: -1.2 };
const INVOKE = { weapon: "handle", crouch: 2, lean: -3, fx: 8, fy: -32, sa: -0.8, bx: -6, by: -24 };
const DETONATE = { weapon: "handle", crouch: 6, lean: 4, fx: 10, fy: -18, sa: 1.4, bx: 8, by: -18, ffx: 8, fbx: -7 };
const RECOVER = { weapon: "handle", crouch: 3, lean: 1, fx: 8, fy: -20, sa: 0.4, bx: 4, by: -18 };

export const act = {
  target: { x: TX },
  poses: [
    [-0.40, { ...STAND, x: CASTER_X }],
    [-0.10, { ...CHANTRY, x: CASTER_X }],
    [0.25, { ...INVOKE, x: CASTER_X }],
    [0.72, { ...DETONATE, x: CASTER_X }, "snap"],
    [1.20, { ...RECOVER, x: CASTER_X }],
    [1.80, { ...STAND, x: CASTER_X }],
    [2.60, READY],
  ],
  hits: [
    { t: 0.72, stop: 0.14, shake: 0.28, amp: 4, push: 3.8, straw: 32, skin: "poison", y: -16 },
  ],
  dust: [
    { t: 0.72, x: TX, n: 10, dir: 1 },
  ],
};

const T_IGNITE = 0.15;
const T_BLAST = 0.72;
const T_END = 2.55;

export function create(o) {
  const C = fit(o.palette, 8);
  const BN = fit(o.bone, 6);
  const R = new Rng(o.seed);
  const floor = () => 0;

  const ps = new Particles({
    rng: R,
    ground: floor,
    sparks: [WHITE, C[6], C[5], C[3]],
    haze: C[4],
  });
  const bones = new Bits({ ground: floor });
  const lights = new Lights();

  let t = 0;
  let blasted = false;

  // Draw the fallen skeletal remains before explosion
  function drawCorpse(p) {
    if (t >= T_BLAST) return;

    const sh = t > 0.45 ? Math.sin((t - 0.45) * 45) * 1.2 : 0;
    const cx = TX + sh;
    const cy = 0;

    // Ribcage & skull bones on floor
    p.line(cx - 7, cy - 2, cx + 7, cy - 2, BN[4]); // spine
    p.line(cx - 5, cy - 5, cx - 1, cy - 1, BN[3]); // ribs
    p.line(cx + 1, cy - 5, cx + 5, cy - 1, BN[3]);
    p.circle(cx + 8, cy - 4, 3, BN[4]); // skull
    p.dot(cx + 9, cy - 5, BN[1]); // eye socket
    p.dot(cx + 7, cy - 5, BN[1]);

    // Ghostly green soul fire igniting inside ribcage
    if (t >= T_IGNITE) {
      const u = seg(t, T_IGNITE, T_BLAST);
      const glowR = lerp(4, 14, ease.inQuad(u));
      const col = u > 0.8 ? WHITE : u > 0.4 ? C[6] : C[4];
      p.circle(cx, cy - 3, glowR * 0.5, col);
      p.glow(cx, cy - 3, glowR * 1.5, C[5], 0.45 * u);
    }
  }

  // Draw the necrotic blast shockwave and toxic puddle
  function drawToxicBlast(p) {
    if (t < T_BLAST || t >= T_END) return;

    const u = (t - T_BLAST) / (T_END - T_BLAST);
    const alpha = (1 - u) * (1 - u);
    if (alpha <= 0.01) return;

    // 1. Toxic acidic floor puddle
    const puddleR = 26 * (1 - u * 0.5);
    p.ellipse(TX, 0, puddleR, puddleR * 0.32, C[2], alpha * 0.75);
    p.ellipse(TX, 0, puddleR * 0.65, puddleR * 0.2, C[4], alpha * 0.6);

    // Bubbles on puddle
    if (u < 0.6) {
      const b1 = Math.sin(t * 14) * 0.5 + 0.5;
      const b2 = Math.cos(t * 18) * 0.5 + 0.5;
      p.dot(TX - 6, -1, WHITE, b1 * alpha);
      p.dot(TX + 8, 0, C[6], b2 * alpha);
    }

    // 2. High-speed necrotic shockwave ring
    if (t < T_BLAST + 0.38) {
      const uShock = (t - T_BLAST) / 0.38;
      const ringR = lerp(6, 48, ease.outCubic(uShock));
      const ringA = (1 - uShock) * 0.9;
      p.ellipse(TX, -12, ringR, ringR * 0.65, (d) => (d > 0.8 ? WHITE : C[5]), ringA);
    }
  }

  return {
    update(dt) {
      t += dt;

      // Soul fire wisps lifting before blast
      if (t > T_IGNITE && t < T_BLAST && R.chance(0.35)) {
        ps.spawn(
          P.FLAKE,
          TX + R.range(-6, 6),
          -R.range(2, 8),
          R.range(-8, 8),
          -R.range(15, 35),
          R.range(0.35, 0.65),
          R.chance(0.6) ? C[6] : C[4]
        );
      }

      // Detonation instant
      if (!blasted && t >= T_BLAST) {
        blasted = true;
        lights.add(TX, -16, 60, C[6], 1.0, 0.45);
        lights.add(TX, -16, 24, WHITE, 0.95, 0.15);

        // Exploding jagged bone shards & chunks
        for (let i = 0; i < 22; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(70, 180);
          bones.add({
            kind: i % 2 === 0 ? B.SHARD : B.CHUNK,
            x: TX + R.range(-4, 4),
            y: -R.range(2, 8),
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp * 0.6 - R.range(30, 80),
            g: 0.9,
            drag: 0.5,
            bounce: 0.28,
            life: R.range(0.8, 1.25),
            a: R.range(0, TAU),
            va: R.range(-18, 18),
            s: R.range(1.4, 2.8),
            c: R.pick([BN[3], BN[4], BN[5]]),
          });
        }

        // Toxic green poison gas puffs boiling outward
        for (let i = 0; i < 14; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(40, 110);
          ps.spawn(
            P.SMOKE,
            TX + R.range(-6, 6),
            -R.range(4, 16),
            Math.cos(a) * sp,
            Math.sin(a) * sp * 0.6 - R.range(10, 30),
            R.range(0.8, 1.3),
            C[4],
            R.range(2.6, 4.4)
          );
        }

        // Screaming soul sparks & motes
        for (let i = 0; i < 24; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(80, 200);
          ps.spawn(
            P.SPARK,
            TX,
            -8,
            Math.cos(a) * sp,
            Math.sin(a) * sp * 0.8 - R.range(20, 50),
            R.range(0.3, 0.6)
          );
        }

        for (let i = 0; i < 12; i++) {
          ps.spawn(
            P.STAR,
            TX + R.range(-8, 8),
            -R.range(8, 24),
            R.range(-30, 30),
            -R.range(20, 60),
            R.range(0.4, 0.8),
            WHITE,
            R.range(1, 2)
          );
        }
      }

      bones.update(dt);
      ps.update(dt);
      lights.update(dt);
    },

    drawBack(p) {
      if (t >= T_END) return;
      drawCorpse(p);
      drawToxicBlast(p);
      ps.draw(p, "back");
    },

    draw(p) {
      if (t >= T_END) return;

      // Center white flash on explosion hero frame
      if (t >= T_BLAST && t < T_BLAST + 0.07) {
        p.circle(TX, -12, 10, WHITE);
        sparkle(p, TX, -12, 12, WHITE, C[6], 1.0);
      }

      bones.draw(p);
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}

// Shadowstep execution (影步绝杀): A tactical RPG assassin ultimate;
// the assassin dissolves into shadow, travels beneath the target, erupts behind their back and executes a lethal dual cross-slash with ground shadow spikes.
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
import { VOID, unlight } from "./_lib.js";

export const meta = {
  name: "Shadowstep execution",
  desc: "The assassin sinks into a shadow puddle, travels beneath the target, erupts behind them and executes a lethal dual-dagger cross-cleave with shadow spikes.",
  tags: ["shadow", "assassin", "dagger", "backstab", "teleport", "crit", "tactical", "melee", "one-shot"],
  size: [240, 120],
  origin: [60, 96],
  duration: 2.2,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#08040d", "#1a0824", "#3b0f44", "#721a68", "#b8246e", "#e6385d", "#ff7878", "#ffffff"],
    shadow: VOID,
    seed: 7,
  },
};

const TX = 74; // Target X position
const START_X = -16;
const BEHIND_X = 96;

const STANCE = { weapon: "dagger", offWeapon: "dagger", crouch: 4, lean: 2, fx: 9, fy: -18, sa: 0.5, bx: -6, by: -20, sb: -2.3 };
const SINK = { ...STANCE, x: START_X, crouch: 8, lean: 5, y: 10, fx: 4, fy: -10, bx: -3, by: -12 };
const EMERGE = { weapon: "dagger", offWeapon: "dagger", yaw: Math.PI, x: BEHIND_X, y: -2, crouch: 5, lean: -4, fx: 12, fy: -32, sa: -2.2, bx: -10, by: -32, sb: 2.2, armsFront: true };
const STRIKE = { weapon: "dagger", offWeapon: "dagger", yaw: Math.PI, x: BEHIND_X, y: 0, crouch: 4, lean: 5, fx: -4, fy: -22, sa: 1.2, bx: 8, by: -24, sb: -1.0 };
const LAND = { weapon: "dagger", offWeapon: "dagger", yaw: Math.PI, x: BEHIND_X, y: 0, crouch: 6, lean: 3, fx: 6, fy: -16, sa: 0.6, bx: -4, by: -18, sb: -2.2 };
const RECOVER = { weapon: "dagger", offWeapon: "dagger", yaw: Math.PI, x: BEHIND_X, crouch: 3, lean: 1, fx: 8, fy: -18, sa: 0.4, bx: -5, by: -19, sb: -2.2 };

export const actorAlpha = (t) => (t >= 0.22 && t < 0.36 ? 0 : 1);

export const act = {
  target: { x: TX },
  poses: [
    [-0.40, { ...STANCE, x: START_X }],
    [-0.10, { ...STANCE, x: START_X, crouch: 5 }],
    [0.10, { ...SINK, x: START_X }],
    [0.22, { ...SINK, y: 14 }, "line"],
    [0.36, EMERGE, "snap"],
    [0.48, STRIKE, "snap"],
    [0.85, LAND],
    [1.40, RECOVER],
    [2.20, { ...READY, x: BEHIND_X, yaw: Math.PI }],
  ],
  hits: [
    { t: 0.50, stop: 0.16, shake: 0.26, amp: 3, push: -3.4, straw: 32, skin: "shadow", y: -24 },
  ],
  dust: [
    { t: 0.36, x: BEHIND_X, n: 6, dir: -1 },
    { t: 0.48, x: TX, n: 8, dir: -1 },
  ],
};

const T_SINK = 0.08;
const T_TRAVEL = 0.22;
const T_EMERGE = 0.36;
const T_HIT = 0.50;
const T_END = 2.15;

export function create(o) {
  const C = fit(o.palette, 8);
  const V = fit(o.shadow, 8);
  const R = new Rng(o.seed);
  const floor = () => 0;

  const ps = new Particles({
    rng: R,
    ground: floor,
    sparks: [WHITE, C[6], C[5], C[3]],
    haze: C[4],
  });
  const chips = new Bits({ ground: floor });
  const lights = new Lights();

  // Shadow spikes erupting under target
  const spikeConfig = [
    { dx: -8, h: 28, lean: -4, at: 0.50 },
    { dx: -2, h: 36, lean: -1, at: 0.50 },
    { dx: 5, h: 32, lean: 3, at: 0.51 },
    { dx: 11, h: 24, lean: 5, at: 0.52 },
  ];

  let t = 0;
  let struck = false;

  // Draw shadow pools on the floor (sink pool and emergence pool)
  function drawShadowPools(p) {
    // 1. Initial sink pool at START_X
    if (t < 0.4) {
      const u = smooth(0, 0.12, t) * (1 - smooth(0.25, 0.38, t));
      const rx = 16 * u;
      const ry = rx * 0.34;
      p.ellipse(START_X, 0, rx, ry, V[0], 0.85);
      p.ellipse(START_X, 0, rx * 0.7, ry * 0.7, C[1], 0.6);
    }

    // 2. Fast moving shadow streak across the floor
    if (t >= T_TRAVEL && t < T_EMERGE + 0.05) {
      const u = seg(t, T_TRAVEL, T_EMERGE);
      const curX = lerp(START_X, BEHIND_X, ease.inOutCubic(u));
      const streakW = 18;
      p.ellipse(curX, 0, streakW, 4, V[0], 0.9);
      p.line(curX - 22, 0, curX + 10, 0, C[4], 0.75);
    }

    // 3. Emergence shadow pool behind target at BEHIND_X
    if (t >= T_EMERGE - 0.05 && t < 1.6) {
      const u = smooth(T_EMERGE - 0.05, T_EMERGE + 0.1, t) * (1 - smooth(1.1, 1.6, t));
      const rx = 18 * u;
      const ry = rx * 0.34;
      p.ellipse(BEHIND_X, 0, rx, ry, V[0], 0.85);
      p.ellipse(BEHIND_X, 0, rx * 0.65, ry * 0.65, C[2], 0.6);
    }
  }

  // Draw the lethal dual cross-slash arcs over the target's spine
  function drawCrossSlash(p) {
    if (t < T_HIT || t >= T_HIT + 0.38) return;

    const u = (t - T_HIT) / 0.38;
    const grow = ease.outCubic(Math.min(1, u * 2.5));
    const alpha = (1 - u) * (1 - u);
    if (alpha <= 0.01) return;

    const midX = TX;
    const midY = -24;
    const len = 28 * grow;

    // Slash 1: Descending angle (top-right to bottom-left)
    const ang1 = 2.45; // rad
    const ca1 = Math.cos(ang1), sa1 = Math.sin(ang1);
    const p1a_x = midX - ca1 * len * 0.9, p1a_y = midY - sa1 * len * 0.9;
    const p1b_x = midX + ca1 * len * 1.1, p1b_y = midY + sa1 * len * 1.1;

    p.line(p1a_x, p1a_y, p1b_x, p1b_y, WHITE, alpha);
    p.line(p1a_x - 1, p1a_y, p1b_x - 1, p1b_y, C[6], alpha * 0.8);
    p.line(p1a_x + 1, p1a_y, p1b_x + 1, p1b_y, C[4], alpha * 0.7);

    // Slash 2: Ascending angle (bottom-right to top-left)
    const ang2 = -2.35; // rad
    const ca2 = Math.cos(ang2), sa2 = Math.sin(ang2);
    const p2a_x = midX - ca2 * len * 0.9, p2a_y = midY - sa2 * len * 0.9;
    const p2b_x = midX + ca2 * len * 1.1, p2b_y = midY + sa2 * len * 1.1;

    p.line(p2a_x, p2a_y, p2b_x, p2b_y, WHITE, alpha);
    p.line(p2a_x - 1, p2a_y, p2b_x - 1, p2b_y, C[6], alpha * 0.8);
    p.line(p2a_x + 1, p2a_y, p2b_x + 1, p2b_y, C[4], alpha * 0.7);

    // Crossing intersection critical bloom
    if (u < 0.22) {
      sparkle(p, midX, midY, 6 * (1 - u / 0.22), WHITE, C[6], 0.9);
      p.glow(midX, midY, 22, C[5], 0.6);
    }
  }

  // Draw ground shadow spikes skewering the target from below
  function drawShadowSpikes(p) {
    if (t < T_HIT || t >= 1.7) return;

    const u = seg(t, T_HIT, T_HIT + 0.15);
    const grow = ease.outBack(u, 1.8);
    const crumble = smooth(1.1, 1.7, t);
    const alpha = 1 - crumble;
    if (alpha <= 0.01) return;

    for (const sp of spikeConfig) {
      const bx = TX + sp.dx;
      const h = sp.h * grow * (1 - crumble * 0.6);
      if (h < 2) continue;

      const tx = bx + sp.lean * (h / sp.h);
      const ty = -h;

      // Obsidian shadow spike: dark body, lit edge, white needle tip
      p.line(bx - 1, 0, tx, ty, V[1], alpha * 0.9);
      p.line(bx, 0, tx, ty, V[0], alpha);
      p.line(bx + 1, 0, tx, ty, C[5], alpha * 0.8);
      p.dot(tx, ty, WHITE, alpha);

      if (u > 0.8 && crumble < 0.3) {
        p.glow(tx, ty, 8, C[4], 0.25 * alpha);
      }
    }
  }

  return {
    update(dt) {
      t += dt;

      // Sinking shadow smoke wisps
      if (t > T_SINK && t < T_TRAVEL && R.chance(0.4)) {
        ps.spawn(
          P.SMOKE,
          START_X + R.range(-6, 6),
          -R.range(2, 14),
          R.range(-10, 10),
          -R.range(15, 35),
          R.range(0.4, 0.7),
          V[2],
          R.range(1.5, 2.5)
        );
      }

      // Emergence eruption wisps behind target
      if (t > T_EMERGE - 0.04 && t < T_EMERGE + 0.12 && R.chance(0.6)) {
        ps.spawn(
          P.SMOKE,
          BEHIND_X + R.range(-8, 8),
          -R.range(4, 20),
          R.range(-15, 15),
          -R.range(20, 50),
          R.range(0.5, 0.8),
          C[2],
          R.range(1.8, 3.2)
        );
        ps.spawn(P.FLAKE, BEHIND_X + R.range(-6, 6), -R.range(10, 26), R.range(-20, 20), -R.range(10, 30), R.range(0.3, 0.6), C[5]);
      }

      // Lethal execution strike detonation
      if (!struck && t >= T_HIT) {
        struck = true;
        lights.add(TX, -24, 48, C[6], 1.0, 0.35);
        lights.add(TX, -24, 20, WHITE, 0.9, 0.12);

        // Crimson & white crit sparks exploding forward through target
        for (let i = 0; i < 22; i++) {
          const a = Math.PI + R.range(-0.7, 0.7); // forward blast direction towards left
          const sp = R.range(70, 180);
          ps.spawn(
            P.SPARK,
            TX + R.range(-3, 3),
            -24 + R.range(-4, 4),
            Math.cos(a) * sp,
            Math.sin(a) * sp * 0.7 - R.range(10, 40),
            R.range(0.25, 0.5)
          );
        }

        // Obsidian thorn shards
        for (let i = 0; i < 10; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(40, 110);
          chips.add({
            kind: B.SHARD,
            x: TX + R.range(-6, 6),
            y: -R.range(10, 28),
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp * 0.6 - R.range(10, 35),
            g: 0.85,
            drag: 0.5,
            bounce: 0.22,
            life: R.range(0.65, 0.95),
            a: R.range(0, TAU),
            va: R.range(-16, 16),
            s: R.range(1.2, 2.2),
            c: R.pick([V[1], V[2], C[3]]),
          });
        }
      }

      // Shadow spike crumbling dust
      if (t > 1.1 && t < 1.5 && R.chance(0.3)) {
        ps.spawn(
          P.DUST,
          TX + R.range(-8, 8),
          -R.range(2, 16),
          R.range(-10, 10),
          -R.range(5, 15),
          R.range(0.4, 0.7),
          V[2],
          R.range(1.2, 2.0)
        );
      }

      chips.update(dt);
      ps.update(dt);
      lights.update(dt);
    },

    drawBack(p) {
      if (t >= T_END) return;
      drawShadowPools(p);
      drawShadowSpikes(p);
      ps.draw(p, "back");
    },

    draw(p) {
      if (t >= T_END) return;

      drawCrossSlash(p);

      chips.draw(p);
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}

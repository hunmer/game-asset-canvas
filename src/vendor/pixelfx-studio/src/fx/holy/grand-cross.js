// Grand Cross (审判圣十字): A tactical RPG paladin ultimate;
// the paladin plunges their sword into the earth as a celestial blade crashes down, sending four searing holy pillars surging outward along the cross axes.
import {
  Particles,
  Bits,
  Lights,
  B,
  P,
  Rng,
  fit,
  sparkle,
  flare,
  clamp,
  smooth,
  seg,
  lerp,
  ease,
  TAU,
  WHITE,
  mix,
  READY,
} from "../../core/index.js";
import { GOLD, oval, Feathers, FAR, NEAR } from "./_lib.js";

export const meta = {
  name: "Grand cross",
  desc: "The paladin plants their blade into the earth as a celestial sword crashes from above, sending four surging beams of holy fire and pillars outward along the cross axes.",
  tags: ["holy", "paladin", "cross", "smite", "blade", "impact", "tactical", "ground", "one-shot"],
  size: [240, 192],
  origin: [120, 156],
  duration: 3.2,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: { palette: GOLD, seed: 8 },
};

const PRAY = { weapon: "greatsword", two: true, turn: 1, crouch: 5, lean: -3, fx: 4, fy: -26, bx: 6, by: -26, sa: -1.2 };
const PLUNGE = { weapon: "greatsword", two: true, turn: 0.95, crouch: 7, lean: 4, fx: 6, fy: -14, bx: 8, by: -14, sa: 1.57, ffx: 8, fbx: -7 };
const HOLD = { weapon: "greatsword", two: true, turn: 0.95, crouch: 6, lean: 3, fx: 6, fy: -15, bx: 8, by: -15, sa: 1.57, ffx: 8, fbx: -7 };
const RECOVER = { weapon: "greatsword", two: true, turn: 1, crouch: 3, lean: 1, fx: 9, fy: -20, bx: 9, by: -20, sa: 0.4 };

export const act = {
  poses: [
    [-0.40, { weapon: "greatsword", two: true, ...READY, sa: -0.6 }],
    [-0.10, PRAY],
    [0.25, { ...PRAY, crouch: 4, fy: -28, by: -28 }],
    [0.52, PLUNGE, "snap"],
    [1.20, HOLD],
    [1.80, { ...HOLD, crouch: 5, fy: -16, by: -16 }],
    [2.30, RECOVER],
    [2.80, { weapon: "greatsword", two: true, ...READY, sa: -0.6 }],
    [3.20, READY],
  ],
  hits: [
    { t: 0.65, stop: 0.12, shake: 0.22, amp: 3, straw: 24, flash: 1 },
  ],
};

const SY = 0.36;
const TOP = -152;
const T_SIGIL = 0.15;
const T_SWORD_DROP = 0.48;
const T_IMPACT = 0.65;
const T_CROSS_MAX = 1.40;
const T_COOL = 2.40;
const T_END = 3.15;

const CROSS_LEN_X = 76;
const CROSS_LEN_Y_FAR = 32;
const CROSS_LEN_Y_NEAR = 22;

export function create(o) {
  const C = fit(o.palette, 8);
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
  const loose = new Feathers(R, 0);

  // Ground scorch crack lines extending along the cross axes
  const crackLines = [
    // East (+X)
    Array.from({ length: 6 }, (_, i) => ({ x: (i + 1) * 12 + R.range(-2, 2), y: R.range(-1, 1) * SY })),
    // West (-X)
    Array.from({ length: 6 }, (_, i) => ({ x: -(i + 1) * 12 + R.range(-2, 2), y: R.range(-1, 1) * SY })),
    // North (-Y, far)
    Array.from({ length: 5 }, (_, i) => ({ x: R.range(-2, 2), y: -(i + 1) * 6 * SY })),
    // South (+Y, near)
    Array.from({ length: 4 }, (_, i) => ({ x: R.range(-2, 2), y: (i + 1) * 5 * SY })),
  ];

  let t = 0;
  let impacted = false;

  // Celestial Giant Blade falling from heaven
  function drawCelestialBlade(p) {
    if (t < T_SWORD_DROP || t >= T_IMPACT + 0.5) return;

    const uDrop = seg(t, T_SWORD_DROP, T_IMPACT);
    const tipY = t >= T_IMPACT ? 0 : lerp(TOP + 20, 0, ease.inCubic(uDrop));
    const bladeH = 46;
    const hiltH = 12;
    const guardW = 15;
    const bladeW = 6;

    const alpha = t < T_IMPACT ? 1 : 1 - (t - T_IMPACT) / 0.5;
    const isImpactWhite = t >= T_IMPACT && t < T_IMPACT + 0.08;

    const yBladeTop = Math.max(TOP + 14, tipY - bladeH);
    const yGuard = yBladeTop;
    const yHiltTop = Math.max(TOP + 2, yGuard - hiltH);

    // Speed streaks above the blade
    if (t < T_IMPACT && yHiltTop > TOP + 4) {
      for (const dx of [-6, -2, 2, 6]) {
        p.line(dx, Math.max(TOP + 2, yHiltTop - 18), dx, yHiltTop, C[6], 0.7);
      }
    }

    // Blade body
    if (tipY > yBladeTop) {
      p.beam(0, yBladeTop, 0, tipY, bladeW, (u, v) => (isImpactWhite || v < 0.35 ? WHITE : v < 0.7 ? C[6] : C[5]), alpha);
    }

    // Crossguard
    if (yGuard > TOP + 10) {
      p.beam(-guardW, yGuard, guardW, yGuard, 4, isImpactWhite ? WHITE : C[6], alpha);
      p.dot(-guardW - 1, yGuard, C[4], alpha);
      p.dot(guardW + 1, yGuard, C[4], alpha);
    }

    // Hilt & Pommel
    if (yGuard > yHiltTop) {
      p.line(0, yHiltTop, 0, yGuard, isImpactWhite ? WHITE : C[7], alpha);
      p.dot(0, yHiltTop, WHITE, alpha);
    }

    p.glow(0, Math.max(TOP + 10, tipY - bladeH * 0.5), 20, C[5], 0.35 * alpha);
  }

  // Floor sacred mandala & cross sigil
  function drawFloorSigil(p, layer) {
    const k = smooth(T_SIGIL, T_SIGIL + 0.3, t) * (1 - smooth(T_COOL, T_END, t));
    if (k <= 0.01) return;

    const keep = layer === "back" ? FAR : NEAR;
    const rot = t * 0.6;

    // Central concentric circles
    oval(p, 0, 0, 22, 22 * SY, (g) => {
      const tick = Math.cos((g + rot) * 8);
      return tick > 0.5 ? WHITE : C[6];
    }, k * 0.8, keep);

    oval(p, 0, 0, 14, 14 * SY, C[5], k * 0.6, keep);
    oval(p, 0, 0, 6, 6 * SY, C[4], k * 0.5, keep);

    // Floor cross guide lines
    if (layer === "front") {
      p.glow(0, 0, 28, C[4], 0.3 * k);
    }
  }

  // Four-way cross surge beams & vertical holy blade pillars
  function drawCrossSurge(p, layer) {
    if (t < T_IMPACT || t >= T_END) return;

    const uSurge = ease.outCubic(seg(t, T_IMPACT, T_CROSS_MAX));
    const fade = 1 - smooth(T_COOL - 0.2, T_END, t);
    const alpha = fade;
    if (alpha <= 0.01) return;

    const curX = CROSS_LEN_X * uSurge;
    const curYFar = CROSS_LEN_Y_FAR * uSurge;
    const curYNear = CROSS_LEN_Y_NEAR * uSurge;

    // Far arm (North, behind character)
    if (layer === "back") {
      const farY = -curYFar;
      p.line(0, 0, 0, farY, (u) => (u < 0.2 ? WHITE : C[6]), alpha * 0.85);
      p.line(-1, 0, -1, farY, C[5], alpha * 0.6);
      p.line(1, 0, 1, farY, C[5], alpha * 0.6);

      // Vertical holy pillar at the surge head
      if (curYFar > 6) {
        const h = Math.min(35, curYFar * 1.5) * fade;
        p.beam(0, farY - h, 0, farY, 5, (u, v) => (v < 0.4 ? WHITE : C[6]), alpha * 0.8);
        p.glow(0, farY - h * 0.5, 14, C[5], 0.35 * alpha);
      }
    }

    // Near, Left, Right arms (in front of character)
    if (layer === "front") {
      // East arm (+X)
      p.line(0, 0, curX, 0, (u) => (u < 0.15 ? WHITE : C[6]), alpha * 0.9);
      p.line(0, -1, curX, -1, C[5], alpha * 0.65);
      p.line(0, 1, curX, 1, C[5], alpha * 0.65);

      // West arm (-X)
      p.line(0, 0, -curX, 0, (u) => (u < 0.15 ? WHITE : C[6]), alpha * 0.9);
      p.line(0, -1, -curX, -1, C[5], alpha * 0.65);
      p.line(0, 1, -curX, 1, C[5], alpha * 0.65);

      // South arm (+Y, near)
      const nearY = curYNear;
      p.line(0, 0, 0, nearY, (u) => (u < 0.2 ? WHITE : C[6]), alpha * 0.9);
      p.line(-1, 0, -1, nearY, C[5], alpha * 0.65);
      p.line(1, 0, 1, nearY, C[5], alpha * 0.65);

      // Vertical blade pillars at East & West heads
      if (curX > 10) {
        const h = Math.min(42, curX * 0.8) * fade;
        // East pillar
        p.beam(curX, -h, curX, 0, 6, (u, v) => (v < 0.4 ? WHITE : C[6]), alpha * 0.85);
        p.glow(curX, -h * 0.5, 16, C[5], 0.35 * alpha);

        // West pillar
        p.beam(-curX, -h, -curX, 0, 6, (u, v) => (v < 0.4 ? WHITE : C[6]), alpha * 0.85);
        p.glow(-curX, -h * 0.5, 16, C[5], 0.35 * alpha);
      }

      // Near pillar
      if (curYNear > 5) {
        const h = Math.min(30, curYNear * 1.6) * fade;
        p.beam(0, nearY - h, 0, nearY, 5, (u, v) => (v < 0.4 ? WHITE : C[6]), alpha * 0.85);
        p.glow(0, nearY - h * 0.5, 14, C[5], 0.35 * alpha);
      }
    }
  }

  // Molten cooling floor cracks along the cross
  function drawMoltenCracks(p) {
    if (t < T_IMPACT || t >= T_END) return;

    const heat = clamp(1 - (t - T_IMPACT) / (T_COOL - T_IMPACT));
    if (heat <= 0.01) return;

    for (const line of crackLines) {
      for (let i = 0; i < line.length - 1; i++) {
        const A = line[i], Bp = line[i + 1];
        const col = heat > 0.8 ? WHITE : heat > 0.55 ? C[6] : heat > 0.3 ? C[4] : C[2];
        p.line(A.x, A.y, Bp.x, Bp.y, col, heat);
      }
    }
  }

  return {
    update(dt) {
      t += dt;

      // Impact detonation
      if (!impacted && t >= T_IMPACT) {
        impacted = true;
        lights.add(0, -6, 55, C[6], 1.0, 0.45);
        lights.add(0, 0, 28, WHITE, 0.9, 0.15);

        // Exploding holy stone chips
        for (let i = 0; i < 18; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(60, 160);
          chips.add({
            kind: B.CHUNK,
            x: R.range(-4, 4),
            y: -1,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp * 0.5 - R.range(30, 80),
            g: 0.9,
            drag: 0.5,
            bounce: 0.3,
            life: R.range(0.8, 1.2),
            a: R.range(0, TAU),
            va: R.range(-15, 15),
            s: R.range(1.2, 2.5),
            c: R.pick([C[3], C[4], C[5]]),
          });
        }

        // Holy sparks along the 4 cross directions
        for (let i = 0; i < 28; i++) {
          const dir = R.pick([[1, 0], [-1, 0], [0, -0.6], [0, 0.6]]);
          const sp = R.range(50, 150);
          ps.spawn(
            P.SPARK,
            0,
            -2,
            dir[0] * sp + R.range(-15, 15),
            dir[1] * sp - R.range(20, 60),
            R.range(0.3, 0.6)
          );
        }

        // Drifting holy feathers released on impact
        for (let i = 0; i < 10; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(30, 80);
          loose.add({
            x: R.range(-6, 6),
            y: -R.range(10, 30),
            vx: Math.cos(a) * sp,
            vy: -R.range(15, 45),
            len: R.range(7, 10),
            wid: R.range(2.0, 2.6),
            life: R.range(1.2, 1.7),
            amp: R.range(6, 12),
            sink: R.range(14, 24),
            side: R.sign(),
            back: R.chance(0.4),
          });
        }
      }

      // Sparkles along surging arms while expanding
      if (t > T_IMPACT + 0.1 && t < T_CROSS_MAX + 0.2 && R.chance(0.35)) {
        const u = seg(t, T_IMPACT, T_CROSS_MAX);
        const curX = CROSS_LEN_X * ease.outCubic(u);
        const side = R.sign();
        ps.spawn(
          P.STAR,
          side * curX + R.range(-5, 5),
          -R.range(4, 25),
          side * R.range(10, 30),
          -R.range(10, 30),
          R.range(0.3, 0.6),
          R.chance(0.5) ? WHITE : C[6],
          R.range(1, 2)
        );
      }

      ps.update(dt);
      chips.update(dt);
      loose.update(dt);
      lights.update(dt);
    },

    drawBack(p) {
      if (t >= T_END) return;
      drawFloorSigil(p, "back");
      drawCrossSurge(p, "back");
      drawCelestialBlade(p);
      loose.draw(p, C, "back");
      ps.draw(p, "back");
    },

    draw(p) {
      if (t >= T_END) return;
      drawFloorSigil(p, "front");
      drawMoltenCracks(p);
      drawCrossSurge(p, "front");

      // Center impact burst hero frame
      if (t >= T_IMPACT && t < T_IMPACT + 0.07) {
        p.circle(0, 0, 10, WHITE);
        flare(p, 0, 0, 35, 1.0, C);
      }

      loose.draw(p, C, "front");
      chips.draw(p);
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}

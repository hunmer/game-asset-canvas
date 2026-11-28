// Cloudpiercer (穿云破空矢): A tactical RPG sniper ultimate;
// a charged supersonic rail-arrow pierces three aligned targets in a single shot with sonic boom cones, shockwaves and slipstream wakes.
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

export const meta = {
  name: "Cloudpiercer",
  desc: "A sniper draws back a charged bow, condensing a vortex of wind; when loosed, a supersonic rail-arrow pierces three aligned targets with sonic boom cones and shockwaves.",
  tags: ["projectile", "arrow", "bow", "sniper", "pierce", "wind", "supersonic", "tactical", "directional", "one-shot"],
  size: [320, 92],
  origin: [36, 76],
  duration: 2.2,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#0e221c", "#184432", "#24704e", "#3da66c", "#68d48e", "#a2fabc", "#dffff0", "#ffffff"],
    seed: 6,
  },
};

const REST = { weapon: "bow", sa: -0.4, fx: 12, fy: -20, bx: 6, by: -17 };
const AIM = { weapon: "bow", crouch: 3, lean: 1, fx: 18, fy: -28, sa: 0, bx: 10, by: -27, nocked: true, ffx: 11, fbx: -9 };
const DRAWN = { weapon: "bow", crouch: 4, lean: -2, fx: 18, fy: -28, sa: 0, bx: -3, by: -29, pull: true, nocked: true, ffx: 11, fbx: -9 };
const LOOSED = { weapon: "bow", crouch: 3, lean: 2, fx: 19, fy: -28, sa: 0, bx: -9, by: -32, nocked: false, pull: false, ffx: 11, fbx: -9 };

const TARGETS = [72, 136, 200];
const T_LOOSE = 0.65;
const SPEED = 920; // px / s
const T_HIT0 = T_LOOSE + (TARGETS[0] - 20) / SPEED; // ~0.706
const T_HIT1 = T_LOOSE + (TARGETS[1] - 20) / SPEED; // ~0.776
const T_HIT2 = T_LOOSE + (TARGETS[2] - 20) / SPEED; // ~0.845
const T_END = 2.15;

const hitDef = (at, t, stop = 0.04, push = 1.5, straw = 10, shake = 0.1, amp = 1) => ({
  at,
  t,
  stop,
  push,
  straw,
  shake,
  amp,
  y: -28,
  skin: "ice",
});

export const act = {
  targets: [{ x: TARGETS[0] }, { x: TARGETS[1] }, { x: TARGETS[2] }],
  poses: [
    [-0.40, REST],
    [-0.10, AIM],
    [0.20, DRAWN],
    [T_LOOSE, { ...DRAWN, crouch: 5 }],
    [T_LOOSE + 0.002, LOOSED, "snap"],
    [1.10, { ...LOOSED, bx: -6, by: -25 }],
    [1.60, REST],
    [2.20, READY],
  ],
  hits: [
    hitDef(0, T_HIT0, 0.04, 1.5, 10, 0.08, 1),
    hitDef(1, T_HIT1, 0.05, 2.2, 16, 0.10, 2),
    hitDef(2, T_HIT2, 0.10, 3.5, 24, 0.16, 2),
  ],
  dust: [{ t: T_LOOSE, x: 0, n: 7, dir: -1 }],
};

const ARROW_Y = -28;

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

  let t = 0;
  const targetHit = [false, false, false];

  // Inflow wind particles during draw
  function drawChargingVortex(p) {
    if (t < 0.15 || t >= T_LOOSE) return;

    const u = seg(t, 0.15, T_LOOSE);
    const arrowX = 20;

    // Faint guiding aim trajectory line
    if (u > 0.4) {
      const lineAlpha = (u - 0.4) * 0.4;
      for (let x = arrowX + 8; x < TARGETS[2] + 20; x += 6) {
        p.dot(x, ARROW_Y, C[5], lineAlpha);
      }
    }

    // Sparkle on broadhead
    const spIntensity = ease.inCubic(u);
    sparkle(p, arrowX, ARROW_Y, 2.5 + spIntensity * 3, WHITE, C[6], 0.5 * spIntensity);
    p.glow(arrowX, ARROW_Y, 14 * spIntensity, C[4], 0.35 * spIntensity);
  }

  // Draw arrow in flight, mach cone, and hypersonic rail beam
  function drawSupersonicFlight(p) {
    if (t < T_LOOSE || t >= T_END) return;

    const arrowX = 20 + (t - T_LOOSE) * SPEED;
    const trailEnd = Math.max(20, arrowX - 110);
    const beamFade = 1 - smooth(0.95, T_END, t);

    // 1. Supersonic rail vacuum beam along trajectory
    if (beamFade > 0.01) {
      const activeX = Math.min(TARGETS[2] + 35, arrowX);
      p.line(20, ARROW_Y, activeX, ARROW_Y, WHITE, beamFade * 0.95);
      p.line(20, ARROW_Y - 1, activeX, ARROW_Y - 1, C[6], beamFade * 0.65);
      p.line(20, ARROW_Y + 1, activeX, ARROW_Y + 1, C[6], beamFade * 0.65);
      p.glowLine(20, ARROW_Y, activeX, ARROW_Y, 7, C[4], 0.4 * beamFade);
    }

    // 2. The flying arrowhead & Mach shock cone (while in frame)
    if (arrowX <= TARGETS[2] + 38) {
      // Mach shockwave cone
      const coneLen = 22;
      const coneW = 9;
      p.line(arrowX, ARROW_Y, arrowX - coneLen, ARROW_Y - coneW, C[6], 0.85);
      p.line(arrowX, ARROW_Y, arrowX - coneLen, ARROW_Y + coneW, C[6], 0.85);
      p.line(arrowX, ARROW_Y, arrowX - coneLen * 0.6, ARROW_Y - coneW * 0.5, WHITE, 0.9);
      p.line(arrowX, ARROW_Y, arrowX - coneLen * 0.6, ARROW_Y + coneW * 0.5, WHITE, 0.9);

      // Diamond rail-arrowhead
      p.line(arrowX - 12, ARROW_Y, arrowX, ARROW_Y, WHITE);
      p.dot(arrowX, ARROW_Y, WHITE);
      p.dot(arrowX - 2, ARROW_Y - 1, C[6]);
      p.dot(arrowX - 2, ARROW_Y + 1, C[6]);
      p.dot(arrowX - 5, ARROW_Y - 2, C[5]);
      p.dot(arrowX - 5, ARROW_Y + 2, C[5]);

      p.glow(arrowX, ARROW_Y, 16, WHITE, 0.7);
    }

    // 3. Sonic boom expansion at bow release point
    if (t < T_LOOSE + 0.35) {
      const uBoom = (t - T_LOOSE) / 0.35;
      const boomR = lerp(4, 28, ease.outCubic(uBoom));
      const boomA = (1 - uBoom) * 0.85;

      p.ellipse(20, ARROW_Y, boomR * 0.5, boomR, (d) => (d > 0.8 ? WHITE : C[5]), boomA);
    }
  }

  // Draw impact bursts at each target
  function drawImpacts(p) {
    // Target 0
    if (t >= T_HIT0 && t < T_HIT0 + 0.3) {
      const u = (t - T_HIT0) / 0.3;
      const r = lerp(3, 18, ease.outCubic(u));
      const a = 1 - u;
      p.ellipse(TARGETS[0], ARROW_Y, r * 0.4, r, WHITE, a * 0.8);
    }

    // Target 1
    if (t >= T_HIT1 && t < T_HIT1 + 0.35) {
      const u = (t - T_HIT1) / 0.35;
      const r = lerp(4, 24, ease.outCubic(u));
      const a = 1 - u;
      p.ellipse(TARGETS[1], ARROW_Y, r * 0.45, r, C[6], a * 0.85);
    }

    // Target 2 (Terminal Pierce Explosion)
    if (t >= T_HIT2 && t < T_HIT2 + 0.45) {
      const u = (t - T_HIT2) / 0.45;
      const r = lerp(5, 32, ease.outCubic(u));
      const a = (1 - u) * (1 - u);
      p.ellipse(TARGETS[2], ARROW_Y, r * 0.5, r, WHITE, a);
      if (u < 0.18) {
        sparkle(p, TARGETS[2], ARROW_Y, 8 * (1 - u / 0.18), WHITE, C[6], 0.8);
      }
    }
  }

  return {
    update(dt) {
      t += dt;

      // 1. Wind gathering during draw
      if (t > 0.2 && t < T_LOOSE && R.chance(0.4)) {
        const ang = R.range(0, TAU);
        const dist = R.range(25, 48);
        const sx = 20 + Math.cos(ang) * dist;
        const sy = ARROW_Y + Math.sin(ang) * (dist * 0.6);
        const l = Math.hypot(20 - sx, ARROW_Y - sy) || 1;
        const sp = R.range(80, 160);
        ps.spawn(
          P.STREAK,
          sx,
          sy,
          ((20 - sx) / l) * sp,
          ((ARROW_Y - sy) / l) * sp,
          R.range(0.15, 0.3),
          R.chance(0.6) ? WHITE : C[6]
        );
      }

      // 2. Target 0 Pierced
      if (!targetHit[0] && t >= T_HIT0) {
        targetHit[0] = true;
        lights.add(TARGETS[0], ARROW_Y, 32, C[5], 0.8, 0.2);
        for (let i = 0; i < 8; i++) {
          const a = R.range(-1, 1);
          ps.spawn(P.SPARK, TARGETS[0], ARROW_Y, Math.cos(a) * R.range(60, 140), Math.sin(a) * R.range(40, 100), R.range(0.2, 0.4));
        }
      }

      // 3. Target 1 Pierced
      if (!targetHit[1] && t >= T_HIT1) {
        targetHit[1] = true;
        lights.add(TARGETS[1], ARROW_Y, 38, C[6], 0.85, 0.25);
        for (let i = 0; i < 12; i++) {
          const a = R.range(-1.2, 1.2);
          ps.spawn(P.SPARK, TARGETS[1], ARROW_Y, Math.cos(a) * R.range(70, 160), Math.sin(a) * R.range(50, 120), R.range(0.25, 0.45));
        }
      }

      // 4. Target 2 Terminal Shatter Pierced
      if (!targetHit[2] && t >= T_HIT2) {
        targetHit[2] = true;
        lights.add(TARGETS[2], ARROW_Y, 52, WHITE, 1.0, 0.35);
        lights.add(TARGETS[2], ARROW_Y, 30, C[5], 0.8, 0.2);

        // Blown-out stone chips & fragments
        for (let i = 0; i < 14; i++) {
          const a = R.range(-0.8, 0.8);
          const sp = R.range(60, 180);
          chips.add({
            kind: B.CHUNK,
            x: TARGETS[2] + R.range(0, 4),
            y: ARROW_Y + R.range(-4, 4),
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp * 0.7 - R.range(10, 40),
            g: 0.85,
            drag: 0.5,
            bounce: 0.25,
            life: R.range(0.6, 0.95),
            a: R.range(0, TAU),
            va: R.range(-15, 15),
            s: R.range(1.2, 2.4),
            c: R.pick([C[2], C[3], C[4]]),
          });
        }

        for (let i = 0; i < 18; i++) {
          const a = R.range(-1.4, 1.4);
          ps.spawn(P.SPARK, TARGETS[2], ARROW_Y, Math.cos(a) * R.range(80, 200), Math.sin(a) * R.range(60, 150), R.range(0.25, 0.5));
        }
      }

      // 5. Slipstream dissipation flakes
      if (t > T_LOOSE + 0.1 && t < T_END - 0.4 && R.chance(0.25)) {
        const x = R.range(20, TARGETS[2]);
        ps.spawn(P.FLAKE, x, ARROW_Y + R.range(-4, 4), R.range(-15, 15), -R.range(5, 20), R.range(0.35, 0.7), C[6], 1);
      }

      ps.update(dt);
      chips.update(dt);
      lights.update(dt);
    },

    drawBack(p) {
      if (t >= T_END) return;
      ps.draw(p, "back");
    },

    draw(p) {
      if (t >= T_END) return;

      drawChargingVortex(p);
      drawSupersonicFlight(p);
      drawImpacts(p);

      chips.draw(p);
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}

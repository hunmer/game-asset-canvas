// Encore dance (再动战舞): A tactical RPG dancer ultimate;
// the dancer pirouettes in a ribbon of melody, sending musical notes and golden ribbons across to revitalize an ally with an energetic winged-hourglass aura.
import {
  Particles,
  Lights,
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
import { GOLD, oval, FAR, NEAR } from "./_lib.js";

export const meta = {
  name: "Encore dance",
  desc: "The dancer pirouettes in ribbons of melody, sending glowing musical notes and petals across to revitalize an exhausted ally with a golden re-action hourglass.",
  tags: ["holy", "dancer", "bard", "buff", "music", "support", "tactical", "refresh", "one-shot"],
  size: [192, 140],
  origin: [52, 114],
  duration: 2.6,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: GOLD,
    seed: 4,
  },
};

const TX = 58; // Target ally position

const REST = { crouch: 1, fx: 6, fy: -20, bx: -4, by: -18 };
const PREP = { crouch: 2, fx: -8, fy: -25, bx: 8, by: -25, turn: 1 };
const SPIN1 = { yaw: 1.57, crouch: 0, fx: -9, fy: -31, bx: 9, by: -31 };
const SPIN2 = { yaw: 3.14, crouch: -1, fx: -8, fy: -33, bx: 8, by: -33 };
const SPIN3 = { yaw: 4.71, crouch: 0, fx: -9, fy: -31, bx: 9, by: -31 };
const FINISH = { yaw: 6.28, crouch: 2, fx: 12, fy: -26, bx: 5, by: -24 };

export const act = {
  target: { x: TX },
  poses: [
    [-0.40, REST],
    [-0.10, PREP],
    [0.15, SPIN1],
    [0.35, SPIN2],
    [0.55, SPIN3],
    [0.85, FINISH, "snap"],
    [1.60, { ...FINISH, crouch: 1, fy: -28 }],
    [2.10, REST],
    [2.60, READY],
  ],
  hits: [
    { t: 0.95, stop: 0.08, flash: 1, push: 0, straw: 0, skin: "holy", y: -24 },
  ],
};

const T_SPIN_START = 0.10;
const T_BURST = 0.95;
const T_END = 2.55;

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
  const lights = new Lights();

  // Floating musical notes [♪, ♩, ♫]
  const notes = Array.from({ length: 14 }, (_, i) => ({
    x0: R.range(-10, 10),
    y0: -R.range(4, 28),
    speedX: R.range(25, 45),
    speedY: R.range(10, 25),
    phase: R.range(0, TAU),
    delay: 0.15 + (i / 14) * 0.9,
    life: R.range(0.8, 1.2),
    kind: i % 3,
  }));

  let t = 0;
  let burstTriggered = false;

  // Draw pixel musical note
  function drawNote(p, x, y, kind, alpha) {
    const X = Math.round(x);
    const Y = Math.round(y);
    const col = C[6];

    if (kind === 0) {
      // Eighth note ♪
      p.dot(X, Y, col, alpha);
      p.dot(X + 1, Y, col, alpha);
      p.dot(X + 2, Y, col, alpha);
      p.line(X + 2, Y, X + 2, Y - 5, col, alpha);
      p.dot(X + 3, Y - 5, col, alpha);
      p.dot(X + 3, Y - 4, WHITE, alpha);
    } else if (kind === 1) {
      // Quarter note ♩
      p.dot(X, Y, col, alpha);
      p.dot(X + 1, Y, col, alpha);
      p.dot(X + 2, Y, col, alpha);
      p.line(X + 2, Y, X + 2, Y - 6, col, alpha);
    } else {
      // Beamed pair ♫
      p.dot(X, Y, col, alpha);
      p.dot(X + 4, Y - 1, col, alpha);
      p.line(X + 1, Y, X + 1, Y - 5, col, alpha);
      p.line(X + 5, Y - 1, X + 5, Y - 6, col, alpha);
      p.line(X + 1, Y - 5, X + 5, Y - 6, WHITE, alpha);
    }
  }

  // Draw dancing melody ribbons flowing from dancer to ally
  function drawMelodyRibbons(p) {
    if (t < 0.2 || t >= 1.9) return;

    const u = seg(t, 0.2, 1.1);
    const reachX = lerp(0, TX, ease.outCubic(u));
    const fade = 1 - smooth(1.3, 1.9, t);
    const alpha = fade;
    if (alpha <= 0.01) return;

    // Golden wavy melody staff lines
    for (let offset = -4; offset <= 4; offset += 4) {
      for (let x = 0; x < reachX; x += 1.5) {
        const prog = x / TX;
        const wave = Math.sin(prog * 12 - t * 8 + offset) * 5;
        const y = -22 + offset * 0.8 + wave;
        const col = Math.abs(wave) < 1.5 ? WHITE : C[6];
        p.dot(x, y, col, alpha * 0.7);
      }
    }
    p.glow(reachX * 0.5, -22, 28, C[4], 0.25 * alpha);
  }

  // Draw floating notes traveling from dancer to ally
  function drawMusicalNotes(p) {
    for (const n of notes) {
      const age = t - n.delay;
      if (age <= 0 || age >= n.life) continue;

      const u = age / n.life;
      const x = n.x0 + u * (TX + 12 - n.x0);
      const y = n.y0 - u * 20 + Math.sin(u * 10 + n.phase) * 6;
      const alpha = Math.sin(u * Math.PI) * (1 - smooth(1.8, 2.4, t));

      drawNote(p, x, y, n.kind, alpha);
    }
  }

  // Draw Re-action Winged Hourglass over the ally's head
  function drawWingedHourglass(p) {
    if (t < 0.65 || t >= T_END) return;

    const form = ease.outBack(seg(t, 0.65, T_BURST), 1.8);
    const fade = 1 - smooth(1.9, T_END, t);
    const alpha = form * fade;
    if (alpha <= 0.01) return;

    const cy = -50;
    const r = 9 * form;

    // 1. Halo ring
    oval(p, TX, cy, r, r * 0.8, (g) => (Math.sin(g + t * 6) > 0.4 ? WHITE : C[6]), alpha * 0.85);

    // 2. Wings on sides of hourglass
    const wingSpan = 14 * form;
    p.line(TX - r, cy, TX - r - wingSpan, cy - 5, WHITE, alpha * 0.8);
    p.line(TX - r, cy + 1, TX - r - wingSpan * 0.7, cy - 1, C[5], alpha * 0.7);
    p.line(TX + r, cy, TX + r + wingSpan, cy - 5, WHITE, alpha * 0.8);
    p.line(TX + r, cy + 1, TX + r + wingSpan * 0.7, cy - 1, C[5], alpha * 0.7);

    // 3. Central Hourglass
    const h = 5 * form;
    const w = 4 * form;
    p.line(TX - w, cy - h, TX + w, cy - h, WHITE, alpha); // top bar
    p.line(TX - w, cy + h, TX + w, cy + h, WHITE, alpha); // bottom bar
    p.line(TX - w, cy - h, TX + w, cy + h, C[6], alpha);  // diagonal 1
    p.line(TX + w, cy - h, TX - w, cy + h, C[6], alpha);  // diagonal 2

    // Flowing golden sand / light in hourglass center
    const sandY = cy + Math.sin(t * 12) * 2;
    p.dot(TX, sandY, WHITE, alpha);
    p.dot(TX, sandY + 1, C[6], alpha);

    p.glow(TX, cy, 18, C[4], 0.35 * alpha);

    // Radiating vitality rays on revitalize burst
    if (t >= T_BURST && t < T_BURST + 0.35) {
      const uB = (t - T_BURST) / 0.35;
      const rayL = lerp(8, 26, ease.outCubic(uB));
      const rayA = (1 - uB) * 0.9;
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * TAU + t * 2;
        p.line(TX + Math.cos(ang) * 9, cy + Math.sin(ang) * 7, TX + Math.cos(ang) * (9 + rayL), cy + Math.sin(ang) * (7 + rayL * 0.7), WHITE, rayA);
      }
    }
  }

  // Draw vitality aura column on the ally
  function drawAllyVitalityAura(p, layer) {
    if (t < T_BURST || t >= T_END) return;

    const u = (t - T_BURST) / (T_END - T_BURST);
    const alpha = (1 - u) * (1 - u);
    if (alpha <= 0.01) return;

    const keep = layer === "back" ? FAR : NEAR;

    // Floor sacred revitalize circle
    oval(p, TX, 0, 16, 5.5, C[6], alpha * 0.75, keep);
    oval(p, TX, 0, 10, 3.5, WHITE, alpha * 0.6, keep);

    if (layer === "front") {
      // Rising golden light curtain
      p.glow(TX, -18, 24, C[4], 0.35 * alpha);
    }
  }

  return {
    update(dt) {
      t += dt;

      // Pirouette sparkles at dancer's feet
      if (t > T_SPIN_START && t < 0.85 && R.chance(0.45)) {
        const ang = R.range(0, TAU);
        const dist = R.range(6, 14);
        ps.spawn(
          P.FLAKE,
          Math.cos(ang) * dist,
          Math.sin(ang) * dist * 0.35 - 1,
          R.range(-10, 10),
          -R.range(15, 35),
          R.range(0.4, 0.8),
          R.chance(0.5) ? WHITE : C[6],
          R.range(0.8, 1.5)
        );
      }

      // Re-action burst on ally
      if (!burstTriggered && t >= T_BURST) {
        burstTriggered = true;
        lights.add(TX, -48, 45, C[6], 1.0, 0.4);
        lights.add(TX, -18, 35, WHITE, 0.85, 0.25);

        // Rising golden vitality motes and stars
        for (let i = 0; i < 18; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(20, 70);
          ps.spawn(
            P.STAR,
            TX + R.range(-12, 12),
            -R.range(6, 36),
            Math.cos(a) * sp * 0.5,
            -R.range(25, 75),
            R.range(0.4, 0.8),
            R.chance(0.6) ? WHITE : C[6],
            R.range(1, 2.2)
          );
        }

        for (let i = 0; i < 12; i++) {
          ps.spawn(
            P.FLAKE,
            TX + R.range(-10, 10),
            -R.range(4, 24),
            R.range(-15, 15),
            -R.range(15, 45),
            R.range(0.6, 1.1),
            C[5],
            R.range(0.8, 1.6)
          );
        }
      }

      ps.update(dt);
      lights.update(dt);
    },

    drawBack(p) {
      if (t >= T_END) return;
      drawAllyVitalityAura(p, "back");
      ps.draw(p, "back");
    },

    draw(p) {
      if (t >= T_END) return;

      drawMelodyRibbons(p);
      drawMusicalNotes(p);
      drawWingedHourglass(p);
      drawAllyVitalityAura(p, "front");

      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}

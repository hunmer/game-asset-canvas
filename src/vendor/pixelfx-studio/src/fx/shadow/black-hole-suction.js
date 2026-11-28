// Black hole suction (黑洞吸入): A gravitational singularity tears open spacetime;
// an accretion disk whirls as stone and matter spiral inward, spaghettifying past the event horizon, before a violent implosion burst.
import {
  Particles,
  Lights,
  Bits,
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
import { VOID, unlight, ringFast } from "./_lib.js";

export const meta = {
  name: "Black hole suction",
  desc: "A gravitational singularity tears spacetime; an accretion disk whirls as matter spirals inward past the event horizon, ending in a violent collapse implosion.",
  tags: ["shadow", "black-hole", "singularity", "suction", "void", "gravity", "space", "implosion", "one-shot"],
  size: [184, 150],
  origin: [76, 108],
  duration: 3.4,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: VOID,
    rock: ["#120d1c", "#281e36", "#453456", "#6c5684", "#9b82b4"],
    seed: 5,
  },
};

const CHANNEL = { turn: 1.05, crouch: 4, lean: -2, fx: 11, fy: -26, bx: 10, by: -26, ffx: 6, fbx: -5 };
const RECOIL = { turn: 1.1, crouch: 2, lean: -5, fx: -3, fy: -29, bx: 5, by: -29, ffx: 8, fbx: -7 };

export const act = {
  poses: [
    [-0.30, READY],
    [0.05, { crouch: 3, lean: -2, fx: 4, fy: -28, bx: 8, by: -28 }],
    [0.55, CHANNEL, "snap"],
    [1.30, { ...CHANNEL, lean: -3, crouch: 5, fx: 10, bx: 9 }],
    [2.10, { ...CHANNEL, lean: -4, crouch: 6, fx: 9, fy: -25, bx: 8, by: -25 }],
    [2.45, RECOIL, "snap"],
    [2.90, { turn: 1, crouch: 3, lean: -1, fx: 8, fy: -22, bx: 9, by: -22 }],
    [3.40, READY],
  ],
  hits: [
    { t: 0.55, stop: 0.05, shake: 0.10, amp: 1 },
    { t: 2.45, stop: 0.12, shake: 0.22, amp: 3, straw: 22 },
  ],
};

const CX = 26, CY = -32;
const R_CORE = 11.0;
const T_OPEN = 0.55;
const T_IMPLODE = 2.20;
const T_BURST = 2.45;
const T_END = 3.35;

export function create(o) {
  const C = fit(o.palette, 8);
  const RK = fit(o.rock, 5);
  const R = new Rng(o.seed);
  const floor = () => 0;

  const ps = new Particles({
    rng: R,
    ground: floor,
    sparks: [WHITE, C[7], C[6], C[4]],
    haze: C[5],
  });
  const bits = new Bits({ ground: floor });
  const lights = new Lights();

  // 36 inward spiraling pieces of matter/debris
  const debris = Array.from({ length: 36 }, (_, i) => {
    const start = 0.25 + (i / 36) * 1.6 + R.range(-0.05, 0.05);
    const dur = R.range(0.65, 1.15);
    return {
      start,
      dur,
      th0: R.range(0, TAU),
      r0: R.range(36, 72),
      turns: R.range(2.0, 3.8),
      dir: R.chance(0.85) ? 1 : -1,
      size: R.range(1.2, 2.6),
      isRock: i % 3 === 0,
      color: R.pick([C[6], C[7], WHITE]),
    };
  });

  let t = 0;
  let burstFired = false;

  // Scale of the singularity core at time tt
  function coreScale(tt) {
    if (tt < 0.1 || tt >= T_BURST) return 0;
    if (tt < T_OPEN) return ease.outBack(seg(tt, 0.1, T_OPEN), 1.6);
    if (tt < T_IMPLODE) return 1.0 + 0.04 * Math.sin(tt * 9);
    // Sudden collapse / compression
    return lerp(1.0, 0.08, ease.inCubic(seg(tt, T_IMPLODE, T_BURST)));
  }

  // Draw the gravitationally lensed accretion disk & Einstein arch
  function drawAccretionDisk(p, scale, layer) {
    if (scale <= 0.02) return;

    const rx = 36 * scale;
    const ry = 13.5 * scale;
    const archH = 15 * scale;

    // Far side & Gravitational Lensing Arch
    if (layer === "back") {
      // Einstein ring upper arch (light bent over the top of the event horizon)
      const nArch = 32;
      for (let i = 0; i < nArch; i++) {
        const u = i / (nArch - 1);
        const ang = Math.PI * (1 - u);
        const ax = CX + Math.cos(ang) * (R_CORE * scale + 3.5);
        const ay = CY - Math.sin(ang) * archH;
        const streak = 0.5 + 0.5 * Math.sin(u * 8 - t * 14);
        const col = streak > 0.7 ? WHITE : streak > 0.4 ? C[6] : C[4];
        p.dot(ax, ay, col, 0.85);
        p.dot(ax, ay + 0.8, C[3], 0.6);
      }

      // Far side of the disk
      const nDisk = 48;
      for (let i = 0; i < nDisk; i++) {
        const ang = Math.PI + (i / nDisk) * Math.PI;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        for (let rad = R_CORE * scale + 1; rad < rx; rad += 1.8) {
          const dx = ca * rad;
          const dy = sa * (rad * (ry / rx));
          const wave = 0.5 + 0.5 * Math.sin(ang * 3 + rad * 0.4 - t * 16);
          if (wave > 0.35) {
            p.dot(CX + dx, CY + dy, wave > 0.8 ? C[6] : C[4], 0.7);
          }
        }
      }
    }

    // Near side of the disk in front
    if (layer === "front") {
      const nDisk = 64;
      for (let i = 0; i < nDisk; i++) {
        const ang = (i / nDisk) * Math.PI;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        // Doppler effect: approaching left side (ang near PI) is brighter and bluer
        const doppler = -ca;

        for (let rad = R_CORE * scale + 0.8; rad < rx; rad += 1.6) {
          const dx = ca * rad;
          const dy = sa * (rad * (ry / rx));
          const wave = 0.5 + 0.5 * Math.sin(ang * 4 + rad * 0.35 - t * 18);
          if (wave > 0.3) {
            let col = C[4];
            if (doppler > 0.3) col = wave > 0.7 ? WHITE : C[7];
            else if (doppler > -0.2) col = wave > 0.6 ? C[6] : C[5];
            else col = C[3];

            p.dot(CX + dx, CY + dy, col, 0.9);
          }
        }
      }

      // Hot photon ring hugging the event horizon
      const rRing = R_CORE * scale + 0.5;
      const nRing = 40;
      const glintAng = t * 12;
      for (let i = 0; i < nRing; i++) {
        const g = (i / nRing) * TAU;
        const px = CX + Math.cos(g) * rRing;
        const py = CY + Math.sin(g) * (rRing * 0.88);
        const dg = Math.abs(((g - glintAng + Math.PI) % TAU) - Math.PI);
        const hot = dg < 0.35;
        p.dot(px, py, hot ? WHITE : C[6], 1.0);
      }
      p.glow(CX, CY, rx * 1.2, C[5], 0.35);
    }
  }

  // Draw inward spiraling and spaghettifying matter
  function drawSuctionMatter(p, layer) {
    if (t < 0.2 || t >= T_BURST) return;

    for (const d of debris) {
      if (t < d.start || t >= d.start + d.dur) continue;

      const u = (t - d.start) / d.dur;
      const r = d.r0 * Math.pow(1 - u, 2.2);
      const th = d.th0 + d.turns * Math.pow(u, 1.8) * d.dir;

      // Depth: sin(th) > 0 is front, < 0 is back
      const front = Math.sin(th) >= 0;
      if (layer === "front" && !front) continue;
      if (layer === "back" && front) continue;

      const scale = coreScale(t);
      if (r < R_CORE * scale) continue; // Swallowed by event horizon!

      const x = CX + Math.cos(th) * r;
      const y = CY + Math.sin(th) * (r * 0.42);

      // Previous point for velocity streak / spaghettification
      const dtPrev = 0.035;
      const uPrev = Math.max(0, u - dtPrev / d.dur);
      const rPrev = d.r0 * Math.pow(1 - uPrev, 2.2);
      const thPrev = d.th0 + d.turns * Math.pow(uPrev, 1.8) * d.dir;
      const xPrev = CX + Math.cos(thPrev) * rPrev;
      const yPrev = CY + Math.sin(thPrev) * (rPrev * 0.42);

      const alpha = smooth(0, 0.15, u) * (1 - smooth(0.92, 1, u));

      if (d.isRock) {
        // Tumbling elongated rock chunk
        p.line(xPrev, yPrev, x, y, RK[3], alpha);
        p.dot(x, y, RK[4], alpha);
      } else {
        // High-energy stretched plasma filament
        p.line(xPrev, yPrev, x, y, u > 0.6 ? WHITE : d.color, alpha);
        p.dot(x, y, WHITE, alpha);
        if (u > 0.5) p.light(x, y, C[6], 0.3 * alpha);
      }
    }
  }

  // Draw ground stress lines and inward cracks
  function drawGroundTear(p) {
    if (t < 0.3 || t >= T_BURST + 0.3) return;

    const scale = coreScale(t);
    const k = scale * (1 - smooth(T_IMPLODE, T_BURST + 0.3, t));
    if (k <= 0.02) return;

    // Inward gravitational stress rings on floor under singularity
    for (const r of [30, 20, 12]) {
      const rx = r * k;
      const ry = rx * 0.28;
      const n = Math.ceil(rx * 2);
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * TAU;
        if (Math.sin(ang) < 0) continue; // Only foreground floor
        const pulse = Math.sin(ang * 6 + t * 8);
        if (pulse > 0.2) {
          p.dot(CX + Math.cos(ang) * rx, Math.sin(ang) * ry, C[3], k * 0.7);
        }
      }
    }
  }

  // Draw the event horizon black disc and unlight
  function drawEventHorizon(p) {
    const scale = coreScale(t);
    if (scale <= 0.05) return;

    const r = R_CORE * scale;
    p.circle(CX, CY, r, C[0]);

    // Strip all light inside the event horizon so it is truly pitch black
    unlight(p, CX - r - 1, CY - r - 1, CX + r + 1, CY + r + 1, (x, y) => Math.hypot(x - CX, y - CY) < r - 0.4);
  }

  // Implosion shockwave ring after burst
  function drawImplosionWave(p) {
    if (t < T_BURST || t >= T_END) return;

    const u = (t - T_BURST) / (T_END - T_BURST);
    const waveR = lerp(4, 76, ease.outCubic(u));
    const alpha = (1 - u) * (1 - u);
    if (alpha <= 0.01) return;

    ringFast(p, CX, CY, waveR, 2.2, (v) => (v > 0.6 ? WHITE : C[6]), alpha * 0.85);
    ringFast(p, CX, CY, waveR * 0.7, 1.5, C[4], alpha * 0.5);
    p.glow(CX, CY, waveR * 1.1, C[5], 0.3 * alpha);
  }

  return {
    update(dt) {
      t += dt;

      // Ambient inward space streaks & dust motes
      if (t > 0.4 && t < T_IMPLODE && R.chance(0.35)) {
        const ang = R.range(0, TAU);
        const dist = R.range(48, 76);
        const x = CX + Math.cos(ang) * dist;
        const y = CY + Math.sin(ang) * (dist * 0.5);
        const l = Math.hypot(CX - x, CY - y) || 1;
        const sp = R.range(70, 140);
        ps.spawn(
          P.STREAK,
          x,
          y,
          ((CX - x) / l) * sp,
          ((CY - y) / l) * sp,
          R.range(0.2, 0.45),
          R.chance(0.6) ? C[6] : C[7]
        );
      }

      // Ground dust pulled upward toward the vortex
      if (t > 0.5 && t < T_IMPLODE && R.chance(0.25)) {
        const gx = CX + R.range(-26, 26);
        const gy = 0;
        const dx = CX - gx;
        const dy = CY - gy;
        const l = Math.hypot(dx, dy) || 1;
        ps.spawn(
          P.MOTE,
          gx,
          gy,
          (dx / l) * R.range(30, 70),
          (dy / l) * R.range(40, 90),
          R.range(0.4, 0.7),
          C[4],
          1
        );
      }

      // Implosion & gamma ray burst trigger
      if (!burstFired && t >= T_BURST) {
        burstFired = true;
        lights.add(CX, CY, 64, C[6], 1.0, 0.45);
        lights.add(CX, CY, 24, WHITE, 0.9, 0.15);

        // Ultrafast relativistic cosmic sparks
        for (let i = 0; i < 24; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(80, 220);
          ps.spawn(
            P.SPARK,
            CX,
            CY,
            Math.cos(a) * sp,
            Math.sin(a) * sp * 0.8,
            R.range(0.3, 0.6)
          );
        }

        // Blasted rock debris flying outward
        for (let i = 0; i < 14; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(50, 140);
          bits.add({
            kind: B.CHUNK,
            x: CX + Math.cos(a) * 4,
            y: CY + Math.sin(a) * 4,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp * 0.7 - R.range(10, 40),
            g: 0.85,
            drag: 0.5,
            bounce: 0.25,
            life: R.range(0.65, 0.9),
            a: R.range(0, TAU),
            va: R.range(-15, 15),
            s: R.range(1.4, 2.8),
            c: R.pick([RK[2], RK[3], RK[4]]),
          });
        }

        // Dissipating void smoke puffs
        for (let i = 0; i < 10; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(20, 60);
          ps.spawn(
            P.SMOKE,
            CX,
            CY,
            Math.cos(a) * sp,
            Math.sin(a) * sp * 0.6,
            R.range(0.6, 1.0),
            C[3],
            R.range(2.0, 3.8)
          );
        }
      }

      bits.update(dt);
      ps.update(dt);
      lights.update(dt);
    },

    drawBack(p) {
      if (t >= T_END) return;
      const scale = coreScale(t);

      drawAccretionDisk(p, scale, "back");
      drawSuctionMatter(p, "back");
      ps.draw(p, "back");
    },

    draw(p) {
      if (t >= T_END) return;
      const scale = coreScale(t);

      drawGroundTear(p);
      drawAccretionDisk(p, scale, "front");
      drawSuctionMatter(p, "front");
      drawEventHorizon(p);
      drawImplosionWave(p);

      // Hero frame white flash right at burst
      if (t >= T_BURST && t < T_BURST + 0.06) {
        p.circle(CX, CY, 6, WHITE);
      }

      bits.draw(p);
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}

// Vine entangle (植物缠绕): Thorn-studded vines erupt from the earth and coil around the hero's body,
// cinching tight as vibrant leaves sprout and buds blossom; the hero struggles, then the vines shatter into bark and foliage.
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
import { drawLeaf, floorCrack, Drops } from "./_lib.js";

export const meta = {
  name: "Vine entangle",
  desc: "Thorn-studded vines erupt from cracked earth and coil tightly around the hero; leaves sprout and buds burst with pollen, before the vines shatter into bark shards.",
  tags: ["nature", "vine", "plant", "entangle", "bind", "roots", "leaves", "status", "actor", "one-shot"],
  size: [144, 116],
  origin: [72, 94],
  duration: 3.2,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#120c08", "#22160d", "#382414", "#52361c", "#724c26", "#996a34", "#c28e46", "#ebc47a"],
    leaf: ["#0d2414", "#184522", "#347e38", "#68c454"],
    glow: ["#1a451e", "#348232", "#70d648", "#c2ff78"],
    flower: ["#4a1828", "#8c2a46", "#d44e6e", "#fca2b8", "#ffffff"],
    seed: 9,
  },
};

const BOUND = { turn: 0.95, crouch: 4, fx: -2, fy: -23, bx: 3, by: -23, ffx: 2, fbx: -2 };
const BREAKOUT = { turn: 1.15, crouch: -1, y: -2, fx: -14, fy: -34, bx: 15, by: -34, ffx: -3, ffy: -5, fbx: 4, fby: -5 };

export const act = {
  poses: [
    [-0.25, READY],
    [0.30, { ...READY, crouch: 2, fx: 6, fy: -22, bx: 8, by: -22 }],
    [0.72, BOUND, "snap"],
    [1.05, { ...BOUND, lean: -3, fx: -5, fy: -25, bx: 1, by: -21 }],
    [1.40, { ...BOUND, lean: 3, fx: 0, fy: -21, bx: 6, by: -25 }],
    [1.75, { ...BOUND, lean: -1, crouch: 2, fy: -28, by: -28, fx: 1, bx: 3 }],
    [2.10, { ...BOUND, lean: 2, crouch: 6, fy: -20, by: -20, fx: 0, bx: 2 }],
    [2.22, BREAKOUT, "snap"],
    [2.65, { ...READY, crouch: 4, y: 0, fx: 9, fy: -21, bx: 8, by: -21 }],
    [3.20, READY],
  ],
  hits: [
    { t: 0.72, stop: 0.08, shake: 0.12, amp: 2, straw: 12 },
    { t: 2.22, stop: 0.10, shake: 0.18, amp: 3, straw: 20 },
  ],
};

const SY = 0.34;
const T_CLIMB = 0.72;
const T_CINCH = 0.72;
const T_SHATTER = 2.22;
const NP = 54;

export function create(o) {
  const C = fit(o.palette, 8);
  const L = fit(o.leaf, 4);
  const G = fit(o.glow, 4);
  const FL = fit(o.flower, 5);
  const R = new Rng(o.seed);
  const floor = () => 0;

  const ps = new Particles({
    rng: R,
    ground: floor,
    sparks: [WHITE, G[3], G[2], G[1]],
    haze: G[2],
  });
  const bits = new Bits({ ground: floor });
  const lights = new Lights();
  const drops = new Drops(floor);

  // 4 primary climbing vines with different starting angles, twists, and heights
  const vineConfigs = [
    { th0: 0.3, dir: 1, turns: 2.2, r0: 16, h: 36, at: 0.10, w: 2.5 },
    { th0: 1.8, dir: -1, turns: 2.5, r0: 18, h: 34, at: 0.14, w: 2.3 },
    { th0: 3.4, dir: 1, turns: 2.3, r0: 17, h: 35, at: 0.16, w: 2.4 },
    { th0: 4.8, dir: -1, turns: 2.6, r0: 19, h: 33, at: 0.19, w: 2.2 },
  ];

  // Leaf attachment nodes along each vine
  const leafNodes = [
    { vine: 0, s: 0.35, len: 6, wid: 3.2, ang: -0.6, fl: 0.3 },
    { vine: 0, s: 0.70, len: 5, wid: 2.8, ang: 0.8, fl: -0.4 },
    { vine: 1, s: 0.40, len: 6, wid: 3.0, ang: 2.2, fl: 0.5 },
    { vine: 1, s: 0.75, len: 5, wid: 2.6, ang: -1.8, fl: -0.3 },
    { vine: 2, s: 0.32, len: 5, wid: 2.8, ang: 0.5, fl: -0.5 },
    { vine: 2, s: 0.68, len: 6, wid: 3.2, ang: -0.9, fl: 0.4 },
    { vine: 3, s: 0.45, len: 5, wid: 2.8, ang: -2.4, fl: 0.3 },
    { vine: 3, s: 0.80, len: 5, wid: 2.6, ang: 1.4, fl: -0.4 },
  ];

  // Wild bramble blossoms at key vine intersections
  const blossoms = [
    { vine: 0, s: 0.86, size: 2.8 },
    { vine: 2, s: 0.52, size: 2.4 },
  ];

  // Ground cracks around feet
  const cracks = [
    floorCrack(R, -1, R.range(18, 25)),
    floorCrack(R, 1, R.range(18, 25)),
  ];

  // Detached falling leaves after shatter
  const looseLeaves = [];

  let t = 0;
  let cinched = false;
  let shattered = false;

  // Compute 3D path points of a vine at time tt
  function getVinePoints(v, tt) {
    if (tt < v.at) return [];

    const grow = ease.outCubic(clamp((tt - v.at) / (T_CLIMB - v.at)));
    const cinch = smooth(T_CINCH - 0.02, T_CINCH + 0.08, tt) * (1 - 0.3 * smooth(T_CINCH + 0.08, T_CINCH + 0.3, tt));

    // Struggle tensing pulse
    const struggleTense = (
      (Math.abs(tt - 1.05) < 0.08 ? 1 - Math.abs(tt - 1.05) / 0.08 : 0) +
      (Math.abs(tt - 1.40) < 0.08 ? 1 - Math.abs(tt - 1.40) / 0.08 : 0) +
      (Math.abs(tt - 1.75) < 0.08 ? 1 - Math.abs(tt - 1.75) / 0.08 : 0)
    ) * 0.8;

    const count = Math.max(2, Math.floor(NP * grow));
    const pts = [];

    for (let i = 0; i <= count; i++) {
      const s = i / NP;
      const th = v.th0 + v.dir * TAU * v.turns * s;

      const bodyR = lerp(7.5, 10.5, s);
      const rad = lerp(v.r0, bodyR - (cinch + struggleTense) * 2.2, ease.outCubic(Math.min(1, s * 3.8)));

      const x = Math.cos(th) * rad;
      const y = -v.h * Math.pow(s, 0.95) + Math.sin(th) * rad * SY;
      const z = Math.sin(th);

      pts.push({ x, y, z, s });
    }
    return pts;
  }

  // Draw one vine's segments and thorns
  function drawVine(p, v, pts, layer) {
    if (pts.length < 2) return;

    for (let i = 0; i < pts.length - 1; i++) {
      const A = pts[i];
      const Bp = pts[i + 1];
      const front = (A.z + Bp.z) / 2 >= 0;
      if (layer === "front" && !front) continue;
      if (layer === "back" && front) continue;

      const dx = Bp.x - A.x;
      const dy = Bp.y - A.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      const w = lerp(v.w, 1.0, A.s);
      const dim = layer === "back" ? 1 : 0;

      // Light on top-left, shaded on bottom-right
      const up = nx * -0.6 + ny * -0.8 > 0 ? 1 : -1;

      // Center bark line
      p.line(A.x, A.y, Bp.x, Bp.y, C[Math.max(1, 5 - dim)]);

      // Lit upper edge
      if (w > 1.2) {
        p.line(
          A.x + nx * up * 0.9,
          A.y + ny * up * 0.9,
          Bp.x + nx * up * 0.9,
          Bp.y + ny * up * 0.9,
          C[Math.max(1, 6 - dim)]
        );
      }
      // Shaded lower edge
      p.line(
        A.x - nx * up * 0.8,
        A.y - ny * up * 0.8,
        Bp.x - nx * up * 0.8,
        Bp.y - ny * up * 0.8,
        C[Math.max(0, 2 - dim)]
      );

      // Bramble thorns every few steps
      if (i % 8 === 4 && A.s > 0.15 && A.s < 0.85) {
        const side = i % 16 === 4 ? 1 : -1;
        const tx = A.x + nx * side * (w + 2.0);
        const ty = A.y + ny * side * (w + 2.0);
        p.line(A.x, A.y, tx, ty, C[Math.max(1, 4 - dim)]);
        p.dot(tx, ty, C[Math.max(1, 7 - dim)]);
      }

      // Constriction pulse glow along the vine
      if (t >= T_CINCH && t < T_CINCH + 0.3) {
        const pulse = 1 - (t - T_CINCH) / 0.3;
        p.line(A.x, A.y, Bp.x, Bp.y, G[2], pulse * 0.7);
      }

      // Stress sap cracks before shatter
      if (t >= 1.8 && t < T_SHATTER && i % 6 === 2) {
        const flick = Math.sin(t * 22 + i) > 0.2;
        if (flick) p.dot(A.x, A.y, G[3]);
      }
    }
  }

  // Draw sprouting leaves attached to the vines
  function drawLeaves(p, layer) {
    if (t < 0.35 || t >= T_SHATTER) return;

    for (const lf of leafNodes) {
      const v = vineConfigs[lf.vine];
      const pts = getVinePoints(v, t);
      const idx = Math.floor(lf.s * NP);
      if (idx >= pts.length) continue;

      const pt = pts[idx];
      const front = pt.z >= 0;
      if (layer === "front" && !front) continue;
      if (layer === "back" && front) continue;

      const leafProg = ease.outBack(clamp((t - (v.at + 0.25)) / 0.35), 1.6);
      if (leafProg <= 0.05) return;

      const curLen = lf.len * leafProg;
      const curWid = lf.wid * leafProg;

      drawLeaf(p, pt.x, pt.y, curLen, curWid, lf.ang, lf.fl, L, 1);
    }
  }

  // Draw wild bramble blossoms
  function drawBlossoms(p, layer) {
    if (t < 0.45 || t >= T_SHATTER) return;

    for (const b of blossoms) {
      const v = vineConfigs[b.vine];
      const pts = getVinePoints(v, t);
      const idx = Math.floor(b.s * NP);
      if (idx >= pts.length) continue;

      const pt = pts[idx];
      const front = pt.z >= 0;
      if (layer === "front" && !front) continue;
      if (layer === "back" && front) continue;

      const bloom = ease.outBack(clamp((t - (v.at + 0.3)) / 0.3), 1.8);
      if (bloom <= 0.05) continue;

      const r = b.size * bloom;
      const bx = Math.round(pt.x);
      const by = Math.round(pt.y);

      // Petal cluster
      p.circle(bx, by, r, FL[1]);
      p.circle(bx, by, r * 0.7, FL[2]);
      p.dot(bx - 1, by - 1, FL[3]);
      p.dot(bx, by, WHITE);
      p.glow(bx, by, r * 2.5, G[2], 0.25 * bloom);
    }
  }

  // Draw loose leaves drifting after shatter
  function drawLooseLeaves(p) {
    if (t < T_SHATTER) return;
    for (const lf of looseLeaves) {
      if (lf.life <= 0) continue;
      const alpha = Math.min(1, lf.life / 0.4);
      drawLeaf(p, lf.x, lf.y, lf.len, lf.wid, lf.a, lf.fl, L, alpha);
    }
  }

  // Draw floor cracks
  function drawFloorCracks(p) {
    if (t < 0.1 || t >= 2.9) return;
    const a = smooth(0.1, 0.35, t) * (1 - smooth(2.4, 2.9, t));
    for (const path of cracks) {
      for (let i = 1; i < path.length; i++) {
        p.line(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1], C[1], a);
        if (t >= T_CINCH && t < T_CINCH + 0.4) {
          p.dot(path[i][0], path[i][1], G[2], a * 0.6);
        }
      }
    }
  }

  return {
    update(dt) {
      t += dt;

      // Sprouting dust and grit
      if (t > 0.08 && t < 0.35 && R.chance(0.35)) {
        const side = R.sign();
        ps.spawn(
          P.GRIT,
          side * R.range(4, 20),
          -1,
          R.range(-20, 20),
          -R.range(30, 80),
          R.range(0.5, 0.9),
          R.pick([C[4], C[5]])
        );
      }

      // Cinch snap & spore puff
      if (!cinched && t >= T_CINCH) {
        cinched = true;
        lights.add(0, -18, 42, G[2], 0.75, 0.3);
        lights.add(0, -2, 28, G[1], 0.6, 0.2);

        for (let i = 0; i < 16; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(30, 80);
          ps.spawn(
            P.FLAKE,
            R.range(-12, 12),
            -R.range(8, 30),
            Math.cos(a) * sp,
            Math.sin(a) * sp * 0.7 - 10,
            R.range(0.6, 1.2),
            R.chance(0.6) ? G[3] : G[2],
            R.range(0.8, 1.6)
          );
        }
        for (let i = 0; i < 8; i++) {
          ps.spawn(
            P.STAR,
            R.range(-10, 10),
            -R.range(12, 32),
            R.range(-15, 15),
            -R.range(10, 30),
            R.range(0.3, 0.6),
            WHITE,
            R.range(1, 2)
          );
        }
      }

      // Pollen motes shaking loose during struggle jerks
      if (t > 0.9 && t < T_SHATTER && R.chance(0.15)) {
        ps.spawn(
          P.MOTE,
          R.range(-8, 8),
          -R.range(12, 30),
          R.range(-8, 8),
          -R.range(5, 15),
          R.range(0.4, 0.7),
          G[3],
          1
        );
      }

      // Sap droplets dripping during struggle
      if (t > 1.4 && t < T_SHATTER && R.chance(0.12)) {
        drops.add(R.range(-8, 8), -R.range(15, 28), R.range(-10, 10), R.range(10, 40), 1);
      }

      // Shatter explosion
      if (!shattered && t >= T_SHATTER) {
        shattered = true;
        lights.add(0, -20, 56, G[3], 0.85, 0.4);
        lights.add(0, -18, 26, WHITE, 0.75, 0.15);

        // Exploding bark chunks
        for (let i = 0; i < 18; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(60, 160);
          bits.add({
            kind: B.CHUNK,
            x: R.range(-8, 8),
            y: -R.range(6, 32),
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp * 0.7 - R.range(20, 60),
            g: 0.85,
            drag: 0.5,
            bounce: 0.28,
            life: R.range(0.7, 0.95),
            a: R.range(0, TAU),
            va: R.range(-16, 16),
            s: R.range(1.5, 3.2),
            c: R.pick([C[3], C[4], C[5]]),
          });
        }

        // Flying and fluttering loose leaves
        for (let i = 0; i < 14; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(40, 110);
          looseLeaves.push({
            x: R.range(-10, 10),
            y: -R.range(8, 30),
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp * 0.6 - R.range(15, 45),
            a: R.range(0, TAU),
            va: R.range(-6, 6),
            fl: R.range(-1, 1),
            len: R.range(4.5, 6.5),
            wid: R.range(2.4, 3.2),
            life: R.range(0.75, 0.95),
            sink: R.range(18, 32),
            amp: R.range(6, 12),
            phase: R.range(0, TAU),
          });
        }

        // Blossom petals scattering
        for (let i = 0; i < 8; i++) {
          ps.spawn(
            P.FLAKE,
            R.range(-6, 6),
            -R.range(16, 32),
            R.range(-30, 30),
            -R.range(10, 40),
            R.range(0.6, 1.0),
            FL[2],
            R.range(1.0, 1.6)
          );
        }

        // Green burst sparks & dust
        for (let i = 0; i < 14; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(50, 130);
          ps.spawn(
            P.SPARK,
            R.range(-6, 6),
            -R.range(10, 26),
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            R.range(0.25, 0.5)
          );
        }
        for (let i = 0; i < 10; i++) {
          ps.spawn(
            P.DUST,
            R.range(-12, 12),
            -R.range(4, 24),
            R.range(-30, 30),
            -R.range(10, 40),
            R.range(0.5, 0.9),
            C[4],
            R.range(1.4, 2.6)
          );
        }
      }

      // Update fluttering loose leaves
      for (let i = looseLeaves.length - 1; i >= 0; i--) {
        const lf = looseLeaves[i];
        lf.life -= dt;
        if (lf.life <= 0) {
          looseLeaves.splice(i, 1);
          continue;
        }
        lf.vx -= lf.vx * 3.5 * dt;
        lf.vy -= lf.vy * 3.5 * dt;
        const s = smooth(0.05, 0.4, 0.95 - lf.life);
        lf.phase += dt * 5;
        lf.x += (lf.vx + Math.sin(lf.phase) * lf.amp * s) * dt;
        lf.y += (lf.vy + lf.sink * s) * dt;
        lf.a += lf.va * dt;
        lf.fl = Math.sin(lf.phase * 0.7);
        if (lf.y >= -0.5) {
          lf.y = -0.5;
          lf.life = Math.min(lf.life, 0.35);
        }
      }

      bits.update(dt);
      ps.update(dt);
      drops.update(dt, (d, g) => {
        ps.spawn(P.SPARK, d.x, g - 1, R.range(-15, 15), -R.range(10, 30), 0.2);
      });
      lights.update(dt);
    },

    drawBack(p) {
      if (t >= 3.15) return;
      drawFloorCracks(p);

      if (t < T_SHATTER) {
        for (const v of vineConfigs) {
          const pts = getVinePoints(v, t);
          drawVine(p, v, pts, "back");
        }
        drawLeaves(p, "back");
        drawBlossoms(p, "back");
      }

      ps.draw(p, "back");
      bits.draw(p);
    },

    draw(p) {
      if (t >= 3.15) return;

      if (t < T_SHATTER) {
        for (const v of vineConfigs) {
          const pts = getVinePoints(v, t);
          drawVine(p, v, pts, "front");
        }
        drawLeaves(p, "front");
        drawBlossoms(p, "front");
      }

      drawLooseLeaves(p);
      drops.draw(p, G);
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}

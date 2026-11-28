// Angelic aegis (天使庇佑): A sacred golden beam descends; radiant angel wings spread wide from the hero's back
// and enfold forward into a shimmering divine shield barrier, crowned with a rotating halo and drifting feathers of light.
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
  mix,
  READY,
} from "../../core/index.js";
import { GOLD, shapeOf, recolor, oval, feather, Feathers, plus, FAR, NEAR } from "./_lib.js";

export const meta = {
  name: "Angelic aegis",
  desc: "A holy pillar descends with sacred floor rings; radiant angel wings spread and enfold the hero into a divine aegis barrier, crowned with a halo and drifting feathers of light.",
  tags: ["holy", "angel", "wings", "aegis", "shield", "blessing", "barrier", "buff", "character", "one-shot"],
  size: [176, 150],
  origin: [88, 126],
  duration: 3.4,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: { palette: GOLD, seed: 7 },
};

// Poses for the act
const PRAY = { turn: 1, crouch: 4, lean: 2, fx: 0, fy: -22, bx: 2, by: -22 };
const OPEN = { turn: 1.15, crouch: -1, fx: -14, fy: -32, bx: 15, by: -32, hy: -1, ffx: -3, fbx: 4 };
const SHELTER = { turn: 0.95, crouch: 2, lean: 1, fx: 2, fy: -26, bx: 6, by: -26 };
const BLESSED = { turn: 1, crouch: 0, fx: 8, fy: -22, bx: 9, by: -22 };

export const act = {
  onBody: true,
  follow: 0.5,
  poses: [
    [-0.4, PRAY],
    [0.0, PRAY],
    [0.4, { ...PRAY, crouch: 2, hy: -1 }],
    [0.85, OPEN],
    [1.35, SHELTER],
    [2.1, { ...SHELTER, crouch: 1, fx: 4, fy: -25, bx: 8, by: -25 }],
    [2.7, BLESSED],
    [3.4, READY],
  ],
};

// Key timings
const TOP = -126;
const T_DESCEND = 0.15;     // holy beam descends
const T_SIGIL = 0.22;       // floor runes illuminate
const T_WING_OPEN = 0.48;   // wings sprout & spread
const T_HALO = 0.62;        // halo forms above head
const T_ENFOLD = 1.28;      // wings curve forward to enfold
const T_SHIELD_POP = 1.38;  // aegis barrier materializes
const T_SHIELD_FADE = 2.30; // barrier begins to dissolve
const T_SCATTER = 2.38;     // wings burst into floating feathers
const T_END = 3.35;         // complete fade

// Wing definition
const SHOULDER = [4, -22];
const ARM_FOLD = [[0, 0], [2, -2], [3, -3], [4, -3]];
const ARM_OPEN = [[0, 0], [8, -12], [18, -23], [25, -32]];
const ARM_WRAP = [[0, 0], [10, -9], [17, -1], [14, 11]];

// [fraction along arm 0..1, angle, length, width, kind]: 0 primary, 1 secondary, 2 covert
const QUILLS = [
  [0.15, 1.32, 10, 2.5, 1], [0.28, 1.10, 13, 2.7, 1], [0.40, 0.86, 16, 2.9, 1],
  [0.52, 0.60, 18, 3.0, 1], [0.64, 0.32, 20, 3.1, 1], [0.74, 0.06, 22, 3.2, 1],
  [0.82, -0.22, 25, 3.4, 0], [0.87, -0.48, 27, 3.5, 0], [0.92, -0.74, 28, 3.5, 0],
  [0.96, -1.02, 27, 3.4, 0], [1.0, -1.28, 23, 3.2, 0],
  [0.22, 1.18, 6, 2.1, 2], [0.35, 0.95, 7, 2.2, 2], [0.48, 0.72, 8, 2.3, 2],
  [0.60, 0.48, 9, 2.4, 2], [0.72, 0.20, 9, 2.4, 2], [0.83, -0.12, 10, 2.5, 2],
];

function along(pts, s) {
  let L = 0;
  const seglen = [];
  for (let i = 1; i < pts.length; i++) {
    const sl = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    seglen.push(sl);
    L += sl;
  }
  let d = s * L;
  for (let i = 0; i < seglen.length; i++) {
    if (d <= seglen[i] || i === seglen.length - 1) {
      const f = seglen[i] ? clamp(d / seglen[i]) : 0;
      return [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f)];
    }
    d -= seglen[i];
  }
  return pts[pts.length - 1];
}

const HX = 0, HY = -48, HRX = 10, HRY = 2.6;
const SHIELD_Y = -18, SHIELD_RX = 25, SHIELD_RY = 24;

export function create(o) {
  const C = fit(o.palette, 8);
  const A = o.actor;
  const S = shapeOf(A);
  const R = new Rng(o.seed);

  const ps = new Particles({
    rng: R,
    ground: () => 0,
    sparks: [WHITE, C[6], C[5], C[3]],
    haze: C[4],
  });
  const lights = new Lights();
  const loose = new Feathers(R, 0);

  // Profile and rays for the descending holy light column
  const rays = Array.from({ length: 6 }, (_, i) => ({
    o: -0.65 + i * 0.26 + R.range(-0.05, 0.05),
    w: R.range(0.12, 0.20),
    b: R.range(0.65, 1.0),
    f: R.range(1.8, 3.2),
    ph: R.range(0, TAU),
  }));

  // Floating blessing pluses inside shield
  const pluses = Array.from({ length: 5 }, (_, i) => ({
    x: R.range(-13, 13),
    y0: SHIELD_Y + R.range(4, 15),
    speed: R.range(14, 22),
    delay: T_SHIELD_POP + i * 0.16,
    life: R.range(0.65, 0.95),
  }));

  const quills = QUILLS.map(([s, ang, len, wid, kind]) => ({
    s,
    ang,
    len,
    wid,
    kind,
    scatterDelay: T_SCATTER + (1 - s) * 0.14 + R.range(0, 0.04),
    scattered: [false, false],
  }));

  let t = 0;
  let descended = false;
  let wingsSpread = false;
  let shieldTriggered = false;

  // Wing geometry at time tt
  function getWing(tt, side) {
    if (tt < T_WING_OPEN || tt >= T_SCATTER + 0.25) return { out: [], arm: [] };

    // Stage 1: fold -> open
    const openF = ease.outBack(seg(tt, T_WING_OPEN, T_WING_OPEN + 0.38), 1.6);
    // Stage 2: open -> wrap forward (sheltering)
    const wrapF = ease.inOutSine(seg(tt, T_ENFOLD, T_ENFOLD + 0.35));

    // Gentle breathing motion when holding
    const breath = wrapF > 0.8 ? Math.sin((tt - T_ENFOLD) * 5) * 0.04 : 0;

    const arm = ARM_FOLD.map((f, i) => {
      const ox = lerp(f[0], ARM_OPEN[i][0], openF);
      const oy = lerp(f[1], ARM_OPEN[i][1], openF);
      const wx = lerp(ox, ARM_WRAP[i][0], wrapF);
      const wy = lerp(oy, ARM_WRAP[i][1], wrapF);
      return [wx, wy];
    });

    const shoulderX = side * SHOULDER[0];
    const shoulderY = SHOULDER[1];
    const place = ([x, y]) => [shoulderX + side * x, shoulderY + y];

    const alpha = smooth(T_WING_OPEN, T_WING_OPEN + 0.08, tt) * (1 - smooth(T_SCATTER, T_SCATTER + 0.22, tt));
    const out = [];

    quills.forEach((q, i) => {
      if (tt >= q.scatterDelay) return;

      const [bx, by] = place(along(arm, q.s));
      // In wrap phase, feathers curve gracefully inward and downward to cup the character
      const targetAng = lerp(q.ang, 1.25 - q.s * 0.85 + breath, wrapF);
      const a = side > 0 ? targetAng : Math.PI - targetAng;
      const len = q.len * lerp(0.3, 1, openF) * (wrapF > 0 ? lerp(1, 0.92, wrapF) : 1);
      const hot = tt < T_WING_OPEN + 0.08 || tt >= q.scatterDelay - 0.05 ? 1 : 0;

      out.push({
        i,
        q,
        x: bx,
        y: by,
        ang: a,
        len,
        wid: q.wid,
        alpha,
        hot,
      });
    });

    return { out, arm: arm.map(place) };
  }

  function drawWing(p, side, layer) {
    const { out, arm } = getWing(t, side);
    if (!out.length) return;

    // During enfolding, outermost primaries curl into the foreground
    const isWrapping = t > T_ENFOLD + 0.15;
    for (const f of out) {
      const isFrontFeather = isWrapping && (f.q.kind === 0 && f.q.s > 0.65);
      if (layer === "front" && !isFrontFeather) continue;
      if (layer === "back" && isFrontFeather) continue;

      feather(p, f.x, f.y, f.ang, f.len, f.wid, C, f.alpha, side, f.hot);
    }

    if (layer === "back" && arm.length) {
      const k = out.length / quills.length;
      if (k > 0.4) {
        p.polyline(arm.map(([x, y]) => [x, y + 1]), C[5], out[0].alpha * 0.7);
        p.polyline(arm, WHITE, out[0].alpha);
        p.glow(side * SHOULDER[0] + side * 18, -32, 28, C[4], 0.25 * out[0].alpha);
      }
    }
  }

  // Descending celestial light shaft
  function drawLightShaft(p) {
    const k = smooth(0.05, 0.25, t) * (1 - smooth(T_SCATTER, T_END, t));
    if (k <= 0.01) return;

    const w0 = 24;
    p.each(-w0, TOP, w0, 0, (x, y, sx, sy) => {
      const prog = (y - TOP) / -TOP;
      const hw = lerp(8, 22, prog);
      const q = x / hw;
      if (Math.abs(q) > 1.25) return;

      let I = 0.35 * Math.max(0, 1 - q * q);
      for (const r of rays) {
        const d = (q - r.o) / r.w;
        I += r.b * Math.exp(-d * d) * (0.7 + 0.3 * Math.sin(t * r.f + r.ph));
      }
      I *= k * smooth(1.25, 0.7, Math.abs(q));
      if (I < 0.02) return;

      p.blendPx(sx, sy, C[6], I * 0.18);
      p.add(sx, sy, C[4], I * 0.22);
    });
  }

  // Floor sacred concentric sigils & light pool
  function drawFloorSigil(p, layer) {
    const k = smooth(T_SIGIL, T_SIGIL + 0.3, t) * (1 - smooth(2.8, T_END, t));
    if (k <= 0.01) return;

    const keep = layer === "back" ? FAR : NEAR;
    const rot = t * 0.8;

    // Floor stone lighting pool
    if (layer === "front") {
      const pw = 28 * k;
      for (let y = 0; y <= 2; y++) {
        for (let x = -Math.floor(pw); x <= pw; x++) {
          const u = Math.hypot(x / pw, y / 3);
          if (u < 1) {
            const a = k * (y === 0 ? (1 - u) * 0.8 : (1 - u) * 0.45);
            p.dot(x, y, u < 0.3 ? (y ? C[5] : WHITE) : u < 0.65 ? C[5] : C[4], a);
          }
        }
      }
    }

    // Outer sacred ring with rotating holy tick runes
    oval(p, 0, 0, 34, 9, (g) => {
      const tick = Math.cos((g + rot) * 8);
      return tick > 0.6 ? WHITE : C[5];
    }, k * 0.85, keep);

    // Mid ring
    oval(p, 0, 0, 24, 6.5, C[6], k * 0.7, keep);

    // Inner ring
    oval(p, 0, 0, 14, 3.8, C[4], k * 0.5, keep);

    if (layer === "front") {
      // Cardinal star marks
      for (let i = 0; i < 4; i++) {
        const ang = rot + (i * Math.PI) / 2;
        const cx = Math.cos(ang) * 34;
        const cy = Math.sin(ang) * 9;
        if (cy >= 0) {
          p.px(Math.round(cx), Math.round(cy), WHITE);
          p.light(cx, cy, C[5], 0.35 * k);
        }
      }
      p.glow(0, 0, 38, C[4], 0.28 * k);
    }
  }

  // Floating Halo
  function drawHalo(p) {
    const k = smooth(T_HALO, T_HALO + 0.3, t) * (1 - smooth(T_SCATTER + 0.2, T_END - 0.2, t));
    if (k <= 0.01) return;

    const gl = t * 4.0;
    const n = 48;
    for (let j = 0; j < n; j++) {
      const g = (j / n) * TAU;
      const x = HX + Math.cos(g) * HRX;
      const y = HY + Math.sin(g) * HRY;
      const near = Math.sin(g) >= 0;
      const dg = Math.abs(((g - gl + Math.PI) % TAU) - Math.PI);
      const hot = dg < 0.28;

      if (near) {
        p.dot(x, y, hot ? WHITE : C[6], k);
        p.dot(x, y + 0.7, hot ? C[6] : C[4], k * 0.7);
      } else {
        p.dot(x, y, hot ? C[6] : C[5], k * 0.8);
      }
    }
    p.glow(HX, HY, 16, C[4], 0.35 * k);

    // Glint sparkle on halo
    const gx = HX + Math.cos(gl) * HRX;
    const gy = HY + Math.sin(gl) * HRY;
    if (Math.sin(gl) > 0.2) {
      sparkle(p, gx, gy, 2.5, WHITE, C[6], 0.4 * k);
    }
  }

  // Sacred Aegis Emblem on the front of the barrier
  function drawAegisEmblem(p, cy, alpha) {
    const u = seg(t, T_SHIELD_POP, T_SHIELD_POP + 0.3);
    const form = ease.outBack(u, 1.8);
    if (form <= 0) return;

    const armL = Math.round(4 * form);
    const color = t < T_SHIELD_POP + 0.15 ? WHITE : C[6];
    // Central holy cross / crest
    for (let d = -armL; d <= armL; d++) {
      p.dot(d, cy, d === 0 ? WHITE : color, alpha);
      p.dot(0, cy + d, d === 0 ? WHITE : color, alpha);
    }
    // Diagonal glint ticks
    if (form > 0.7) {
      p.dot(-1, cy - 1, C[5], alpha * 0.7);
      p.dot(1, cy - 1, C[5], alpha * 0.7);
      p.dot(-1, cy + 1, C[5], alpha * 0.7);
      p.dot(1, cy + 1, C[5], alpha * 0.7);
    }
    p.light(0, cy, C[5], 0.5 * alpha);
  }

  // Aegis Barrier Bubble & Holy Crosses
  function drawAegisBarrier(p, layer) {
    if (t < T_SHIELD_POP || t >= T_END) return;

    const form = ease.outBack(seg(t, T_SHIELD_POP, T_SHIELD_POP + 0.3), 1.4);
    const fade = 1 - smooth(T_SHIELD_FADE, T_END - 0.2, t);
    const alpha = form * fade;
    if (alpha <= 0.01) return;

    const rx = SHIELD_RX * form;
    const ry = SHIELD_RY * form;
    const cy = SHIELD_Y;
    const tilt = 0.28;

    // Pulse wave expanding at trigger
    if (t < T_SHIELD_POP + 0.35) {
      const u = (t - T_SHIELD_POP) / 0.35;
      const ringR = lerp(rx * 0.6, rx * 1.5, ease.outCubic(u));
      const ringA = (1 - u) * 0.8;
      oval(p, 0, cy, ringR, ringR * 0.35, WHITE, ringA, layer === "back" ? FAR : NEAR);
    }

    // Shield film
    p.each(-rx - 1, cy - ry - 1, rx + 1, cy + ry + 1, (x, y, sx, sy) => {
      const d = Math.hypot(x / rx, (y - cy) / ry);
      if (d >= 1) return;

      // Soft rim highlight & subtle sheen
      const sheen = Math.sin((x + (y - cy)) * 0.28 - t * 3.5);
      const rim = Math.pow(d, 5);
      const a = (layer === "back" ? 0.04 : 0.06) + 0.28 * rim + (sheen > 0.7 ? 0.12 : 0);

      const color = rim > 0.8 && layer === "front" ? (sheen > 0.5 ? WHITE : C[6]) : C[5];
      p.blendPx(sx, sy, color, a * alpha);
    });

    // Hexagonal / diamond lattice facets
    const N_LAT = 6;
    for (let k = 0; k < N_LAT; k++) {
      const lon = (k * Math.PI) / N_LAT + t * 0.4;
      for (let lat = -Math.PI / 2.2; lat <= Math.PI / 2.2; lat += 0.22) {
        const lx = rx * Math.cos(lat) * Math.sin(lon);
        const ly = ry * Math.sin(lat);
        const lz = rx * Math.cos(lat) * Math.cos(lon);
        const px = lx;
        const py = cy - (ly * Math.cos(tilt) - lz * Math.sin(tilt));
        const depthFacing = ly * Math.sin(tilt) + lz * Math.cos(tilt);

        if ((depthFacing > 0 && layer === "front") || (depthFacing <= 0 && layer === "back")) {
          const rimDist = Math.hypot(px / rx, (py - cy) / ry);
          if (rimDist > 0.82) {
            p.dot(px, py, layer === "front" ? WHITE : C[5], 0.7 * alpha);
          } else if (layer === "front") {
            p.dot(px, py, C[6], 0.38 * alpha);
          }
        }
      }
    }

    if (layer === "front") {
      p.glow(0, cy, rx * 1.3, C[4], 0.35 * alpha);

      // Aegis center emblem
      drawAegisEmblem(p, cy, alpha);

      // Rising blessing crosses
      for (const pl of pluses) {
        const age = t - pl.delay;
        if (age > 0 && age < pl.life) {
          const u = age / pl.life;
          const py = pl.y0 - u * pl.speed * pl.life;
          const pa = Math.sin(u * Math.PI) * alpha;
          plus(p, pl.x, py, 2, 1, C, pa, true);
        }
      }
    }
  }

  // Actor holy rim and recolor
  function drawActorBlessing(p) {
    if (t < T_WING_OPEN || t >= T_END - 0.3) return;
    const k = smooth(T_WING_OPEN, T_WING_OPEN + 0.3, t) * (1 - smooth(T_SCATTER, T_END - 0.3, t));
    if (k <= 0.01) return;

    // Glowing rim around actor silhouette
    for (const [x, y] of S.out) {
      const topBias = smooth(0, -38, y);
      p.dot(x, y, topBias > 0.6 ? WHITE : C[5], k * (0.3 + 0.5 * topBias));
    }

    // Subtle warm holy highlight on actor's chest
    recolor(p, A, (c, x, y) => {
      const dist = Math.hypot(x, y - (SHOULDER[1] + 2));
      if (dist < 8) {
        const u = 1 - dist / 8;
        return mix(c, C[6], u * 0.45 * k);
      }
      return 0;
    });
  }

  return {
    update(dt) {
      t += dt;

      // 1. Holy beam arrival & burst
      if (!descended && t >= T_DESCEND) {
        descended = true;
        lights.add(0, -20, 50, C[5], 0.8, 0.45);
        lights.add(0, 0, 30, WHITE, 0.7, 0.2);
        for (let i = 0; i < 14; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(30, 95);
          ps.spawn(P.STAR, 0, -20, Math.cos(a) * sp, Math.sin(a) * sp * 0.6, R.range(0.3, 0.7), R.chance(0.5) ? WHITE : C[6]);
        }
      }

      // 2. Wings spread burst
      if (!wingsSpread && t >= T_WING_OPEN) {
        wingsSpread = true;
        lights.add(0, SHOULDER[1], 45, C[5], 0.8, 0.5);
        for (let i = 0; i < 18; i++) {
          const side = R.sign();
          ps.spawn(P.FLAKE, side * R.range(10, 30), SHOULDER[1] + R.range(-15, 10), side * R.range(20, 60), -R.range(10, 40), R.range(0.5, 1.1), R.chance(0.6) ? WHITE : C[6], R.range(0.8, 1.8));
        }
      }

      // Motive sparkles drifting off wingtips while open
      if (t > T_WING_OPEN + 0.3 && t < T_ENFOLD && R.chance(0.2)) {
        for (const side of [-1, 1]) {
          const w = getWing(t, side);
          if (w.out.length) {
            const f = R.pick(w.out);
            const ca = Math.cos(f.ang), sa = Math.sin(f.ang);
            ps.spawn(P.STAR, f.x + ca * f.len, f.y + sa * f.len, side * R.range(5, 15), -R.range(5, 20), R.range(0.3, 0.6), R.chance(0.5) ? WHITE : C[6], R.range(0.8, 1.6));
          }
        }
      }

      // 3. Aegis shield barrier trigger
      if (!shieldTriggered && t >= T_SHIELD_POP) {
        shieldTriggered = true;
        lights.add(0, SHIELD_Y, 60, C[5], 0.9, 0.5);
        lights.add(0, SHIELD_Y, 25, WHITE, 0.8, 0.15);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU;
          const sp = R.range(50, 110);
          ps.spawn(P.SPARK, Math.cos(a) * 12, SHIELD_Y + Math.sin(a) * 12, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.25, 0.5));
        }
      }

      // 4. Feathers dispersal & scatter
      for (const side of [-1, 1]) {
        const si = side > 0 ? 0 : 1;
        for (const q of quills) {
          if (!q.scattered[si] && t >= q.scatterDelay) {
            q.scattered[si] = true;
            const w = getWing(q.scatterDelay - 0.01, side);
            const f = w.out.find((item) => item.q === q);
            if (f) {
              const ca = Math.cos(f.ang);
              const sa = Math.sin(f.ang);
              const ox = f.x + ca * f.len * 0.5;
              const oy = f.y + sa * f.len * 0.5;
              loose.add({
                x: ox,
                y: oy,
                vx: side * R.range(10, 45) + R.range(-15, 15),
                vy: -R.range(15, 45),
                a: f.ang + R.range(-0.3, 0.3),
                len: f.len * 0.75,
                wid: f.wid,
                life: R.range(0.8, 1.15),
                amp: R.range(7, 13),
                sink: R.range(16, 26),
                side,
                back: R.chance(0.4),
              });
              ps.spawn(P.FLAKE, ox, oy, side * R.range(5, 20), -R.range(5, 20), R.range(0.5, 0.9), C[6]);
            }
          }
        }
      }

      ps.update(dt);
      loose.update(dt);
      lights.update(dt);
    },

    drawBack(p) {
      if (t >= T_END) return;
      drawLightShaft(p);
      drawFloorSigil(p, "back");
      drawWing(p, -1, "back");
      drawWing(p, 1, "back");
      drawAegisBarrier(p, "back");
      loose.draw(p, C, "back");
      ps.draw(p, "back");
    },

    draw(p) {
      if (t >= T_END) return;
      drawFloorSigil(p, "front");
      drawActorBlessing(p);
      drawHalo(p);
      drawWing(p, -1, "front");
      drawWing(p, 1, "front");
      drawAegisBarrier(p, "front");
      loose.draw(p, C, "front");
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}

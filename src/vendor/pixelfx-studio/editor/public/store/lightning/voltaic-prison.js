// Layered lightning, hot cores and crackling arcs adapted from Sprite Fusion's open-source lightning
// (https://www.spritefusion.com/pixel-art-vfx/lightning), MIT License, Copyright (c) 2026 Hugo Duprez.
import {
  Particles, Lights, P, Rng, rng, rand, fit, clamp, lerp, seg, smooth, ease,
  noise, noise2, bolt, forks, sparkle, TAU, WHITE, READY,
} from "pixelfx";

const CHARGE = 0.30;
const RELEASE = 0.70;
const FLIGHT = 0.80;
const HIT = 1.0667;
const PULSE = 2.0;
const BREAK = 2.18;
const END = 4.2;
const HX = 15, HY = -25, CY = -24;

export const meta = {
  name: "苍雷禁锢",
  desc: "掌心凝聚苍蓝雷核，释放沿波浪轨迹飞行的电球；命中后展开包裹目标的透明电网，内部流光追绕，随后二次放电、球壳破裂，余电绕身消散。",
  tags: ["store", "lightning", "electric", "projectile", "sphere", "prison", "spell", "one-shot"],
  size: [448, 208],
  origin: [60, 166],
  duration: END,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#070d26", "#101e50", "#173b9a", "#2365d8", "#38a9f4", "#85e7ff", "#d8ffff", "#ffffff"],
    distance: 288,
    radius: 38,
    wave: 12,
    particles: 1,
    seed: 23,
  },
  schema: {
    distance: { label: "施法距离", group: "形态", min: 180, max: 304, step: 2, unit: "px" },
    radius: { label: "雷球半径", group: "形态", min: 28, max: 42, step: 1, unit: "px" },
    wave: { label: "弹道摆幅", group: "运动", min: 0, max: 18, step: 1, unit: "px" },
    particles: { label: "电花密度", group: "粒子", min: 0, max: 2, step: 0.1, unit: "×" },
    seed: { label: "随机种子", group: "随机", type: "integer", min: 0, max: 99, step: 1 },
  },
};

const GATHER = { ...READY, crouch: 4, lean: 1, turn: 0.5, fx: HX, fy: HY, bx: 7, by: -20, ffx: 10, fbx: -9 };
const CAST = { ...GATHER, crouch: 1, lean: 2, bx: -3, by: -21, ffx: 12, fbx: -11 };
const RECOVER = { ...GATHER, crouch: 3, lean: 0, fx: 13, fy: -24, bx: 6, by: -20 };

export const act = {
  target: { x: 288 },
  poses: [
    [-0.48, READY],
    [-0.22, { ...READY, x: -2, crouch: 5, fx: -3, fy: -29, bx: 8, by: -21, armsFront: true }],
    [0, GATHER],
    [RELEASE - 0.05, GATHER],
    [RELEASE, CAST, "snap"],
    [HIT + 0.12, RECOVER],
    [PULSE, { ...RECOVER, crouch: 4 }],
    [3.15, RECOVER],
    [END, READY],
  ],
  hits: [
    { t: HIT, stop: 0.065, shake: 0.12, amp: 1, push: 0.6, straw: 0, flash: 0.035, skin: "shock", shiver: 0.8, y: -23 },
    { t: HIT + 0.26, push: 0, straw: 0, flash: 0, skin: "shadow" },
    { t: PULSE, stop: 0.1, shake: 0.22, amp: 2, push: 2.1, straw: 5, flash: 0.055, skin: "shock", shiver: 1, y: -23 },
    { t: BREAK + 0.08, push: 0, straw: 0, flash: 0, skin: null },
  ],
};

function inkBolt(p, pts, C, k = 1, width = 1, glow = 0.14) {
  if (k <= 0.02) return;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    if (width > 1.2) p.beam(ax, ay, bx, by, width * 1.8, C[3], k * 0.72);
    p.line(ax + 0.7, ay + 0.5, bx + 0.7, by + 0.5, C[4], k * 0.72);
    p.line(ax, ay, bx, by, k > 0.72 ? C[6] : C[5], k);
    if (k > 0.82 && width > 0.8) p.line(ax, ay, bx, by, WHITE, k * 0.62);
    if (i % 3 === 0) p.glow(bx, by, 5 + width * 2, C[4], glow * k);
  }
}

function corona(p, x, y, r, depth, C, k, seed, white = false) {
  const n = 44;
  p.ring(x, y, r, 2.4, white ? C[5] : C[4], k * 0.82);
  p.ring(x, y, r - 1.1, 0.9, white ? C[6] : C[5], k * 0.76);
  for (let i = 0; i < n; i++) {
    if (rand(i, seed, 74) < 0.14) continue;
    const mid = (i / n) * TAU, half = (TAU / n) * (0.25 + rand(i, seed, 75) * 0.19);
    const a0 = mid - half, a1 = mid + half;
    const b0 = mid - half * 0.62, b1 = mid + half * 0.62;
    const tooth = (0.22 + rand(i, seed, 71) * 0.78) * depth;
    const ri = r - 1.3 - rand(i, seed, 72) * 1.1, ro = r + tooth;
    p.poly([
      [x + Math.cos(b0) * ri, y + Math.sin(b0) * ri],
      [x + Math.cos(a0) * ro, y + Math.sin(a0) * ro],
      [x + Math.cos(a1) * ro, y + Math.sin(a1) * ro],
      [x + Math.cos(b1) * ri, y + Math.sin(b1) * ri],
    ], white ? (i % 4 ? C[5] : C[6]) : i % 3 ? C[3] : C[4], k);
    p.line(x + Math.cos(b0) * (r - 1), y + Math.sin(b0) * (r - 1),
      x + Math.cos(b1) * (r - 1), y + Math.sin(b1) * (r - 1), white ? C[6] : C[5], k);
  }
}

function radialFlash(p, x, y, r, C, k, seed) {
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + rand(i, seed, 81) * 0.18;
    const inner = r * 0.28, ca = Math.cos(a), sa = Math.sin(a);
    const maxX = ca > 0 ? (meta.size[0] - meta.origin[0] - x - 3) / ca : ca < 0 ? (-meta.origin[0] - x + 3) / ca : Infinity;
    const maxY = sa > 0 ? (meta.size[1] - meta.origin[1] - y - 3) / sa : sa < 0 ? (-meta.origin[1] - y + 3) / sa : Infinity;
    const len = Math.min(r * (0.65 + rand(i, seed, 82) * 0.7), maxX, maxY);
    if (len <= inner) continue;
    const w = 0.7 + rand(i, seed, 83) * 1.4;
    p.tri(x + ca * inner - sa * w, y + sa * inner + ca * w,
      x + ca * len, y + sa * len,
      x + ca * inner + sa * w, y + sa * inner - ca * w, i % 3 ? C[6] : WHITE, k);
  }
  sparkle(p, x, y, r * 0.85, WHITE, C[5], 0.58 * k);
}

export function create(o) {
  const C = fit(o.palette, 8), S = o.seed ?? 23;
  const DIST = clamp(o.distance ?? 288, 180, 304);
  const RADIUS = clamp(o.radius ?? 38, 28, 42);
  const WAVE = clamp(o.wave ?? 12, 0, 18);
  const DENSITY = clamp(o.particles ?? 1, 0, 2);
  const R = new Rng(S);
  const ps = new Particles({ rng: R, ground: () => 0, sparks: [WHITE, C[6], C[5], C[4]] });
  const lights = new Lights();
  let t = 0, released = false, impacted = false, pulsed = false;

  function flightPos(tt) {
    const u = clamp((tt - FLIGHT) / (HIT - FLIGHT));
    const envelope = Math.sin(u * Math.PI);
    return [
      lerp(HX + 18, DIST, u),
      lerp(HY, CY, u) + envelope * (13 + Math.sin(u * TAU * 1.45 - 0.45) * WAVE),
    ];
  }

  function burst(x, y, count, speed, life, stars = false, starEvery = 3) {
    for (let i = 0; i < Math.round(count * DENSITY); i++) {
      const a = R.range(0, TAU), sp = R.range(speed * 0.35, speed), star = stars && i % starEvery === 0;
      ps.spawn(star ? P.STAR : P.SPARK, x, y,
        Math.cos(a) * sp, Math.sin(a) * sp - R.range(5, 28),
        R.range(life * 0.55, life), star ? R.pick([C[5], C[6], WHITE]) : undefined,
        star ? R.range(0.7, 1.6) : undefined);
    }
  }

  function drawCharge(p) {
    if (t < CHARGE || t >= RELEASE + 0.04) return;
    const u = seg(t, CHARGE, RELEASE), fade = 1 - smooth(RELEASE - 0.015, RELEASE + 0.04, t);
    const r = (1.2 + 3.6 * ease.inQuad(u) + Math.sin(t * 37) * 0.35) * fade;
    for (let i = 0; i < 18; i++) {
      const q = (u * 2.4 + rand(i, S, 1)) % 1;
      const a = rand(i, S, 2) * TAU + q * 2.2, d = 7 + (1 - q * q) * (15 + rand(i, S, 3) * 15);
      const x = HX + Math.cos(a) * d, y = HY + Math.sin(a) * d * 0.82;
      p.line(x + Math.cos(a) * 4, y + Math.sin(a) * 3, x, y,
        q > 0.65 ? C[6] : C[4], Math.sin(q * Math.PI) * fade);
    }
    if (r > 0.5) {
      p.circle(HX, HY, r + 1.4, C[3], fade);
      p.circle(HX, HY, r, (d) => d < 0.38 ? WHITE : d < 0.72 ? C[6] : C[5], fade);
      p.glow(HX, HY, 24 + u * 8, C[4], 0.44 * fade);
      p.glow(HX, HY, 8 + u * 3, C[6], 0.28 * fade);
    }
    if (u > 0.55) {
      const rr = 7 + (u - 0.55) * 13;
      for (const side of [-1, 1]) {
        const a = t * 7 * side + (side > 0 ? Math.PI : 0);
        const x = HX + Math.cos(a) * rr, y = HY + Math.sin(a) * rr * 0.7;
        p.line(HX, HY, x, y, C[4], 0.45 * fade);
        p.circle(x, y, 1.7, C[6], fade);
        p.glow(x, y, 8, C[5], 0.3 * fade);
      }
    }
  }

  function drawRelease(p, back) {
    if (t < RELEASE - 0.06 || t > HIT - 0.03) return;
    const age = t - RELEASE;
    const fade = 1 - smooth(0.12, 0.32, age);
    const ringK = smooth(-0.06, 0.025, age) * (1 - smooth(0.07, 0.18, age));
    if (ringK > 0) {
      const rx = 9 * ease.outBack(clamp((age + 0.06) / 0.09));
      p.ellipse(HX, HY, rx + 1.8, 29, C[3], ringK * 0.5);
      p.ellipse(HX, HY, rx, 27, C[0], ringK * 0.85);
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * TAU;
        p.px(HX + Math.cos(a) * rx, HY + Math.sin(a) * 28, i % 5 ? C[6] : WHITE, ringK);
      }
      p.glow(HX, HY, 34, C[4], 0.35 * ringK);
    }
    if (back || fade <= 0) return;
    const grow = ease.outExpo(clamp(age / 0.09));
    const plume = 26 + 52 * grow;
    const step = Math.floor(t * 30), jitter = rng(S, step, 14);
    for (let layer = 0; layer < 3; layer++) {
      const pts = [];
      for (let i = 0; i <= 18; i++) {
        const u = i / 18, x = HX + u * plume;
        const y = HY + Math.sin(u * 8 - t * 16 + layer) * (2 + u * 5) + jitter.range(-1.2, 1.2);
        pts.push([x, y]);
      }
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], u = i / pts.length;
        const w = (7 - layer * 1.8) * (1 - u * 0.55) * fade;
        p.beam(ax, ay, bx, by, Math.max(0.8, w), layer === 0 ? C[3] : layer === 1 ? C[5] : C[6], fade);
      }
    }
    const flashK = 1 - smooth(0.035, 0.15, age);
    if (flashK > 0) {
      const r = (8 + grow * 9) * flashK;
      p.circle(HX, HY, r + 4, C[4], flashK * 0.7);
      p.circle(HX, HY, r, WHITE, flashK);
      radialFlash(p, HX, HY, 33 * grow + 5, C, flashK, S + 4);
    }
    for (let i = 0; i < 4; i++) {
      const a = jitter.range(-1.9, 1.7), len = jitter.range(16, 42) * fade;
      const path = bolt(jitter, HX, HY, HX + Math.cos(a) * len, HY + Math.sin(a) * len, { jag: 0.25, depth: 3 });
      inkBolt(p, path, C, fade, 1.2, 0.18);
    }
  }

  function drawTrail(p) {
    if (t < FLIGHT || t > HIT + 0.22) return;
    const headT = Math.min(t, HIT), tailT = Math.max(FLIGHT, headT - 0.20);
    const fade = 1 - smooth(HIT, HIT + 0.22, t);
    const steps = Math.max(2, Math.ceil((headT - tailT) / 0.005));
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, tt = lerp(tailT, headT, u), [x, y] = flightPos(tt);
      const [px, py] = flightPos(tt - 0.006), [nx0, ny0] = flightPos(tt + 0.006);
      const dx = nx0 - px, dy = ny0 - py, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len, age = 1 - u;
      if (age > 0.35 && rand(i, Math.floor(headT * 30), S) < age * 0.38) continue;
      const twist = tt * 43 + Math.sin(tt * 27) * 1.4;
      const w = (0.35 + 2.2 * Math.pow(u, 1.4)) * (0.65 + 0.35 * Math.abs(Math.sin(twist)));
      const off = Math.sin(twist) * (1.8 + age * 1.8) + noise(tt * 105, S + 22) * 3.2 * u;
      const ax = x + nx * off, ay = y + ny * off;
      p.beam(ax - dx * 0.8, ay - dy * 0.8, ax, ay, w * 1.8, C[3], fade * (0.25 + u * 0.6));
      p.beam(ax - dx * 0.45, ay - dy * 0.45, ax, ay, Math.max(0.8, w), u > 0.6 ? C[5] : C[4], fade * (0.35 + u * 0.65));
      if (u > 0.62) p.line(ax - dx * 0.45, ay - dy * 0.45, ax, ay, u > 0.91 ? WHITE : C[6], fade);
      if (i % 8 === 0 && u > 0.3) {
        const rr = rng(S, Math.floor(headT * 30), i + 90);
        inkBolt(p, bolt(rr, x, y, x + rr.range(-13, 3), y + rr.range(-10, 10), { jag: 0.32, depth: 3 }), C, fade * u * 0.72, 0.6, 0.07);
      }
      if (i % 4 === 0) p.glow(ax, ay, 5 + u * 7, C[4], 0.13 * u * fade);
      if (i % 7 === 0 && u < 0.8) {
        p.disc(ax, ay, 2 + u * 2, C[3], 0.16 * fade);
        p.dot(ax + nx * 5, ay + ny * 5, C[5], fade * (1 - age));
      }
    }
  }

  function drawHead(p) {
    if (t < FLIGHT || t >= HIT) return;
    const [x, y] = flightPos(t), f = Math.floor(t * 30), rr = rng(S, f, 31);
    const r = 4.2 + Math.sin(t * 43) * 0.7;
    p.disc(x, y, r * 2.1, C[3], 0.3);
    p.circle(x, y, r + 1.3, C[4]);
    p.circle(x, y, r, C[6]);
    p.circle(x - 0.6, y - 0.6, r * 0.53, WHITE);
    for (let i = 0; i < 3; i++) {
      const a = rr.range(0, TAU), len = rr.range(7, 15);
      const path = bolt(rr, x, y, x + Math.cos(a) * len, y + Math.sin(a) * len, { jag: 0.32, depth: 3 });
      inkBolt(p, path, C, 0.9, 0.8, 0.16);
    }
    p.glow(x, y, 25, C[4], 0.52);
    p.glow(x, y, 9, C[6], 0.35);
  }

  function drawImpact(p) {
    const age = t - HIT;
    if (age < 0 || age > 0.48) return;
    const grow = ease.outExpo(clamp(age / 0.18));
    const fade = 1 - smooth(0.24, 0.48, age);
    const r = 12 + (RADIUS - 12) * grow;
    corona(p, DIST, CY, r, 4 + grow * 2.5, C, fade, S + 40, age < 0.19);
    if (age < 0.24) {
      const hollow = smooth(0.12, 0.24, age), coreR = (7 + grow * 13) * (1 - hollow * 0.5);
      p.circle(DIST, CY, coreR + 4, C[4], (1 - hollow) * 0.75);
      p.circle(DIST, CY, coreR, (d) => d < 0.72 - hollow * 0.3 ? WHITE : C[6], 1 - hollow * 0.65);
      radialFlash(p, DIST, CY, (24 + grow * 25) * (1 - age / 0.3), C, 1 - age / 0.3, S + 41);
    }
    p.glow(DIST, CY, Math.min(62, r + 15), C[4], 0.44 * fade);
  }

  function shellRadius() {
    return RADIUS * ease.outCubic(seg(t, HIT + 0.10, HIT + 0.37));
  }

  function drawShell(p, front) {
    if (t < HIT + 0.10 || t >= PULSE + 0.10) return;
    const r = shellRadius(), live = smooth(HIT + 0.16, HIT + 0.38, t) * (1 - smooth(PULSE, PULSE + 0.10, t));
    if (r < 2 || live <= 0) return;
    if (!front) {
      p.each(DIST - r, CY - r, DIST + r, CY + r, (x, y, sx, sy) => {
        const nx = (x - DIST) / r, ny = (y - CY) / r, d = Math.hypot(nx, ny);
        if (d > 0.965) return;
        const a = Math.atan2(ny, nx);
        const flow = noise2(nx * 2.6 + Math.sin(t * 2.1 + ny * 3) * 0.35, ny * 2.8 - t * 1.65, S + 53);
        const filament = Math.abs(Math.sin(a * 3 + d * 8 - t * 4 + flow * 2));
        const color = flow > 0.34 ? C[5] : flow > -0.05 ? C[4] : C[2];
        const alpha = live * (0.055 + Math.max(0, flow) * 0.24 + (filament < 0.13 ? 0.18 : 0));
        p.blendPx(sx, sy, color, alpha);
        if (filament < 0.09 && flow > 0.1) p.add(sx, sy, C[5], 0.07 * live);
      });
      for (let arm = 0; arm < 2; arm++) {
        const spin = t * (arm ? -4.2 : 4.8) + arm * Math.PI;
        let prev = null;
        for (let i = 0; i <= 18; i++) {
          const u = i / 18, a = spin + (u - 0.5) * 1.3;
          const rr = r * (0.63 + 0.12 * Math.sin(a * 2 + t));
          const x = DIST + Math.cos(a) * rr, y = CY + Math.sin(a) * rr * 0.72;
          if (prev) p.line(prev[0], prev[1], x, y, u > 0.75 ? C[6] : C[5], live * (0.15 + u * 0.65));
          if (i % 2 === 0) p.disc(x, y, 1.2 + u * 2.8, u > 0.72 ? C[6] : C[4], live * (0.06 + u * 0.23));
          if (i % 4 === 0) p.glow(x, y, 6 + u * 5, C[4], 0.16 * live * u);
          if (i === 18) {
            p.circle(x, y, 1.6, C[6], live);
            p.glow(x, y, 12, C[5], 0.34 * live);
          }
          prev = [x, y];
        }
      }
      const f = Math.floor(t * 24), rr = rng(S, f, 61);
      for (let i = 0; i < 2; i++) {
        const a = rr.range(0, TAU), b = a + rr.range(-1.4, 1.4), d0 = rr.range(0.1, 0.5) * r;
        const path = bolt(rr, DIST + Math.cos(a) * d0, CY + Math.sin(a) * d0,
          DIST + Math.cos(b) * r * 0.88, CY + Math.sin(b) * r * 0.88, { jag: 0.26, depth: 3 });
        inkBolt(p, path, C, 0.5 * live, 0.65, 0.07);
      }
      p.glow(DIST, CY, r * 1.38, C[4], 0.22 * live);
      p.glow(DIST, 0, r * 0.72, C[3], 0.15 * live);
      return;
    }
    p.ring(DIST, CY, r + 1.4, 2.7, C[3], live * 0.72);
    p.ring(DIST, CY, r, 2.1, C[5], live * 0.96);
    p.arc(DIST, CY, r + 0.2, 0.85, -2.65, -1.15, C[7], live);
    p.arc(DIST, CY, r + 0.2, 0.75, 0.25, 1.15, C[6], live * 0.85);
    p.glowRing(DIST, CY, r, 4, C[4], 0.27 * live);
    const rr = rng(S, Math.floor(t * 30), 67);
    for (let i = 0; i < 2; i++) {
      const a = rr.range(0, TAU), b = a + rr.range(-0.65, 0.65);
      const x0 = DIST + Math.cos(a) * r * 0.94, y0 = CY + Math.sin(a) * r * 0.94;
      const path = bolt(rr, x0, y0, DIST + Math.cos(b) * r * 1.17, CY + Math.sin(b) * r * 1.17, { jag: 0.25, depth: 3 });
      inkBolt(p, path, C, 0.74 * live, 0.8, 0.13);
      if (i === 0) for (const fork of forks(rr, path, { count: 1, len: 7, jag: 0.25 })) inkBolt(p, fork, C, 0.45 * live, 0.55, 0.07);
    }
  }

  function drawPulse(p) {
    const age = t - PULSE;
    if (age < 0 || age > 0.32) return;
    const grow = ease.outExpo(clamp(age / 0.14));
    const fade = 1 - smooth(0.11, 0.29, age);
    const r = RADIUS * (0.88 + grow * 0.38);
    corona(p, DIST, CY, r, 7 + grow * 2, C, fade, S + 73, age < 0.18);
    if (age < 0.23) {
      const hollow = smooth(0.11, 0.23, age);
      p.circle(DIST, CY, (13 + grow * 17) * (1 - hollow * 0.4), C[5], (1 - hollow) * 0.8);
      p.circle(DIST, CY, (9 + grow * 16) * (1 - hollow * 0.45), WHITE, 1 - hollow * 0.8);
      radialFlash(p, DIST, CY, 45 + grow * 19, C, 1 - age / 0.25, S + 74);
      const arm = (32 + grow * 40) * (1 - age / 0.25);
      p.beam(DIST - arm, CY, DIST + arm, CY, 1.4, WHITE, 1 - age / 0.25);
    }
    p.glow(DIST, CY, 62, C[4], 0.52 * fade);
    p.glow(DIST, CY, 24, C[6], 0.32 * fade);
  }

  function drawBreak(p) {
    const age = t - BREAK;
    if (age < 0 || age > 0.48) return;
    const u = age / 0.48, r = RADIUS * (1.03 + ease.outCubic(u) * 0.23), fade = 1 - u;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + u * (i % 2 ? 0.32 : -0.24);
      const len = 0.28 + rand(i, S, 91) * 0.32;
      p.arc(DIST, CY, r + rand(i, S, 92) * 4, 3.2 * fade + 0.5, a, a + len, C[1], fade);
      p.arc(DIST, CY, r + rand(i, S, 92) * 4, 0.9, a + 0.03, a + len * 0.75, i % 3 ? C[4] : C[6], fade);
    }
  }

  function drawResidual(p) {
    const age = t - (BREAK + 0.04);
    if (age < 0 || age > 1.05) return;
    const fade = 1 - smooth(0.32, 1.05, age), shrink = 1 - smooth(0.1, 1.05, age) * 0.42;
    const f = Math.floor(t * 24);
    for (let arm = 0; arm < 3; arm++) {
      const pts = [], a0 = age * 3.8 + arm * TAU / 3;
      for (let i = 0; i <= 15; i++) {
        const u = i / 15, a = a0 + u * 2.2;
        const rr = (16 + Math.sin(a * 2 + arm) * 5) * shrink;
        pts.push([DIST + Math.cos(a) * rr + noise(f * 0.2, S + arm) * 1.2,
          -18 + Math.sin(a) * rr * 1.12 + Math.sin(u * 9 + f + arm) * 1.3]);
      }
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], u = i / 15;
        p.line(ax + 1, ay, bx + 1, by, C[2], fade * 0.65);
        p.line(ax, ay, bx, by, u > 0.72 ? C[6] : C[5], fade * Math.sin(u * Math.PI));
        if (i % 5 === 0) p.glow(bx, by, 7, C[4], 0.18 * fade);
      }
    }
  }

  return {
    update(dt) {
      t += dt;
      if (!released && t >= RELEASE) {
        released = true;
        burst(HX, HY, 22, 125, 0.46);
        lights.add(HX, HY, 36, C[4], 0.58, 0.2);
      }
      if (t >= FLIGHT && t < HIT && R.chance(dt * 28 * DENSITY)) {
        const [x, y] = flightPos(t), a = R.range(0, TAU);
        ps.spawn(P.MOTE, x, y, Math.cos(a) * 24 - 14, Math.sin(a) * 24, R.range(0.3, 0.65), R.pick([C[4], C[5], C[6]]), 0.8);
      }
      if (!impacted && t >= HIT) {
        impacted = true;
        burst(DIST, CY, 34, 165, 0.65, true);
        lights.add(DIST, CY, 58, C[4], 0.65, 0.35);
        lights.add(DIST, CY, 20, WHITE, 0.45, 0.09);
      }
      if (t > HIT + 0.25 && t < PULSE && R.chance(dt * 10 * DENSITY)) {
        const a = R.range(0, TAU), r = shellRadius();
        ps.spawn(P.STAR, DIST + Math.cos(a) * r, CY + Math.sin(a) * r,
          Math.cos(a) * 14, Math.sin(a) * 14 - 6, R.range(0.35, 0.8), R.pick([C[5], C[6], WHITE]), R.range(0.7, 1.4));
      }
      if (!pulsed && t >= PULSE) {
        pulsed = true;
        burst(DIST, CY, 48, 175, 1.15, true, 2);
        burst(DIST, CY, 26, 55, 1.65, true, 1);
        lights.add(DIST, CY, 62, C[4], 0.8, 0.38);
        lights.add(DIST, CY, 26, WHITE, 0.6, 0.1);
      }
      ps.update(dt);
      for (let i = ps.list.length - 1; i >= 0; i--) {
        const q = ps.list[i];
        if (q.x < -meta.origin[0] + 12 || q.x > meta.size[0] - meta.origin[0] - 12 ||
          q.y < -meta.origin[1] + 12 || q.y > meta.size[1] - meta.origin[1] - 12) ps.list.splice(i, 1);
      }
      lights.update(dt);
    },

    drawBack(p) {
      if (t >= END) return;
      drawRelease(p, true);
      drawShell(p, false);
      ps.draw(p, "back");
    },

    draw(p) {
      if (t >= END) return;
      drawCharge(p);
      drawRelease(p, false);
      drawTrail(p);
      drawHead(p);
      drawImpact(p);
      drawShell(p, true);
      drawPulse(p);
      drawBreak(p);
      drawResidual(p);
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}

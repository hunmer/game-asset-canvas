// Arc, glint and spark techniques adapted from Sprite Fusion's open-source slash and sparkle
// (https://www.spritefusion.com/pixel-art-vfx), MIT License, Copyright (c) 2026 Hugo Duprez.
import { Particles, Bits, Lights, P, PF, B, Rng, fit, sparkle, flare, clamp, lerp, smooth, ease, rand, TAU, WHITE, READY } from "pixelfx";

export const meta = {
  name: "绯红螺旋枪",
  desc: "暗红裂空圆斩绕身收紧，枪尖凝聚粉白十字星芒；三圈螺旋护环包裹晶枪贯穿前方，炸开破碎晶芒，最后只留下细红余烬。",
  tags: ["store", "melee", "spear", "polearm", "slash", "thrust", "crimson", "spiral", "combo", "one-shot"],
  size: [256, 144],
  origin: [88, 116],
  duration: 2.15,
  loop: false,
  fps: 30,
  bg: "dark",
  actor: 2,
  options: {
    palette: ["#21091b", "#590a29", "#a20c3b", "#e21c57", "#ff4e8c", "#ff91bb", "#ffd2e5", "#ffffff"],
    radius: 43,
    reach: 126,
    coils: 3,
    density: 1,
    seed: 8,
  },
  schema: {
    radius: { label: "圆斩半径", group: "形态", min: 32, max: 48, step: 1, unit: "px" },
    reach: { label: "突刺距离", group: "形态", min: 88, max: 134, step: 2, unit: "px" },
    coils: { label: "螺旋圈数", group: "形态", min: 2, max: 4, step: 1 },
    density: { label: "碎芒密度", group: "粒子", min: 0, max: 2, step: 0.1, unit: "×" },
    seed: { label: "随机种子", group: "随机", type: "integer", min: 0, max: 99, step: 1 },
  },
};

const SWEEP = 0.17;
const CHARGE = 0.77;
const RELEASE = 0.97;
const IMPACT = 1.18;
const ROOT_X = 10;
const AXIS_Y = -22;
const REST = { ...READY, weapon: "spear", x: -4, fx: 11, fy: -21, sa: -1.42, bx: 7, by: -16 };
const GUARD = { ...REST, two: true, x: -2, crouch: 5, yaw: 0.7, fx: 14, fy: -20, sa: -0.6, ffx: 10, fbx: -9 };
const SWING = { ...GUARD, x: 1, crouch: 6, lean: 5, yaw: -0.35, fx: 20, fy: -17, sa: 0.4, ffx: 12, fbx: -10, toeB: true };
const PULL = { ...GUARD, x: -3, crouch: 6, lean: -3, yaw: 0.45, fx: -5, fy: -21, sa: -0.1, bx: 8, by: -25, armsFront: true };
const COCKED = { ...PULL, x: -1, fx: 5, fy: -23, sa: -0.08, ghost: 1 };
const LUNGE = { ...COCKED, x: 4, crouch: 7, lean: 6, fx: 16, fy: -22, sa: -0.1, ghost: 1, ffx: 14, fbx: -11 };

export const act = {
  target: { x: 108 },
  poses: [
    [-0.62, REST],
    [-0.36, GUARD],
    [-0.1, { ...GUARD, yaw: 1.7, fx: 13, sa: 0.3 }],
    [0, { ...SWING, yaw: 0.4, sa: -1.3, ghost: 1 }, "snap"],
    [0.09, SWING, "snap"],
    [0.2, { ...SWING, yaw: -0.65, sa: 0.58 }],
    [0.43, PULL],
    [0.61, { ...PULL, fx: -6, fy: -23, sa: -2.5 }],
    [CHARGE, COCKED, "snap"],
    [0.91, { ...COCKED, x: 1, fx: 7 }],
    [RELEASE, LUNGE, "snap"],
    [IMPACT, LUNGE, "snap"],
    [1.43, { ...LUNGE, crouch: 6, lean: 3 }],
    [1.95, { ...GUARD, x: 0, yaw: 0, fx: 12, fy: -22, sa: -0.8 }],
    [2.42, REST],
  ],
  hits: [
    { t: 0.09, stop: 0.06, shake: 0.13, amp: 1, target: false },
    { t: IMPACT, stop: 0.12, shake: 0.2, amp: 2, push: 3, straw: 20, y: -25, skin: "red" },
    { t: 1.95, skin: null, flash: 0, straw: 0 },
  ],
  dust: [{ t: RELEASE, x: -5, n: 5, dir: -1 }],
};

function ellipse(cx, cy, rx, ry, rot = 0) {
  return { cx, cy, rx, ry, rot, c: Math.cos(rot), s: Math.sin(rot) };
}

function onEllipse(e, a, dr = 0) {
  const x = Math.cos(a) * (e.rx + dr), y = Math.sin(a) * (e.ry + dr);
  return [e.cx + x * e.c - y * e.s, e.cy + x * e.s + y * e.c];
}

function ribbon(p, e, a0, a1, width, color, alpha = 1) {
  const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) * Math.max(e.rx, e.ry) * 1.25));
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = lerp(a0, a1, u), taper = Math.pow(Math.sin(Math.PI * u), 0.55);
    const w = typeof width === "function" ? width(u) : width;
    for (let d = -w * taper * 0.5; d <= w * taper * 0.5; d += 0.5) {
      const q = d / Math.max(1, w) + 0.5, [x, y] = onEllipse(e, a, d);
      const c = typeof color === "function" ? color(u, q, a) : color;
      const k = typeof alpha === "function" ? alpha(u, q, a) : alpha;
      if (k > 0) p.dot(x, y, c, k);
    }
  }
}

function arcLight(p, e, a0, a1, c, k) {
  const n = Math.ceil(Math.abs(a1 - a0) * 9);
  for (let i = 0; i <= n; i++) {
    const [x, y] = onEllipse(e, lerp(a0, a1, i / n));
    p.glow(x, y, 7, c, k * Math.sin(Math.PI * i / n));
  }
}

function longStar(p, x, y, length, k, C) {
  if (length < 0.5 || k <= 0) return;
  const arms = [[1, 0, 1.5], [-1, 0, 1.25], [0, -1, 1.15], [0, 1, 0.65]];
  for (const [dx, dy, scale] of arms) {
    const L = length * scale;
    for (let d = 1; d <= L; d += 0.5) {
      const u = d / L;
      p.dot(x + dx * d, y + dy * d, u < 0.35 ? WHITE : u < 0.7 ? C[6] : C[4], k * (1 - u * u));
      if (u < 0.14 && L > 8) {
        p.dot(x + dx * d - dy, y + dy * d + dx, C[6], k);
        p.dot(x + dx * d + dy, y + dy * d - dx, C[6], k);
      }
    }
  }
  p.circle(x, y, Math.min(2.2, length * 0.12), C[6], k);
  p.px(x, y, WHITE);
  p.glow(x, y, 9 + length * 0.65, C[5], 0.6 * k);
  p.glow(x, y, 6 + length * 0.2, WHITE, 0.4 * k);
}

function chargeHand(t) {
  const keys = [[0.43, -5, -21], [0.61, -6, -23], [CHARGE, 5, -23], [0.91, 7, -23], [RELEASE, 16, -22]];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const a = keys[i - 1], b = keys[i], k = smooth(a[0], b[0], t);
      return [lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
    }
  }
  return [16, -22];
}

function axisY(x) {
  return AXIS_Y - (x - ROOT_X) * 0.075;
}

export function create(o) {
  const C = fit(o.palette, 8), R = new Rng(o.seed), radius = o.radius ?? 43, reach = o.reach ?? 126;
  const density = Math.max(0, o.density ?? 1), coils = o.coils ?? 3;
  const ps = new Particles({ rng: R, ground: () => 0, sparks: [C[7], C[6], C[5], C[3]] });
  const bits = new Bits({ ground: () => 0 }), lights = new Lights();
  const ring = ellipse(-4, -33, radius * 0.85, radius * 1.15, -0.48);
  const floor = ellipse(1, -3, radius * 1.03, radius * 0.19, 0.06);
  const arcs = [[-3.05, -1.62, 11], [-1.4, -0.36, 3.8], [-0.12, 0.65, 5], [1.18, 1.88, 4.5], [2.45, 3.22, 3.2]];
  const floorArcs = [[0.05, 1.22, 3.8], [1.48, 2.63, 3], [3.05, 4.03, 2.8], [4.44, 5.69, 3.4]];
  const wisps = Array.from({ length: 10 }, (_, i) => ({ x: R.range(-radius, radius * 1.2), y: R.range(-7, -1), r: R.range(4, 10), delay: i * 0.018 }));
  const frags = Array.from({ length: 24 }, () => {
    const a = R.range(-Math.PI, Math.PI), [x, y] = onEllipse(ring, a, R.range(-3, 3));
    return { x, y, vx: R.range(-24, 24), vy: R.range(-30, 8), s: R.range(1, 3.2), a, delay: R.range(0.14, 0.46), life: R.range(0.35, 0.75), c: R.pick([C[0], C[1], C[1], C[2]]) };
  });
  const cuts = Array.from({ length: 19 }, (_, i) => ({
    u: 0.22 + (i / 19) * 0.67, side: i % 2 ? 1 : -1, len: R.range(8, 18), w: R.range(2.1, 4.8),
    delay: R.range(0, 0.11), life: R.range(0.22, 0.48), drift: R.range(5, 20), hot: R.chance(0.25),
  }));
  const forks = Array.from({ length: 10 }, () => {
    const a = R.range(-1.05, 1.05), len = R.range(12, 32), pts = [[0, 0]];
    for (let d = 3; d < len; d += 3) pts.push([Math.cos(a) * d + R.range(-1.5, 1.5), Math.sin(a) * d + R.range(-2, 2)]);
    return { pts, delay: R.range(0, 0.04) };
  });
  const rays = [-6, -3, 2, 5].map((off, i) => ({ off, from: 0.36 + i * 0.1, to: 0.97 + R.range(0, 0.08) }));
  let t = 0, swept = false, charged = false, released = false, impacted = false;

  function drawRing(p, half) {
    if (t >= meta.duration) return;
    const appear = smooth(0.015, 0.1, t), fade = 1 - smooth(0.66, 1.48, t);
    const k = appear * fade;
    if (k > 0) {
      for (const [a0, a1, w] of arcs) {
        if ((Math.sin((a0 + a1) * 0.5) < 0 ? -1 : 1) !== half) continue;
        ribbon(p, ring, a0, a1, (u) => w * (0.3 + appear * 0.7) * (0.72 + 0.28 * Math.sin(u * 9 + a0 * 3)), (u, q) => q > 0.72 ? C[2] : q > 0.28 ? C[1] : C[0], (u, q, a) => k * (0.7 + rand(Math.floor(a * 13), 8) * 0.3));
        if (half < 0) arcLight(p, ring, a0, a1, C[2], 0.075 * k);
      }
      for (const [a0, a1, w] of floorArcs) {
        if ((Math.sin((a0 + a1) * 0.5) < 0 ? -1 : 1) !== half) continue;
        ribbon(p, floor, a0, a1, w, (u, q) => q > 0.62 ? C[2] : C[1], k * 0.8);
      }
      if (half > 0) {
        for (const w of wisps) {
          const age = t - 0.05 - w.delay;
          if (age > 0 && age < 1.3) p.disc(w.x + age * 8, w.y - age * 1.5, w.r * (0.7 + age * 0.4), C[1], 0.12 * Math.sin(Math.PI * age / 1.3));
        }
      }
    }
    if (t < SWEEP + 0.09) {
      const u = ease.outExpo(clamp(t / SWEEP)), head = 1.9 - u * 5.8;
      const tail = head + 1.05;
      if ((Math.sin(head) < 0 ? -1 : 1) === half) {
        ribbon(p, ring, head, tail, 4.5, (v, q) => q > 0.82 ? WHITE : q > 0.4 ? C[5] : C[3], smooth(0, 0.025, t) * (1 - smooth(SWEEP, SWEEP + 0.09, t)));
        const [x, y] = onEllipse(ring, head);
        p.glow(x, y, 18, C[4], 0.55 * (1 - t / (SWEEP + 0.09)));
        if (t > 0.035) sparkle(p, x, y, 5 * (1 - t / (SWEEP + 0.09)), C[6], C[3], 0.5);
      }
    }
    for (const f of frags) {
      const age = t - f.delay;
      if (age < 0 || age > f.life || (Math.sin(f.a) < 0 ? -1 : 1) !== half) continue;
      const d = (1 - Math.exp(-age * 3)) / 3, x = f.x + f.vx * d, y = f.y + f.vy * d + age * age * 8;
      const a = f.a + age * 1.8, cs = Math.cos(a), sn = Math.sin(a), s = f.s * (1 - age / f.life * 0.5);
      p.tri(x + cs * s * 2, y + sn * s * 2, x - sn * s, y + cs * s, x + sn * s, y - cs * s, f.c, 1 - age / f.life);
    }
  }

  function drawCharge(p) {
    if (t >= meta.duration) return;
    const [hx, hy] = chargeHand(t);
    if (t > 0.48 && t < CHARGE) {
      const k = smooth(0.48, CHARGE, t);
      sparkle(p, hx, hy, 1 + k * 5, C[6], C[3], 0.45 * k);
      p.glow(hx, hy, 5 + k * 9, C[5], 0.4 * k);
    }
    const q = t - CHARGE;
    if (q >= 0 && q < 0.27) {
      const k = 1 - q / 0.27;
      const burst = q < 0.04 ? 1 + 0.18 * ease.outBack(clamp(q / 0.04)) : 1;
      longStar(p, hx, hy, 28 * burst * Math.pow(k, 0.5), k, C);
    }
    const r = t - RELEASE;
    if (r >= 0 && r < 0.2) flare(p, ROOT_X, AXIS_Y, 24 * (1 - r / 0.2), 1 - r / 0.2, C);
  }

  function drawHelix(p, tail, head, q, half) {
    const span = head - tail;
    if (span < 8 || q > 0.66) return;
    const fade = (1 - smooth(0.3, 0.66, q)) * Math.min(1, span / 54);
    for (let i = 0; i < coils; i++) {
      const f = coils > 1 ? i / (coils - 1) : 0, r = lerp(15, 8, f) * Math.min(1, span / 70);
      const cx = tail + 8 + i * Math.min(21, span * 0.17), e = ellipse(cx, axisY(cx), r * 0.58, r, -0.16);
      const a0 = half < 0 ? Math.PI * 0.5 : -Math.PI * 0.5, a1 = half < 0 ? Math.PI * 1.5 : Math.PI * 0.5;
      const k = fade * (1 - f * 0.28);
      ribbon(p, e, a0 + q * 2, a1 + q * 2, 1.7, (u, v) => v > 0.32 ? (i < 2 ? WHITE : C[6]) : C[4], k);
      const [gx, gy] = onEllipse(e, 0.7 + q * 2);
      p.glow(gx, gy, 10, C[4], 0.3 * k);
    }
  }

  function drawLance(p, half) {
    const q = t - RELEASE;
    if (q < 0 || q >= 0.7 || t >= meta.duration) return;
    const grow = ease.outExpo(clamp(q / 0.14)), collapse = smooth(0.31, 0.68, q);
    const head = ROOT_X + reach * grow, tail = lerp(ROOT_X - 2, head - 3, collapse), span = Math.max(0, head - tail);
    if (half < 0) {
      drawHelix(p, tail, head, q, -1);
      return;
    }
    if (span > 1) {
      for (let x = tail; x <= head; x += 0.5) {
        const u = (x - tail) / span;
        const w = (u < 0.75 ? 0.8 + 8.5 * Math.pow(u / 0.75, 2.1) : 9.3 * Math.pow((1 - u) / 0.25, 0.72)) * (1 - collapse * 0.5);
        const y = axisY(x);
        for (let d = -w; d <= w; d += 0.5) {
          const edge = Math.abs(d) / Math.max(1, w), vein = Math.abs(Math.sin(x * 0.39 + d * 0.85)) < 0.17;
          if (edge > 0.55 && rand(Math.floor(x / 2), Math.floor(d * 2) + o.seed) < 0.2) continue;
          if (edge < 0.62 && !vein && rand(Math.floor(x / 5), Math.floor(d) + o.seed) < 0.19) continue;
          const c = Math.abs(d) < 0.8 || u > 0.97 || vein ? WHITE : edge > 0.73 ? C[5] : edge > 0.42 ? C[4] : C[3];
          p.dot(x, y + d, c, 1 - collapse);
        }
      }
      for (const r of rays) {
        const x0 = tail + span * r.from, x1 = tail + span * Math.min(1, r.to);
        p.line(x0, axisY(x0) + r.off, x1, axisY(x1), C[6], 1 - collapse);
        p.line(x0 + span * 0.12, axisY(x0) + r.off * 0.5, x1, axisY(x1), WHITE, 1 - collapse);
      }
      for (const s of cuts) {
        const age = q - 0.13 - s.delay;
        if (age < 0 || age > s.life) continue;
        const x = ROOT_X + reach * s.u + age * 12;
        if (x < tail + 2 || x > head - 2) continue;
        const y = axisY(x) + s.side * (0.5 + age * s.drift), k = 1 - age / s.life;
        const L = s.len * (0.7 + k * 0.3), w = s.w * k;
        p.tri(x, y, x - L * 0.65, y + s.side * w, x + L * 0.35, y + s.side * w * 0.4, C[0], k);
        p.line(x - L * 0.65, y + s.side * w, x + L * 0.35, y + s.side * w * 0.4, s.hot ? C[6] : C[4], k);
      }
      p.glowLine(tail, axisY(tail), head, axisY(head), 9, C[4], 0.28 * (1 - collapse));
      p.glow(head, axisY(head), 13, C[6], 0.3 * (1 - collapse));
    }
    drawHelix(p, tail, head, q, 1);
  }

  function drawImpact(p) {
    const q = t - IMPACT;
    if (q < 0 || q > 0.48 || t >= meta.duration) return;
    const x = ROOT_X + reach * 0.73, y = axisY(x), k = 1 - q / 0.48;
    if (q < 0.29) {
      longStar(p, x, y, 22 * (1 - q / 0.29), 1 - q / 0.29, C);
      for (const f of forks) {
        const age = q - f.delay;
        if (age < 0) continue;
        const pts = f.pts.map(([dx, dy]) => [x + dx * (1 + age * 2), y + dy * (1 + age * 2)]);
        p.polyline(pts, age < 0.055 ? WHITE : C[5], 1 - age / 0.25);
      }
    }
    const e = ellipse(x, y, 3 + q * 33, 4 + q * 42, 0.08);
    ribbon(p, e, -1.45, 1.42, 2.2 * k + 0.3, q < 0.07 ? WHITE : C[5], 1 - q / 0.48);
    ribbon(p, e, 1.75, 4.2, 1.2 * k + 0.2, C[4], 0.7 * (1 - q / 0.48));
  }

  return {
    update(dt) {
      t += dt;
      if (!swept && t >= 0.07) {
        swept = true;
        const [x, y] = onEllipse(ring, 0.6);
        lights.add(x, y, 24, C[3], 0.38, 0.18);
        for (let i = 0; i < Math.round(12 * density); i++) {
          const a = R.range(0, TAU), [sx, sy] = onEllipse(ring, a), sp = R.range(30, 100);
          ps.spawn(P.MOTE, sx, Math.min(-2, sy), Math.cos(a) * sp, -Math.abs(Math.sin(a)) * sp * 0.35 - 8, R.range(0.2, 0.52), R.pick([C[2], C[3], C[5]]), 0.55, 0, Math.sin(a) < 0 ? PF.BACK : 0);
        }
      }
      if (t > 0.18 && t < 0.63 && R.chance(0.32 * density)) {
        const a = R.range(-Math.PI, Math.PI), [x, y] = onEllipse(ring, a);
        ps.spawn(P.EMBER, x, y, R.range(-12, 12), R.range(-20, -5), R.range(0.45, 0.85), C[3], 0.6, 0, Math.sin(a) < 0 ? PF.BACK : 0);
      }
      if (t > 0.43 && t < CHARGE && R.chance(0.78 * density)) {
        const [hx, hy] = chargeHand(Math.min(CHARGE, t + 0.14));
        const a = R.range(0, TAU), d = R.range(9, 30), life = R.range(0.1, 0.18);
        ps.spawn(P.STREAK, hx + Math.cos(a) * d, hy + Math.sin(a) * d, -Math.cos(a) * d / life, -Math.sin(a) * d / life, life, R.chance(0.3) ? WHITE : C[5]);
      }
      if (!charged && t >= CHARGE) {
        charged = true;
        const [x, y] = chargeHand(CHARGE);
        lights.add(x, y, 36, C[5], 0.75, 0.28);
        lights.add(x, y, 15, WHITE, 0.65, 0.07);
        for (let i = 0; i < Math.round(9 * density); i++) {
          const a = R.range(0, TAU), sp = R.range(25, 90);
          ps.spawn(P.MOTE, x, y, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.18, 0.36), C[6], 0.5);
        }
      }
      if (!released && t >= RELEASE) {
        released = true;
        lights.add(ROOT_X, AXIS_Y, 32, C[5], 0.65, 0.2);
        for (let i = 0; i < Math.round(14 * density); i++) {
          const x = R.range(ROOT_X + 6, ROOT_X + reach * 0.85), y = axisY(x) + R.sign() * R.range(5, 13);
          ps.spawn(P.MOTE, x, y, R.range(35, 95), R.range(-18, 18), R.range(0.2, 0.46), R.pick([C[4], C[5], C[6]]), 0.5);
        }
      }
      if (t > RELEASE && t < IMPACT + 0.1 && R.chance(0.6 * density)) {
        const x = ROOT_X + reach * ease.outExpo(clamp((t - RELEASE) / 0.14));
        ps.spawn(P.MOTE, x, axisY(x), R.range(-80, -25), R.range(-25, 25), R.range(0.18, 0.35), C[5], 0.55);
      }
      if (!impacted && t >= IMPACT) {
        impacted = true;
        const x = ROOT_X + reach * 0.73, y = axisY(x);
        lights.add(x, y, 45, C[4], 0.7, 0.42);
        lights.add(x, y, 18, WHITE, 0.65, 0.08);
        for (let i = 0; i < Math.round(28 * density); i++) {
          const a = R.range(-Math.PI, Math.PI), sp = R.range(55, 200);
          ps.spawn(P.SPARK, x, y, Math.cos(a) * sp, Math.sin(a) * sp - 22, R.range(0.16, 0.48));
        }
        for (let i = 0; i < Math.round(15 * density); i++) {
          const a = R.range(-Math.PI, Math.PI), sp = R.range(30, 120);
          bits.add({ kind: B.SHARD, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 25, g: 0.35, drag: 1.6, bounce: 0.15, life: R.range(0.35, 0.78), a: R.range(0, TAU), va: R.range(-14, 14), s: R.range(0.8, 2.2), c: R.pick([C[1], C[3], C[5], C[6]]) });
        }
        for (let i = 0; i < Math.round(7 * density); i++) ps.spawn(P.STAR, x + R.range(-10, 12), y + R.range(-10, 10), R.range(-5, 5), R.range(-10, -2), R.range(0.3, 0.62), R.chance(0.4) ? WHITE : C[6], R.range(0.7, 1.5), R.range(0, 0.08));
        for (let i = 0; i < Math.round(5 * density); i++) ps.spawn(P.VAPOUR, x + R.range(-6, 6), y + R.range(-4, 4), R.range(-12, 20), R.range(-14, -3), R.range(0.4, 0.72), C[3], R.range(2.5, 4.5));
      }
      ps.update(dt);
      bits.update(dt);
      lights.update(dt);
    },
    drawBack(p) {
      if (t >= meta.duration) return;
      drawRing(p, -1);
      drawLance(p, -1);
      ps.draw(p, "back");
    },
    draw(p) {
      if (t >= meta.duration) return;
      drawRing(p, 1);
      drawLance(p, 1);
      drawCharge(p);
      drawImpact(p);
      bits.draw(p);
      ps.draw(p, "front");
      lights.draw(p);
      if (t < 0.08) p.glow(-2, -15, 26, C[2], 0.16 * (1 - t / 0.08));
    },
  };
}

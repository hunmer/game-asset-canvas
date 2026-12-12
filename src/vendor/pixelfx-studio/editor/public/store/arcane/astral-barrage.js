import { Particles, Lights, P, Rng, fit, clamp, lerp, seg, smooth, ease, sparkle, TAU, WHITE, READY } from "pixelfx";

const FIRST = 1.34, GAP = 0.14, FLIGHT = 0.66, END = 4.25;
const HX = 15, HY = -26, CX = 21, CY = -28;

export const meta = {
  name: "星轨奥术连射",
  desc: "施法者凝聚紫白星核，展开旋转的椭圆符文法阵，接连射出沿波浪轨迹飞行的奥术飞弹；扭转光带洒落星屑，命中目标后绽放放射星芒，余辉缓缓消散。",
  tags: ["store", "arcane", "missile", "barrage", "magic", "stars", "projectile", "one-shot"],
  size: [384, 184],
  origin: [54, 128],
  duration: END,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#100b2c", "#24145c", "#4024a0", "#6339e0", "#9062ff", "#ba96ff", "#e3d4ff", "#ffffff"],
    missiles: 5,
    distance: 246,
    wave: 10,
    mass: 1,
    sparkles: 1,
    seed: 17,
  },
  schema: {
    missiles: { label: "飞弹数量", group: "形态", min: 1, max: 8, step: 1 },
    distance: { label: "目标距离", group: "形态", min: 160, max: 258, step: 2, unit: "px" },
    wave: { label: "轨迹摆幅", group: "运动", min: 0, max: 17, step: 1, unit: "px" },
    mass: { label: "能量弹体积", group: "形态", min: 0.7, max: 1.5, step: 0.05, unit: "×" },
    sparkles: { label: "星屑密度", group: "粒子", min: 0, max: 2, step: 0.1, unit: "×" },
  },
};

const GATHER = { ...READY, x: -3, crouch: 4, lean: -2, fx: 14, fy: -27, bx: 6, by: -23, ffx: 9, fbx: -7, turn: 0.5 };
const CAST = { ...GATHER, crouch: 3, lean: 4, fx: 18, fy: -26, bx: -3, by: -21, ffx: 11, fbx: -9 };
const RECOIL = { ...CAST, lean: 1, fx: 14, fy: -28 };
const SHOTS = Array.from({ length: 5 }, (_, i) => FIRST + i * GAP);

export const act = {
  target: { x: 246 },
  poses: [
    [-0.5, { ...READY, x: -3 }],
    [0.05, GATHER],
    [0.68, CAST],
    ...SHOTS.flatMap((t) => [[t - 0.06, GATHER], [t, CAST, "snap"], [t + 0.055, RECOIL, "snap"]]),
    [SHOTS[4] + 0.28, CAST],
    [3.05, GATHER],
    [END, { ...READY, x: -3 }],
  ],
  hits: [
    ...SHOTS.map((t, i) => ({ t: t + FLIGHT, stop: i === 4 ? 0.07 : 0.025, shake: i === 4 ? 0.16 : 0.06, amp: 1, push: i === 4 ? 1.8 : 0.7, straw: i === 4 ? 12 : 4, y: -24, flash: 0.04, skin: "shock" })),
    { t: 4, push: 0, straw: 0, flash: 0, skin: null },
  ],
};

export function create(o) {
  const C = fit(o.palette, 8), R = new Rng(o.seed ?? 17);
  const N = Math.max(1, Math.round(o.missiles ?? 5)), DIST = Math.min(258, o.distance ?? 246);
  const WAVE = o.wave ?? 10, MASS = o.mass ?? 1, DENSITY = o.sparkles ?? 1;
  const ps = new Particles({ rng: R, ground: () => 0, sparks: [WHITE, C[6], C[5], C[3]] });
  const lights = new Lights();
  const XMAX = 326, YMIN = -124, YMAX = 52;
  let t = 0;

  const missiles = Array.from({ length: N }, (_, i) => {
    const start = FIRST + i * GAP, rays = [];
    for (let j = 0; j < 11; j++) {
      rays.push({ a: (j / 11) * TAU + R.range(-0.16, 0.16), len: R.range(14, 39), wide: R.range(0.8, 2.2), delay: R.range(0, 0.045) });
    }
    return {
      start, impact: start + FLIGHT, tx: DIST + R.range(-2, 2), ty: -26 + R.range(-5, 5),
      phase: (i % 2) * Math.PI + R.range(-0.2, 0.2), arc: WAVE * R.range(0.72, 1.12),
      size: MASS * R.range(0.88, 1.12), spin: R.range(0, TAU), acc: 0, fired: false, hit: false, rays,
    };
  });
  const lastLaunch = missiles[N - 1].start;

  function path(m, tt) {
    const k = clamp((tt - m.start) / FLIGHT), u = 0.76 * k + 0.24 * k * k, env = Math.sin(Math.PI * u);
    const swing = Math.sin(u * TAU * 1.25 + m.phase) * env;
    return [lerp(HX, m.tx, u) + swing * 1.8, lerp(HY, m.ty, u) + swing * m.arc - env * 6];
  }

  function ringPoint(a, r, rot = 0, squash = 0.46) {
    const x = Math.cos(a) * r * squash, y = Math.sin(a) * r;
    return [CX + x * Math.cos(rot) - y * Math.sin(rot), CY + x * Math.sin(rot) + y * Math.cos(rot)];
  }

  function drawSigil(p, front) {
    const alpha = smooth(0.48, 0.83, t) * (1 - smooth(lastLaunch + 0.4, lastLaunch + 0.98, t));
    if (alpha <= 0.01) return;
    const r = 22 * ease.outBack(smooth(0.5, 0.84, t)), rot = -0.18 + Math.sin(t * 1.4) * 0.055;
    for (let layer = 0; layer < 2; layer++) {
      const rr = r * (layer ? 0.82 : 1), spin = t * (layer ? -0.32 : 0.52), n = 100;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + spin;
        if ((Math.sin(a + rot) > 0) !== front) continue;
        const [x, y] = ringPoint(a, rr, rot, layer ? 0.48 : 0.44 + Math.sin(t * 2) * 0.025);
        p.dot(x, y, i % 9 ? C[5] : C[6], alpha * (layer ? 0.65 : 1));
        if (i % 10 === 0) p.glow(x, y, 6, C[4], 0.14 * alpha);
      }
    }
    if (!front) return;
    const spin = t * 0.28;
    for (const offset of [0, Math.PI]) {
      const pts = [];
      for (let j = 0; j <= 3; j++) pts.push(ringPoint(offset + spin + (j % 3) * TAU / 3, r * 0.76, rot));
      p.polyline(pts, C[4], alpha * 0.5);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU - t * 0.46, [x, y] = ringPoint(a, r * 1.06, rot);
      const s = i % 2 ? 1.25 : 1.8;
      p.polyline([[x, y - s], [x + s * 0.65, y], [x, y + s], [x - s * 0.65, y], [x, y - s]], i % 2 ? C[5] : C[6], alpha);
      if (i % 2 === 0) p.glow(x, y, 5, C[5], 0.22 * alpha);
    }
    p.glow(CX, CY, 36, C[3], 0.2 * alpha);
  }

  function drawCharge(p) {
    const alpha = smooth(0.06, 0.4, t) * (1 - smooth(lastLaunch + 0.16, lastLaunch + 0.55, t));
    if (alpha <= 0) return;
    let pulse = 0;
    for (const m of missiles) pulse = Math.max(pulse, Math.exp(-(((t - m.start) / 0.1) ** 2)));
    const charge = smooth(0.1, 0.85, t), r = (2.2 + charge * 3.6 + pulse * 2.4) * MASS;
    for (let i = 0; i < 18; i++) {
      const q = (t * 0.72 + i / 18) % 1, a = i * 2.4 + q * 4.5, d = 7 + (1 - q) * 22;
      const x = HX + Math.cos(a) * d, y = HY + Math.sin(a) * d * 0.72;
      p.line(x, y, x - Math.cos(a + 0.5) * 2.5, y - Math.sin(a + 0.5) * 2, q > 0.6 ? C[6] : C[4], alpha * Math.sin(q * Math.PI));
    }
    p.circle(HX, HY, r + 1.4, C[3], alpha);
    p.circle(HX, HY, r, (d) => d < 0.28 ? WHITE : d < 0.56 ? C[6] : C[5], alpha);
    sparkle(p, HX, HY, 4 + pulse * 6 + charge * 2, C[6], C[4], 0.65 * alpha);
    p.glow(HX, HY, 28 + pulse * 12, C[4], 0.55 * alpha);
    p.glow(HX, HY, 9 + pulse * 4, WHITE, 0.35 * alpha);
  }

  function drawTrail(p, m) {
    if (t < m.start || t > m.impact + 0.24) return;
    const fade = 1 - seg(t, m.impact, m.impact + 0.24), headT = Math.min(t, m.impact);
    const tailT = Math.max(m.start, headT - 0.19 - MASS * 0.025);
    if (headT - tailT < 0.008) return;
    const steps = Math.max(30, Math.ceil((headT - tailT) * 360));
    const puffStep = Math.max(1, Math.floor(steps / 6));
    for (let i = 0; i <= steps; i++) {
      const k = i / steps, tt = lerp(tailT, headT, k), [x, y] = path(m, tt);
      const [bx, by] = path(m, Math.max(m.start, tt - 0.008));
      const dx = x - bx, dy = y - by, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
      const twist = tt * 30 + m.spin, face = Math.cos(twist);
      const w = (0.2 + Math.pow(k, 1.25) * 3.1 * m.size) * (0.7 + 0.3 * Math.abs(face));
      if (i % puffStep === 0 && k > 0.15) p.disc(x, y, (1.2 + k * 3.5) * m.size, C[4], 0.16 * k * fade);
      for (let q = -w; q <= w; q += 0.65) {
        const edge = Math.abs(q) / w, off = q + Math.sin(twist) * k * 1.3;
        let col = edge > 0.76 ? C[3] : face > 0 ? (edge < 0.3 && k > 0.68 ? C[6] : C[5]) : C[4];
        if (k > 0.94 && edge < 0.5) col = C[6];
        const a = fade * (0.35 + k * 0.65);
        if (edge < 0.76) p.dot(x + nx * off, y + ny * off, col, a);
        else p.blend(x + nx * off, y + ny * off, col, a * 0.7);
      }
      if (i % 5 === 0) p.glow(x, y, 5 + k * 8 * m.size, C[4], 0.13 * k * fade);
      if (face > 0.88 && k > 0.15) p.dot(x + nx * (w + 1), y + ny * (w + 1), C[6], fade * 0.8);
    }
  }

  function drawHead(p, m) {
    if (t < m.start || t >= m.impact) return;
    const [x, y] = path(m, t), [bx, by] = path(m, t - 0.015);
    const dx = x - bx, dy = y - by, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    const r = (4.3 + Math.sin(t * 43 + m.spin) * 0.65) * m.size;
    p.beam(x - ux * r * 1.7, y - uy * r * 1.7, x + ux * r * 0.4, y + uy * r * 0.4, r * 1.65, (u, v) => v < 0.32 ? C[6] : v < 0.72 ? C[5] : C[3]);
    p.circle(x, y, r * 0.83, C[5]);
    p.circle(x + ux, y + uy, r * 0.52, WHITE);
    for (let j = 0; j < 4; j++) {
      const a = m.spin + t * 17 + j * Math.PI / 2, len = r * (j % 2 ? 1.25 : 1.9);
      p.line(x + Math.cos(a) * r * 0.65, y + Math.sin(a) * r * 0.65, x + Math.cos(a) * len, y + Math.sin(a) * len, j % 2 ? C[5] : C[6]);
    }
    p.px(x + nx * r * 0.9, y + ny * r * 0.9, C[6]);
    p.glow(x, y, 24 * m.size, C[4], 0.58);
    p.glow(x, y, 8 * m.size, C[6], 0.42);
  }

  function drawImpact(p, m) {
    const e = t - m.impact;
    if (e < 0 || e > 0.78) return;
    const fade = 1 - smooth(0.25, 0.78, e), grow = ease.outExpo(seg(e, 0, 0.18));
    if (e < 0.065) {
      const r = (6.5 - e * 48) * m.size;
      p.circle(m.tx, m.ty, r + 1.4, C[5]);
      p.circle(m.tx, m.ty, r, WHITE);
    }
    for (const ray of m.rays) {
      const q = e - ray.delay;
      if (q < 0 || q > 0.43) continue;
      const a = 1 - smooth(0.13, 0.43, q), ca = Math.cos(ray.a), sa = Math.sin(ray.a), nx = -sa, ny = ca;
      const inner = 2 + grow * 5, len = ray.len * grow * m.size;
      const x0 = clamp(m.tx + ca * inner, -50, XMAX), y0 = clamp(m.ty + sa * inner, YMIN, YMAX);
      const x1 = clamp(m.tx + ca * len, -50, XMAX), y1 = clamp(m.ty + sa * len, YMIN, YMAX);
      const w = ray.wide * a;
      p.tri(x0 + nx * w, y0 + ny * w, x0 - nx * w, y0 - ny * w, x1, y1, q < 0.065 ? C[6] : C[5], a);
      p.line(x0, y0, lerp(x0, x1, 0.72), lerp(y0, y1, 0.72), q < 0.045 ? WHITE : C[6], a);
    }
    if (e > 0.055) {
      const r = 4 + 25 * ease.outCubic(seg(e, 0.055, 0.5));
      p.ring(m.tx, m.ty, r, Math.max(0.7, 1.4 * fade), e < 0.16 ? C[6] : C[5], fade * 0.45);
    }
    if (e < 0.3) sparkle(p, m.tx, m.ty, 15 * (1 - e / 0.3) * m.size, C[6], C[4], 0.75 * (1 - e / 0.3));
    p.glow(m.tx, m.ty, 40 * fade * m.size, C[4], 0.32 * fade);
  }

  function burst(m) {
    lights.add(m.tx, m.ty, 40, C[4], 0.55, 0.3);
    lights.add(m.tx, m.ty, 12, WHITE, 0.45, 0.06);
    for (let j = 0; j < Math.round(17 * DENSITY); j++) {
      const a = R.range(0, TAU), v = R.range(75, 190);
      ps.spawn(P.SPARK, m.tx, m.ty, Math.cos(a) * v, Math.sin(a) * v - 28, R.range(0.2, 0.48));
    }
    for (let j = 0; j < Math.round(16 * DENSITY); j++) {
      const a = R.range(0, TAU), v = R.range(22, 105);
      ps.spawn(j % 3 ? P.STAR : P.MOTE, m.tx, m.ty, Math.cos(a) * v, Math.sin(a) * v - 10, R.range(0.48, 1.15), R.pick([C[5], C[6], WHITE]), R.range(0.8, 2.1));
    }
  }

  return {
    update(dt) {
      t += dt;
      for (const m of missiles) {
        if (!m.fired && t >= m.start) {
          m.fired = true;
          lights.add(HX, HY, 25, C[5], 0.5, 0.12);
          for (let j = 0; j < Math.round(5 * DENSITY); j++) {
            const a = R.range(0, TAU), v = R.range(25, 85);
            ps.spawn(P.MOTE, HX, HY, Math.cos(a) * v, Math.sin(a) * v, R.range(0.18, 0.38), C[6], 0.7);
          }
        }
        if (t >= m.start && t < m.impact) {
          const [x, y] = path(m, t);
          m.acc += dt * 21 * DENSITY;
          while (m.acc >= 1) {
            m.acc--;
            const a = R.range(0, TAU), v = R.range(8, 38), star = R.chance(0.58);
            ps.spawn(star ? P.STAR : P.MOTE, x + R.range(-2, 2), y + R.range(-2, 2), Math.cos(a) * v - 16, Math.sin(a) * v, R.range(0.35, 0.95), R.pick([C[4], C[5], C[6]]), R.range(1, 2.1));
          }
        }
        if (!m.hit && t >= m.impact) {
          m.hit = true;
          burst(m);
        }
      }
      ps.update(dt);
      lights.update(dt);
    },
    drawBack(p) {
      if (t >= END - 1e-6) return;
      drawSigil(p, false);
      ps.draw(p, "back");
      for (const m of missiles) {
        const a = 1 - seg(t, m.impact, m.impact + 0.55);
        if (t >= m.impact && a > 0) p.glow(m.tx, -1, 26 * m.size, C[4], 0.3 * a * a);
      }
    },
    draw(p) {
      if (t >= END - 1e-6) return;
      drawSigil(p, true);
      for (const m of missiles) drawTrail(p, m);
      for (const m of missiles) drawHead(p, m);
      for (const m of missiles) drawImpact(p, m);
      ps.draw(p, "front");
      lights.draw(p);
      drawCharge(p);
    },
  };
}

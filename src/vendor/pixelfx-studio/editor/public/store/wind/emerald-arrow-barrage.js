import {
  Particles,
  Lights,
  P,
  Rng,
  fit,
  clamp,
  lerp,
  seg,
  smooth,
  ease,
  sparkle,
  TAU,
  WHITE,
  READY,
} from "pixelfx";

const RELEASES = [0.3, 0.867, 1.267, 2.0, 2.233];
const FLIGHTS = [0.3, 0.3, 0.3, 0.433, 0.3];
const HITS = RELEASES.map((t, i) => t + FLIGHTS[i]);
const CHARGED = 3;
const CHARGE_START = 1.567;
const END = 4.1;
const HX = 20, HY = -28, TX = 260;

export const meta = {
  name: "翠风灵羽连射",
  desc: "弓手连续射出五支翠绿风灵箭，弓前绽开竖立旋风环，白绿箭头拖出细碎星尘；第四发先汇聚大型螺旋风涡，随后以更强的星芒、风环与叶片光屑命中目标。",
  tags: ["store", "wind", "arrow", "bow", "barrage", "projectile", "emerald", "one-shot"],
  size: [400, 180],
  origin: [64, 140],
  duration: END,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#101d12", "#1c3b1c", "#356321", "#5b9d2c", "#91d844", "#c5f875", "#ecffb5", "#ffffff"],
    arrowSize: 1,
    trail: 1,
    sparkles: 1,
    seed: 29,
  },
  schema: {
    arrowSize: { label: "箭矢体积", group: "形态", min: 0.75, max: 1.4, step: 0.05, unit: "×" },
    trail: { label: "光尾长度", group: "运动", min: 0.4, max: 1.8, step: 0.1, unit: "×" },
    sparkles: { label: "风屑密度", group: "粒子", min: 0, max: 2, step: 0.1, unit: "×" },
  },
};

const REST = { ...READY, weapon: "bow", sa: -0.4, fx: 12, fy: -20, bx: 6, by: -17 };
const AIM = { ...REST, crouch: 3, lean: 1, fx: HX - 3, fy: HY, sa: 0, bx: 10, by: -27, nocked: true, ffx: 11, fbx: -9 };
const DRAWN = { ...AIM, crouch: 4, lean: 0, fx: HX - 3, bx: -1, by: -28, pull: true };
const LOOSED = { ...AIM, crouch: 3, lean: 2, fx: HX - 1, bx: -9, by: -32, nocked: false, pull: false };

export const act = {
  target: { x: TX },
  poses: [
    [-0.22, REST],
    [0.08, AIM],
    ...RELEASES.flatMap((t) => [[t - 0.1, DRAWN], [t, LOOSED, "snap"]]),
    [2.64, { ...LOOSED, bx: -6, by: -25 }],
    [3.4, REST],
    [END, REST],
  ],
  hits: HITS.map((t, i) => ({
    t,
    stop: i === CHARGED ? 0.09 : i === 4 ? 0.055 : 0.03,
    shake: i === CHARGED ? 0.16 : 0.08,
    amp: i === CHARGED ? 2 : 1,
    push: i === CHARGED ? 2.8 : 1.1,
    straw: i === CHARGED ? 18 : 7,
    flash: 0,
    y: HY,
  })),
};

function ellipseArc(p, cx, cy, rx, ry, a0, a1, color, alpha, width = 1) {
  if (alpha <= 0.01 || rx < 0.5 || ry < 0.5) return;
  const steps = Math.max(8, Math.ceil(Math.abs(a1 - a0) * Math.max(rx, ry) * 0.75));
  let prev = null;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, a = lerp(a0, a1, u);
    const point = [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
    if (prev) {
      p.line(prev[0], prev[1], point[0], point[1], color, alpha);
      if (width > 1.25 && i % 2 === 0) {
        const nx = Math.cos(a), ny = Math.sin(a);
        p.dot(point[0] - nx, point[1] - ny, color, alpha * 0.8);
      }
    }
    prev = point;
  }
}

export function create(o) {
  const C = fit(o.palette, 8), R = new Rng(o.seed ?? 29);
  const SIZE = o.arrowSize ?? 1, TRAIL = o.trail ?? 1, DENSITY = o.sparkles ?? 1;
  const ps = new Particles({ rng: R, ground: () => 0, sparks: [WHITE, C[6], C[5], C[3]], haze: C[4] });
  const lights = new Lights();
  const leaves = [];
  let t = 0;

  const shots = RELEASES.map((start, i) => {
    const rays = [];
    const count = i === CHARGED ? 15 : 11;
    for (let j = 0; j < count; j++) {
      rays.push({
        a: (j / count) * TAU + R.range(-0.14, 0.14),
        len: R.range(9, i === CHARGED ? 27 : 20),
        width: R.range(0.7, 1.8),
        delay: R.range(0, 0.035),
      });
    }
    return {
      i,
      start,
      impact: HITS[i],
      tx: TX + R.range(-1.5, 1.5),
      ty: HY + R.range(-1.5, 1.5),
      scale: SIZE * (i === CHARGED ? 1.55 : R.range(0.9, 1.08)),
      phase: R.range(0, TAU),
      acc: 0,
      fired: false,
      hit: false,
      rays,
    };
  });

  function path(s, tt) {
    const u = clamp((tt - s.start) / (s.impact - s.start));
    const env = Math.sin(u * Math.PI);
    return [
      lerp(HX + 3, s.tx, u),
      lerp(HY, s.ty, u) - env * (s.i === CHARGED ? 5 : 2.2) + Math.sin(u * TAU * 1.5 + s.phase) * env * 0.65,
    ];
  }

  function drawMuzzle(p, s) {
    const q = t - s.start;
    if (q < 0 || q > (s.i === CHARGED ? 0.38 : 0.25)) return;
    const life = s.i === CHARGED ? 0.38 : 0.25;
    const u = q / life, fade = 1 - smooth(0.34, 1, u);
    const grow = ease.outQuart(seg(q, 0, 0.065));
    const rx = lerp(2.5, s.i === CHARGED ? 12 : 8.5, grow) * (1 + u * 0.25);
    const ry = lerp(7, s.i === CHARGED ? 30 : 22, grow) * (1 + u * 0.18);
    const cx = HX + 1 + u * 3;
    ellipseArc(p, cx, HY, rx, ry, -2.7, 2.7, C[4], fade * 0.8, 1.4);
    ellipseArc(p, cx, HY, rx, ry, -1.12, 1.12, q < 0.08 ? C[6] : C[5], fade, 1.8);
    ellipseArc(p, cx - 1, HY, rx * 0.78, ry * 0.92, 1.85, 4.42, C[5], fade * 0.65);
    if (q < 0.075) {
      const k = 1 - q / 0.075;
      sparkle(p, HX + 2, HY, (7 + 8 * k) * s.scale, C[6], C[4], 0.65 * k);
      p.circle(HX + 2, HY, 1 + 2.4 * k * s.scale, WHITE, k);
    }
    p.glow(cx, HY, ry * 1.2, C[4], 0.3 * fade);
  }

  function drawCharge(p) {
    if (t < CHARGE_START || t > RELEASES[CHARGED] + 0.2) return;
    const q = seg(t, CHARGE_START, RELEASES[CHARGED]);
    const after = seg(t, RELEASES[CHARGED], RELEASES[CHARGED] + 0.2);
    const fade = 1 - after;
    const grow = ease.outCubic(q), radius = (9 + 36 * grow) * (1 - after * 0.25);
    for (let arm = 0; arm < 3; arm++) {
      const spin = -q * 8.5 + arm * TAU / 3;
      let prev = null;
      for (let j = 0; j <= 58; j++) {
        const v = j / 58, a = spin + v * (4.7 + q * 1.25);
        const wobble = 1 + Math.sin(a * 3 + arm * 1.7) * 0.09 + Math.sin(a * 7 - q * 3) * 0.045;
        const r = radius * (1 - v * 0.73) * wobble + 1.5;
        const x = HX + Math.cos(a) * r * 0.86 - v * 8 * grow;
        const y = HY + Math.sin(a) * r;
        if (prev) {
          const col = v < 0.1 ? C[6] : v < 0.34 ? C[5] : v < 0.72 ? C[4] : C[2];
          const w = Math.max(0.55, (1 - v) * (3.5 + Math.sin(a * 4 + arm) * 1.1) * grow) * fade;
          p.beam(prev[0], prev[1], x, y, w, col, fade * (0.45 + (1 - v) * 0.55));
          if (v < 0.32) p.line(prev[0], prev[1] - 0.6, x, y - 0.6, v < 0.1 ? WHITE : C[6], fade * 0.65);
          if (v < 0.18 && j % 4 === 0) p.glow(x, y, 7, C[4], 0.16 * fade);
        }
        prev = [x, y];
      }
    }
    if (q > 0.32) {
      const outer = (q - 0.32) / 0.68;
      ellipseArc(p, HX - 4, HY, radius * 1.34, radius * 1.06, 0.35 + q * 2, 2.1 + q * 2, C[5], outer * fade * 0.7, 1.5);
      ellipseArc(p, HX - 4, HY, radius * 1.18, radius * 0.94, 3.4 - q, 4.8 - q, C[3], outer * fade * 0.55);
    }
    const core = 2 + grow * 3.5 + Math.sin(t * 35) * 0.6;
    p.circle(HX, HY, core + 1, C[4], fade);
    p.circle(HX, HY, core * 0.65, C[6], fade);
    p.circle(HX, HY, Math.max(1, core * 0.3), WHITE, fade);
    sparkle(p, HX, HY, 5 + grow * 8, C[6], C[4], 0.5 * fade);
    p.glow(HX, HY, 28 + grow * 18, C[4], 0.42 * fade);
  }

  function drawReleaseWake(p) {
    const q = t - RELEASES[CHARGED];
    if (q < 0.1 || q > 0.95) return;
    const u = seg(q, 0.1, 0.95), alpha = (1 - u) * 0.42;
    const cx = HX - 7 - u * 24, rx = 12 + u * 30, ry = 25 + u * 19;
    ellipseArc(p, cx, HY, rx, ry, 1.65 + u * 0.5, 4.75 + u * 0.5, C[2], alpha, 1.4);
    ellipseArc(p, cx + 7, HY + 2, rx * 0.78, ry * 0.86, 1.9 - u * 0.3, 4.15 - u * 0.3, C[3], alpha * 0.55);
    ellipseArc(p, cx - 5, HY - 3, rx * 1.16, ry * 1.08, 2.4, 3.65, C[1], alpha * 0.65);
  }

  function drawTrail(p, s) {
    if (t < s.start || t > s.impact + 0.2) return;
    const headT = Math.min(t, s.impact);
    const tailT = Math.max(s.start, headT - (s.i === CHARGED ? 0.2 : 0.125) * TRAIL);
    const fade = 1 - seg(t, s.impact, s.impact + 0.2);
    if (headT - tailT < 0.008 || fade <= 0) return;
    const steps = Math.max(18, Math.ceil((headT - tailT) * 270));
    let prev = null, prev2 = null;
    for (let j = 0; j <= steps; j++) {
      const k = j / steps, tt = lerp(tailT, headT, k), [x, y] = path(s, tt);
      const off = Math.sin(tt * 52 + s.phase) * (1 - k) * 1.5;
      const point = [x, y + off], second = [x - 1.5, y - off * 0.65 + 1.2];
      if (prev) {
        const col = k > 0.83 ? C[6] : k > 0.42 ? C[5] : C[3];
        p.line(prev[0], prev[1], point[0], point[1], col, fade * (0.22 + k * 0.7));
        if (j % 2 === 0) p.line(prev2[0], prev2[1], second[0], second[1], C[4], fade * k * 0.35);
      }
      if (j % 6 === 0) p.glow(x, y, 4 + k * 5 * s.scale, C[4], 0.12 * k * fade);
      prev = point;
      prev2 = second;
    }
  }

  function drawHead(p, s) {
    if (t < s.start || t >= s.impact) return;
    const [x, y] = path(s, t), [bx, by] = path(s, t - 0.012);
    const dx = x - bx, dy = y - by, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len, nx = -uy, ny = ux, z = s.scale;
    p.beam(x - ux * 7 * z, y - uy * 7 * z, x, y, 1.8 * z, C[4], 0.9);
    p.line(x - ux * 8 * z, y - uy * 8 * z, x + ux * z, y + uy * z, C[6]);
    p.tri(x + ux * 4.2 * z, y + uy * 4.2 * z, x - ux * 1.5 * z + nx * 2.2 * z, y - uy * 1.5 * z + ny * 2.2 * z, x - ux * 1.5 * z - nx * 2.2 * z, y - uy * 1.5 * z - ny * 2.2 * z, C[6]);
    p.px(x + ux * 3.4 * z, y + uy * 3.4 * z, WHITE);
    p.line(x - ux * 6 * z, y - uy * 6 * z, x - ux * 8 * z + nx * 2 * z, y - uy * 8 * z + ny * 2 * z, C[5]);
    p.line(x - ux * 6 * z, y - uy * 6 * z, x - ux * 8 * z - nx * 2 * z, y - uy * 8 * z - ny * 2 * z, C[5]);
    p.glow(x, y, 14 * z, C[4], 0.5);
    p.glow(x + ux * 2, y + uy * 2, 5 * z, C[6], 0.32);
  }

  function drawImpact(p, s) {
    const q = t - s.impact;
    if (q < 0 || q > (s.i === CHARGED ? 0.9 : 0.58)) return;
    const z = s.scale, grow = ease.outExpo(seg(q, 0, 0.12));
    const fade = 1 - smooth(0.16, s.i === CHARGED ? 0.82 : 0.5, q);
    if (q < 0.06) {
      const k = 1 - q / 0.06;
      p.circle(s.tx, s.ty, 1.5 + 4 * k * z, C[5], k);
      p.circle(s.tx, s.ty, 1 + 2.4 * k * z, WHITE, k);
    }
    for (const ray of s.rays) {
      const e = q - ray.delay;
      if (e < 0 || e > 0.38) continue;
      const a = 1 - smooth(0.1, 0.38, e), ca = Math.cos(ray.a), sa = Math.sin(ray.a);
      const inner = 1.5 + grow * 3, length = ray.len * grow * z;
      const x0 = s.tx + ca * inner, y0 = s.ty + sa * inner;
      const x1 = s.tx + ca * length, y1 = s.ty + sa * length;
      const w = ray.width * a * z;
      p.tri(x0 - sa * w, y0 + ca * w, x0 + sa * w, y0 - ca * w, x1, y1, e < 0.055 ? C[6] : C[5], a);
      if (e < 0.12) p.line(x0, y0, lerp(x0, x1, 0.7), lerp(y0, y1, 0.7), WHITE, a * 0.8);
    }
    if (q > 0.045) {
      const r = 3 + 17 * ease.outCubic(seg(q, 0.045, 0.42)) * z;
      ellipseArc(p, s.tx, s.ty, r, r * 0.82, 0, TAU, q < 0.15 ? C[6] : C[4], fade * 0.5);
    }
    if (s.i === CHARGED && q > 0.12) {
      const u = seg(q, 0.12, 0.85), r = 9 + u * 22;
      ellipseArc(p, s.tx, s.ty, r, r * 0.8, q * 8, q * 8 + 3.8, C[5], (1 - u) * 0.75, 1.5);
      ellipseArc(p, s.tx, s.ty, r * 0.72, r * 0.6, -q * 7 + 2, -q * 7 + 5.3, C[6], (1 - u) * 0.55);
    }
    if (q < 0.28) sparkle(p, s.tx, s.ty, 13 * (1 - q / 0.28) * z, C[6], C[4], 0.65 * (1 - q / 0.28));
    p.glow(s.tx, s.ty, 31 * z * fade, C[4], 0.35 * fade);
  }

  function burst(s) {
    const heavy = s.i === CHARGED;
    lights.add(s.tx, s.ty, heavy ? 47 : 31, C[4], heavy ? 0.75 : 0.52, heavy ? 0.4 : 0.25);
    lights.add(s.tx, s.ty, heavy ? 16 : 11, WHITE, 0.5, 0.07);
    for (let j = 0; j < Math.round((heavy ? 24 : 14) * DENSITY); j++) {
      const a = R.range(0, TAU), speed = R.range(65, heavy ? 210 : 165);
      ps.spawn(P.SPARK, s.tx, s.ty, Math.cos(a) * speed, Math.sin(a) * speed - 22, R.range(0.18, 0.46));
    }
    for (let j = 0; j < Math.round((heavy ? 20 : 10) * DENSITY); j++) {
      const a = R.range(0, TAU), speed = R.range(18, heavy ? 100 : 72);
      ps.spawn(j % 3 ? P.STAR : P.MOTE, s.tx, s.ty, Math.cos(a) * speed, Math.sin(a) * speed - 8, R.range(0.42, 1.05), R.pick([C[5], C[6], WHITE]), R.range(0.7, 1.7));
    }
    for (let j = 0; j < Math.round((heavy ? 18 : 9) * DENSITY); j++) {
      const a = R.range(0, TAU), speed = R.range(35, heavy ? 130 : 95), life = R.range(0.55, 1.15);
      leaves.push({
        x: s.tx, y: s.ty,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 25,
        a: R.range(0, TAU), va: R.range(-12, 12),
        size: R.range(1.2, heavy ? 3.2 : 2.4), life, max: life,
        col: R.pick([C[4], C[5], C[6]]),
      });
    }
  }

  return {
    update(dt) {
      t += dt;
      if (t >= CHARGE_START && t < RELEASES[CHARGED] && R.chance(dt * 34 * DENSITY)) {
        const a = R.range(0, TAU), d = R.range(24, 58), speed = d / R.range(0.12, 0.24);
        ps.spawn(P.STREAK, HX + Math.cos(a) * d, HY + Math.sin(a) * d, -Math.cos(a) * speed, -Math.sin(a) * speed, R.range(0.12, 0.24), R.pick([C[5], C[6]]));
      }
      for (const s of shots) {
        if (!s.fired && t >= s.start) {
          s.fired = true;
          lights.add(HX, HY, s.i === CHARGED ? 38 : 23, C[5], s.i === CHARGED ? 0.7 : 0.42, 0.13);
          for (let j = 0; j < Math.round((s.i === CHARGED ? 12 : 6) * DENSITY); j++) {
            const a = R.range(-1.4, 1.4), speed = R.range(45, s.i === CHARGED ? 170 : 115);
            ps.spawn(P.SPARK, HX + 3, HY, Math.cos(a) * speed, Math.sin(a) * speed, R.range(0.13, 0.32));
          }
        }
        if (t >= s.start && t < s.impact) {
          const [x, y] = path(s, t);
          s.acc += dt * (s.i === CHARGED ? 34 : 22) * DENSITY;
          while (s.acc >= 1) {
            s.acc--;
            const a = R.range(0, TAU), speed = R.range(6, 32);
            ps.spawn(R.chance(0.58) ? P.STAR : P.MOTE, x + R.range(-2, 2), y + R.range(-2, 2), Math.cos(a) * speed - 12, Math.sin(a) * speed, R.range(0.3, 0.85), R.pick([C[4], C[5], C[6]]), R.range(0.55, 1.35));
          }
        }
        if (!s.hit && t >= s.impact) {
          s.hit = true;
          burst(s);
        }
      }
      for (let i = leaves.length - 1; i >= 0; i--) {
        const leaf = leaves[i];
        leaf.life -= dt;
        if (leaf.life <= 0) {
          leaves.splice(i, 1);
          continue;
        }
        leaf.vx *= Math.exp(-1.8 * dt);
        leaf.vy = leaf.vy * Math.exp(-1.5 * dt) + 75 * dt;
        leaf.x += leaf.vx * dt;
        leaf.y += leaf.vy * dt;
        leaf.a += leaf.va * dt;
        if (leaf.x < -60 || leaf.x > 332 || leaf.y < -136 || leaf.y > 36) leaves.splice(i, 1);
      }
      ps.update(dt);
      lights.update(dt);
    },

    drawBack(p) {
      if (t >= END - 1e-6) return;
      ps.draw(p, "back");
      drawReleaseWake(p);
      for (const s of shots) {
        const q = t - s.impact;
        if (q >= 0 && q < 0.65) p.glow(s.tx, -1, 23 * s.scale, C[4], 0.2 * (1 - q / 0.65));
      }
    },

    draw(p) {
      if (t >= END - 1e-6) return;
      drawCharge(p);
      for (const s of shots) drawMuzzle(p, s);
      for (const s of shots) drawTrail(p, s);
      for (const s of shots) drawHead(p, s);
      for (const s of shots) drawImpact(p, s);
      ps.draw(p, "front");
      for (const leaf of leaves) {
        const k = clamp(leaf.life / leaf.max), a = Math.min(1, k * 3);
        const ca = Math.cos(leaf.a), sa = Math.sin(leaf.a), z = leaf.size * (0.6 + k * 0.4);
        p.line(leaf.x - ca * z, leaf.y - sa * z, leaf.x + ca * z, leaf.y + sa * z, leaf.col, a);
        p.px(leaf.x + ca * z, leaf.y + sa * z, k > 0.6 ? C[6] : leaf.col);
      }
      lights.draw(p);
    },
  };
}

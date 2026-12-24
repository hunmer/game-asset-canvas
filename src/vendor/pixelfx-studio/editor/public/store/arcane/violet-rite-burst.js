import { Rng, fit, hex, mix, clamp, lerp, seg, smooth, ease, TAU, noise, sparkle } from "pixelfx";

export const meta = {
  name: "紫曜秘爆",
  desc: "三段式暗紫秘法终极：先坠金辉星痕荡开暖金椭圆光环，继而紫雷裂空劈落；随后地面燃起锯齿秘纹法阵，暗紫丝带盘旋升空并收束成白炽核，轰然炸开紫穹冲击波与白炽星环，喷涌群簇紫焰尖柱，最后只余满地闪烁秘纹余烬渐渐熄灭。",
  tags: ["store", "arcane", "magic", "sigil", "violet", "ultimate", "aoe", "one-shot"],
  size: [288, 216],
  origin: [144, 154],
  duration: 7.9,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#140826", "#2b1054", "#4b1688", "#7024c2", "#9e3cf0", "#cc74ff", "#f0c4ff", "#ffffff"],
    goldPalette: ["#2a1c08", "#6b4814", "#b88a2a", "#e8c15a", "#fff0a8", "#ffffff"],
    radius: 52,
    ribbons: 5,
    spires: 9,
    mist: 1,
    seed: 7,
  },
  schema: {
    goldPalette: { label: "金辉色板", group: "颜色" },
    radius: { label: "法阵半径", group: "形态", min: 42, max: 58, step: 1, unit: "px" },
    ribbons: { label: "丝带数量", group: "粒子", min: 3, max: 7, step: 1 },
    spires: { label: "焰柱数量", group: "粒子", min: 5, max: 13, step: 1 },
    mist: { label: "地面薄雾", group: "形态", min: 0, max: 2, step: 0.1, unit: "×" },
  },
};

const W = 288, H = 216, OX = 144, OY = 154;
const LX0 = -OX + 1, LX1 = W - OX - 2, LY0 = -OY + 1, LY1 = H - OY - 2;
const SY = 0.40;

const T_GOLD = 0.30;
const T_BOLT = 2.02;
const T_SIGIL = 3.95;
const T_RISE = 4.32;
const T_DOME = 6.10;
const T_CLOUD = 6.24;
const T_DISC = 6.30;
const T_ERUPT = 6.48;
const T_FADE = 7.06;
const T_CLEAR = 7.84;

const clampIntX = (x) => (x < LX0 ? LX0 : x > LX1 ? LX1 : x | 0);
const clampIntY = (y) => (y < LY0 ? LY0 : y > LY1 ? LY1 : y | 0);

// Direct pixel write: solid for alpha ~1, true translucency otherwise (never Bayer checkerboard).
function putB(p, x, y, c, a = 1) {
  if (a <= 0.012 || !c) return;
  const ix = x | 0, iy = y | 0;
  if (ix < LX0 || ix > LX1 || iy < LY0 || iy > LY1) return;
  if (a >= 0.985) p.px(ix, iy, c);
  else p.blend(ix, iy, c, a);
}

function forBox(x0, y0, x1, y1, fn) {
  const ax = Math.max(LX0, Math.floor(x0)), bx = Math.min(LX1, Math.ceil(x1));
  const ay = Math.max(LY0, Math.floor(y0)), by = Math.min(LY1, Math.ceil(y1));
  for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) fn(x, y);
}

function lineB(p, x0, y0, x1, y1, c, a = 1) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  const fc = typeof c === "function", fa = typeof a === "function";
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
    putB(p, x, y, fc ? c(u) : c, fa ? a(u) : a);
  }
}

function polyB(p, pts, c, a = 1, u0 = 0, u1 = 1) {
  if (u1 <= u0) return;
  for (let i = 1; i < pts.length; i++) {
    const s0 = (i - 1) / (pts.length - 1), s1 = i / (pts.length - 1);
    if (s1 <= u0 || s0 >= u1) continue;
    const a0 = clamp((u0 - s0) / (s1 - s0), 0, 1), a1 = clamp((u1 - s0) / (s1 - s0), 0, 1);
    lineB(p, lerp(pts[i - 1][0], pts[i][0], a0), lerp(pts[i - 1][1], pts[i][1], a0), lerp(pts[i - 1][0], pts[i][0], a1), lerp(pts[i - 1][1], pts[i][1], a1), c, a);
  }
}

function beamB(p, x0, y0, x1, y1, w, c, a = 1, taper = false) {
  const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-9;
  const rMax = (typeof w === "function" ? Math.max(w(0), w(0.5), w(1)) : w) * 0.5 + 0.6;
  const solid = a >= 0.985;
  forBox(Math.min(x0, x1) - rMax, Math.min(y0, y1) - rMax, Math.max(x0, x1) + rMax, Math.max(y0, y1) + rMax, (x, y) => {
    const u = clamp(((x - x0) * dx + (y - y0) * dy) / L2);
    const ww = (typeof w === "function" ? w(u) : w) * 0.5;
    const px = x0 + dx * u - x, py = y0 + dy * u - y, d2 = px * px + py * py;
    if (d2 > ww * ww) return;
    const col = typeof c === "function" ? c(u, ww > 0 ? Math.sqrt(d2) / ww : 0) : c;
    if (solid) p.px(x, y, col); else p.blend(x, y, col, a);
  });
}

// Fast span fill between two points (major-axis stepping, solid pixels, no per-pixel division).
function spanB(p, x0, y0, x1, y1, c) {
  if (Math.abs(x1 - x0) >= Math.abs(y1 - y0)) {
    const ax = Math.max(LX0, Math.round(Math.min(x0, x1))), bx = Math.min(LX1, Math.round(Math.max(x0, x1)));
    if (bx < ax) return;
    const dir = x1 >= x0 ? 1 : -1, len = (x1 - x0) * dir || 1;
    for (let x = ax; x <= bx; x++) {
      const u = ((x - x0) * dir) / len;
      if (u < -0.05 || u > 1.05) continue;
      const y = Math.round(y0 + (y1 - y0) * u);
      if (y >= LY0 && y <= LY1) p.px(x, y, c);
    }
  } else {
    const ay = Math.max(LY0, Math.round(Math.min(y0, y1))), by = Math.min(LY1, Math.round(Math.max(y0, y1)));
    if (by < ay) return;
    const dir = y1 >= y0 ? 1 : -1, len = (y1 - y0) * dir || 1;
    for (let y = ay; y <= by; y++) {
      const u = ((y - y0) * dir) / len;
      if (u < -0.05 || u > 1.05) continue;
      const x = Math.round(x0 + (x1 - x0) * u);
      if (x >= LX0 && x <= LX1) p.px(x, y, c);
    }
  }
}

// Bilinear sample of a precomputed 64x64 random lattice (value noise in 0..1, no hash calls at draw time).
function sampleTab(tab, x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const x0 = xi & 63, x1 = (xi + 1) & 63, y0 = (yi & 63) << 6, y1 = ((yi + 1) & 63) << 6;
  const a = tab[y0 + x0], b = tab[y0 + x1], c = tab[y1 + x0], d = tab[y1 + x1];
  const top = a + (b - a) * fx;
  return top + ((c + (d - c) * fx) - top) * fy;
}

function glowB(p, x, y, r, c, k) {
  if (r < 1.5 || k <= 0.004) return;
  const r2 = r * r;
  forBox(x - r, y - r, x + r, y + r, (px, py) => {
    const dx = px - x, dy = py - y, d2 = (dx * dx + dy * dy) / r2;
    if (d2 >= 1) return;
    const f = 1 - Math.sqrt(d2);
    p.light(px, py, c, k * f * f);
  });
}

function glowE(p, cx, cy, rx, ry, c, k) {
  if (rx < 1 || ry < 1 || k <= 0.004) return;
  forBox(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => {
    const dx = (x - cx) / rx, dy = (y - cy) / ry, d2 = dx * dx + dy * dy;
    if (d2 >= 1) return;
    p.light(x, y, c, k * (1 - d2) * (1 - d2));
  });
}

// Elliptical band on a tilted plane. c can be (v, ang) => color, a can be (v, ang) => alpha.
function ellRing(p, cx, cy, rx, ry, th, c, a = 1, keep = null, lightOnly = false) {
  if (rx <= 1 || ry <= 1 || th <= 0) return;
  const rInX = Math.max(0.5, rx - th), rInY = Math.max(0.3, ry - th * (ry / rx));
  forBox(cx - rx - 0.5, cy - ry - 0.5, cx + rx + 0.5, cy + ry + 0.5, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const dOut = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
    if (dOut > 1.02) return;
    const dIn = (dx * dx) / (rInX * rInX) + (dy * dy) / (rInY * rInY);
    if (dIn < 1) return;
    const ang = Math.atan2(dy / ry, dx / rx);
    if (keep && !keep(ang, dx, dy)) return;
    const cc = typeof c === "function" ? c(1, ang) : c;
    const aa = typeof a === "function" ? a(1, ang) : a;
    if (lightOnly) { if (aa > 0.004) p.light(x, y, cc, aa); return; }
    putB(p, x, y, cc, aa);
  });
}

function ellDisc(p, cx, cy, rx, ry, fn) {
  if (rx < 0.5 || ry < 0.5) return;
  forBox(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => {
    const dx = (x - cx) / rx, dy = (y - cy) / ry, d2 = dx * dx + dy * dy;
    if (d2 > 1) return;
    fn(x, y, d2);
  });
}

function makePath(x0, y0, vx, vy, g, drag, groundY, life, bounce = 0.42) {
  const dt = 1 / 90, n = Math.ceil(life / dt) + 1, pts = new Float32Array(n * 2);
  let x = x0, y = y0, vxx = vx, vyy = vy;
  for (let i = 0; i < n; i++) {
    pts[i * 2] = x; pts[i * 2 + 1] = y;
    const dr = Math.exp(-drag * dt);
    vxx *= dr; vyy *= dr;
    vyy += g * dt;
    x += vxx * dt; y += vyy * dt;
    if (y > groundY) {
      y = groundY - (y - groundY);
      vyy = -Math.abs(vyy) * bounce;
      vxx *= 0.7;
    }
  }
  return { pts, n, dt, life };
}

function samplePath(P, age) {
  const f = clamp(age / P.dt, 0, P.n - 1.001), i = Math.floor(f), u = f - i;
  return [lerp(P.pts[i * 2], P.pts[i * 2 + 2], u), lerp(P.pts[i * 2 + 1], P.pts[i * 2 + 3], u)];
}

function drawSpark(p, P, age, C, brighten = 0, minAlpha = 0.65) {
  if (age < 0 || age >= P.life) return;
  const u = age / P.life;
  if (u > 0.85) return;
  const [x, y] = samplePath(P, age), [px, py] = samplePath(P, Math.max(0, age - 0.028));
  const idx = u < 0.35 + brighten ? 7 : u < 0.6 ? 6 : 5;
  lineB(p, px, py, x, y, u < 0.22 ? C[7] : C[idx], minAlpha);
  if (u < 0.3 && minAlpha > 0.7) glowB(p, x, y, 3.5, C[5], 0.2 * (1 - u * 3));
}

const cache = new Map();
function getData(o) {
  const S = (o.radius ?? 52) / 52;
  const NR = Math.round(o.ribbons ?? 5), NS = Math.round(o.spires ?? 9);
  const seed = o.seed ?? 7;
  const key = `${seed}|${S.toFixed(3)}|${NR}|${NS}`;
  if (cache.has(key)) return cache.get(key);
  const R = new Rng(seed);

  const goldThread = [];
  for (let i = 0; i < 64; i++) {
    const t0 = R.range(0, 0.31);
    goldThread.push({ t0, x: R.range(-6, 6), y0: R.range(-140, -90), vy: R.range(250, 390), life: R.range(0.3, 0.5), tw: R.range(0, 20) });
  }
  const goldSparks = [];
  for (let i = 0; i < 72; i++) {
    const a = R.range(0, TAU), sp = R.range(55, 180);
    goldSparks.push(makePath(Math.cos(a) * R.range(0, 6), Math.sin(a) * R.range(0, 2), Math.cos(a) * sp, -R.range(50, 205), 480, 0.75, Math.sin(a) * R.range(2, 14) + 3, R.range(0.4, 0.95)));
  }
  const goldSky = [];
  for (let i = 0; i < 26; i++) {
    goldSky.push({ t0: T_GOLD + R.range(0.02, 0.85), x: R.range(-56, 56), y0: R.range(-125, -45), life: R.range(0.45, 0.95), ph: R.range(0, TAU) });
  }

  const boltShapes = [];
  for (let f = 0; f < 8; f++) {
    const main = [], n = 26, xTop = R.range(-9, 9);
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      main.push([lerp(xTop, 0, u) + (i === 0 || i === n ? 0 : R.range(-7.5, 7.5) * (1 - u * 0.55)), lerp(-143, -1, u)]);
    }
    const branches = [];
    for (let b = 0; b < 5; b++) {
      const i0 = R.int(4, 20), start = main[i0], bp = [start.slice()];
      let bx = start[0], by = start[1], dx = R.range(-1.2, 1.2), len = R.int(4, 9);
      for (let k = 0; k < len; k++) {
        bx += dx * R.range(3, 8) + R.range(-4, 4); by += R.range(4, 10);
        bp.push([bx, Math.min(-2, by)]);
      }
      branches.push(bp);
    }
    boltShapes.push({ main, branches });
  }
  const boltSparks = [];
  for (let i = 0; i < 76; i++) {
    const a = R.range(0, TAU), sp = R.range(75, 230);
    boltSparks.push({ t0: T_BOLT + R.range(0, 0.07), P: makePath(R.range(-2, 2), R.range(-5, 0), Math.cos(a) * sp, -R.range(40, 235), 560, 0.8, Math.sin(a) * R.range(2, 12) + 3, R.range(0.32, 0.75)) });
  }
  const boltSkim = [];
  for (let i = 0; i < 34; i++) {
    const side = i % 2 ? 1 : -1;
    boltSkim.push({ side, y: R.range(-14, 14), sp: R.range(180, 380), len: R.range(9, 24), delay: R.range(0, 0.06), life: R.range(0.18, 0.38) });
  }
  const interMotes = [];
  for (let i = 0; i < 16; i++) interMotes.push({ x: R.range(-58, 58), y: R.range(-46, -8), t0: R.range(2.5, 3.7), dur: R.range(0.8, 1.4), ph: R.range(0, TAU) });

  const sigilArms = [];
  const NARM = 12;
  for (let i = 0; i < NARM; i++) {
    const baseA = (i / NARM) * TAU + R.range(-0.15, 0.15);
    const pts = [], m = R.int(7, 9), maxR = R.range(0.66, 0.9);
    for (let j = 0; j <= m; j++) {
      const u = j / m, rr = lerp(0.05, maxR, Math.pow(u, 0.85));
      const aa = baseA + (j === 0 ? 0 : R.range(-0.19, 0.19) * (1 - u * 0.4));
      pts.push([Math.cos(aa) * rr * 52, Math.sin(aa) * rr * 52 * SY]);
    }
    const barbs = [];
    for (let b = 0; b < 4; b++) {
      const k = R.int(2, m - 1), p0 = pts[k], side = b % 2 ? 1 : -1;
      const ba = baseA + side * R.range(0.6, 1.05), bl = R.range(0.14, 0.26) * 52;
      const mx = p0[0] + Math.cos(ba) * bl * 0.55, my = p0[1] + Math.sin(ba) * bl * SY * 0.55;
      barbs.push([[p0[0], p0[1]], [mx, my], [p0[0] + Math.cos(ba + 0.3) * bl, p0[1] + Math.sin(ba + 0.3) * bl * SY]]);
    }
    sigilArms.push({ pts, barbs, t0: T_SIGIL + 0.03 + i * 0.015 });
  }
  const rimArcs = [];
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * TAU + R.range(-0.06, 0.06);
    rimArcs.push({ a0, span: R.range(0.72, 0.95), t0: T_SIGIL + i * 0.035 });
  }

  // Sweeping dark-violet ribbons: tall S-strokes and hooks with varied lean, not a shared canopy
  const archetypes = [
    { coil: 0.85, curl: 0.95, bulge: 24, flareR: 15, H: 100, w: 7.6, leanX: -24, rootA: 0.2 },
    { coil: 1.1, curl: 1.25, bulge: 18, flareR: 12, H: 88, w: 6.6, leanX: 24, rootA: 1.7 },
    { coil: 0.6, curl: 0.75, bulge: 27, flareR: 16, H: 106, w: 8.0, leanX: 18, rootA: 3.0 },
    { coil: 1.2, curl: 1.4, bulge: 16, flareR: 13, H: 80, w: 5.8, leanX: -28, rootA: 4.3 },
    { coil: 0.9, curl: 1.0, bulge: 25, flareR: 15, H: 95, w: 7.0, leanX: -8, rootA: 5.4 },
    { coil: 1.0, curl: 1.15, bulge: 20, flareR: 14, H: 98, w: 6.8, leanX: 28, rootA: 2.4 },
    { coil: 0.75, curl: 0.85, bulge: 22, flareR: 13, H: 90, w: 7.0, leanX: -30, rootA: 3.8 },
  ];
  const ribbons = [];
  for (let i = 0; i < NR; i++) {
    const at = archetypes[i % archetypes.length];
    ribbons.push({
      ...at,
      baseAng: (i / NR) * TAU + 0.35 + R.range(-0.2, 0.2),
      omega: R.range(0.55, 1.05),
      baseR: R.range(12, 22),
      H: at.H * R.range(0.94, 1.06),
      w: at.w * R.range(0.92, 1.1),
      t0: T_RISE + i * 0.06 + R.range(0, 0.06),
      t1: R.range(6.0, 6.15),
      seed: i * 31 + 5,
    });
  }
  // Detached C-shaped wisps floating higher around the rising column (like reference frame 50)
  const wispRibbons = [];
  for (let i = 0; i < 2; i++) {
    wispRibbons.push({
      baseAng: (i / 2) * TAU + 1.1, omega: 0.5, baseR: R.range(36, 48), bulge: 4, flareR: 2,
      H: R.range(18, 26), coil: 2.2, curl: 1.6, w: 4.6, t0: T_RISE + 0.22 + i * 0.34, t1: 5.72 + i * 0.14, seed: 200 + i * 17, detached: true, floatH: R.range(54, 80), leanX: 0,
    });
  }

  const coreArcs = [];
  for (let i = 0; i < 10; i++) coreArcs.push({ a: (i / 10) * TAU, len: R.range(14, 28), ph: R.range(0, 10) });

  const smokePuffs = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU + R.range(-0.08, 0.08), r0 = R.range(20, 34), sinA = Math.sin(a);
    smokePuffs.push({
      back: sinA < 0, colMix: R.range(0.15, 0.85), ph: R.range(0, TAU),
      x0: Math.cos(a) * r0, y0: sinA * r0 * SY - 6,
      x1: Math.cos(a) * R.range(88, 122), y1: sinA * R.range(34, 48) - R.range(6, 26),
      r0: R.range(9, 14), r1: R.range(17, 25), delay: R.range(0, 0.06), life: R.range(0.34, 0.46),
    });
  }

  const riseEmbers = [];
  for (let i = 0; i < 32; i++) {
    riseEmbers.push({ x: R.range(-46, 46) * S, y0: R.range(-12, -40), t0: T_ERUPT + R.range(0, 0.45), life: R.range(0.45, 0.85), rise: R.range(40, 95), ph: R.range(0, TAU) });
  }

  const discSwirls = [];
  for (let i = 0; i < 6; i++) discSwirls.push({ ang0: (i / 6) * TAU + R.range(-0.25, 0.25), r: R.range(18, 32), H: R.range(44, 70) });

  const spirePos = [
    [-3, -2, 110, 20], [-14, 2, 96, 16], [12, 3, 90, 16],
    [-27, 7, 66, 12], [28, 6, 72, 12], [-20, -9, 76, 11],
    [21, -9, 70, 11], [-40, 3, 46, 9], [40, 2, 50, 9], [-6, 12, 54, 11], [7, -13, 68, 10], [-33, -4, 54, 10], [34, -3, 58, 10],
  ];
  const spires = [];
  for (let i = 0; i < NS; i++) {
    const q = spirePos[i % spirePos.length];
    spires.push({ x: q[0] * S, y: q[1] * S, H: q[2] * S * R.range(0.9, 1.07), W: q[3] * S, t0: T_ERUPT + R.range(0, 0.12) + (i > 4 ? 0.03 : 0), t1: R.range(7.0, 7.15), lean: R.range(-10, 10), ph: R.range(0, 20) });
  }
  spires.sort((a, b) => a.y - b.y);

  const eruptSparks = [];
  for (let i = 0; i < 140; i++) {
    const t0 = T_ERUPT + R.range(0, 0.58), x0 = R.range(-40, 40) * S;
    eruptSparks.push({ t0, P: makePath(x0, R.range(-8, 4), R.range(-85, 85), -R.range(60, 250), 230, 1.2, 10, R.range(0.4, 0.85)), ph: R.range(0, TAU) });
  }

  const glints = [];
  for (let i = 0; i < 38; i++) {
    const t0 = R.range(7.05, 7.6), a = R.range(0, TAU), r = Math.sqrt(R.next()) * 53 * S;
    glints.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * SY - R.range(0, 10), t0, dur: R.range(0.14, 0.3), arm: R.range(2, 4.5) });
  }

  const noiseTab = new Float32Array(64 * 64);
  for (let i = 0; i < noiseTab.length; i++) noiseTab[i] = R.next();

  const data = { S, noiseTab, goldThread, goldSparks, goldSky, boltShapes, boltSparks, boltSkim, interMotes, sigilArms, rimArcs, ribbons, wispRibbons, coreArcs, smokePuffs, riseEmbers, discSwirls, spires, eruptSparks, glints };
  if (cache.size > 24) cache.clear();
  cache.set(key, data);
  return data;
}

// Smooth continuous elliptical ground mist (no overlapping discs)
function drawMist(p, t, C, D, o) {
  const env = smooth(0, 0.25, t) * (1 - smooth(7.38, T_CLEAR - 0.03, t)) * (o.mist ?? 1);
  if (env <= 0.01) return;
  const S = D.S, rx = 100 * S, ry = 36 * S, tab = D.noiseTab;
  const mistCol = mix(C[1], hex("#a8a2b4"), 0.55);
  ellDisc(p, 0, 0, rx, ry, (x, y, d2) => {
    const fall = (1 - d2) * (1 - d2);
    const n = sampleTab(tab, x * 0.055 + t * 0.2, y * 0.11 - t * 0.08) - 0.5;
    const a = 0.2 * env * fall * (0.8 + n);
    if (a > 0.004) p.blend(x, y, mistCol, a);
  });
}

export function drawBack(p, t, o) {
  const C = fit(o.palette, 8), D = getData(o), S = D.S;
  drawMist(p, t, C, D, o);

  if (t >= T_GOLD && t < 1.55) {
    const k = Math.exp(-(t - T_GOLD) * 2.8);
    glowE(p, 0, 0, 64 * S, 25 * S, fit(o.goldPalette, 6)[2], k * 0.8);
  }

  if (t > T_SIGIL - 0.05 && t < T_DOME + 0.3) {
    const a = smooth(T_SIGIL, T_SIGIL + 0.35, t) * (1 - smooth(T_DOME, T_DOME + 0.25, t));
    glowE(p, 0, 0, 64 * S, 26 * S, C[3], 0.5 * a * (0.85 + 0.15 * Math.sin(t * 13)));
  }

  // far half of rune outer ring sits behind any actor
  if (t > T_SIGIL && t < T_DOME + 0.15) {
    const life = smooth(T_SIGIL, T_SIGIL + 0.3, t) * (1 - smooth(T_DOME - 0.05, T_DOME + 0.05, t));
    ellRing(p, 0, 0, 54 * S, 54 * S * SY, 1.2, C[4], 0.85 * life, (ang) => Math.sin(ang) < 0);
  }

  if (t >= T_CLOUD && t < T_CLOUD + 0.55) drawSmokeRing(p, t, C, D, true);
}

function drawSmokeRing(p, t, C, D, backHalf) {
  for (const s of D.smokePuffs) {
    if (s.back !== backHalf) continue;
    const u = seg(t, T_CLOUD + s.delay, T_CLOUD + s.delay + s.life);
    if (u <= 0 || u >= 1) continue;
    const e = ease.outCubic(u), a = (1 - u) * (1 - u) * 0.52;
    const x = lerp(s.x0, s.x1, e), y = lerp(s.y0, s.y1, e) - Math.sin(u * Math.PI) * 6;
    const r = lerp(s.r0, s.r1, ease.outQuad(u));
    const col = mix(C[3], mix(hex("#d8cde6"), C[5], 0.25), s.colMix);
    ellDisc(p, x, y, r, r * 0.85, (px, py, d2) => {
      const f = 1 - d2;
      p.blend(px, py, col, a * f * (0.6 + 0.4 * f));
    });
  }
  const uAll = seg(t, T_CLOUD, T_CLOUD + 0.48);
  if (uAll < 1) glowE(p, 0, -14, lerp(50, 110, ease.outCubic(uAll)) * D.S, lerp(24, 52, ease.outCubic(uAll)), C[3], 0.4 * (1 - uAll) * (1 - uAll));
}

function drawGoldPhase(p, t, C, G, D, S) {
  if (t < 0.44) {
    for (const g of D.goldThread) {
      const age = t - g.t0;
      if (age < 0 || age > g.life) continue;
      const y = g.y0 + g.vy * age + 180 * age * age;
      if (y > 0) continue;
      const x = g.x * S + Math.sin(age * 20 + g.tw) * 1.8;
      lineB(p, x, Math.max(LY0, y - 6), x, y, (u) => (u > 0.65 ? G[4] : G[3]), (u) => Math.min(1, 0.55 + u));
      glowB(p, x, y, 5, G[3], 0.28);
    }
    const headY = -135 + 135 * seg(t, 0, T_GOLD);
    lineB(p, 0, Math.max(LY0, headY - 38), 0, headY, G[3], 0.55 * (1 - seg(t, 0.25, 0.36)));
  }

  if (t < T_GOLD) return;
  const age = t - T_GOLD;

  const flash = Math.exp(-age * 12);
  glowB(p, 0, -4, 48 * S, G[4], 0.9 * flash + 0.28 * Math.exp(-age * 3.2));
  glowE(p, 0, 0, 60 * S, 24 * S, G[3], 0.65 * Math.exp(-age * 3.2));

  // Expanding golden floor ring: crisp rim that blooms outward and melts into soft smoke
  if (age < 1.32) {
    const u = ease.outQuart(seg(age, 0, 0.26)), soft = seg(age, 0.55, 1.3);
    const rx = lerp(14, 60, u) * S, ry = rx * SY, th = lerp(2.4, 6.5, soft);
    const col = soft < 0.3 ? G[3] : soft < 0.65 ? G[2] : G[1];
    ellRing(p, 0, 0, rx, ry, th, col, (v) => (1 - soft * 0.92) * (0.45 + 0.55 * v));
    if (age < 0.85) {
      ellRing(p, 0, 0, rx * 0.985, ry * 0.985, 1.2, G[4], 0.95 * (1 - soft));
      ellRing(p, 0, 0, rx, ry, th, G[3], 0.28 * (1 - soft), null, true);
    }
    if (age > 0.08 && age < 0.9) {
      const rx2 = lerp(10, 56, ease.outQuart(seg(age - 0.08, 0, 0.5))) * S;
      ellRing(p, 0, 0, rx2, rx2 * SY, 1.4, G[3], 0.6 * (1 - seg(age, 0.45, 0.9)));
    }
  }

  // Star-shaped golden splash on the floor (reference frames 4-6)
  if (age < 0.42) {
    const u = age / 0.42, L = (1 - u) * 34 * S, hot = age < 0.09;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.17, len = L * (i % 2 ? 0.62 : 1.15) + (hot ? 12 : 0);
      const x1 = Math.cos(a) * len, y1 = Math.sin(a) * len * SY;
      beamB(p, Math.cos(a) * 2, Math.sin(a) * 0.8, x1, y1, 3.2 * (1 - u), (uu) => (uu < 0.45 ? G[4] : G[3]), 1 - u * 0.85);
      lineB(p, 0, -1, x1 * 0.8, y1 * 0.8, G[4], 1 - u);
    }
    ellDisc(p, 0, -1, lerp(20, 34, ease.outCubic(u)) * S, lerp(8, 13, u) * S, (x, y, d2) => {
      const col = d2 < 0.35 ? G[5] : d2 < 0.72 ? G[4] : G[3];
      putB(p, x, y, col, 0.95 * (1 - u * u));
    });
    if (hot) {
      const Lh = (1 - age / 0.09) * 36 * S;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI + 0.15;
        lineB(p, -Math.cos(a) * Lh, -4 - Math.sin(a) * Lh * 0.7, Math.cos(a) * Lh, -4 + Math.sin(a) * Lh * 0.7, G[5], 1);
      }
      ellDisc(p, 0, -2, 16 * S, 6.5 * S, (x, y, d2) => putB(p, x, y, G[5], 1));
    }
  }

  if (age < 0.85) {
    const u = seg(age, 0.15, 0.85);
    ellDisc(p, 0, 0, 50 * S * (1 - u * 0.15), 20 * S, (x, y, d2) => {
      const f = (1 - d2) * (1 - d2);
      p.blend(x, y, G[3], 0.26 * f * (1 - u));
    });
  }

  for (const P of D.goldSparks) drawSpark(p, P, age, [G[1], G[2], G[3], G[3], G[4], G[4], G[5], G[5]], 0, 0.95);

  for (const g of D.goldSky) {
    const u = seg(t, g.t0, g.t0 + g.life);
    if (u <= 0 || u >= 1) continue;
    const x = g.x * S + Math.sin(t * 5 + g.ph) * 3, y = lerp(g.y0, -4, u);
    const tw = 0.5 + 0.5 * Math.sin(t * 26 + g.ph);
    if (tw > 0.5) sparkle(p, x, y, (1 - u) * 2.6, G[3], G[2], 0.2 * (1 - u));
  }

  if (age > 0.45 && age < 1.45) {
    const u = seg(age, 0.45, 1.45);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU + i * 0.3, rr = lerp(50, 64, u) * S;
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr * SY - u * 5;
      ellDisc(p, x, y, 8 + u * 6, (6 + u * 5) * 0.8, (px, py, d2) => p.blend(px, py, mix(G[2], hex("#c8c2b0"), 0.5), 0.14 * (1 - u) * (1 - d2)));
    }
  }
}

function drawBoltPhase(p, t, C, D, S) {
  const age = t - T_BOLT;
  if (age > -0.12 && age < 0.9) glowE(p, 0, 0, 68 * S, 27 * S, C[3], 0.6 * bumpSafe(t, T_BOLT - 0.12, T_BOLT + 0.85));

  if (t > 1.72 && t < T_BOLT) {
    const u = seg(t, 1.72, T_BOLT);
    for (let i = 0; i < 18; i++) {
      const ph = i * 2.4, x = Math.sin(ph + t * 6) * (1 - u) * 30 * S, y = lerp(-128, -10, u) + (i % 5) * 7;
      putB(p, x, y, i % 3 === 0 ? C[6] : C[4], 0.9 * u);
    }
    glowB(p, 0, lerp(-120, -8, u), 18, C[4], 0.4 * u);
  }

  if (age >= 0 && age < 0.34) {
    const f = Math.floor(age * 28);
    if (f < 4 || f === 5 || f === 7) {
      const sh = D.boltShapes[(f * 5) % D.boltShapes.length];
      for (let i = 1; i < sh.main.length; i++) {
        const a = sh.main[i - 1], b = sh.main[i];
        lineB(p, a[0] - 1, a[1], b[0] - 1, b[1], C[3], 0.75);
        lineB(p, a[0] + 1, a[1], b[0] + 1, b[1], C[4], 0.8);
      }
      polyB(p, sh.main, C[5], 1);
      polyB(p, sh.main, C[7], f < 4 ? 1 : 0.9);
      for (const br of sh.branches) {
        polyB(p, br, C[4], 0.9);
        polyB(p, br, C[6], 0.75);
      }
      for (let i = 2; i < sh.main.length; i += 3) glowB(p, sh.main[i][0], sh.main[i][1], 13, C[4], 0.32);
    }
  }

  // Spiky pink-violet starburst at impact (reference frame 23: long sharp pink-white spikes)
  if (age >= 0 && age < 0.36) {
    const u = age / 0.36, pop = ease.outBack(clamp(age / 0.045), 1.7), shrink = 1 - u * u;
    const R0 = 40 * S * pop * shrink;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + 0.09, long = i % 2 === 0;
      const jitter = 0.78 + 0.42 * (((i * 7 + 3) % 11) / 11);
      const L = R0 * (long ? 1.25 : 0.62) * jitter;
      const x1 = Math.cos(a) * L, y1 = -4 + Math.sin(a) * L * 0.85;
      // tapered sharp spike: base beam + bright center line
      beamB(p, Math.cos(a) * 2, -4 + Math.sin(a) * 2, x1, y1, 3 * (1 - u), (s) => (s < 0.45 ? C[6] : C[5]), 1 - u * 0.7, true);
      lineB(p, Math.cos(a) * 2, -4 + Math.sin(a) * 2, x1 * 0.85, lerp(-4, y1, 0.85), C[7], 1 - u);
      if (long && u < 0.65) lineB(p, x1 * 0.78, lerp(-4, y1, 0.78), x1 * 1.3, lerp(-4, y1, 1.3), C[5], 0.85 * (1 - u / 0.65));
    }
    ellDisc(p, 0, -4, 9 * S * shrink, 6 * S * shrink, (x, y, d2) => putB(p, x, y, d2 < 0.5 ? C[7] : C[6], 1));
    glowB(p, 0, -5, 48 * S, C[4], 1.05 * (1 - u));
    const rx = lerp(8, 50, ease.outQuart(u)) * S;
    ellRing(p, 0, 0, rx, rx * SY, 1.3, C[5], 0.95 * (1 - u));
  }

  for (const s of D.boltSkim) {
    const a2 = age - s.delay;
    if (a2 < 0 || a2 > s.life) continue;
    const u = a2 / s.life, x0 = s.side * s.sp * a2, x1 = x0 + s.side * s.len * (1 - u);
    lineB(p, x0, s.y * S, x1, s.y * S, u < 0.45 ? C[6] : C[4], 1 - u * 0.8);
  }

  for (const s of D.boltSparks) drawSpark(p, s.P, t - s.t0, C);

  if (age > 0.28 && age < 0.95) {
    const u = seg(age, 0.28, 0.95);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU, rr = (24 + u * 24) * S;
      ellDisc(p, Math.cos(a) * rr, Math.sin(a) * rr * SY - 2 - u * 5, 7 + u * 6, 5 + u * 4, (px, py, d2) => p.blend(px, py, C[3], 0.2 * (1 - u) * (1 - d2)));
    }
  }

  for (const m of D.interMotes) {
    const u = seg(t, m.t0, m.t0 + m.dur);
    if (u <= 0 || u >= 1) continue;
    const x = m.x * S + Math.sin(t * 2 + m.ph) * 6, y = m.y + Math.sin(t * 3 + m.ph) * 4 - u * 8;
    const tw = Math.sin(u * Math.PI) * (0.5 + 0.5 * Math.sin(t * 17 + m.ph));
    if (tw > 0.35) { putB(p, x, y, C[6], tw); glowB(p, x, y, 4, C[4], 0.3 * tw); }
  }
}

function bumpSafe(t, a, b) { return t <= a || t >= b ? 0 : Math.sin(Math.PI * seg(t, a, b)); }

function drawSigil(p, t, C, D, S) {
  if (t < T_SIGIL - 0.02 || t > T_DOME + 0.2) return;
  const fadeOut = 1 - smooth(T_DOME - 0.04, T_DOME + 0.06, t);

  // Broken rune circle: outer bright rim + inner thin rim, solid crisp pixels
  for (const arc of D.rimArcs) {
    const grow = ease.outCubic(seg(t, arc.t0, arc.t0 + 0.3));
    if (grow <= 0) continue;
    ellRing(p, 0, 0, 53.5 * S, 53.5 * S * SY, 1.3, C[5], 1 * fadeOut, (ang) => {
      const a = ((ang - arc.a0) % TAU + TAU) % TAU;
      return a <= arc.span * grow;
    });
    ellRing(p, 0, 0, 49.5 * S, 49.5 * S * SY, 1.0, C[4], 0.85 * fadeOut, (ang) => {
      const a = ((ang - arc.a0 - 0.05) % TAU + TAU) % TAU;
      return a <= Math.max(0, arc.span * grow - 0.1);
    });
  }
  if (t > T_SIGIL + 0.35) {
    const head = (t - T_SIGIL) * 3.6;
    ellRing(p, 0, 0, 53.5 * S, 53.5 * S * SY, 1.3, C[7], 1 * fadeOut, (ang) => {
      const d = ((ang - head) % TAU + TAU) % TAU;
      return d < 0.85;
    });
  }

  // Jagged pink-violet rune flower (bolder flame-petal glyph strokes)
  const innerScale = 1 - 0.8 * smooth(4.55, 5.55, t);
  for (const arm of D.sigilArms) {
    if (t < arm.t0) continue;
    const u = ease.outCubic(seg(t, arm.t0, arm.t0 + 0.2));
    const dim = lerp(1, 0.6, seg(t, 4.45, 5.4));
    const pts = arm.pts.map(([x, y]) => [x * S * innerScale, y * S * innerScale]);
    polyB(p, pts, C[4], dim * fadeOut, 0, u);
    // thicken outer glow stroke by offset 1px in x on wider sections
    for (let i = 1; i < pts.length; i++) {
      if (i > u * (pts.length - 1)) break;
      beamB(p, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], 2.6, (s) => (s < 0.4 ? C[5] : C[4]), dim * fadeOut);
    }
    polyB(p, pts, C[6], dim * fadeOut, 0, u);
    for (const b of arm.barbs) {
      if (u < 0.5) continue;
      const q = b.map(([x, y]) => [x * S * innerScale, y * S * innerScale]);
      polyB(p, q, C[5], dim * fadeOut);
      polyB(p, q, C[4], 0.7 * dim * fadeOut, 0, 1);
    }
    if (t < arm.t0 + 0.42) {
      polyB(p, pts, C[7], (1 - (t - arm.t0) / 0.42) * fadeOut, 0, u * 0.8);
      const tip = pts[Math.min(pts.length - 1, Math.floor(u * (pts.length - 1)))];
      glowB(p, tip[0], tip[1], 11, C[5], 0.35 * fadeOut);
    }
  }

  if (t > 4.4 && t < T_DOME) {
    const aIn = smooth(4.4, 4.8, t) * fadeOut;
    const rBase = lerp(17, 4, smooth(4.9, 6.0, t)) * S;
    for (let i = 0; i < 8; i++) {
      const a = t * 4.6 + (i / 8) * TAU, rr = rBase * (0.65 + 0.35 * Math.sin(i * 3.1 + t * 5));
      const x0 = Math.cos(a) * rr, y0 = Math.sin(a) * rr * SY - 2;
      const x1 = Math.cos(a + 0.85) * (rr + 7 * S), y1 = Math.sin(a + 0.85) * (rr + 7 * S) * SY - 6;
      beamB(p, x0, y0, x1, y1, 2.2, i % 2 ? C[6] : C[5], aIn);
    }
    glowB(p, 0, -4, 22 * S, C[5], 0.4 * aIn);
  }

  for (let i = 0; i < 10; i++) {
    const ph = i * 1.73, cyc = (t * 0.75 + i * 0.41) % 1;
    const x = Math.sin(ph * 3.1) * 42 * S, y = -Math.abs(Math.cos(ph)) * 26 - cyc * 50;
    const k = Math.sin(cyc * Math.PI) * fadeOut * smooth(T_SIGIL + 0.1, T_SIGIL + 0.5, t);
    if (k > 0.35) sparkle(p, x, y, 2.4 * k, C[5], C[4], 0.22 * k);
  }
}

function ribbonPoint(rb, u, t, S) {
  const age = t - rb.t0;
  const collapse = smooth(rb.t1 - 0.2, rb.t1, t), shrink = 1 - collapse;
  const grow = 0.28 + 0.72 * ease.outCubic(seg(age, 0, 0.9));
  const uu = u * grow;
  const ang = rb.baseAng + age * rb.omega - uu * rb.coil + smooth(0.62, 1, uu) * rb.curl;
  if (rb.detached) {
    // Open C-shaped floating hook (not a closed spiral loop)
    const rr = rb.baseR + Math.sin(uu * Math.PI) * 10;
    const cx = Math.cos(rb.baseAng + age * 0.5) * rr * S, cz = Math.sin(rb.baseAng + age * 0.5) * rr * S;
    const a2 = rb.baseAng * 2 + age * 1.8 + uu * 2.7;
    const curlR = (14 - uu * 5) * S * shrink;
    const x = cx + Math.cos(a2) * curlR, y = -(rb.floatH * S) + Math.sin(a2) * curlR * 1.1, z = cz + Math.sin(a2) * curlR * 0.4;
    return [x, y, z, ang, uu];
  }
  const rootSpread = (1 - uu * 0.45) * (rb.baseR * 0.7);
  const rad = (Math.sin(uu * Math.PI * 0.88) * rb.bulge + smooth(0.45, 1, uu) * rb.flareR + rootSpread) * shrink * S;
  const h = uu * rb.H * (0.52 + 0.48 * seg(age, 0, 0.72)) * S * shrink;
  const swayX = rb.leanX * uu * uu * S * shrink + Math.cos(rb.baseAng) * rb.baseR * 0.35 * S * (1 - uu);
  const x = Math.cos(ang) * rad + swayX, z = Math.sin(ang) * rad;
  return [x, -h + z * SY * 0.5, z, ang, uu];
}

// Smooth single-pass ribbon strip: two-tone shaded body + crisp lit outer edge, no self-overlap patches.
function drawRibbonStrip(p, spine, hws, alpha, C, backBias) {
  const N = spine.length;
  const L = [], M = [], R = [], normals = [];
  for (let i = 0; i < N; i++) {
    const p0 = spine[Math.max(0, i - 1)], p1 = spine[Math.min(N - 1, i + 1)];
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len, hw = hws[i];
    normals.push(nx, ny);
    L.push([spine[i][0] + nx * hw, spine[i][1] + ny * hw]);
    M.push([spine[i][0] + nx * hw * 0.25, spine[i][1] + ny * hw * 0.25]);
    R.push([spine[i][0] - nx * hw, spine[i][1] - ny * hw]);
  }
  const bodyDark = backBias ? C[1] : C[2], bodyLit = backBias ? C[2] : C[3];
  for (let i = 0; i < N - 1; i++) {
    // Subdivide each strip cell densely along its length so spans overlap into one smooth surface
    const steps = 3;
    for (let k = 0; k < steps; k++) {
      const s = k / steps, ns = (k + 1) / steps;
      const lx0 = lerp(L[i][0], L[i + 1][0], s), ly0 = lerp(L[i][1], L[i + 1][1], s);
      const mx0 = lerp(M[i][0], M[i + 1][0], s), my0 = lerp(M[i][1], M[i + 1][1], s);
      const rx0 = lerp(R[i][0], R[i + 1][0], s), ry0 = lerp(R[i][1], R[i + 1][1], s);
      const lx1 = lerp(L[i][0], L[i + 1][0], ns), ly1 = lerp(L[i][1], L[i + 1][1], ns);
      const mx1 = lerp(M[i][0], M[i + 1][0], ns), my1 = lerp(M[i][1], M[i + 1][1], ns);
      const rx1 = lerp(R[i][0], R[i + 1][0], ns), ry1 = lerp(R[i][1], R[i + 1][1], ns);
      if (alpha >= 0.95) {
        spanB(p, lx0, ly0, rx1, ry1, bodyDark);
        spanB(p, lx0, ly0, mx1, my1, bodyLit);
      } else {
        beamB(p, lx0, ly0, lx1, ly1, hws[i] * 2, bodyDark, alpha);
      }
    }
  }
  // Crisp outer rim along L edge and dimmer rim along R edge
  const rimA = Math.min(1, alpha * 1.1);
  for (let i = 1; i < N; i++) {
    lineB(p, L[i - 1][0], L[i - 1][1], L[i][0], L[i][1], backBias ? C[4] : C[5], rimA);
  }
  for (let i = 1; i < N; i += 2) {
    lineB(p, R[i - 1][0], R[i - 1][1], R[i][0], R[i][1], C[3], rimA * 0.65);
  }
}

function drawRibbons(p, t, C, D, S) {
  if (t < T_RISE || t > 6.18) return;
  const all = D.ribbons.concat(D.wispRibbons);
  const active = [];
  for (const rb of all) {
    if (t < rb.t0 || t > rb.t1) continue;
    const N = 40, spine = [], hws = [];
    let zSum = 0;
    for (let j = 0; j <= N; j++) {
      const u = j / N, q = ribbonPoint(rb, u, t, S);
      spine.push(q); zSum += q[2];
      const um = j / N;
      const taper = Math.pow(Math.sin(Math.PI * clamp(0.07 + um * 0.93)), 0.6) * (1 - 0.55 * um * um);
      hws.push(Math.max(0.45, rb.w * taper * S * 0.5));
    }
    active.push({ rb, spine, hws, zAvg: zSum / (N + 1), alpha: smooth(rb.t0, rb.t0 + 0.2, t) * (1 - smooth(rb.t1 - 0.2, rb.t1, t)) });
  }
  active.sort((a, b) => a.zAvg - b.zAvg);
  for (const item of active) {
    const back = item.zAvg < -3;
    drawRibbonStrip(p, item.spine, item.hws, item.alpha, C, back);
    if (item.rb.detached) {
      const m = item.spine[Math.floor(item.spine.length / 2)];
      glowB(p, m[0], m[1], 10, C[3], 0.12 * item.alpha);
    }
  }

  if (t > 5.42) {
    const u = seg(t, 5.42, T_DOME), k = smooth(5.42, 5.85, t);
    for (let i = 0; i < 4; i++) {
      const a0 = t * (9 + i) + i * (TAU / 4), r = lerp(36, 3, ease.inCubic(u)) * S;
      let px = Math.cos(a0) * r, py = -4 + Math.sin(a0) * r * SY;
      for (let j = 1; j <= 9; j++) {
        const v = j / 9, aa = a0 + v * 1.5, rr = r * (1 - v * 0.7);
        const qx = Math.cos(aa) * rr, qy = -4 - v * 8 * (1 - u) + Math.sin(aa) * rr * SY;
        lineB(p, px, py, qx, qy, v < 0.4 ? C[7] : C[6], k);
        px = qx; py = qy;
      }
    }
    const coreR = lerp(3, 11, ease.inExpo(u)) * S;
    if (coreR > 1) {
      ellDisc(p, 0, -6, coreR, coreR * 0.9, (x, y, d2) => putB(p, x, y, d2 < 0.35 ? C[7] : d2 < 0.72 ? C[6] : C[4], 1));
      glowB(p, 0, -6, coreR * 4.2, C[5], 0.75);
      for (const ca of D.coreArcs) {
        const aa = ca.a + t * 7, L = ca.len * S * (0.5 + 0.5 * Math.sin(t * 37 + ca.ph));
        const r1 = coreR * 0.8, r2 = r1 + L * (1 - u * 0.5);
        lineB(p, Math.cos(aa) * r1, -6 + Math.sin(aa) * r1, Math.cos(aa + 0.22) * r2, -6 + Math.sin(aa + 0.22) * r2, C[6], 0.9);
      }
    }
  }
}

function drawDomeBurst(p, t, C, D, S) {
  // 6.10 - 6.32 giant banded violet shock dome sitting on the tilted floor (perspective dome)
  if (t >= T_DOME && t < T_DOME + 0.3) {
    const u = seg(t, T_DOME, T_DOME + 0.3), tab = D.noiseTab;
    const maxR = 130 * S * Math.min(1, 1.06 / S);
    const R = lerp(22, maxR, ease.outQuart(u)), RyUp = R * 0.75, RyLo = R * SY;
    const fade = 1 - smooth(0.58, 1, u), invR2 = 1 / (R * R), invUp2 = 1 / (RyUp * RyUp), invLo2 = 1 / (RyLo * RyLo);
    forBox(-R - 1, -RyUp - 1, R + 1, RyLo + 1, (x, y) => {
      const dx2 = x * x * invR2, dy2 = y * y * (y < 0 ? invUp2 : invLo2), d2 = dx2 + dy2;
      if (d2 > 1.03) return;
      if (d2 < 0.52) {
        if (fade > 0.05 && d2 > 0.44) p.blend(x, y, C[3], 0.2 * fade);
        return;
      }
      const d = Math.sqrt(d2), n = (sampleTab(tab, x * 0.16, y * 0.16 - t * 26) - 0.5) * 0.03, dd = d + n;
      if (dd < 0.77) return;
      let col;
      if (dd > 0.915) col = fade < 0.55 ? C[3] : C[4];
      else if (dd > 0.84) col = C[1];
      else col = fade < 0.55 ? C[2] : C[3];
      if (fade >= 0.92) p.px(x, y, col); else p.blend(x, y, col, fade);
    });
    ellRing(p, 0, 0, R, RyLo, 1.3, C[4], 0.8 * fade, (ang) => Math.sin(ang) > 0);
    ellRing(p, 0, 0, R, RyUp, 1.3, C[5], 0.9 * fade, (ang) => Math.sin(ang) < 0);
    glowB(p, 0, -18, 70 * S, C[4], 0.38 * fade);
    glowE(p, 0, 0, R * 0.9, RyLo * 0.9, C[3], 0.4 * fade);

    ellDisc(p, 0, -8, lerp(6, 15, u) * S, lerp(5, 11, u) * S, (x, y, d2) => putB(p, x, y, d2 < 0.3 ? C[7] : d2 < 0.65 ? C[6] : C[4], 1));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + t * 4, r0 = 10 * S, r1 = (26 + 12 * noise(t * 30, i)) * S;
      lineB(p, Math.cos(a) * r0, -8 + Math.sin(a) * r0 * 0.8, Math.cos(a + 0.2) * r1, -8 + Math.sin(a + 0.2) * r1 * 0.8, C[5], 0.9 * fade);
    }
  }

  if (t >= T_CLOUD && t < T_CLOUD + 0.22) {
    const u = seg(t, T_CLOUD, T_CLOUD + 0.22), f = Math.floor(t * 45) % 3;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + f * 0.4 + 0.3, L = (50 - u * 26) * S;
      let x = 0, y = -8;
      for (let k = 1; k <= 5; k++) {
        const r = (L * k) / 5, nx = Math.cos(a) * r + Math.sin(k * 9 + i * 7 + f * 3) * 6, ny = -8 + Math.sin(a) * r * 0.7 - k * 2 + Math.cos(k * 7 + i) * 4;
        lineB(p, x, y, nx, ny, k < 3 ? C[7] : C[5], 1 - u);
        x = nx; y = ny;
      }
    }
    const drop = seg(t, T_CLOUD, T_CLOUD + 0.12), topY = lerp(-120, -10, ease.inCubic(drop));
    lineB(p, -1, topY, -1, -4, C[5], 0.85 * (1 - u));
    lineB(p, 0, Math.max(topY, -70), 0, -2, C[7], 1 - u);
    glowB(p, 0, -12, 40 * S, C[4], 0.75 * (1 - u));
  }

  if (t >= T_DISC && t < T_DISC + 0.38) {
    const u = seg(t, T_DISC, T_DISC + 0.38), inQ = ease.outQuart(seg(u, 0, 0.22));
    const rx = lerp(22, 46, inQ) * S * (1 - 0.46 * smooth(0.45, 1, u)), ry = rx * SY * 1.12;
    glowE(p, 0, 0, 88 * S, 34 * S, C[4], 0.9 * (1 - u));
    ellDisc(p, 0, 0, rx + 5 * S, ry + 2.5 * S, (x, y, d2) => p.blend(x, y, C[5], 0.65 * (1 - u)));
    ellDisc(p, 0, 0, rx, ry, (x, y, d2) => {
      // hard palette steps, no dither on the white-hot core
      const col = d2 < 0.7 || u < 0.4 ? C[7] : d2 < 0.9 ? C[6] : C[5];
      putB(p, x, y, col, 1 - smooth(0.82, 1, u));
    });

    // Nested thin shock rings + a few sweeping outer dome arcs (reference frame 64)
    for (let i = 0; i < 4; i++) {
      const st = i * 0.03, uu = seg(u, st, st + 0.78);
      if (uu <= 0 || uu >= 1) continue;
      const rr = Math.min(LX1 - 3, lerp(rx * 0.9, (130 - i * 5) * S, ease.outCubic(uu)));
      ellRing(p, 0, 0, rr, rr * SY * 1.08, 1.1, i % 2 ? C[6] : C[7], 1 - uu * 0.85);
      ellRing(p, 0, 0, rr * 0.97, rr * 0.97 * SY * 1.08, 1.4, C[5], 0.3 * (1 - uu), null, true);
    }
    if (u < 0.62) {
      const ma = 0.55 * (1 - u / 0.62), R2 = lerp(rx * 1.5, 126 * S, ease.outCubic(u)) * 0.98, H2 = lerp(56, 86, u) * S;
      for (let m = 0; m < 5; m++) {
        const ang = (m / 5) * Math.PI + 0.32 + u * 0.4;
        let px = Math.cos(ang) * R2, py = Math.sin(ang) * R2 * SY;
        for (let k = 1; k <= 12; k++) {
          const v = k / 12, rr2 = R2 * Math.cos(v * Math.PI * 0.5);
          const qx = Math.cos(ang) * rr2, qy = -Math.sin(v * Math.PI * 0.5) * H2 + Math.sin(ang) * rr2 * SY;
          lineB(p, px, py, qx, qy, C[5], ma);
          px = qx; py = qy;
        }
      }
    }

    for (const sw of D.discSwirls) {
      const pts = [];
      for (let j = 0; j <= 12; j++) {
        const v = j / 12, ang = sw.ang0 + u * 10 - v * 2.6, rr = sw.r * S * (1 - v * 0.35) * (1 - u * 0.4);
        pts.push([Math.cos(ang) * rr, -v * sw.H * S * inQ * (1 - u * 0.35) + Math.sin(ang) * rr * 0.3]);
      }
      polyB(p, pts, C[4], 0.85 * (1 - u));
      polyB(p, pts, C[6], 0.6 * (1 - u));
    }
  }

  if (t >= T_CLOUD && t < T_CLOUD + 0.55) drawSmokeRing(p, t, C, D, false);
}

function spireOuter(p, x0, y0, x1, y1, w, C, alpha, seedPh) {
  const steps = Math.max(2, Math.ceil(Math.abs(y1 - y0)));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, cx = lerp(x0, x1, u), cy = Math.floor(lerp(y0, y1, u));
    const jag = noise(u * 17 + seedPh, seedPh + 3) * 0.42;
    const hw = (w * 0.5) * Math.pow(1 - u, 0.88) * (0.86 + jag);
    const xA = Math.floor(cx - hw), xB = Math.floor(cx + hw);
    for (let x = xA; x <= xB; x++) {
      if (x < LX0 || x > LX1 || cy < LY0 || cy > LY1) continue;
      const f = Math.abs(x - cx) / Math.max(0.6, hw);
      const col = f > 0.78 ? C[3] : u > 0.88 ? C[4] : C[4];
      if (alpha >= 0.985) p.px(x, cy, col); else p.blend(x, cy, col, alpha);
    }
  }
}

function spireRun(p, x0, y0, x1, y1, w, C, hotK, alpha, seedPh) {
  const steps = Math.max(2, Math.ceil(Math.abs(y1 - y0)));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, cx = lerp(x0, x1, u), cy = Math.floor(lerp(y0, y1, u));
    const jag = noise(u * 13 + seedPh, seedPh) * 0.32;
    const hw = (w * 0.5) * Math.pow(1 - u, 0.92) * (0.85 + jag);
    const xA = Math.floor(cx - hw), xB = Math.floor(cx + hw);
    for (let x = xA; x <= xB; x++) {
      if (x < LX0 || x > LX1 || cy < LY0 || cy > LY1) continue;
      const f = Math.abs(x - cx) / Math.max(0.6, hw);
      let col = C[3];
      if (u > 0.92) col = C[5];
      else if (f < 0.25 + hotK * 0.2) col = hotK > 0.5 || u < 0.6 ? C[7] : C[6];
      else if (f < 0.52) col = C[5];
      else if (f < 0.8) col = C[4];
      if (alpha >= 0.985) p.px(x, cy, col); else p.blend(x, cy, col, alpha);
    }
  }
}

function drawEruption(p, t, C, D, S) {
  if (t < T_ERUPT - 0.06 || t > T_FADE + 0.2) return;

  if (t < 7.22) {
    const aIn = smooth(T_ERUPT - 0.04, T_ERUPT + 0.1, t), aOut = 1 - smooth(7.06, 7.2, t), k = aIn * aOut, tab = D.noiseTab;
    const rx = 54 * S * (0.9 + 0.1 * aIn), ry = rx * SY * 1.12;
    ellDisc(p, 0, 0, rx, ry, (x, y, d2) => {
      const n = (sampleTab(tab, x * 0.14, y * 0.32 - t * 13) - 0.5) * 1.3 + (sampleTab(tab, x * 0.3 + t * 4 + 17, y * 0.66 - t * 21) - 0.5) * 0.7;
      const v = n + (1 - Math.sqrt(d2)) * 0.42 - 0.06;
      const col = v > 0.4 ? C[7] : v > 0.2 ? C[6] : v > -0.02 ? C[5] : v > -0.2 ? C[4] : C[2];
      if (k >= 0.985) p.px(x, y, col); else p.blend(x, y, col, k);
    });
    glowE(p, 0, -2, 82 * S, 33 * S, C[4], 0.75 * k);
    glowB(p, 0, -18, 58 * S, C[4], 0.6 * k);
  }

  for (const sp of D.spires) {
    if (t < sp.t0 || t > sp.t1) continue;
    const grow = ease.outExpo(seg(t, sp.t0, sp.t0 + 0.13));
    const die = smooth(sp.t1 - 0.14, sp.t1, t);
    const hNow = sp.H * grow * (1 - die * 0.94) * (0.94 + 0.09 * noise(t * 34, sp.ph | 0));
    const wNow = sp.W * (1 - die * 0.55) * (0.92 + 0.14 * Math.sin(t * 47 + sp.ph));
    const lean = sp.lean * grow + Math.sin(t * 23 + sp.ph) * 4;
    const topX = sp.x + lean, topY = sp.y - hNow, hotK = 1 - die * 0.6;
    const alpha = smooth(sp.t0, sp.t0 + 0.05, t) * (1 - smooth(sp.t1 - 0.06, sp.t1, t));

    spireOuter(p, sp.x, sp.y, topX, topY, wNow * 1.32, C, alpha, sp.ph + 7);
    spireRun(p, sp.x, sp.y, topX, topY, wNow * 0.86, C, hotK, alpha, sp.ph);

    if (sp.H > 85) {
      for (let s = 0; s < 2; s++) {
        const ph = sp.ph + s * 2.1, sx = topX + Math.sin(t * 19 + ph) * (1.5 + s * 2), sy = topY + 4 - s * 2;
        const ex = sx + Math.sin(t * 15 + ph) * 3, ey = sy - (5 + s * 3) * (1 - die);
        lineB(p, sx, sy, ex, ey, s === 0 ? C[6] : C[5], alpha * (0.8 - s * 0.2));
      }
    }
  }

  // Three shared soft glows along the flame column instead of 9 overlapping per-spire glows
  const colGlow = smooth(T_ERUPT, T_ERUPT + 0.12, t) * (1 - smooth(7.0, 7.2, t));
  if (colGlow > 0.01) {
    glowB(p, -2, -22, 46 * S, C[4], 0.42 * colGlow);
    glowB(p, -2, -50 * S, 38 * S, C[4], 0.3 * colGlow);
    glowB(p, 0, -74 * S, 28 * S, C[3], 0.22 * colGlow);
  }

  // Rising glowing embers drifting above the spires (reference frames 66-69)
  for (const e of D.riseEmbers) {
    const u = seg(t, e.t0, e.t0 + e.life);
    if (u <= 0 || u >= 1) continue;
    const x = e.x + Math.sin(t * 7 + e.ph) * 5, y = e.y0 - u * e.rise;
    const tw = Math.sin(u * Math.PI) * (0.5 + 0.5 * Math.sin(t * 28 + e.ph));
    if (tw > 0.25) putB(p, x, y, tw > 0.65 ? C[7] : C[5], Math.min(1, tw * 1.4));
  }

  if (t < 7.2) {
    const k = (1 - smooth(7.04, 7.2, t)) * smooth(T_ERUPT, T_ERUPT + 0.1, t);
    ellRing(p, 0, 0, 55 * S, 55 * S * SY, 1.4, C[5], k, (ang) => Math.sin(ang) > -0.3);
  }

  for (let i = 0; i < D.eruptSparks.length; i++) {
    const s = D.eruptSparks[i], age = t - s.t0;
    if (age < 0 || age > s.P.life) continue;
    const u = age / s.P.life;
    const [x, y] = samplePath(s.P, age), [px, py] = samplePath(s.P, Math.max(0, age - 0.026));
    lineB(p, px, py, x, y, u < 0.35 ? C[7] : u < 0.7 ? C[6] : C[5], 1 - u * 0.85);
  }
}

function drawResidue(p, t, C, D, S) {
  if (t < T_FADE - 0.08) return;
  const fade = 1 - smooth(T_FADE + 0.36, T_CLEAR - 0.03, t);
  if (fade <= 0) return;

  // Dissolve by shrinking noise coverage (solid pixels, zero checkerboard) and cooling the ramp
  const rx = 54 * S, ry = rx * SY * 1.08, cool = seg(t, T_FADE + 0.1, T_CLEAR - 0.1), tab = D.noiseTab;
  ellDisc(p, 0, 0, rx, ry, (x, y, d2) => {
    const n = (sampleTab(tab, x * 0.23 + 9, y * 0.52 + 4) - 0.5) * 1.35 + (sampleTab(tab, x * 0.5 + 31, y * 1.05) - 0.5) * 0.6;
    const th = lerp(-0.15, 0.42, cool) + (1 - fade) * 0.3;
    const v = n + (1 - Math.sqrt(d2)) * 0.28;
    if (v < th) return;
    let col;
    if (cool < 0.28) col = v > 0.36 ? C[7] : v > 0.16 ? C[6] : C[5];
    else if (cool < 0.62) col = v > 0.34 ? C[6] : v > 0.14 ? C[5] : C[4];
    else col = v > 0.3 ? C[5] : v > 0.12 ? C[4] : C[3];
    p.px(x, y, col);
  });

  ellRing(p, 0, 0, 55 * S, 55 * S * SY, 1.2, cool < 0.5 ? C[5] : C[4], 1 - cool, (ang) => Math.sin(ang * 5 + 1.3) + Math.cos(ang * 9) > lerp(0.2, 1.4, cool));
  glowE(p, 0, 0, 64 * S, 26 * S, C[4], 0.42 * fade * (1 - cool));

  for (const g of D.glints) {
    const u = seg(t, g.t0, g.t0 + g.dur);
    if (u <= 0 || u >= 1) continue;
    const k = Math.sin(u * Math.PI);
    sparkle(p, g.x * S, g.y * S - u * 5, g.arm * k, C[6], C[5], 0.35 * k);
  }
}

export function draw(p, t, o) {
  const C = fit(o.palette, 8), G = fit(o.goldPalette, 6);
  const D = getData(o), S = D.S;
  drawGoldPhase(p, t, C, G, D, S);
  drawBoltPhase(p, t, C, D, S);
  drawSigil(p, t, C, D, S);
  drawRibbons(p, t, C, D, S);
  drawDomeBurst(p, t, C, D, S);
  drawEruption(p, t, C, D, S);
  drawResidue(p, t, C, D, S);
}

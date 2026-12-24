import { fit, TAU, rand, smooth, seg } from "../../core/index.js";

export const meta = {
  name: "霜华冰雹阵",
  desc: "寒光升空凝成六棱冰花，地面霜纹亮起，冰雹沿扇形阵地逐排轰落，碎晶飞溅后留下薄雾。",
  tags: ["ice", "hailstorm", "snowflake", "aoe", "冰雹", "冰雨", "法阵"],
  size: [448, 354], origin: [224, 168], duration: 10, fps: 30, loop: false, bg: "dark",
  options: {
    palette: ["#192e52", "#335785", "#558bca", "#8ebff4", "#c0e5ff", "#f6ffff"],
    direction: 42, reach: 104, spread: 129, density: 1, mist: 1, seed: 42,
  },
  schema: {
    direction: { label: "施法方向（右起顺时针）", min: 0, max: 360, step: 1, unit: "°" },
    reach: { label: "施法距离", min: 0, max: 106, step: 1, unit: "px" },
    spread: { label: "冰雨半宽", min: 60, max: 129, step: 1, unit: "px" },
    density: { label: "冰雹密度", min: 0.4, max: 1.6, step: 0.1 },
    mist: { label: "霜雾浓度", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", type: "integer", min: 0, max: 99, step: 1 },
  },
};

const { sin, cos, PI } = Math;
const gate = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));
const sky = -119;

function cast(p, t, c) {
  const k = gate(t, 0.47, 0.79, 1.28, 1.55);
  for (let i = 0; i < 90 && k; i++) {
    const u = i / 90, v = smooth(0.91, 1.35, t - u * 0.23);
    const a = t * 12 - u * 4, r = 16 - v * 13;
    const x = r * cos(a), y = -4 - v * 20 + 2 * sin(a);
    p.glow(x, y, 6, c[2], 0.24 * k * (1 - u));
    p.blend(x, y, c[5], k * (1 - u));
  }
  const flare = gate(t, 1.23, 1.89, 2.13, 2.56);
  p.glow(0, -21, 27, c[2], flare);
  p.glow(0, -21, 10, c[4], 1.8 * flare);
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12 + t, r = 8 * flare * flare;
    p.line(0, -21, r * cos(a), -21 + r * sin(a), c[5], flare);
  }
}

// One faceted arm, projected into the tilted plane of the snowflake.
function flake(p, x, y, r, tilt, phase, c, k, shine) {
  for (let i = 0; i < 6; i++) {
    const a = phase + i * TAU / 6, dx = r * cos(a), dy = r * sin(a);
    const pt = (u, v) => [x + u * dx - v * dy, y + tilt * (u * dy + v * dx)];
    for (const s of [-1, 1]) {
      const edge = pt(0.78, s * 0.114), tip = pt(1, 0);
      p.poly([[x, y], edge, tip], c[s > 0 ? 2 : 3], 0.84 * k);
      p.poly([edge, pt(0.71, 0), tip], c[4], 0.58 * k);
      p.line(...edge, ...tip, c[5], k * shine);
      for (let j = 0; j < 2; j++) {
        const u = 0.22 + j * 0.22, v = s * (0.27 - j * 0.05);
        const end = pt(u + 0.29, v);
        p.poly([pt(u, 0), pt(u + 0.15, v), end, pt(u + 0.13, 0)], c[3], k * 0.8);
        p.line(...pt(u, 0), ...end, c[5], k * shine);
        p.glow(...end, 6, c[3], k * shine);
      }
    }
    p.line(x, y, ...pt(1, 0), c[4], k);
    p.glow(...pt(1, 0), 9, c[4], k * shine);
  }
}

// Rotate only the ground footprint. Foreshorten the far side so every
// impact remains below the airborne crystal, even when aiming up-screen.
function groundProjection(o) {
  const a = o.direction * PI / 180, dx = cos(a), dy = sin(a);
  return (v, lateral) => {
    const distance = v * (42 + o.reach);
    const x = distance * dx - lateral * dy;
    const y = distance * dy + lateral * dx * 0.48;
    return [x, y < 0 ? y * 0.4 : y];
  };
}

function field(p, t, o, c, ground) {
  const k = gate(t, 2, 2.34, 3.32, 6.18), lit = gate(t, 2, 2.32, 2.38, 2.85);
  const progress = smooth(2.03, 2.76, t);
  // The two filigree rails widen toward the viewer.
  for (const side of [-1, 1]) {
    const point = (v, d) => ground(0.04 + v, side * (o.spread * (0.4 + 0.6 * v) + d));
    for (let i = 0; i < 180 * progress; i++) {
      const v = i / 180;
      p.line(...point(v, 0), ...point(v + 1 / 180, 0), c[3], k * 0.68);
      p.blend(...point(v, 4 * sin(v * TAU * 4)), c[4], k * 0.6);
    }
    for (let j = 0; j < 5; j++) {
      const v = 0.07 + j * 0.2;
      if (v > progress) break;
      for (let i = 0; i < 70; i++) {
        const a = i * 0.15, r = (1 - i / 70) * (6 + 6 * v);
        p.blend(...point(v + sin(a) * r / 170, r * (1 - cos(a))), c[4], k * 0.72);
      }
    }
  }
  const [x, y] = ground(0.4, 0);
  p.glow(x, y, 48, c[3], lit * 0.68);
  flake(p, x, y, o.spread * 0.42 * smooth(2.05, 2.39, t), 0.34, 0.22 + (o.direction - 42) * PI / 180, c, k * (0.54 + lit * 0.46), lit);
}

function strike(p, age, x, y, v, i, o, c) {
  const flight = 0.38 + v * 0.31, scale = 0.6 + 0.65 * v;
  if (age < -flight || age > 1.64) return;
  const dx = x * 0.24 + (rand(i, o.seed, 3) - 0.5) * 62;
  const dy = sky + (rand(i, o.seed, 4) - 0.5) * 21;
  if (age < 0) {
    const u = (1 + age / flight) ** 1.45, tail = Math.max(0, u - 0.32);
    const at = f => [dx + (x - dx) * f, dy + (y - dy) * f];
    p.glowLine(...at(tail), ...at(u), 4, c[2], 0.42);
    p.line(...at(tail), ...at(u), c[3], 0.45);
    p.line(...at(u * 0.93), ...at(u), c[5], 0.94);
    p.glow(...at(u), 6, c[4], 0.8);
    return;
  }
  const k = 1 - smooth(0.39, 1.64, age), flash = 1 - seg(age, 0, 0.22);
  p.glow(x, y, 13 * scale, c[4], 0.97 * flash);
  p.ellipse(x, y, 9 * scale, 2.4 * scale, c[3], 0.23 * k);
  for (let j = 0; j < 6; j++) {
    const a = rand(i, j, o.seed) * TAU, h = rand(o.seed, i, j);
    const u = seg(age, 0, 0.28 + h * 0.4);
    const X = x + cos(a) * scale * (4 + h * 14) * u;
    const Y = y + sin(a) * 5 * u - 4 * u * (1 - u) * (4 + 15 * h) * scale;
    p.blend(X, Y, c[5], 1 - u);
    if (j < 3) {
      const base = x + (j - 1) * 3 * scale;
      const hgt = (4 + 14 * h) * scale * k * (1 - u * 0.39);
      const tip = base - hgt * (x / 190 + 0.28 * cos(a));
      p.tri(base - 2, y, base + 2, y, tip, y - hgt, c[2], k * 0.72);
      p.line(base, y, tip, y - hgt, c[5], k * 0.83);
      p.glow(tip, y - hgt, 4, c[3], k * 0.47);
    }
  }
}

export function draw(p, t, o) {
  if (t < 0.47 || t >= meta.duration) return;
  const c = fit(o.palette, 6);
  if (t < 2.56) cast(p, t, c);
  if (t < 1.82) return;
  const ground = groundProjection(o);
  if (t > 2 && t < 6.18) field(p, t, o, c, ground);
  const k = gate(t, 1.82, 2.03, 5.54, 6.85);
  const shine = 1 - smooth(2.22, 2.85, t);
  const r = 53 * smooth(1.81, 2.42, t);
  if (k) {
    p.glow(0, sky, 46, c[2], k * (0.36 + shine));
    flake(p, 0, sky, r * 0.81, 0.57, 0.21, c, 0.54 * k, shine);
    flake(p, 0, sky, r, 0.6, -0.32, c, k * (0.65 + 0.35 * shine), 0.22 + shine);
    for (let i = 0; i < 38; i++) {
      const u = (rand(i, o.seed) + t * 0.44) % 1;
      const x = (rand(i, 5) - 0.5) * r * 1.7 + 5 * sin(i + t * 3);
      p.glow(x, sky + 58 * u, 19, c[3], k * o.mist * 0.12 * sin(PI * u));
      p.blend(x, sky + 58 * u, c[4], k * (1 - u) * 0.65);
    }
  }
  if (t < 2.43) return;
  for (let i = 0; i < 150; i++) {
    const v = rand(i, o.seed, 7), u = rand(i, o.seed, 8) * 2 - 1;
    const age = t - 2.92 - 2.67 * v;
    const fog = gate(age, 0, 0.72, 2.28, 4.43) * o.mist;
    if (fog > 0) {
      const [x, y] = ground(0.08 + 0.9 * v, u * o.spread * (0.36 + 0.58 * v));
      p.glow(x + 5 * sin(i + t * 2), y - 2 * age, 29 + 5 * sin(i), c[3], 0.055 * fog);
    }
  }
  const count = Math.round(10 * o.density);
  for (let row = 0; row < 15; row++) {
    for (let j = 0; j < count; j++) {
      const i = row * 20 + j;
      const v = (row + rand(i, o.seed, 1)) / 15;
      const u = (j + rand(i, o.seed, 2)) / count * 2 - 1;
      const [x, y] = ground(0.08 + 0.9 * v, u * o.spread * (0.38 + 0.62 * v));
      const age = t - 2.93 - 2.68 * v - rand(i, o.seed, 5) * 0.32;
      strike(p, age, x, y, v, i, o, c);
    }
  }
}

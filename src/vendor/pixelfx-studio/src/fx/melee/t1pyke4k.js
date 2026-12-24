import { fit, TAU, rand, noise, smooth, seg, ease } from "../../core/index.js";

export const meta = {
  name: "赤星处决",
  desc: "赤焰在空中收束，地面浮现交叉弯刃。星芒一闪，斜坠斩裂目标，血色波环中升起五星徽记。",
  tags: ["melee", "t1pyke4k", "execute", "slash", "one-shot", "红色", "处决", "斩击"],
  size: [384, 292], origin: [84, 178], duration: 3.8, fps: 30, loop: false, bg: "dark",
  options: {
    palette: ["#09050d", "#390516", "#820315", "#cf0017", "#ff1b18", "#ff603b", "#ffc178", "#fff9fa"],
    reach: 140, sparks: 1, seed: 17,
  },
  schema: {
    reach: { label: "落点距离", min: 66, max: 166, step: 1, unit: "px" },
    sparks: { label: "火星密度", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", type: "integer", min: 0, max: 99, step: 1 },
  },
};

const { cos, sin, abs, max } = Math;
const ground = 15;

// Taper each blade to a point along its own axis.
function blade(p, x, y, a, r, width, color, k) {
  const dx = cos(a), dy = sin(a);
  for (let j = 0; j < 1.5 * r; j++) {
    const u = j / 1.5, w = width * (1 - u / r);
    const X = x + u * dx, Y = y + u * dy;
    p.line(X - w * dy, Y + w * dx, X + w * dy, Y - w * dx, color, k);
    if (w > 1) p.line(X - w * dy + 1, Y + w * dx, X + w * dy + 1, Y - w * dx, color, k);
  }
}

function charge(p, c, t, o) {
  const y = -18 - 87 * ease.outQuad(seg(t, 0, 0.39));
  const k = smooth(0, 0.41, t) * (1 - smooth(0.82, 1.23, t));
  const r = 46 * (1 - smooth(0.36, 0.82, t));
  p.glow(0, y, 78, c[3], k * 0.72);
  if (r > 0) {
    for (let i = 0; i < 360; i++) {
      const a = i * TAU / 360, dx = cos(a), dy = sin(a);
      const lobe = abs(sin(a * 5 - t * 3));
      const R = r * (0.66 + 0.27 * lobe + 0.09 * noise(i / 5 + 11 * t, o.seed));
      p.line(dx * R * 0.36, y + dy * R * 0.36, dx * R, y + dy * R, c[1], k * lobe);
      p.line(dx * R * 0.67, y + dy * R * 0.67, dx * R, y + dy * R, c[3], k * lobe ** 3);
      if (i % 5 === 0) p.glow(dx * R, y + dy * R, 9, c[4], k * lobe * 0.62);
    }
  }
  for (let i = 0; i < 25; i++) {
    const u = (t * 1.7 + rand(o.seed, i)) % 1, a = i * 2.4;
    const d = 48 * (1 - u);
    blade(p, cos(a) * d, y + sin(a) * d, a, 21 * u, 2.6 * u, c[i % 3 ? 3 : 5], k * u);
  }
  p.glow(0, y, 18, c[4], 1.6 * k);
  p.glow(0, y, 8, c[6], k);
  const flash = max(0, 1 - abs(t - 1.32) / 0.108);
  for (let i = 0; i < 4; i++) {
    const a = TAU * (i + 0.5) / 4;
    blade(p, 0, y, a, 81 * flash, 7 * flash, c[5], flash);
    blade(p, 0, y, a, 70 * flash, 5 * flash, c[7], flash);
  }
  p.glow(0, y, 43, c[5], flash);
}

function mark(p, c, x, t) {
  const q = ease.outBack(seg(t, 0.32, 0.52));
  const heat = 1 - smooth(0.45, 0.71, t);
  p.glow(x, ground, 53, c[3], q * 0.83);
  p.glow(x, ground, 22, c[5], heat * q);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (let j = 0; j <= 48; j++) {
        const u = j / 48;
        const X = x + q * (sx * 32 * u - sy * 3);
        const Y = ground + q * (sy * (3 + 7 * u + 13 * u ** 3) + sx * u * 2);
        const w = 5 * (1 - u) * q;
        p.line(X, Y - w, X, Y + w, c[4], q);
        if (heat > 0) p.line(X, Y - w, X, Y + w, c[6], q * heat);
      }
    }
  }
  blade(p, x, ground, 0.12, q * 19, 3 * q, c[4], q);
  blade(p, x, ground, 3.26, q * 19, 3 * q, c[4], q);
}

function crest(p, x, y, c, k) {
  p.glowLine(x - 16, y, x + 16, y, 24, c[4], k);
  const band = (x1, y1, x2, y2, w) => {
    for (let j = 0; j < w; j++) {
      p.line(x + x1 + j, y + y1, x + x2 + j, y + y2, c[j === w - 1 ? 6 : 7], k);
    }
  };
  for (let i = 0; i < 4; i++) band(-23 + i * 4, 4 * i, -20 + i * 4, 4 * i + 2, 36 - i * 8);
  band(11, 0, -2, 17, 5);
  band(19, 0, 6, 17, 5);
  for (let i = -2; i <= 2; i++) {
    const X = x + i * 9;
    for (let j = 0; j < 5; j++) {
      const a = j * TAU / 5 - TAU / 4;
      p.line(X, y - 6, X + cos(a) * 2.2, y - 6 + sin(a) * 2.2, c[7], k);
    }
    p.glow(X, y - 6, 5, c[6], k);
  }
}

function impact(p, c, t, o) {
  const x = o.reach, y = ground;
  const heat = 1 - smooth(0.02, 0.59, t);
  const fade = 1 - smooth(0.9, 2.08, t);
  const ring = 1 - smooth(0.21, 1.05, t);
  if (ring > 0) {
    const r = 26 + 88 * ease.outCubic(seg(t, 0, 0.54));
    for (let i = 0; i < 640; i++) {
      const a = TAU * i / 640;
      const wave = noise(i / 19 - t * 13, o.seed);
      const R = r + wave * 6 + noise(i / 5, o.seed);
      const dx = cos(a), dy = sin(a) * 0.64;
      const X = x + R * dx, Y = y + R * dy;
      p.line(X, Y, X - dx * 17, Y - dy * 17, c[0], 0.68 * ring);
      if (wave < -0.3) continue;
      p.line(X, Y, X - dx * 3, Y - dy * 3, c[3], heat);
      if (i % 8 === 0) p.glow(X, Y, 9, c[4], heat * 0.7);
    }
    for (let i = 0; i < 32; i++) {
      const a = i * 2.4, d = rand(i, o.seed) * r;
      blade(p, x, y, a, d * 0.78, 7, c[i % 3 ? 1 : 3], heat);
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4 + (i % 2 ? 1.19 : 0.68);
    const r = 49 + 25 * rand(i, o.seed);
    blade(p, x, y, a, r, 8, c[0], fade);
    blade(p, x, y, a, r * heat, 6 * heat, c[5], heat);
    blade(p, x, y, a, r * heat, 4 * heat, c[7], heat);
  }
  p.glow(x, y, 80, c[3], 0.48 * fade + heat * 0.62);
  p.glow(x, y, 27, c[6], 2 * heat);
  blade(p, x, y, -1.52, 132 * heat, 4, c[5], heat * 0.54);
  for (let i = 0; i < 79 * o.sparks; i++) {
    const u = t / (0.49 + rand(o.seed, i) * 1.12);
    if (u >= 1) continue;
    const d = ease.outQuad(u);
    const X = x + d * (rand(i, o.seed) - 0.5) * 173;
    const Y = y - d * (18 + 126 * rand(i, o.seed, 1)) + 34 * u * u;
    p.line(X, Y, X - (X - x) * 0.057 * heat, Y + heat * 6, c[4 + i % 3], 1 - u);
    p.glow(X, Y, 5, c[4], 1 - u);
  }
  if (t < 1.09) crest(p, x, y - 30 - 9 * smooth(0, 0.5, t), c, smooth(0.11, 0.31, t) * (1 - smooth(0.86, 1.09, t)));
}

export function draw(p, t, o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette, 8);
  if (t < 1.45) charge(p, c, t, o);
  if (t > 0.32 && t < 1.65) mark(p, c, o.reach, t);
  if (t > 1.44 && t < 1.74) {
    const q = seg(t, 1.44, 1.65) ** 3;
    const x = o.reach * q, y = -105 + (105 + ground) * q;
    const k = 1 - seg(t, 1.65, 1.74);
    for (let i = -4; i <= 4; i++) {
      blade(p, x + i, y - i, Math.atan2(-120, -o.reach), 10 + q * (55 + i * 7), 2, c[4 - abs(i)], k);
    }
    p.glow(x, y, 21, c[4], k);
  }
  if (t >= 1.65) impact(p, c, t - 1.65, o);
}

import { fit, TAU, seg, smooth, rand, noise, noise2 } from "../../core/index.js";

export const meta = {
  name: "沧澜水牢",
  desc: "手心水光凝结，水弹向右下方飞出，沿途激起涟漪。命中后水幕扩散，水牢裹住目标再碎成水珠。",
  tags: ["water", "nsca", "projectile", "bubble", "directional", "one-shot", "水弹", "水牢"],
  size: [400, 224], origin: [46, 46], duration: 5, fps: 30, loop: false, bg: "dark",
  options: {
    palette: ["#08162d", "#142d56", "#245796", "#378bd9", "#78c8f4", "#aff2ff", "#d8faff", "#ffffff"],
    range: 254, droplets: 1, seed: 28,
  },
  schema: {
    range: { label: "飞行距离", min: 130, max: 264, step: 2, unit: "px" },
    droplets: { label: "水珠密度", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", min: 0, max: 99, step: 1, type: "integer" },
  },
};

const { sin, cos, abs, max, min, sqrt } = Math;
const slope = 0.345;

// The rippling rim and refracted streaks share the same moving noise field.
function bubble(p, c, x, y, r, t, k, tilt = 0) {
  if (k <= 0 || r < 1) return;
  const b = r * 1.36;
  p.glow(x, y, r * 2.1, c[3], k * 0.55);
  p.each(x - b, y - b, x + b, y + b, (X, Y, sx, sy) => {
    const u = (X - x) / r, v = (Y - y) / r;
    const a = u - tilt * v, d = sqrt(a * a + v * v);
    if (d > 1.17) return;
    const n = noise2(4 * u - t * 3, 4 * v + t * 4);
    const edge = d + n * 0.13 + noise2(u * 11, v * 11 + t * 6) * 0.045;
    if (edge > 1.04) return;
    const caustic = max(0, 1 - abs(n + 0.35 * sin(6 * v + t * 8)) * 6);
    const shine = max(0, 1 - abs(edge - 0.95) * 10) * (1 - 0.5 * v) + caustic * d;
    p.blendPx(sx, sy, c[shine > 0.68 ? 6 : shine > 0.4 ? 4 : 1], k * min(1, 0.27 + shine));
    p.add(sx, sy, c[5], k * shine * 0.82);
  });
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4 + t * 2;
    const X = x + r * (cos(a) + tilt * sin(a)), Y = y + r * sin(a);
    p.glow(X, Y, 6, c[5], k * (0.44 + 0.43 * sin(i + t * 12)));
  }
}

// A flattened wave on the ground, with the same perspective as the shot.
function wave(p, c, x, y, r, t, k) {
  if (k <= 0) return;
  for (let i = 0; i < 360; i++) {
    const a = i * TAU / 360;
    const n = noise(20 * a + t * 7);
    const dx = r * cos(a) * (1 + 0.045 * n);
    const dy = r * sin(a) * (0.51 + 0.03 * n) + dx * 0.23;
    const f = k * (0.62 + 0.4 * sin(4 * a - t * 8) + 0.2 * n);
    p.light(x + dx, y + dy, c[5], f * min(1, r / 32));
    if (i % 5 === 0) p.glow(x + dx, y + dy, r * 0.16, c[3], f * 0.39);
    if (i % 3 === 0) p.blend(x + dx * 0.9, y + dy * 0.9, c[4], f * 0.45);
  }
}

function spray(p, c, o, x, y, t, reach) {
  for (let i = 0; i < 68 * o.droplets; i++) {
    const u = t / (0.25 + rand(o.seed, i) * 0.64);
    if (u <= 0 || u >= 1) continue;
    const a = i * 2.4, r = reach * (0.25 + 0.75 * rand(i, o.seed)) * (1 - (1 - u) ** 3);
    const X = x + r * cos(a), Y = y + r * (sin(a) * 0.72 - 0.16 + 0.32 * u * u);
    const l = r * 0.35 * (1 - u) ** 4;
    p.line(X, Y, X - cos(a) * l, Y - sin(a) * l, c[4 + i % 4], 1 - u);
    p.glow(X, Y, 4, c[4], 1 - u);
  }
}

function bolt(p, c, o, t) {
  const progress = t * (0.65 + t * 0.35);
  const x = o.range * min(1, progress), y = x * slope;
  const lost = max(0, progress - 1) * o.range;
  const k = 1 - smooth(1, 1.36, t);
  const length = min(x, 149 - lost);
  if (length <= 0) return;
  for (let i = 1; i <= 8; i++) {
    const X = i * o.range / 9;
    const u = (x - X + lost) / 114;
    if (u > 0 && u < 1) wave(p, c, X, X * slope + 14, 7 + 20 * u, t, (1 - u) * k * 0.68);
  }
  for (let j = 0; j < 7; j++) {
    for (let i = 0; i < length; i++) {
      const u = (i + lost) / 149, X = x - i;
      const a = X * 0.062 - t * 13 + j * 2.4;
      const h = 5 * noise(X * 0.037 + t * 2, j) + 1.6 * noise(X * 0.25 + t * 5, j);
      const Y = X * slope + (j === 0 ? 0 : sin(a) * (3 + 6 * u) + h);
      const w = j === 0 ? 4 : 1.2 + cos(a);
      const f = (1 - u) * k;
      for (let d = -Math.floor(w); d <= w; d++) {
        p.blend(X, Y + d, c[j === 0 ? 3 : 5], f * 0.52);
      }
      p.light(X, Y - w, c[6], f * (0.7 + 0.4 * cos(a)));
      if (i % 6 === 0) p.glow(X, Y, 12, c[4], 0.14 * f);
    }
  }
  bubble(p, c, x, y, 11, t * 2, 1 - seg(t, 1, 1.06), 0.46);
}

export function draw(p, t, o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette, 8);
  const launch = t - 1.18, hit = launch - 1;
  if (launch < 0) {
    const k = smooth(0, 0.53, t), x = 7 * sin(5 * launch), y = -7 * sin(7 * launch);
    bubble(p, c, x, y, 8 * k, t, k);
    p.glow(x, y, 28, c[5], k * 1.6);
    for (let i = 0; i < 36 * o.droplets; i++) {
      const u = (rand(i, o.seed) + t * 1.8) % 1, a = i * 2.4 + 2 * u;
      const r = 29 * (1 - u);
      p.light(x + r * cos(a), y + r * sin(a), c[6], k * sin(Math.PI * u));
    }
    return;
  }
  if (launch < 0.9) {
    const k = 1 - smooth(0, 0.57, launch);
    bubble(p, c, 0, 0, 10 + 19 * seg(launch, 0, 0.52), t, k);
    p.glow(0, 0, 41, c[5], 1.7 * (1 - seg(launch, 0, 0.26)));
    spray(p, c, o, 0, 0, launch, 37);
  }
  if (launch < 1.36) bolt(p, c, o, launch);
  if (hit < 0) return;
  const x = o.range, y = x * slope;
  const flash = 1 - smooth(0.08, 0.5, hit);
  const r = 60 * (1 - (1 - seg(hit, 0, 0.68)) ** 3);
  p.glow(x, y, 63, c[5], 2 * flash);
  p.glow(x, y + 15, 50, c[3], 0.63 * (1 - smooth(1.5, 2.77, hit)));
  wave(p, c, x, y + 15, r, t, 1 - smooth(0.17, 0.76, hit));
  wave(p, c, x, y + 15, r * 0.8, t, 0.7 * flash);
  spray(p, c, o, x, y, hit, 81);
  const trapped = smooth(0, 0.27, hit) * (1 - smooth(1.42, 1.87, hit));
  bubble(p, c, x, y, 17 + 1.8 * sin(hit * 13), t, trapped);
  spray(p, c, o, x, y, hit - 1.49, 28);
}

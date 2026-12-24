import { fit, TAU, smooth, seg, noise, rand } from "../../core/index.js";

export const meta = {
  name: "夜幕跃迁",
  desc: "靛蓝帷幕旋起，身影化为光柱升空。冷光坠回地面，掀起碎岩，电流沿裂口消散。",
  tags: ["teleport", "spawn", "blink", "传送", "碎岩", "one-shot"],
  size: [248, 216], origin: [124, 150], duration: 7.8, fps: 30, loop: false, bg: "dark", actor: 2,
  options: {
    palette: ["#050615", "#12142b", "#252846", "#313e80", "#465cca", "#849cff", "#c6d9ff", "#ffffff"],
    rocks: 24, sparks: 1, seed: 16,
  },
  schema: {
    rocks: { label: "碎岩数量", type: "integer", min: 12, max: 36, step: 1 },
    sparks: { label: "光屑密度", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", type: "integer", min: 0, max: 99, step: 1 },
  },
};

const { cos, sin, abs, min } = Math;
const depart = 1.38, arrive = 4.08;
export const actorAlpha = t => 1 - smooth(depart, depart + 0.07, t) + smooth(arrive - 0.05, arrive, t);

// Split the cylindrical curtain at the silhouette so the actor stands inside it.
function veil(p, t, c, front) {
  const k = smooth(0, 0.23, t) * (1 - smooth(1.29, 1.47, t));
  if (!k) return;
  const h = 19 + 42 * smooth(0.18, 0.5, t);
  for (let i = 0; i <= 48; i++) {
    const a = Math.acos(1 - i / 24) * (front ? 1 : -1);
    const x = i - 24, z = sin(a);
    const v = a * 3 + 8 * t;
    const y = -12 + z * 8 + 5 * sin(v) + 4 * noise(i * 0.3 - t * 6, 1);
    const rim = y - h * (0.64 + 0.26 * sin(v + t * 3)) + 4 * noise(i * 0.23 + t * 9, 2);
    p.line(x, y, x, rim, c[2], k * (front ? 0.36 : 0.78));
    for (const edge of [rim, y]) {
      p.line(x, edge, x, (y + rim) / 2, u => c[u < 0.07 ? 5 : u < 0.25 ? 4 : 3], u => k * (1 - u));
      if (i % 3 === 0) p.glow(x, edge, 12, c[4], 0.22 * k);
    }
  }
}

function column(p, c, t, o, rising) {
  const k = smooth(-0.08, 0, t) * (1 - smooth(0.04, 0.22, t));
  if (k > 0) {
    const w = (rising ? 22 : 15) * k;
    p.glowLine(0, -112, 0, -4, 50, c[4], k * 1.6);
    for (let i = -24; i <= 24; i++) {
      if (abs(i) > w) continue;
      const d = abs(i) / w;
      p.line(i, -146 + 14 * rand(i, 3), i, 5 - 6 * d * d, c[d > 0.85 ? 5 : d > 0.62 ? 6 : 7], k);
    }
    p.glow(0, 0, 62, c[6], 2 * k);
  }
  for (let i = 0; i < 87 * o.sparks; i++) {
    const u = (t + 0.14 - 0.29 * rand(i, o.seed)) / (0.3 + rand(o.seed, i) * 0.57);
    if (u < 0 || u > 1) continue;
    const x = (rand(i, 3, o.seed) - 0.5) * (rising ? 46 - 30 * u : 55);
    const y = -135 * (rising ? u : 1 - u);
    const a = sin(Math.PI * u);
    p.line(x, y, x, y - a * (i % 6 ? 3 : 12), c[5 + i % 3], a);
    p.glow(x, y, 9, c[4], a);
  }
}

function crater(p, t, o, c) {
  const fade = 1 - smooth(3.02, 3.7, t);
  const charge = 1 - smooth(0.28, 1.48, t);
  const spread = 1 - (1 - seg(t, 0, 0.4)) ** 3;
  p.ellipse(0, 0, 54 * spread, 27 * spread, c[0], fade);
  for (let i = 0; i < o.rocks; i++) {
    const angle = TAU * i / o.rocks, dx = cos(angle), dy = 0.52 * sin(angle);
    const u = seg(t, 0.06, 0.62 + 0.54 * rand(i, o.seed));
    const lift = 4 * u * (1 - u);
    const radius = (46 + 25 * rand(i, 8, o.seed)) * spread;
    const x = radius * dx, y = radius * dy - lift * (3 + rand(i, 2) * 9);
    const w = radius * 2.8 / o.rocks;
    const tip = [x - dx * 22, y - dy * 22 - (14 + 23 * rand(7, i)) * lift];
    const left = [x - w * sin(angle), y + 0.6 * w * dx];
    const right = [x + w * sin(angle), y - 0.6 * w * dx];
    p.poly([tip, left, [x + dx * 7, y + dy * 7 + 3], [x - dx * 16, radius * dy - dy * 16]], c[0], fade);
    p.poly([tip, left, [x + dx * 7, y + dy * 7], right], c[2 + i % 2], fade);
    p.line(...tip, ...left, c[i % 3 ? 4 : 6], charge);
    if (charge && i % 2) {
      let X = 0, Y = 0;
      for (let j = 1; j <= 10; j++) {
        const r = j * radius / 10;
        const X1 = r * dx + 4 * noise(j, i), Y1 = r * dy + 3 * noise(j, i + 4);
        p.line(X, Y, X1, Y1, c[6], charge * (0.66 + 0.34 * sin(t * 23 + i)));
        p.glow(X, Y, 10, c[4], charge * 0.55);
        X = X1; Y = Y1;
      }
    }
  }
  for (let i = 0; i < 270 && t < 0.73; i++) {
    const a = i * TAU / 270, r = spread * (89 + 4 * noise(i * 0.4, o.seed));
    const k = 1 - smooth(0.14, 0.73, t);
    p.dot(cos(a) * r, sin(a) * 0.52 * r, c[6], k);
    if (i % 3 === 0) p.glow(cos(a) * r, sin(a) * 0.52 * r, 14, c[4], k * 0.64);
  }
}

export function drawBack(p, t, o) {
  const c = fit(o.palette, 8);
  if (t < depart + 0.1) veil(p, t, c, false);
  if (t >= arrive && t < meta.duration) crater(p, t - arrive, o, c);
}

export function draw(p, t, o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette, 8);
  if (t < 1.5) {
    veil(p, t, c, true);
    p.glow(0, 0, 48, c[4], min(1, t * 4));
  }
  if (t > depart - 0.1 && t < depart + 1.1) column(p, c, t - depart, o, true);
  const h = t - arrive;
  if (h > -0.15 && h < 1.1) {
    column(p, c, h, o, false);
    const flash = smooth(-0.06, 0, h) * (1 - smooth(0, 0.18, h));
    p.glow(0, -9, 87, c[6], 2.6 * flash);
    p.glowLine(-54, 0, 54, 0, 35, c[5], flash);
  }
}

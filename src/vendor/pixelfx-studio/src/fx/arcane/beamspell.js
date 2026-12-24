import { fit, TAU, smooth, seg, rand, noise } from "../../core/index.js";

export const meta = {
  name: "苍蓝贯星炮",
  desc: "蓝色旋流收束成光核，闪爆后向右下方射出贯穿光束，卷起碎石，最后熄成一线蓝光。",
  tags: ["arcane", "beamspell", "beam", "laser", "光束", "蓄力", "贯穿"],
  size: [384, 216], origin: [138, 49], fps: 30, duration: 220 / 30, loop: false, bg: "dark",
  options: {
    palette: ["#101529", "#284779", "#234dff", "#259dff", "#25e5ff", "#a6edff", "#ffffff"],
    inclination: 49, width: 1, impact: 135, debris: 1, seed: 17,
  },
  schema: {
    inclination: { label: "发射角度", min: 0, max: 90, step: 1, unit: "°" },
    width: { label: "光束粗细", min: 0.4, max: 1.6, step: 0.1 },
    impact: { label: "命中距离", min: 48, max: 158, step: 1, unit: "px" },
    debris: { label: "碎片密度", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", type: "integer", min: 0, max: 99, step: 1 },
  },
};

const { sin, cos, PI } = Math;
const gate = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));

function charge(p, t, c) {
  const pull = 1 - smooth(1.15, 1.73, t);
  const k = gate(t, 1.05, 1.26, 1.52, 1.75);
  // Curved ribbons spiral inward on differently inclined planes.
  for (let j = 0; j < 6 && k; j++) {
    for (let i = 0; i < 150; i++) {
      const u = i / 150, a = j * 2.4 + 10 * t + 3.8 * u;
      const r = (25 + 83 * u) * pull, x = cos(a) * r;
      const y = r * (0.53 * sin(a) + 0.46 * cos(j * 3) * cos(a));
      const f = k * sin(PI * u);
      p.glow(x, y, 10, c[3], 0.055 * f);
      for (let s = -3; s <= 3; s++) {
        const d = s * f * (1 + noise(5 * u + t, j));
        p.blend(x + d * cos(a), y + d * sin(a), s ? c[3] : c[5], f * (s ? 0.18 : 0.92));
      }
    }
  }
  const power = gate(t, 1.3, 1.62, 2.36, 2.48);
  const r = 4 + 6 * smooth(1.58, 2.25, t);
  p.glow(0, 0, 42, c[3], power);
  p.glow(0, 0, r, c[6], 3 * power);
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 75; i++) {
      const u = i / 75, a = j * 1.57 + t * 13 - u * 3;
      const d = r * (0.45 + u + 0.12 * sin(4 * a + t * 8));
      const x = d * cos(a), y = d * sin(a);
      p.glow(x, y, 4, c[3], power * 0.09);
      p.blend(x, y, c[6], power * sin(PI * u));
    }
  }
}

function flare(p, t, c, seed) {
  const k = gate(t, 2.33, 2.44, 4.9, 5.24);
  const burst = gate(t, 2.35, 2.56, 2.69, 3.1) + gate(t, 4.47, 4.68, 4.77, 5.03);
  p.glow(0, 0, 52, c[3], k * (1 + burst));
  for (let i = 0; i < 180; i++) {
    const a = i * TAU / 180, dx = cos(a), dy = sin(a);
    const d = (15 + burst * 16) * (0.74 + 0.4 * noise(dx * 4 + t * 6, dy * 4));
    const x = d * dx, y = d * dy;
    p.glow(x, y, 8, c[4], k * (0.045 + burst * 0.105));
    p.blend(x, y, c[5], k * (0.26 + 0.7 * burst));
    const u = (rand(i, seed) + t * 2.5) % 1, r = d * u * 1.6;
    p.glow(dx * r, dy * r, 4, c[4], k * (1 - u));
    p.blend(dx * r, dy * r, c[6], k * (1 - u * u));
  }
  p.glow(0, 0, 17, c[6], k * 2);
}

function impact(p, t, o, c, x, y) {
  const hit = t - 2.43;
  p.glow(x, y, 55, c[4], gate(hit, 0, 0.06, 0.12, 0.43) * 2);
  for (let i = 0; i < 155 * o.debris; i++) {
    const a = TAU * rand(i, o.seed, 32), speed = rand(i, o.seed), size = rand(o.seed, i);
    const u = seg(hit, speed * 0.1, 0.32 + size * 0.65);
    const d = (10 + speed * 56) * (1 - (1 - u) ** 2);
    const X = x + cos(a) * d, Y = y + sin(a) * d * 0.52 + 9 * u - 125 * size * u * (1 - u);
    const k = smooth(0, 0.08, u) * (1 - smooth(5.6, meta.duration, t));
    const s = 0.5 + 3 * size ** 4;
    p.tri(X - s, Y, X + s, Y + s * sin(a), X, Y - s * 1.6, c[0], k);
    p.line(X - s, Y, X, Y - s * 1.6, c[1], k);
    p.glow(X, Y, 5, c[3], k * (1 - u));
    p.blend(X, Y, c[5], k * (1 - u));
  }
}

export function draw(p, t, o) {
  if (t <= 1.05 || t >= meta.duration) return;
  const c = fit(o.palette, 7);
  if (t < 2.48) charge(p, t, c);
  if (t < 2.33) return;
  const a = o.inclination * PI / 180, dx = cos(a), dy = sin(a);
  if (t > 2.43) impact(p, t, o, c, dx * o.impact, dy * o.impact);
  if (t >= 5.62) return;
  flare(p, t, c, o.seed);
  const flash = gate(t, 2.33, 2.4, 2.42, 2.67);
  const k = gate(t, 2.33, 2.41, 4.95, 5.32);
  const tail = gate(t, 2.35, 2.41, 5.32, 5.62);
  const end = 320 * smooth(2.33, 2.43, t);
  p.glowLine(0, 0, dx * end, dy * end, 6, c[2], tail * 1.6);
  if (!k) return;
  // Perspective widening and moving filaments around the white core.
  for (let i = 0; i < end; i++) {
    const x = i * dx, y = i * dy, v = i - 210 * t;
    const w = (3.2 + i * 0.032) * o.width * (0.9 + 0.22 * noise(v / 9, t * 9));
    if (i % 6 === 0) {
      p.glow(x, y, 5 * w, c[3], k * 1.65 / w);
      if (flash) p.glow(x, y, 10 * w, c[5], flash * 2.6 / w);
    }
    p.glow(x, y, 1.7 * w, c[5], 1.05 * k / w);
    for (let j = 0; j < 10; j++) {
      const d = (j < 3 ? 1.35 : 1) * w * (sin(v * (0.04 + j * 0.003) + j * 4) + 0.45 * (noise(v / 5, j + t * 5) - 0.5));
      p.blend(x - dy * d, y + dx * d, j % 3 ? c[4] : c[6], 0.55 * k);
    }
    p.disc(x, y, w * (0.18 + flash), c[6], k);
  }
}

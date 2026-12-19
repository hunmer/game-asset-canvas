import { fit, seg, smooth, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "创世圣裁",
  desc: "金翼升空，光环列阵，圣光同时贯地，裂纹间金色余烬逐渐熄灭。",
  tags: ["genesis", "holy", "wings", "pillar", "aoe", "one-shot", "圣光", "羽翼"],
  size: [384, 224], origin: [192, 136], fps: 30, duration: 4.5, loop: false, bg: "dark",
  options: {
    palette: ["#211721", "#734423", "#b47729", "#f4a938", "#ffcf54", "#ffe88b", "#fff5bd", "#fffff4"],
    width: 1, sparks: 1, seed: 12,
  },
  schema: {
    width: { label: "光柱粗细", min: 0.5, max: 1.4, step: 0.1 },
    sparks: { label: "余烬密度", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", min: 0, max: 99, step: 1, type: "integer" },
  },
};

const { sin, cos, PI } = Math;
// x, floor height, height of gate above floor, radius
const gates = [
  [-65,-43,72,17], [49,-45,70,17], [-139,-18,87,23], [125,-18,87,23],
  [-43,4,102,25], [55,10,101,26], [-116,43,119,32], [112,47,118,32],
];

function wings(p, c, t) {
  const k = smooth(0, 0.22, t) * (1 - smooth(2.4, 3.03, t));
  if (k <= 0) return;
  const rise = smooth(0.13, 1.1, t) - smooth(2.42, 3, t);
  const y = -16 - rise * 77;
  const flap = sin(t * 5.8 - 0.45);
  p.glow(0, y, 41, c[4], k);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const u = i / 13;
      const x = s * (3 + 24 * u) * k;
      const h = y - 10 * sin(u * PI * 0.82) - 10 * flap * u;
      const endX = x + s * k * (5 + u * 22) * (0.46 + 0.54 * rise);
      const endY = h + 7 + u * (4 - 23 * flap);
      p.line(x, h, endX, endY, c[4], k);
      p.line(x + s, h, endX + s, endY - 1, c[6], k);
      p.line(x, h + 1, endX, endY - 3, c[7], k);
      p.glow(x, h, 10, c[5], k * 0.45);
      if (i % 3 === 0) p.glowLine(x, h, endX, endY, 6, c[4], k * 0.56);
    }
    for (let j = 0; j < 35; j++) {
      const u = j / 35, x = s * (2 + 13 * sin(u * 2.7) + flap * u * 3);
      p.circle(x, y + 31 * u, 2 - u * 1.4, c[6], k);
      if (j % 5 === 0) p.glow(x, y + 31 * u, 8, c[5], k * 0.58);
    }
    p.line(0, y - 3, s * 11, y - 15, c[5], k);
  }
  p.ellipse(0, y - 11, 8, 2, c[5], k);
  p.tri(-4, y, 4, y, 0, y + 41, c[7], k);
  p.glowLine(0, y - 9, 0, y + 22, 11, c[6], k);
}

function gate(p, c, t, o, i) {
  const [x, y, h, r] = gates[i];
  const z = y - h, top = x * 1.17;
  const open = smooth(0.02 * i, 0.54 + i * 0.025, t);
  const k = open * (1 - smooth(2.65, 3.5, t));
  const q = t - 1.54 - 0.006 * i;
  const beam = 1 - smooth(0.45, 1.09, q);
  const flash = 1 - smooth(0.04, 0.32, q);
  if (k > 0) {
    p.glowLine(top - r * 0.58, z, top + r * 0.58, z, 16, c[4], k * beam);
    p.ellipse(top, z, r * open * 0.86, r * 0.15, c[6], k * beam);
    for (let j = 0; j < 3; j++) {
      const R = r * open * (1 - 0.09 * j);
      for (let a = 0; a < 128; a++) {
        const b = a * TAU / 128 + t * (j + 1);
        const X = top + R * cos(b), Y = z - 7 + 4 * j + R * 0.19 * sin(b);
        p.dot(X, Y, c[4 + j], k);
        if (a % 16 === 0) p.glow(X, Y, 5, c[5], k * 0.6);
      }
    }
  }
  if (q < 0) return;
  const fade = 1 - smooth(0.86, 2.86, q);
  const shock = seg(q, 0, 0.22);
  for (let a = 0; a < 80; a++) {
    const b = TAU * a / 80;
    const R = shock * r * (0.99 + 0.23 * rand(i, a, o.seed));
    const X = x + R * cos(b), Y = y + R * sin(b) * 0.55;
    p.dot(X, Y, c[5], flash);
    if (a % 8 === 0) {
      const mx = x + (X - x) * 0.62 + 5 * sin(a), my = y + (Y - y) * 0.6;
      p.line(x, y, mx, my, c[4], fade * 0.75);
      p.line(mx, my, X, Y, c[5], fade * 0.61);
    }
  }
  if (beam > 0) {
    const w = r * (0.22 + flash * 0.16) * beam * o.width;
    p.glowLine(top, z, x, y, 19, c[4], beam * 1.03);
    for (let j = 0; j < h; j++) {
      const X = x + (top - x) * j / h;
      p.line(X - w, y - j, X + w, y - j, c[5], beam);
      p.line(X - w * 0.5, y - j, X + w * 0.5, y - j, c[7], beam);
    }
    for (const s of [-1, 1]) p.line(x + s * w * 1.6, y, top + s * w * 1.6, z, c[6], beam);
    p.ellipse(x, y, r * 0.71 * beam, r * 0.32 * beam, c[6], beam);
    p.glow(x, y, 34, c[6], 1.9 * flash + beam);
  }
  p.glow(x, y, 17, c[5], fade);
  for (let j = 0; j < 42 * o.sparks; j++) {
    const u = q / (0.8 + 2 * rand(o.seed, i, j));
    if (u >= 1) continue;
    const a = j * 2.4, R = r * rand(j, i, o.seed) * (1 - (1 - u) ** 4);
    const X = x + R * cos(a), Y = y + R * sin(a) * 0.6 - 17 * sin(u * PI);
    p.line(X, Y, X + cos(a), Y - 3 * beam, c[5 + j % 3], 1 - u);
    if (j % 4 === 0) p.glow(X, Y, 6, c[4], 1 - u);
  }
}

export function draw(p, t, o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette, 8);
  for (let i = 0; i < gates.length; i++) gate(p, c, t, o, i);
  wings(p, c, t);
}

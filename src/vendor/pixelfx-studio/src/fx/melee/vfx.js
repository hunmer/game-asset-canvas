import { fit, TAU, smooth, seg, rand, noise } from "../../core/index.js";

export const meta = {
  name: "绯刃碎星",
  desc: "赤刃连斩，剑锋聚光突刺。血色涡环在目标处收缩为星核，炸成碎晶与飞火。",
  tags: ["vfx", "melee", "slash", "combo", "one-shot", "红色", "连斩", "碎晶"],
  size: [400, 248], origin: [180, 139], duration: 8.16, fps: 30, loop: false, bg: "dark",
  options: {
    palette: ["#100814", "#420c23", "#8f0c22", "#dd0b27", "#ff3240", "#ff8670", "#ffcf79", "#fff9f1"],
    width: 1, sparks: 1, seed: 71,
  },
  schema: {
    width: { label: "刀光宽度", min: 0.5, max: 1.6, step: 0.1 },
    sparks: { label: "火星密度", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", type: "integer", min: 0, max: 99, step: 1 },
  },
};

const { cos, sin, PI } = Math;

// Contact time and control points for each swing, in the two camera angles.
const swings = [
  [0.74, -101,-46, -96,-105, 1,-75, 45,-29],
  [1.56, -112,-52, -142,26, 29,28, 48,-27],
  [2.62, -80,9, 59,26, 43,-116, -56,-68],
  [3.44, -57,9, 28,27, 44,-54, -42,-50],
  [3.94, -70,-2, -54,-19, -19,-51, 24,-53],
  [4.26, -62,-11, -33,-16, -10,-32, 18,-46],
  [4.87, -87,30, -63,10, -36,-41, 17,-28],
  [5.43, -57,12, -28,-5, -4,-32, 48,-51],
];

function impact(p, c, o, t, x, y, scale) {
  if (t < 0 || t > 0.43) return;
  const k = 1 - seg(t, 0.036, 0.18);
  p.glow(x, y, 52 * scale, c[3], k * 1.6);
  p.glow(x, y, 25 * scale, c[6], k * 2);
  p.glow(x, y, 11 * scale, c[7], k * 3);
  for (let i = 0; i < 52 * o.sparks; i++) {
    const u = t / (0.15 + 0.28 * rand(o.seed, i));
    if (u >= 1) continue;
    const a = i * 2.4, r = (13 + 60 * rand(i, o.seed)) * scale;
    const d = (1 - (1 - u) ** 3) * r, l = (1 - u) ** 2 * (4 + r * 0.21);
    const X = x + cos(a) * d, Y = y + sin(a) * d * 0.77 + 19 * u * u;
    p.line(X, Y, X + l * cos(a), Y + l * sin(a), c[5 + i % 3], 1 - u);
    p.glow(X, Y, 6, c[4], 1 - u);
  }
  for (const s of [-1, 1]) {
    p.glowLine(x, y, x + 30 * s * k, y - 64 * s * k, 4, c[4], k);
    p.line(x, y, x + 30 * s * k, y - 64 * s * k, c[7], k);
  }
}

function slash(p, c, o, t, [time, x0,y0,x1,y1,x2,y2,x3,y3], index) {
  const h = t - time;
  if (h < -0.2 || h > 0.43) return;
  const k = 1 - smooth(0.02, 0.24, h);
  const end = seg(h, -0.19, 0.04), start = smooth(0, 0.27, h);
  for (let i = 0; i <= 260 && k > 0; i++) {
    const u = i / 260, v = 1 - u;
    if (u < start || u > end) continue;
    const x = v**3*x0 + 3*v*v*u*x1 + 3*v*u*u*x2 + u**3*x3;
    const y = v**3*y0 + 3*v*v*u*y1 + 3*v*u*u*y2 + u**3*y3;
    const dx = v*v*(x1-x0) + 2*v*u*(x2-x1) + u*u*(x3-x2);
    const dy = v*v*(y1-y0) + 2*v*u*(y2-y1) + u*u*(y3-y2);
    const w = o.width * (index < 4 ? 10 : 5) * sin(PI * (u - start) / (end - start + 0.001)) ** 0.55;
    const nx = -dy / Math.hypot(dx, dy), ny = dx / Math.hypot(dx, dy);
    const j = w * (1.2 + 0.35 * noise(i / 8 + h * 30, index));
    p.line(x - nx*j, y - ny*j, x + nx*w, y + ny*w, c[2], k * 0.74);
    p.line(x - nx*w*0.5, y - ny*w*0.5, x + nx*w*0.55, y + ny*w*0.55, c[4], k);
    p.dot(x + nx*w*0.45, y + ny*w*0.45, c[6], k);
    if (i % 5 === 0) p.glow(x, y, 16, c[3], k * 0.56);
    if (i % 3 === 0) p.dot(x - nx*j*1.4, y - ny*j*1.4, c[4], k);
  }
  const [x,y] = index === 2 ? [19,-50] : index === 3 ? [18,-28] : [x3,y3];
  impact(p, c, o, h, x, y, index === 6 ? 1.25 : 0.87);
}

function ring(p, c, x, y, r, phase, k, bright) {
  if (k <= 0 || r < 1) return;
  const count = Math.ceil(6 * r);
  for (let i = 0; i < count; i++) {
    const a = TAU * i / count, wave = 3 * a + phase;
    const d = r * (1 + 0.035 * sin(5*a + phase) + 0.025 * noise(12*a + phase, 3));
    const X = x + d * cos(a), Y = y + 0.4 * d * sin(a) + sin(wave) * 2;
    const f = k * (0.68 + 0.32 * sin(wave));
    p.line(X, Y, X - cos(a)*9, Y - sin(a)*4, c[3], f * 0.74);
    p.dot(X, Y, c[bright ? 7 : 5], f);
    if (i % 4 === 0) p.glow(X, Y, 11, c[bright ? 5 : 3], f * 0.74);
  }
}

function focus(p, c, t) {
  const k = smooth(4.45, 4.7, t) * (1 - smooth(4.88, 5.26, t));
  const r = 78 * (1 - smooth(4.56, 5.09, t));
  ring(p, c, -43, 18, r, t * 21, k, true);
  ring(p, c, -43, 18, r * 0.7, -t * 29, k, false);
  p.glow(-36, 2, 84, c[4], k * 0.91);
  p.glowLine(-60, -17, -27, -10, 6, c[5], k * 2);
}

function vortex(p, c, t) {
  const k = smooth(0, 0.09, t) * (1 - smooth(1.16, 1.34, t));
  const wide = 1 - smooth(0.56, 1.07, t);
  const r = 142 * smooth(0, 0.32, t) * wide;
  ring(p, c, 48, -50, r, t * 19, k * wide, false);
  ring(p, c, 48, -50, r * 0.94, -t * 16, k * wide * 0.64, false);
  ring(p, c, 48, -50, 11 + 22 * wide, t * 26, k, true);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 90; j++) {
      const u = j / 90, a = t * 9 + i * PI / 2 - u * 3.4;
      const d = (14 + (0.58 * r + 12) * u) * wide;
      const X = 48 + d * cos(a), Y = -50 + 0.51 * d * sin(a + i);
      p.dot(X, Y, c[7], k * (1 - u));
      if (j % 4 === 0) p.glow(X, Y, 8, c[4], k * (1 - u));
    }
  }
  p.glowLine(48, -50, 48, -9, 14, c[5], k * wide);
  p.glow(48, -50, 58, c[4], k * 1.34);
  p.glow(48, -50, 23, c[7], k * 1.85);
  p.circle(48, -50, 7 + 5 * sin(PI * t), c[7], k);
}

function shatter(p, c, o, t) {
  const fade = 1 - smooth(1.05, 1.45, t);
  const flash = 1 - smooth(0.04, 0.25, t);
  const radius = 158 * (1 - (1 - seg(t, 0, 0.45)) ** 3);
  const scar = smooth(0.08, 0.35, t) * fade;
  p.ellipse(48, -9, 36, 13, c[0], scar);
  for (let i = 0; i < 23; i++) {
    const a = i * 2.4, r = 32 + rand(i, o.seed) * 41;
    p.line(48, -9, 48 + r * cos(a), -9 + 0.5 * r * sin(a), c[0], scar);
  }
  ring(p, c, 48, -42, radius, t * 14, 1 - smooth(0.25, 0.54, t), true);
  p.glow(48, -46, 82, c[4], flash * 2);
  p.glow(48, -46, 41, c[7], flash * 3);
  p.glowLine(48 - radius, -46, 48 + radius, -46, 6, c[5], flash * 2);
  for (let i = 0; i < 225 * o.sparks; i++) {
    const u = t / (0.45 + rand(o.seed, i) * 0.97);
    if (u >= 1) continue;
    const a = i * 2.4, d = (30 + rand(i, o.seed) * 121) * (1 - (1 - u) ** 4);
    const x = 48 + d * cos(a), y = -46 + d * 0.45 * sin(a) + 62 * u * u;
    const k = 1 - smooth(0.38, 1, u);
    if (i % 6 === 0) {
      const b = a + u * 6, dx = cos(b) * k, dy = sin(b) * k;
      p.tri(x - dx*10, y - dy*10, x + dx*7, y + dy*7, x + dy*4, y - dx*4, c[5], k);
      p.line(x - dx*10, y - dy*10, x + dx*7, y + dy*7, c[7], k);
    } else {
      p.line(x, y, x - cos(a) * k * 5, y - sin(a) * k * 2, c[4 + i % 4], k);
    }
    p.glow(x, y, i % 6 ? 6 : 14, c[3], k);
  }
}

export function draw(p, t, o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette, 8);
  for (let i = 0; i < swings.length; i++) slash(p, c, o, t, swings[i], i);
  if (t > 4.45 && t < 5.26) focus(p, c, t);
  if (t > 5.4 && t < 6.74) vortex(p, c, t - 5.4);
  if (t >= 6.7) shatter(p, c, o, t - 6.7);
}

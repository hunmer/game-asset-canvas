import { fit, mix, TAU, seg, smooth, rand, noise, noise2, clamp } from "../../core/index.js";

export const meta = {
  name: "沧海莲华",
  desc: "水流旋聚成弹，破浪击地，五瓣蓝莲托起水珠。水珠吸纳四周水流，骤缩迸裂，花瓣收拢化作涟漪。",
  tags: ["water", "lotus", "orb", "projectile", "splash", "水莲", "爆发"],
  size: [416, 240], origin: [64, 187], duration: 10.8, fps: 30, loop: false, bg: "dark",
  options: {
    palette: ["#101627", "#193365", "#1754b6", "#288cfa", "#32ceff", "#8cfcff", "#f6ffff"],
    reach: 202, rise: 40, petals: 5, spray: 1, seed: 16,
  },
  schema: {
    reach: { label: "落点距离", group: "弹道", min: 100, max: 210, step: 1, unit: "px" },
    rise: { label: "落点上移", group: "弹道", min: 30, max: 46, step: 1, unit: "px" },
    petals: { label: "花瓣数量", group: "莲花", min: 4, max: 8, step: 1, type: "integer" },
    spray: { label: "水滴密度", group: "水花", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", group: "随机", min: 0, max: 99, step: 1, type: "integer" },
  },
};

const { cos, sin, sqrt, abs, PI } = Math;
const gate = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));

function ripple(p, x, y, r, phase, k, c) {
  if (k <= 0 || r < 1) return;
  const n = Math.ceil(TAU * r);
  for (let i = 0; i < n; i++) {
    const a = TAU * i / n, dx = r * cos(a);
    const h = 0.5 + 0.5 * sin(a * 4 + phase);
    p.blend(x + dx, y + r * 0.49 * sin(a) + dx * 0.09, c[5], k * h);
  }
}

// A refracting surface with a luminous rim and drifting caustics.
function pearl(p, x, y, r, t, k, c) {
  if (r < 0.5 || k <= 0) return;
  p.glow(x, y, Math.min(86, r * 1.62 + 6), c[3], 0.6 * k);
  p.disc(x, y, r, (d, a) => {
    const u = d * cos(a), v = d * sin(a);
    const n = noise2(u * 3 + sin(v * 4 + t) * 0.45, v * 2 - t * 0.72, 7);
    const light = 0.36 - v * 0.34 + 0.18 * n + 0.24 * (1 - abs(n)) ** 10;
    return mix(mix(c[2], c[4], clamp(light)), c[5], d ** 10);
  }, 0.94 * k);
  p.glowRing(x, y, r, 3, c[4], k * 0.76);
  p.glow(x - 0.39 * r, y - 0.48 * r, 2 + r * 0.2, c[5], k);
}

function launch(p, t, o, c) {
  const k = gate(t, 0.42, 0.97, 1.5, 1.78);
  if (k) {
    for (let i = 0; i < 5; i++) {
      for (let j = 90; j >= 0; j--) {
        const u = j / 90, a = 1.257 * i + t * 6 - u * 1.7;
        const r = (i % 2 ? 27 : 44) * (1 - smooth(1.1, 1.77, t - u * 0.14));
        const x = cos(a) * r, y = sin(a) * r * 0.63 - 6 * sin(a + t);
        p.circle(x, y, (1 - u) * 2.8, c[u > 0.35 ? 2 : 4], k);
        p.blend(x, y - 1, c[6], k * (1 - u));
        if (!(j % 8)) p.glow(x, y, 9, c[3], k * 0.4);
      }
    }
  }
  const recoil = -16 * gate(t, 1.7, 2, 2.05, 2.24) + 9 * gate(t, 2.1, 2.23, 2.26, 2.65);
  pearl(p, recoil, -recoil * 0.2, 8.5, t, gate(t, 1.16, 1.7, 10, 10.78), c);
  if (t < 2.14 || t > 3.22) return;
  for (let i = 0; i < 4; i++) {
    const h = seg(t, 2.2 + i * 0.13, 2.79 + i * 0.13);
    ripple(p, o.reach * i / 4, -o.rise * i / 4, h * 38, i, sin(h * PI) * 0.6, c);
  }
  for (let j = 118; j >= 0; j--) {
    const u = j / 118, h = (t - 2.14 - u * 0.36) / 0.63;
    if (h < 0 || h > 1) continue;
    const x = 9 + (o.reach - 9) * h, y = -o.rise * h;
    for (let i = 0; i < 3; i++) {
      const a = u * 7 + 2.09 * i + 13 * t;
      const Y = y + (6 + u * 7) * sin(a) + noise(9 * u + t, i) * 2;
      p.circle(x, Y, 4 * (1 - u), c[2 + i], 1 - u);
      p.blend(x, Y - 2, c[5], 1 - u);
      if (!(j % 6)) p.glow(x, Y, 14, c[3], 0.38 * (1 - u));
    }
  }
  const h = seg(t, 2.14, 2.77);
  p.glow(9 + (o.reach - 9) * h, -o.rise * h, 26, c[5], gate(t, 2.14, 2.22, 2.76, 2.96) * 1.7);
}

function lotus(p, x, y, t, o, c) {
  const size = gate(t, 2.87, 3.49, 8.94, 9.51);
  const open = 0.78 + 0.19 * cos(3.1 * (t - 4)) - 0.56 * smooth(8.48, 9.28, t);
  const rocks = gate(t, 2.76, 3.03, 8.58, 9.55);
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12, d = (52 + rand(i, o.seed) * 9) * rocks;
    const X = x + cos(a) * d, Y = y + 9 + sin(a) * d * 0.51;
    const w = rocks * (7 + 8 * rand(o.seed, i));
    p.poly([[X-w,Y],[X-0.4*w,Y-6*rocks],[X+0.7*w,Y-5*rocks],[X+w,Y],[X,Y+6*rocks]], c[0], rocks);
    p.line(X-w, Y, X-0.4*w, Y-6*rocks, c[2], rocks * 0.68);
  }
  p.glow(x, y, 84, c[2], rocks * 1.1);
  if (!size) return;
  // Draw the back petals first. Each section curls upward as the lotus closes.
  const angles = Array.from({ length: o.petals }, (_, i) => PI / 2 + i * TAU / o.petals);
  angles.sort((a, b) => sin(a) - sin(b));
  for (const a of angles) {
    const dx = cos(a), dy = sin(a);
    for (let j = 1; j <= 96; j++) {
      const u = j / 96, d = u * size * (24 + 48 * open);
      const width = size * (122 / o.petals) * sin(PI * u ** 1.38) ** 0.64;
      const lift = size * (u * (9 + (1 - open) * 42) + sin(u * PI) * 6);
      const X = x + d * dx, Y = y + d * dy * 0.56 - lift;
      for (let q = -Math.floor(width); q <= width; q++) {
        const v = q / (width || 1);
        const edge = abs(v);
        const px = X - q * dy, py = Y + q * dx * 0.56 + edge * edge * size * 3;
        p.blend(px, py, mix(c[1], c[3], (1 - u) ** 2 + 0.12 * edge), 0.72);
        if (rand(j, q, o.seed) < 0.024) p.blend(px, py, c[4], 0.44);
      }
      for (const s of [-1, 1]) {
        const px = X - s * width * dy, py = Y + s * width * dx * 0.56 + 3 * size;
        p.blend(px, py, c[4], 0.76);
        if (!(j % 4)) p.glow(px, py, 6, c[3], 0.28 * size);
      }
    }
  }
  p.glow(x, y, 35, c[4], size * 1.12);
  pearl(p, x, y - 3, 6 * size, t, size, c);
}

function surge(p, x, y, t, big, o, c) {
  if (t < 0 || t >= 1.06) return;
  const h = seg(t, 0, 0.91), front = 1 - (1 - h) ** 4;
  const r = (big ? 128 : 74) * front;
  const k = 1 - smooth(0.11, 0.84, t);
  const flash = 1 - smooth(0.05, 0.34, t);
  ripple(p, x, y, r, 4 * t, k, c);
  ripple(p, x, y, r * 0.89, 4 * t + 2, k, c);
  // Tear a continuous sheet into scalloped fans, then isolated beads.
  for (let i = 0; i < 620 && k; i++) {
    const a = TAU * i / 620, dx = cos(a), dy = 0.52 * sin(a);
    const n = noise(i / 9, o.seed) + 0.35 * noise(i / 3, 5);
    const d = r * (0.77 + n * 0.14);
    const lift = (big ? 14 : 26) * sin(h * PI) * (1 + n);
    for (let j = 0; j < 31; j++) {
      const u = j / 30;
      const foam = noise2(i / 10, u * 3 + t, o.seed);
      if (foam < h * 1.8 - 0.86) continue;
      const D = d * (0.57 + 0.43 * u);
      const X = x + D * dx, Y = y + D * dy - lift * u ** 2;
      p.blend(X, Y, c[j > 27 || foam < h * 1.8 - 0.77 ? 5 : 3], k * (0.25 + 0.5 * u));
      if (j === 30 && !(i % 6)) p.glow(X, Y, 9, c[4], k * 0.54);
    }
  }
  for (let i = 0; i < 94 * o.spray; i++) {
    const a = i * 2.4, d = (0.4 + rand(o.seed, i) * 0.6) * r;
    const X = x + d * cos(a), Y = y + d * 0.45 * sin(a) - 4 * h * (1 - h) * (9 + rand(i, 7) * 35);
    const len = flash * 0.32;
    p.line(X, Y, X - len * (X - x), Y - len * (Y - y), c[5], 1 - h);
    p.glow(X, Y, 4, c[4], 1 - h);
  }
  if (!big && t < 0.72) {
    for (let i = -3; i <= 3; i++) {
      const height = (107 - 21 * abs(i) - 14 * rand(i, o.seed)) * sin(PI * t / 0.72);
      const X = x + i * 8 + 5 * sin(i * 4 + t * 9);
      p.tri(X - 9, y, X + 9, y, X + i * 7 + 6, y - height, c[4], k);
      p.glowLine(X, y, X + i * 7 + 6, y - height, 9, c[4], k);
    }
  }
  p.glow(x, y, big ? 84 : 52, c[4], flash * 2.6);
  p.glow(x, y, 43, c[6], flash * 1.8);
}

export function draw(p, t, o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette, 7), x = o.reach, y = -o.rise;
  launch(p, t, o, c);
  if (t < 2.76) return;
  if (t < 9.55) lotus(p, x, y, t, o, c);
  surge(p, x, y, t - 2.76, false, o, c);
  const k = gate(t, 4.28, 4.94, 7.13, 7.38);
  const X = x + 6, Y = y - 53 * smooth(4.25, 5.7, t);
  if (k) {
    for (let i = 0; i < 9; i++) {
      const u = (t * 0.86 + i / 9) % 1;
      for (let j = 0; j < 46; j++) {
        const v = u - j / 220;
        if (v < 0) break;
        const d = 101 * (1 - v), a = i * 2.4 + v * 2.8;
        const px = X + d * cos(a), py = Y + d * sin(a) * 0.77;
        const f = sin(PI * v) * k * (1 - j / 46);
        p.circle(px, py, 3.6 * f, c[3], f);
        p.blend(px, py - 1, c[5], f);
      }
    }
    const r = 10 + 19 * smooth(4.57, 6.18, t) + 20 * smooth(6.22, 7.06, t) + 14 * smooth(7.04, 7.19, t);
    pearl(p, X, Y, r * k, t, k, c);
  }
  surge(p, X, Y, t - 7.36, true, o, c);
  if (t > 9.14) {
    const fade = gate(t, 9.14, 9.36, 9.67, 10.75);
    p.glow(x, y, 48, c[3], fade);
    for (let i = 0; i < 3; i++) {
      const u = seg(t, 9.14 + i * 0.19, 10.37 + i * 0.19);
      ripple(p, x, y, 40 * u, t * 3 + i, sin(u * PI) * 0.75, c);
    }
  }
}

import { fit, TAU, smooth, seg, rand, noise, noise2 } from "../../core/index.js";

export const meta = {
  name: "暗焰天罚",
  desc: "紫雾聚成星芒，四道暗焰从右上方依次轰落，将目标卷入空中，坠地后余焰渐熄。",
  tags: ["fire", "darkfireburst", "shadow", "pillar", "one-shot", "暗火", "紫焰", "击飞"],
  size: [384, 224], origin: [94, 162], duration: 5.8, fps: 30, loop: false, bg: "dark",
  options: {
    palette: ["#10091a", "#350945", "#650c87", "#9e18cd", "#dc28f8", "#ff80ff", "#ffceff", "#fffaff"],
    spread: 44, sparks: 1, seed: 39,
  },
  schema: {
    spread: { label: "火柱间距", min: 26, max: 48, step: 1, unit: "px" },
    sparks: { label: "飞火密度", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", type: "integer", min: 0, max: 99, step: 1 },
  },
};

const { cos, sin, abs, max } = Math;

function pool(p, c, x, y, radius, k) {
  p.glowLine(x - radius * 0.65, y, x + radius * 0.65, y, 21, c[3], k * 0.54);
  for (let i = 1; i <= 4; i++) {
    p.ellipse(x, y, radius / i, 0.16 * radius / i, c[i + 1], k * 0.38);
  }
}

function gather(p, c, t, o) {
  const aura = smooth(0, 0.55, t) * (1 - smooth(1.5, 2.04, t));
  pool(p, c, 0, 0, 45, smooth(0, 0.15, t) * (1 - smooth(0.55, 2, t)));
  if (aura > 0) {
    for (let i = 0; i < 82; i++) {
      const u = (t * 0.87 + rand(i, o.seed)) % 1;
      const a = i * 2.4 - u * 5;
      const r = (17 + 13 * rand(o.seed, i)) * (1 - u ** 4);
      const x = r * cos(a), y = 0.23 * r * sin(a) - u * 48;
      p.glow(x, y, 13, c[3], aura * sin(Math.PI * u) * 0.24);
      if (i < o.sparks * 30) p.line(x, y, x + 2 * sin(a), y - 2, c[4], aura * (1 - u));
    }
  }
  const k = smooth(0.86, 1.34, t) * (1 - smooth(2.26, 2.54, t));
  const flash = max(0, 1 - abs(t - 1.35) / 0.18);
  const y = -53 + smooth(2.18, 2.55, t) * 20;
  const x = 18 * smooth(2.2, 2.55, t);
  p.glow(x, y, 30 + 25 * flash, c[3], k + flash);
  p.glow(x, y, 9 + 14 * flash, c[6], 2 * k);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8 + (i % 2 ? t * 0.8 : 0);
    const r = (i % 2 ? 12 : i % 4 ? 14 : 31) * k;
    const w = (1.4 + flash * 3) * k;
    p.tri(x - sin(a) * w, y + cos(a) * w, x + sin(a) * w, y - cos(a) * w,
      x + r * cos(a), y + r * sin(a), c[i % 2 ? 5 : 7], k);
  }
}

// Advect the noise upwards and cut holes through the flame as it cools.
function flame(p, c, x, y, w, h, t, seed, k) {
  if (k <= 0 || h < 1) return;
  p.glow(x, y - h * 0.4, w * 2, c[4], k * 0.84);
  p.shade(x - w, y - h, x + w, y + 3, (X, Y, out) => {
    const v = (y - Y) / h, dy = Y * 0.14 + t * 11;
    const u = (X - x) / w + 0.17 * sin(dy + seed) * v;
    const d = 1 - u * u * 1.8 - v * v * 1.45 - 0.85 * max(0, -v * h / 3) - 0.3 * (1 - k);
    if (d < -0.45) return;
    const f = d + noise2(X * 0.16, dy, seed) * 0.65 + noise2(X * 0.4, dy * 2, seed) * 0.29;
    if (f < 0.18) return;
    out.a = k;
    out.c = c[f < 0.32 ? 3 : f < 0.5 ? 4 : f < 0.67 ? 5 : f < 0.91 ? 6 : 7];
  });
}

function strike(p, c, x, y, t, seed, sparks) {
  if (t < 0 || t > 1) return;
  const life = 1 - smooth(0.19, 0.55, t);
  const hit = 1 - seg(t, 0.03, 0.19);
  const height = (y + 154) * (1 - smooth(0.16, 0.48, t));
  pool(p, c, x, y, 39, 1 - smooth(0.17, 0.73, t));
  if (height > 0) {
    const slope = 0.29 + 0.16 * smooth(0.1, 0.44, t);
    const lit = Math.min(height, y + 133);
    p.glowLine(x, y, x + slope * lit, y - lit, 39, c[3], life * 1.3);
    for (let j = 0; j < height; j++) {
      const u = j / height, v = j * 0.068 - t * 17;
      const r = (9 + hit * 8 + (1 - hit) * 6 * noise(v, seed)) * (1 - u ** 8) * life;
      const X = x + j * slope + (1 - hit) * 6 * noise(v * 0.5, seed);
      const Y = y - j;
      for (let b = 0; b < 4; b++) {
        const w = r * (1.45 - 0.35 * b) + (1 - hit) * 4 * noise(v * 2 + b, seed);
        if (w > 0) p.line(X - w, Y, X + w, Y, c[3 + b], life * (0.44 + b * 0.18));
      }
    }
    p.glowLine(x, y, x + slope * lit, y - lit, 17, c[6], hit);
  }
  for (let i = 0; i < 22; i++) {
    const u = t / (0.19 + 0.44 * rand(seed, i));
    if (u >= 1) continue;
    const h = (1 - (1 - u) ** 3) * (21 + 105 * rand(i, seed));
    const X = x + 0.26 * h + (rand(i, seed, 1) - 0.5) * 45;
    const Y = y - h;
    p.line(X, Y, X - 5 * (1 - u), Y + 24 * (1 - u), c[5], 1 - u);
    if (i % 2 === 0) flame(p, c, X, Y, 7, 19, t, seed + i, sin(Math.PI * u));
  }
  for (let i = 0; i < 46 * sparks; i++) {
    const u = t / (0.43 + rand(seed, i) * 0.56);
    if (u >= 1) continue;
    const X = x + (rand(i, seed, 8) - 0.5) * 135 * u;
    const Y = y - (34 + rand(seed, i, 3) * 110) * u + 32 * u * u;
    p.line(X, Y, X - 1, Y + 2, c[4 + i % 4], 1 - u);
    p.glow(X, Y, 5, c[4], 1 - u);
  }
  flame(p, c, x, y, 19, 44, t, seed, 1 - smooth(0.18, 0.7, t));
}

function burn(p, c, t, o) {
  const flight = seg(t, 0, 0.96);
  const land = smooth(0.87, 1.04, t);
  const fade = 1 - smooth(2.2, 2.83, t);
  const x = 22 + 2 * o.spread + 42 * flight;
  const y = 14 + flight * 12 - 53 * 4 * flight * (1 - flight);
  const k = smooth(0, 0.33, t) * fade;
  pool(p, c, x, 26, 49, land * fade);
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12;
    const X = x + (15 + 16 * land) * cos(a);
    const Y = y + (15 - land * 11) * sin(a) - 8 * (1 - land) - 3 * sin(i * 8 + t * 6);
    const h = (23 + 14 * noise(4 * t, i)) * (1 - 0.55 * smooth(1, 1.6, t));
    flame(p, c, X, Y, 10, h * fade, t, i + o.seed, k);
  }
  for (let i = 0; i < 55 * o.sparks; i++) {
    const u = (t * 1.6 + rand(i, o.seed)) % 1;
    const X = x + (rand(o.seed, i) - 0.5) * (53 + 36 * u);
    const Y = y - u * (60 - land * 26);
    p.dot(X, Y, c[4 + i % 3], k * (1 - u));
    p.glow(X, Y, 5, c[4], k * (1 - u));
  }
}

export function draw(p, t, o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette, 8);
  if (t < 2.54) gather(p, c, t, o);
  for (let i = 0; i < 4; i++) {
    strike(p, c, 22 + i * o.spread, i * 7, t - 2.53 - i / 6, o.seed + i, o.sparks);
  }
  if (t > 2.93) burn(p, c, t - 2.93, o);
}

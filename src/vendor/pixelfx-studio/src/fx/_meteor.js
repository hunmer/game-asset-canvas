import { fit, rand, noise, mix, smooth, seg, TAU } from "../core/index.js";

// Landing order is independent of depth. Draw the back row first.
const sites = [
  [-30,-47,7], [-78,-29,6], [-39,-24,8], [12,-25,2], [72,-16,5],
  [-18,0,0], [65,23,3], [8,30,1], [-66,39,4],
];
const { sin, cos } = Math;

export function showerMeta(ice) {
  return {
    name: ice ? "九星陨落·冰晶" : "九星陨落·烈焰",
    desc: ice ? "九枚冰锥拖着霜雾斜坠，落地绽成冰簇，依次碎裂，冰屑与霜痕渐隐。" :
      "九颗燃烧的陨石拖着浓烟斜坠，爆出火浪和碎石，留下逐渐冷却的熔岩裂痕。",
    tags: ["meteor", "shower", "陨石雨", "范围", ...(ice ? ["ice","crystal"] : ["fire","lava"])],
    size: [400, 256], origin: [224, 167], duration: 9, fps: 30, loop: false, bg: "dark",
    options: {
      palette: ice ? ["#163663","#1153a6","#1585db","#21baff","#78dfff","#b6f2ff","#ffffff"] :
        ["#09080c","#483236","#892f16","#e9510e","#ff9725","#ffdb70","#fff8da"],
      count: 9, spread: 1, trail: 1, seed: 41,
    },
    schema: {
      count: { label: "坠落数量", type: "integer", min: 1, max: 9, step: 1 },
      spread: { label: "落点间距", min: 0.6, max: 1.1, step: 0.05 },
      trail: { label: ice ? "霜雾浓度" : "黑烟浓度", min: 0, max: 1.5, step: 0.1 },
      seed: { label: "种子", type: "integer", min: 0, max: 99, step: 1 },
    },
  };
}

// Smoke stays along the flight path and drifts after the head hits.
function fall(p, x, y, t, s, seed, c, ice, trail) {
  const head = Math.max(0, -t * 364);
  const slope = 0.41 - x * 0.0014;
  const life = ice ? 1.07 : 2.36;
  for (let i = 0; i < 102 && trail; i++) {
    const d = i * 2.1, age = t + d / 364;
    if (age < 0 || age >= life) continue;
    const f = age / life, w = 3 + 8 * f;
    const X = x - d * slope + noise(i * 0.19 + age, seed) * w + f * 10;
    const Y = y - d - f * 30;
    const k = (1 - f) * smooth(-151, -126, Y) * trail;
    if (!k) continue;
    const r = s * (3 + rand(i, seed) * 5 + f * 8);
    if (ice) {
      p.disc(X, Y, r, c[4], z => 0.18 * k * (1 - z));
      for (let j = 0; j < 6; j++) {
        const a = j * 1.8 + age * 3 + i;
        p.blend(X + r * cos(a), Y + r * sin(a), c[5], k * 0.58);
      }
    } else {
      p.disc(X, Y, r, mix(c[0], c[1], rand(i, seed) * 0.66), z => (1 - z * z) * k * 0.41);
      if (age < 0.14) {
        p.disc(X, Y, r * 0.72, c[i % 2 ? 3 : 4], 1 - age / 0.14);
        p.glow(X, Y, 10, c[3], 0.46 * (1 - age / 0.14));
      }
      if (i % 3 === 0) p.blend(X + r * sin(i), Y, c[4], k * 0.7);
    }
  }
  if (t >= 0 || y - head < -153) return;
  const X = x - head * slope, Y = y - head;
  const k = smooth(-153, -123, Y);
  p.glow(x, y, 44 * s, c[4], 0.78 * (1 - seg(head, 0, 64)));
  p.glow(X, Y, 14, c[4], k);
  if (ice) {
    const bx = X - slope * 27, by = Math.max(Y - 27, -165);
    p.tri(X, Y, bx - 4, by + 5, bx, by, c[2], k);
    p.tri(X, Y, bx, by, bx + 5, by + 3, c[4], k);
    p.line(X, Y, bx + 3, by + 3, c[6], k);
  } else {
    p.disc(X, Y, 7 * s, c[5], k);
    p.disc(X - 1, Y - 1, 5.8 * s, (d,a) => noise(a * 3 + d * 4 + t * 9, seed) > 0.35 ? c[3] : c[1], k);
    p.glow(X, Y + 5, 10, c[4], k);
  }
}

function ground(p, x, y, t, s, seed, c, ice) {
  const heat = 1 - smooth(3.75, 5.28, t);
  const fade = 1 - smooth(4.65, 6.12, t);
  const R = s * (ice ? 45 : 35) * (0.2 + 0.8 * (1 - (1 - seg(t, 0, 0.31)) ** 3));
  for (let i = 0; i < 70; i++) {
    const a = TAU * i / 70, dx = cos(a), dy = sin(a) * 0.56;
    const r = R * (0.47 + rand(seed, i) * 0.53);
    const v = rand(i, seed, 1);
    for (let j = 0; j < 11; j++) {
      const h = j / 11, d = r * h, bend = (rand(seed, i, j) - 0.5) * 3;
      const X = x + d * dx - bend * dy, Y = y + d * dy + bend * dx * 0.5;
      if (ice) {
        p.blend(X, Y, c[v > 0.52 ? 5 : 4], fade * (1 - h * 0.7) * (0.25 + 0.3 * heat));
        if (v > 0.54) p.blend(X + 1, Y, c[6], fade * 0.28);
      } else {
        p.blend(X, Y, c[0], fade * 0.68);
        if (h < v * v * heat) p.blend(X, Y, c[3 + j % 3], heat * (0.78 + 0.21 * sin(i + t * 7)));
      }
    }
  }
  if (!ice && heat) {
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + 0.25 * rand(i, seed);
      const r = R * (0.36 + 0.52 * rand(seed, i)) * heat;
      let X = x, Y = y;
      for (let j = 1; j <= 5; j++) {
        const D = r * j / 5, b = (rand(i, j, seed) - 0.5) * 5;
        const nx = x + D * cos(a) - b * sin(a), ny = y + (D * sin(a) + b * cos(a)) * 0.56;
        p.line(X, Y, nx, ny, c[j < 3 ? 4 : 3], heat * (1 - j * 0.09));
        X = nx; Y = ny;
      }
    }
  }
  p.glow(x, y, R, c[ice ? 4 : 3], heat * (ice ? 0.26 : 0.81));
  p.glow(x, y, 12 * s, c[5], heat * 0.78);
}

function scatter(p, x, y, t, s, seed, c, ice) {
  for (let i = 0; i < 50; i++) {
    const h = t / (0.45 + rand(seed, i) * (ice ? 1.13 : 0.82));
    if (h < 0 || h >= 1) continue;
    const a = i * 2.4, d = (18 + rand(i, seed) * 46) * s * h;
    const X = x + d * cos(a), Y = y + d * sin(a) * 0.52 - h * (1 - h) * (28 + 128 * rand(i, seed, 3));
    const k = 1 - h * h;
    if (ice) p.tri(X - 2, Y, X + 1, Y - 2, X + 1, Y + 1, c[3 + i % 3], k);
    else p.line(X, Y, X - 3 * cos(a) * k, Y + 3 * k, c[i % 4 ? 4 : 0], k);
    if (i % 4) p.glow(X, Y, 4, c[4], k * 0.65);
  }
}

export function shower(p, t, o, ice, impact) {
  const c = fit(o.palette, 7);
  for (const [dx, dy, index] of sites) {
    const age = t - 0.61 - index * 0.268;
    if (index >= o.count || age < -0.61 || age >= 6.12) continue;
    const x = dx * o.spread, y = dy * o.spread, s = 1 + dy * 0.004, seed = o.seed + index * 153;
    if (age >= 0) ground(p, x, y, age, s, seed, c, ice);
    if (age < 2.36) fall(p, x, y, age, s, seed, c, ice, o.trail);
    if (age < 0) continue;
    impact(p, x, y, age, s, seed, c);
    if (age < 1.6) scatter(p, x, y, age, s, seed, c, ice);
    if (ice && age >= 4) scatter(p, x, y, age - 4, s, seed, c, true);
    const flash = 1 - smooth(0.035, 0.31, age);
    p.glow(x, y - 5, 54 * s, c[4], flash * 1.9);
    p.glow(x, y - 5, 25 * s, c[6], flash * 1.8);
  }
}

// src/fx/ice/meteor-shower.js
import { rand as rand2, smooth as smooth2, mix as mix2 } from "pixelfx";

// src/fx/_meteor.js
import { fit, rand, noise, mix, smooth, seg, TAU } from "pixelfx";
var sites = [
  [-30, -47, 7],
  [-78, -29, 6],
  [-39, -24, 8],
  [12, -25, 2],
  [72, -16, 5],
  [-18, 0, 0],
  [65, 23, 3],
  [8, 30, 1],
  [-66, 39, 4]
];
var { sin, cos } = Math;
function showerMeta(ice) {
  return {
    name: ice ? "\u4E5D\u661F\u9668\u843D\xB7\u51B0\u6676" : "\u4E5D\u661F\u9668\u843D\xB7\u70C8\u7130",
    desc: ice ? "\u4E5D\u679A\u51B0\u9525\u62D6\u7740\u971C\u96FE\u659C\u5760\uFF0C\u843D\u5730\u7EFD\u6210\u51B0\u7C07\uFF0C\u4F9D\u6B21\u788E\u88C2\uFF0C\u51B0\u5C51\u4E0E\u971C\u75D5\u6E10\u9690\u3002" : "\u4E5D\u9897\u71C3\u70E7\u7684\u9668\u77F3\u62D6\u7740\u6D53\u70DF\u659C\u5760\uFF0C\u7206\u51FA\u706B\u6D6A\u548C\u788E\u77F3\uFF0C\u7559\u4E0B\u9010\u6E10\u51B7\u5374\u7684\u7194\u5CA9\u88C2\u75D5\u3002",
    tags: ["meteor", "shower", "\u9668\u77F3\u96E8", "\u8303\u56F4", ...ice ? ["ice", "crystal"] : ["fire", "lava"]],
    size: [400, 256],
    origin: [224, 167],
    duration: 9,
    fps: 30,
    loop: false,
    bg: "dark",
    options: {
      palette: ice ? ["#163663", "#1153a6", "#1585db", "#21baff", "#78dfff", "#b6f2ff", "#ffffff"] : ["#09080c", "#483236", "#892f16", "#e9510e", "#ff9725", "#ffdb70", "#fff8da"],
      count: 9,
      spread: 1,
      trail: 1,
      seed: 41
    },
    schema: {
      count: { label: "\u5760\u843D\u6570\u91CF", type: "integer", min: 1, max: 9, step: 1 },
      spread: { label: "\u843D\u70B9\u95F4\u8DDD", min: 0.6, max: 1.1, step: 0.05 },
      trail: { label: ice ? "\u971C\u96FE\u6D53\u5EA6" : "\u9ED1\u70DF\u6D53\u5EA6", min: 0, max: 1.5, step: 0.1 },
      seed: { label: "\u79CD\u5B50", type: "integer", min: 0, max: 99, step: 1 }
    }
  };
}
function fall(p, x, y, t, s, seed, c, ice, trail) {
  const head = Math.max(0, -t * 364);
  const slope = 0.41 - x * 14e-4;
  const life = ice ? 1.07 : 2.36;
  for (let i = 0; i < 102 && trail; i++) {
    const d = i * 2.1, age = t + d / 364;
    if (age < 0 || age >= life) continue;
    const f = age / life, w = 3 + 8 * f;
    const X2 = x - d * slope + noise(i * 0.19 + age, seed) * w + f * 10;
    const Y2 = y - d - f * 30;
    const k2 = (1 - f) * smooth(-151, -126, Y2) * trail;
    if (!k2) continue;
    const r = s * (3 + rand(i, seed) * 5 + f * 8);
    if (ice) {
      p.disc(X2, Y2, r, c[4], (z) => 0.18 * k2 * (1 - z));
      for (let j = 0; j < 6; j++) {
        const a = j * 1.8 + age * 3 + i;
        p.blend(X2 + r * cos(a), Y2 + r * sin(a), c[5], k2 * 0.58);
      }
    } else {
      p.disc(X2, Y2, r, mix(c[0], c[1], rand(i, seed) * 0.66), (z) => (1 - z * z) * k2 * 0.41);
      if (age < 0.14) {
        p.disc(X2, Y2, r * 0.72, c[i % 2 ? 3 : 4], 1 - age / 0.14);
        p.glow(X2, Y2, 10, c[3], 0.46 * (1 - age / 0.14));
      }
      if (i % 3 === 0) p.blend(X2 + r * sin(i), Y2, c[4], k2 * 0.7);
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
    p.disc(X - 1, Y - 1, 5.8 * s, (d, a) => noise(a * 3 + d * 4 + t * 9, seed) > 0.35 ? c[3] : c[1], k);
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
        X = nx;
        Y = ny;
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
function shower(p, t, o, ice, impact) {
  const c = fit(o.palette, 7);
  for (const [dx, dy, index] of sites) {
    const age = t - 0.61 - index * 0.268;
    if (index >= o.count || age < -0.61 || age >= 6.12) continue;
    const x = dx * o.spread, y = dy * o.spread, s = 1 + dy * 4e-3, seed = o.seed + index * 153;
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

// src/fx/ice/meteor-shower.js
var meta = showerMeta(true);
function cluster(p, x, y, t, s, seed, c) {
  if (t > 4.38) return;
  for (let i = 0; i < 11; i++) {
    const u = i * 5 % 11 / 5 - 1;
    const a = u * 1.28 + (rand2(seed, i) - 0.5) * 0.24;
    const k = smooth2(0, 0.18 + 0.2 * rand2(i, seed), t) * (1 - smooth2(4, 4.08 + 0.16 * rand2(seed, i), t));
    if (!k) continue;
    const dx = Math.sin(a), dy = -Math.cos(a);
    const r = s * k * (19 + rand2(i, seed, 2) * 16) * (1 - i * 0.034);
    const w = s * k * (3 + rand2(i, seed, 4) * 3);
    const X = x + 9 * u, Y = y - 5 + i * 0.56;
    const tx = X + dx * r, ty = Y + dy * r;
    const bx = X + dx * r * 0.72, by = Y + dy * r * 0.72;
    const shine = (0.5 + 0.5 * Math.sin(t * 4 + i)) ** 7;
    for (const side of [-1, 1]) {
      const px = bx + side * dy * w, py = by - side * dx * w;
      p.tri(X, Y, px, py, tx, ty, side < 0 ? c[1] : c[3]);
      p.tri(bx, by, px, py, tx, ty, side < 0 ? c[3] : c[5]);
    }
    p.line(X, Y, tx, ty, mix2(c[3], c[6], shine));
    p.glow(tx, ty, 8, c[4], 0.22 + shine * 0.56);
  }
  const flash = smooth2(3.89, 4.02, t) * (1 - smooth2(4.02, 4.38, t));
  p.glow(x, y - 12, 39 * s, c[5], flash * 2.2);
}
function draw(p, t, o) {
  shower(p, t, o, true, cluster);
}
export {
  draw,
  meta
};

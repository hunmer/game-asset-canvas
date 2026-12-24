import { fit, TAU, rand, seg, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "鲤跃龙门", desc: "双鲤交跃朱门，化作金鳞苍龙俯冲破阵。",
  tags: ["move", "koi", "dragon", "水", "one-shot"],
  size: [364, 242], origin: [54, 180], duration: 3.6, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 7, palette: ["#311530","#ae2436","#ff613d","#eda02f","#fff18a","#137394","#4fe8db","#ffffe5"] },
};
const raise = { ...READY, lean: -2, crouch: 0, fx: 4, fy: -43, bx: -11, by: -25 };
export const act = {
  target: { x: 224 },
  poses: [[0, READY], [0.3, { ...READY, crouch: 8, fx: -5, fy: -14 }],
    [0.59, { ...READY, lean: 5, fx: 19, fy: -22, bx: -8 }, "out"], [1.35, raise],
    [1.92, { ...raise, y: -7 }], [2.38, { ...READY, lean: 6, fx: 18, fy: -17, crouch: 7, ffx: 12 }],
    [3.2, READY], [3.6, READY]],
  hits: [{ t: 2.37, stop: 0.09, shake: 0.26, amp: 4, push: 3, straw: 25 }],
};

const { sin, cos, PI } = Math;
export function draw(p, t, o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette, 8), g = smooth(0.27, 0.98, t) * (1 - smooth(2, 2.8, t));
  const roof = -93 * g;
  if (g > 0) {
    for (const d of [-1, 1]) {
      const x = 111 + 32 * d;
      p.rect(x - 4, roof, 8, -roof, c[1], g);
      p.line(x - 2, roof, x - 2, 0, c[2], g);
      for (const y of [roof, roof + 14 * g, -6 * g]) p.rect(x - 5, y, 10, 4, c[3], g);
      p.line(111, roof + 13 * g, x + 9 * d, roof + 13 * g, c[4], g);
      p.beam(111, roof, x + 14 * d, roof - 7 * g, 6, c[1], g);
      p.line(111, roof - 3, x + 14 * d, roof - 7 * g - 3, c[4], g);
    }
    p.glow(111, roof + 14, 58, c[3], g * 0.53);
    p.rect(106, roof - 2, 10, 16, c[0], g);
    p.polyline([[111,roof],[115,roof+6],[111,roof+12],[107,roof+6],[111,roof]],c[4],g);
  }
  for (const side of [-1, 1]) {
    const u = (t - 0.42) / 1.16;
    if (u <= 0 || u > 1.17) continue;
    for (let i = 32; i >= 0; i--) {
      const v = u - i / 190;
      if (v < 0 || v > 1) continue;
      const x = 27 + v * 84 + side * 33 * sin(v * TAU) + sin(i / 5 + t * 13) * i / 10;
      const y = -v * 87 - 43 * sin(v * PI);
      const r = 1 + 5 * sin(PI * (i + 7) / 39);
      if (i === 32) p.tri(x, y, x - 7, y + 6, x + 7, y + 6, c[side > 0 ? 2 : 6]);
      p.circle(x, y, r, c[i % 13 < 4 ? 7 : side > 0 ? 2 : 5]);
      p.dot(x + r - 1, y, c[4]);
      if (!i) { p.circle(x, y - 1, 1.3, c[0]); p.glow(x, y, 16, c[6], 0.46); }
    }
  }
  const u = (t - 1.53) / 0.84;
  for (let i = 105; i >= 0; i--) {
    const v = u - i / 200;
    if (v < 0 || v > 1) continue;
    const x = 111 + 113 * v + 13 * sin(v * TAU * 1.7);
    const y = -87 - 86 * sin(v * PI) + 70 * v;
    const r = 2 + 7 * (1 - i / 106);
    p.circle(x, y, r, c[3]);
    p.circle(x, y - 1, r * 0.74, c[i % 9 < 2 ? 6 : 5]);
    if (i % 6 === 0) p.tri(x - r, y, x, y - r, x - r - 5, y - r - 5, c[4]);
    if (i === 0) {
      for (const d of [-1, 1]) {
        p.polyline([[x,y],[x-10,y+d*7],[x-14,y+d*15],[x-21,y+d*14]],c[4]);
        p.polyline([[x+10,y],[x+15,y+d*10],[x+5,y+d*14],[x-7,y+d*12]],c[7]);
      }
      p.ellipse(x + 6, y, 11, 7, c[3]); p.ellipse(x + 6, y - 2, 8, 4, c[4]);
      p.line(x + 3, y - 5, x + 8, y - 3, c[0]); p.dot(x + 6, y - 3, c[7]);
      p.glow(x, y, 29, c[3], 0.85);
    }
  }
  for (const [at, x, y] of [[0.43,27,0],[1.54,111,-87],[2.37,224,-16]]) {
    const q = t - at;
    if (q <= 0 || q > 1.1) continue;
    p.glow(x, y, 58, c[4], 2 * (1 - seg(q, 0, 0.3)));
    for (let i = 0; i < 92; i++) {
      const v = q / (0.43 + rand(o.seed,i) * 0.63);
      if (v >= 1) continue;
      const a = 2.4 * i, r = (1 - (1-v)**3) * (16 + rand(i,o.seed) * 48);
      const X = x + cos(a) * r, Y = y + sin(a) * r * 0.34 - 36 * sin(v * PI);
      p.line(X, Y, X + 4 * cos(a), Y - 2, c[4 + i % 4], 1 - v);
      p.glow(X, Y, 7, c[6], 0.5 * (1 - v));
    }
  }
}

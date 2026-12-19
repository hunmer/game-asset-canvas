import { READY, fit, smooth, seg, TAU, rand } from "../../core/index.js";

export const meta = {
  name: "绯岚旋舞", desc: "三道绯红涡流依次掠过，细碎的粉金火星在风眼交汇后向上盘旋。",
  tags: ["move", "one-shot", "particles", "绯岚旋舞", "vortex", "ember", "绯红", "涡流"],
  size: [342, 222], origin: [78, 156], duration: 3.9, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#330d3b", "#781351", "#af1866", "#f02b77", "#ff628c", "#ffa87e", "#ffe4ac", "#fff9f1"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.25, { ...READY, x: 0, y: 0, fx: 5, fy: -18, bx: 6, by: -17, crouch: 6 }],
    [0.71, { ...READY, x: 1, y: 0, fx: -7, fy: -39, bx: 9, by: -39, crouch: 0 }],
    [1.15, { ...READY, x: 2, y: -10, fx: -11, fy: -34, bx: 13, by: -35, ffy: -4, fby: -5 }],
    [1.63, { ...READY, x: 2, y: -15, fx: -12, fy: -27, bx: 15, by: -28 }],
    [1.97, { ...READY, x: 9, y: 0, fx: 16, fy: -26, bx: 13, by: -29, lean: 5, armsFront: true }],
    [2.61, { ...READY, x: 8, y: 0, fx: 14, fy: -28, bx: 11, by: -29 }],
    [2.9, { ...READY, x: 4, y: 0, fx: 7, fy: -32, bx: 8, by: -26 }],
    [3.33, { ...READY, x: 1, y: 0, fx: 8, fy: -19, bx: 5, by: -19, crouch: 5 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 2.27, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 2.57, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 2.87, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p, t, o) {
  const c = fit(o.palette, 8);
  for (let n = 0; n < 3; n++) {
    const h = t - act.hits[n].t;
    for (let i = 0; i < 460; i++) {
      const seed = rand(i, n, o.seed), spread = rand(i, 6) ** 3;
      const k = smooth(-2.26 + seed * 1.2, -.52, h) * (1 - smooth(.03, .32 + .64 * seed, h));
      if (!k) continue;
      const u = smooth(-1.9, 0, h), v = smooth(-.53, .07, h);
      const lift = smooth(0, .95, h);
      const a = n * TAU / 3 + 6 * t - seed * 3.9 + 3 * v + 4 * lift;
      const r = (12 + u * 67 + 19 * spread) * (1 - .93 * v) + 54 * lift;
      const x = 17 + 139 * u + r * cos(a) + 11 * spread * sin(19 * seed);
      const y = -28 - 36 * sin(PI * u) + .63 * r * sin(a) - 71 * lift + (spread - .4) * 25;
      const d = (.6 + 7 * (1 - seed) ** 2) * k;
      p.line(x, y, x + d * sin(a), y - d * cos(a), c[2 + i % 4], k);
      if (i % 3 === 0) p.glow(x, y, 8, c[3], k * .31);
      if (i % 17 === 0) p.circle(x, y, 1.35, c[6], k);
    }
    for (let j = 0; j < 144; j++) {
      const v = h / (.35 + .6 * rand(j, n));
      if (v <= 0 || v >= 1) continue;
      const b = 2.4 * j + 2 * v, r = (13 + 64 * rand(o.seed, j)) * Math.sqrt(v);
      const X = 156 + r * cos(b), Y = -23 + r * sin(b) * .62 - 37 * v;
      p.line(X, Y, X + 7 * (1-v) * sin(b), Y - 7 * (1-v) * cos(b), c[4 + j % 4], 1 - v);
      p.glow(X, Y, 5, c[4], .48 * (1 - v));
    }
  }
}

import { READY, fit, smooth, seg, TAU, rand } from "../../core/index.js";

export const meta = {
  name: "墨焰蚀流", desc: "墨紫烟丝分叉游走，朱红火屑两度穿过烟心，迸成炽热的飞灰。",
  tags: ["move", "one-shot", "particles", "墨焰蚀流", "ink", "smoke", "墨焰", "烟尘"],
  size: [342, 222], origin: [78, 156], duration: 3.85, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#170f2a", "#39204e", "#673075", "#a73669", "#eb344c", "#ff7547", "#ffce8c", "#fff4da"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.3, { ...READY, x: 0, y: 0, fx: 5, fy: -33, bx: 6, by: -33 }],
    [0.73, { ...READY, x: 0, y: 0, fx: -13, fy: -35, bx: 14, by: -35 }],
    [1.15, { ...READY, x: 0, y: 0, fx: -8, fy: -23, bx: 12, by: -37 }],
    [1.46, { ...READY, x: -4, y: 0, fx: -8, fy: -36, bx: 11, by: -23 }],
    [1.76, { ...READY, x: 9, y: 0, fx: 17, fy: -25, bx: -6, by: -28, lean: 5 }],
    [2, { ...READY, x: 6, y: 0, fx: 6, fy: -36, bx: 12, by: -22 }],
    [2.31, { ...READY, x: 11, y: 0, fx: 18, fy: -31, bx: -7, by: -19, lean: 5 }],
    [2.7, { ...READY, x: 1, y: 0, fx: -11, fy: -33, bx: 10, by: -35 }],
    [3.1, { ...READY, x: 0, y: 0, fx: 6, fy: -28, bx: 7, by: -28, armsFront: true }],
    [3.4, { ...READY, x: 0, y: 0, fx: 8, fy: -22, bx: 10, by: -21, lean: 5 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 1.74, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 2.3, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p, t, o) {
  const c = fit(o.palette, 8);
  for (let n = 0; n < 2; n++) {
    const age = t - act.hits[n].t, sign = n ? 1 : -1;
    for (let i = 0; i < 680; i++) {
      const b = rand(o.seed, i, n);
      const a = age + 1.63 - b * 1.56;
      const u = seg(a, 0, .68 + .41 * b);
      const v = smooth(.56, 1.94, a);
      const k = smooth(0, .23, a) * (1 - smooth(.58, 1.23 + b * .32, a));
      if (!k) continue;
      const r = (6 + 27 * v) * rand(i, 7);
      const angle = i * 2.4 + v * 5;
      const x = 10 + 147 * u + r * cos(angle) + 32 * v;
      const y = -29 - (25 + sign * 18) * sin(PI * u) + 16 * sin(9 * u + b * 6) * sin(PI * u)
        + r * sin(angle) - v * 74;
      if (i % 5 === 0) p.circle(x, y, 3 + 5 * v, c[i % 3], .26 * k);
      p.line(x, y, x - 5 * (1 - v), y + 4 * v, c[i % 7 ? 2 + i % 3 : 6], k);
      if (i % 4 === 0) p.glow(x, y, 7, c[3], .31 * k);
    }
    for (let i = 0; i < 245; i++) {
      const age2 = age - .16 * rand(i, 6);
      const u = age2 / (.31 + rand(o.seed, i) * 1.02);
      if (u <= 0 || u >= 1) continue;
      const a = TAU * rand(i, n), d = (1 - (1-u)**5) * (16 + 68 * rand(i, 8));
      const x = 156 + d * cos(a) + 9 * sin(12 * u + a);
      const y = -23 + d * .76 * sin(a) - 47 * u;
      p.line(x, y, x - 15 * cos(a) * (1-u)**4, y - 15 * sin(a) * (1-u)**4 + 3*u, c[4 + i%4], 1-u);
      if (i % 2) p.glow(x,y,8,c[4],.48*(1-u));
    }
  }
}

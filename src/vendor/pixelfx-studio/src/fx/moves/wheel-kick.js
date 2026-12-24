import { READY, poseAt, fit, seg, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "烈轮连踢",
  desc: "跃起三旋踢，火轮沿脚尖绽开，最后一击炸出金色飞焰。",
  tags: ["move", "one-shot", "wheel-kick", "烈轮连踢"],
  size: [276, 190], origin: [72, 143], duration: 2.1, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#510d2e", "#b81525", "#ff4920", "#ff9b10", "#ffe052", "#fffff0"], seed: 23 },
};

const { sin, cos } = Math;
const spin = { lean: -5, fx: -10, fy: -21, bx: 7, by: -29, ffx: 16, ffy: -20, fbx: -6, fby: -12, ghost: 1 };
const kicks = [0.56, 0.93, 1.3];
export const act = {
  target: { x: 105 },
  poses: [
    [0, READY], [0.18, { ...READY, crouch: 7, lean: 6 }],
    ...kicks.flatMap((t, i) => [
      [t - 0.2, { ...spin, yaw: Math.PI, x: 42 + 14 * i, y: -20 - i * 5, ffx: 8 }, "line"],
      [t, { ...spin, yaw: TAU, x: 68 + 7 * i, y: -11 - i * 4, ffy: -15 - i * 4 }, "line"],
      [t + 0.04, { ...spin, yaw: 0, x: 68 + 7 * i, y: -11 - i * 4 }, "snap"],
    ]),
    [1.52, { ...READY, x: 57, crouch: 7, ffx: 11, lean: 5 }], [2.1, { ...READY, x: 55 }],
  ],
  hits: kicks.map((t, i) => ({ t, stop: 0.055, shake: 0.16, amp: 2, push: i === 2 ? 4 : 1, straw: 13 })),
  dust: [{ t: 0.21, x: 0, n: 6 }, { t: 1.52, x: 57, n: 9 }],
};

export function draw(p, t, o) {
  const c = fit(o.palette, 6);
  for (const [i, hit] of kicks.entries()) {
    const u = (t - hit) / 0.37;
    if (u < -1 || u > 1.9) continue;
    for (let j = 0; j < 155; j++) {
      const v = j / 155, h = u - v * 0.83;
      if (h < -1 || h > 0.05) continue;
      const q = poseAt(act.poses, hit + h * 0.37);
      const a = h * TAU, r = (31 + i * 4) * (1 + 0.06 * sin(a * 9));
      const x = q.x + cos(a) * r, y = q.y - 17 + sin(a) * r * 0.79;
      const w = (1 - v) * (6 + sin(14 * a));
      p.circle(x, y, w + 1, c[1], 1 - v);
      p.circle(x, y, w, c[v > 0.4 ? 2 : 3], 1 - v);
      p.circle(x, y, w * 0.53, c[v > 0.2 ? 4 : 5], 1 - v);
      if (j % 6 === 0) p.glow(x, y, 19, c[2], 0.56 * (1 - v));
    }
    if (u < 0) continue;
    p.glow(99, -28 - 7 * i, 42, c[4], 2 * (1 - seg(u, 0, 0.65)));
    for (let j = 0; j < 40; j++) {
      const a = rand(j, o.seed, i) * 3.4 - 2;
      const d = Math.sqrt(u) * (11 + 43 * rand(o.seed, i, j));
      const X = 99 + d * cos(a), Y = -28 - 7 * i + d * sin(a) + 4 * u * u;
      p.line(X, Y, X - 9 * cos(a), Y - 8 * sin(a), c[2 + j % 4], 1 - u / 1.9);
    }
  }
}

import { READY, poseAt, fit, seg, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "霜刃滑步",
  desc: "左右压刃滑出交错冰轨，旋身急停，碎冰如浪沿地面绽开。",
  tags: ["move", "one-shot", "blade-skate", "霜刃滑步"],
  size: [376, 190], origin: [44, 139], duration: 2.5, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#132662", "#276fca", "#49aff9", "#71f2ff", "#caffff", "#ffffff"], seed: 23 },
};

const { sin, cos } = Math;
const left = { lean: 7, crouch: 6, fx: -8, fy: -18, bx: 15, by: -30, ffx: 9, fbx: -11, fby: -8, ghost: 1 };
const right = { lean: 5, crouch: 5, fx: 16, fy: -27, bx: -6, by: -18, ffx: -9, ffy: -9, fbx: 10, ghost: 1 };
export const act = {
  target: { x: 240 },
  poses: [
    [0, READY], [0.17, { ...left, x: -4 }],
    [0.44, { ...right, x: 45, y: -21 }, "line"],
    [0.76, { ...left, x: 99, y: 10 }, "line"],
    [1.04, { ...right, x: 151, y: -18 }, "line"],
    [1.26, { ...left, x: 198, y: 1, yaw: 1.4 }, "line"],
    [1.39, { ...READY, x: 206, lean: -7, crouch: 7, fx: -13, fy: -31, bx: 10, by: -22, ffx: 13 }],
    [1.76, { ...READY, x: 195, lean: -3 }], [2.5, { ...READY, x: 195 }],
  ],
  hits: [{ t: 1.39, shake: 0.19, amp: 2, stop: 0.07, push: 3, straw: 18 }],
  dust: [{ t: 1.33, x: 212, n: 9 }],
};

export function draw(p, t, o) {
  const c = fit(o.palette, 6);
  for (let i = 0; i < 245; i++) {
    const h = 0.16 + i / 200, age = t - h;
    if (age < 0 || age >= 0.94) continue;
    const q = poseAt(act.poses, h), k = 1 - age / 0.94;
    for (const s of [-1, 1]) {
      const x = q.x + s * 4, y = q.y + s * 3;
      p.line(x - 4, y, x + 4, y, c[2], k);
      p.line(x - 3, y - 1, x + 2, y - 1, c[5], k);
      if (i % 7 === 0) p.glow(x, y, 12, c[3], k * 0.5);
    }
    if (i % 3 === 0) {
      const X = q.x - 26 * age, Y = q.y - 93 * age * k * rand(i, o.seed);
      p.line(X, Y, X + 3, Y - 2, c[3 + i % 2], k);
    }
  }
  for (let i = 0; i < 16; i++) {
    const u = seg(t, 1.3 + i * 0.019, 2.08 + i * 0.024);
    if (u <= 0 || u >= 1) continue;
    const k = seg(u, 0, 0.22) * (1 - seg(u, 0.52, 1));
    const x = 209 + 5 * i, y = 6 * sin(i * 7);
    const h = k * (25 + 58 * sin(Math.PI * i / 16) + 24 * rand(o.seed, i));
    const X = x + h * 0.32, Y = y - h;
    p.tri(x - 9, y, x + 9, y, X, Y, c[1], k);
    p.tri(x - 9, y, x, y, X, Y, c[3], k);
    p.line(x - 9, y, X, Y, c[5], k);
    p.glow(X, Y, 13, c[3], k);
    for (let j = 0; j < 5; j++) {
      const a = TAU * rand(i, j, o.seed), dx = cos(a) * u * 36, dy = sin(a) * u * 31;
      p.line(X + dx, Y + dy, X + dx - 2, Y + dy + 5, c[4], 1 - u);
    }
  }
}

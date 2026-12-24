import { READY, poseAt, fit, seg, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "雷霆跳发",
  desc: "排球高抛，跃起挥臂扣发，电光沿球路分叉并在落点炸裂。",
  tags: ["move", "one-shot", "meteor-serve", "雷霆跳发"],
  size: [364, 236], origin: [55, 186], duration: 2.4, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#182062", "#4659f4", "#2fe0ff", "#ffe12e", "#ff9947", "#ffffff"], seed: 23 },
};

const { sin, cos } = Math;
const toss = { ...READY, fx: 1, fy: -33, bx: 9, by: -38 };
const hit = { x: 82, y: -58, lean: 5, fx: 15, fy: -37, bx: 3, by: -21, ffx: 5, ffy: -12, fbx: -7, fby: -10 };
export const act = {
  target: { x: 233 },
  poses: [
    [0, READY], [0.22, toss], [0.52, { ...READY, x: 17, crouch: 7, fx: -10, fy: -18 }],
    [0.83, { ...hit, x: 53, fx: -9, fy: -36, bx: 11, by: -38, lean: -3, ghost: 1 }, "out"],
    [1.02, hit], [1.14, { ...hit, x: 91, y: -44, fx: 16, fy: -16, lean: 8 }],
    [1.39, { ...READY, x: 113, crouch: 7 }, "in"], [2.4, { ...READY, x: 108 }],
  ],
  hits: [{ t: 1.36, amp: 3, shake: 0.28, stop: 0.1, push: 4, straw: 19 }],
  dust: [{ t: 0.57, x: 22, n: 7 }, { t: 1.39, x: 113, n: 6 }],
};

function ball(t) {
  if (t <= 0.22) {
    const q = poseAt(act.poses, t);
    return [q.bx, q.by - 7];
  }
  if (t < 1.02) {
    const v = (t - 0.22) / 0.8;
    return [9 + v * 91, -45 - 55 * v - 310 * v * (1 - v)];
  }
  const v = seg(t, 1.02, 1.36);
  return [100 + 133 * v, -100 + 79 * v];
}

export function draw(p, t, o) {
  if (t <= 0 || t >= 2.35) return;
  const c = fit(o.palette, 6), [x, y] = ball(t);
  if (t < 1.36) {
    p.glow(x, y, 24, c[2], 0.8);
    p.circle(x, y, 8, c[5]);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 9; j++) {
        const a = TAU * i / 3 + 8 * t + j * 0.12;
        p.circle(x + j * cos(a), y + j * sin(a), 1.5, c[i + 1]);
      }
    }
  }
  if (t < 1.02) return;
  const k = 1 - seg(t, 1.36, 1.67);
  if (k > 0) {
    p.glowLine(100, -100, x, y, 20, c[1], 1.6 * k);
    p.line(100, -100, x, y, c[5], k);
    for (let i = 0; i < 4; i++) {
      let X = 100, Y = -100;
      for (let j = 1; j <= 23; j++) {
        const v = j / 23, d = sin(v * Math.PI) * (rand(i, j, t * 30, o.seed) - 0.5) * 36;
        const A = 100 + (x - 100) * v - d * 0.55, B = -100 + (y + 100) * v + d;
        p.line(X, Y, A, B, c[i + 2], k);
        X = A; Y = B;
      }
    }
  }
  const u = seg(t, 1.36, 2.35);
  if (u <= 0) return;
  p.glow(x, y, 51, c[5], 3 * (1 - u) ** 7);
  for (let i = 0; i < 22; i++) {
    const a = TAU * i / 22, r = (33 + 33 * rand(i, o.seed)) * Math.sqrt(u);
    const dx = cos(a) * r, dy = sin(a) * r;
    p.polyline([[x + dx * 0.25, y + dy * 0.25], [x + dx * 0.47, y + dy * 0.51], [x + dx * 0.49 - 5, y + dy * 0.52], [x + dx, y + dy]], c[i % 2 ? 2 : 3], 1 - u);
  }
}

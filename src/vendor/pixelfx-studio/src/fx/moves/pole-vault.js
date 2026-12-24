import { READY, poseAt, fit, seg, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "撑杆越阵",
  desc: "长杆点地弯弓借力，飞越敌阵后转身反手横扫。",
  tags: ["move", "one-shot", "pole-vault", "撑杆越阵"],
  size: [324, 248], origin: [58, 191], duration: 2.35, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#2a1737", "#713265", "#e23e77", "#ff8031", "#ffda55", "#fffff0"], seed: 23 },
};

const { sin, cos } = Math;
const grip = { fx: 12, fy: -28, bx: 8, by: -21, lean: 4, ffx: 9, fbx: -8 };
const back = { ...READY, x: 171, yaw: Math.PI };
export const act = {
  target: { x: 122 },
  poses: [
    [0, grip], [0.28, { ...grip, x: 29, crouch: 6 }],
    [0.52, { ...grip, x: 57, y: -43, ffy: -16, fby: -6, ghost: 1 }, "line"],
    [0.81, { ...grip, x: 98, y: -92, fy: -16, by: -16, ffx: 15, ffy: -22, fby: -13 }, "out"],
    [1.05, { ...grip, x: 146, y: -72, yaw: 1.5, ffy: -9, fby: -14, ghost: 1 }, "line"],
    [1.32, { ...back, crouch: 6, fx: -8, fy: -33 }, "in"],
    [1.49, { ...back, lean: 6, fx: 18, fy: -24, bx: 10, by: -24 }, "in"],
    [1.73, { ...back, fy: -18, crouch: 5 }], [2.35, back],
  ],
  hits: [{ t: 1.49, stop: 0.09, amp: 3, shake: 0.2, push: -3, straw: 18 }],
  dust: [{ t: 0.3, x: 96, n: 9 }, { t: 1.32, x: 170, n: 8 }],
};

export function draw(p, t, o) {
  const c = fit(o.palette, 6), q = poseAt(act.poses, t);
  const k = seg(t, 0, 0.12) * (1 - seg(t, 1.8, 2.27));
  if (!k) return;
  const x = q.x + q.fx * cos(q.yaw), y = q.y + q.fy;
  const a = -1.48 - 2.02 * seg(t, 1.26, 1.55) - 0.31 * seg(t, 1.55, 2.14);
  const lift = seg(t, 0.85, 1.16);
  const X = 96 + lift * (x + 78 * cos(a) - 96), Y = lift * (y + 78 * sin(a));
  const bend = 21 * sin(Math.PI * seg(t, 0.26, 0.83));
  for (let i = -20; i <= 120; i++) {
    const u = i / 120, A = x + (X - x) * u - bend * sin(u * Math.PI), B = y + (Y - y) * u;
    p.circle(A, B, 2.1, c[i > 104 || i < -8 ? 3 : 1], k);
    p.circle(A, B, 0.9, c[i % 16 < 4 ? 5 : 4], k);
  }
  p.glow(X, Y, 23, c[3], k);
  for (let i = 0; i < 140; i++) {
    const u = i / 140, h = t - u * 0.36;
    if (h < 1.26 || h > 1.58) continue;
    const b = -1.48 - 2.02 * seg(h, 1.26, 1.55);
    p.circle(158 + 75 * cos(b), -24 + 74 * sin(b), 9 * (1 - u), c[u < 0.2 ? 4 : 2], 1 - u);
  }
  const v = seg(t, 1.49, 2.1);
  if (v <= 0 || v >= 1) return;
  p.glow(120, -24, 48, c[4], 3 * (1 - v) ** 5);
  for (let i = 0; i < 53; i++) {
    const b = TAU * i / 53, r = (11 + 48 * rand(i, o.seed)) * Math.sqrt(v);
    p.line(120 + r * cos(b), -24 + r * sin(b), 120 + r * 0.6 * cos(b), -24 + r * 0.6 * sin(b), c[2 + i % 4], 1 - v);
  }
}

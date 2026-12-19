import { READY, poseAt, fit, seg, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "锚链飞渡",
  desc: "抛锚钩住高处，借链摆荡后凌空踢出金色冲击。",
  tags: ["move", "one-shot", "chain-vault", "锚链飞渡"],
  size: [352, 222], origin: [55, 174], duration: 2.3, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#181835", "#52466a", "#c77526", "#ffaa25", "#ffe479", "#fffff6"], seed: 23 },
};

const { sin, cos } = Math;
const hang = { fx: 4, fy: -42, bx: 7, by: -35, ffx: 5, ffy: -12, fbx: -9, fby: -9, ghost: 1 };
const kick = { lean: -6, fx: -12, fy: -24, bx: 7, by: -30, ffx: 17, ffy: -20, fbx: -7, fby: -11 };
export const act = {
  target: { x: 220 },
  poses: [
    [0, READY], [0.18, { ...READY, crouch: 7, fx: -9, fy: -26 }],
    [0.28, { ...READY, fx: 12, fy: -38, lean: 3 }],
    [0.5, { ...hang, x: 13, y: -39, fx: 11, fy: -38 }],
    [0.74, { ...hang, x: 53, y: -17, fx: 8 }, "in"],
    [0.88, { ...hang, x: 100, y: -9, ffx: 12 }, "line"],
    [1.04, { ...hang, x: 147, y: -23, fx: -7, ffx: 14 }, "line"],
    [1.18, { ...kick, x: 179, y: -37, ghost: 1 }, "line"],
    [1.34, { ...kick, x: 194, y: -12 }, "in"],
    [1.52, { ...READY, x: 181, crouch: 8, lean: 6 }],
    [1.8, { ...READY, x: 178 }], [2.3, { ...READY, x: 178 }],
  ],
  hits: [{ t: 1.34, stop: 0.09, shake: 0.21, amp: 3, push: 3.5, straw: 24 }],
  dust: [{ t: 0.31, x: 0, n: 7 }, { t: 1.52, x: 181, n: 9 }],
};

export function draw(p, t, o) {
  const c = fit(o.palette, 6), q = poseAt(act.poses, t);
  if (t > 0.19 && t < 1.44) {
    const shoot = seg(t, 0.19, 0.4), reel = seg(t, 1.08, 1.43);
    const hx = q.x + q.fx, hy = q.y + q.fy;
    const x = hx + (100 - hx) * shoot, y = hy + (-132 - hy) * shoot;
    const n = Math.ceil(Math.hypot(x - hx, y - hy) * (1 - reel) / 6);
    for (let i = 0; i < n; i++) {
      const u = i / n * (1 - reel), X = x + (hx - x) * u, Y = y + (hy - y) * u;
      p.ring(X, Y, 3.6, 2, c[0]);
      p.ring(X, Y, 2.8, 1.4, c[i % 2 ? 3 : 4]);
      p.dot(X - 1, Y - 2, c[5]);
    }
    const k = 1 - reel;
    p.glow(x, y, 29, c[3], k);
    p.ring(x, y, 6, 2, c[4], k);
    for (const s of [-1, 1]) {
      p.line(x, y - 14, x + s * 13, y, c[5], k);
      p.tri(x + s * 15, y - 6, x + s * 13, y + 4, x + s * 4, y + 2, c[3], k);
    }
  }
  for (let i = 1; i <= 50; i++) {
    const h = t - i / 110;
    if (h < 0.5 || h > 1.35) continue;
    const b = poseAt(act.poses, h), x = b.x + b.ffx, y = b.y + b.ffy;
    p.circle(x, y, 5 - i / 11, c[i < 12 ? 5 : 3], 1 - i / 50);
    if (i % 3 === 0) p.glow(x, y, 15, c[3], 0.48 * (1 - i / 50));
  }
  const u = seg(t, 1.34, 2.04);
  if (u <= 0 || u >= 1) return;
  p.glow(213, -32, 50, c[4], 3 * (1 - u) ** 4);
  p.ring(213, -32, 40 * u ** 0.45, 3 * (1 - u), c[4], 1 - u);
  for (let i = 0; i < 60; i++) {
    const a = TAU * i / 60, r = (12 + 65 * rand(i, o.seed)) * Math.sqrt(u);
    p.line(213 + r * cos(a), -32 + r * sin(a), 213 + 0.78 * r * cos(a), -32 + 0.78 * r * sin(a), c[2 + i % 4], 1 - u);
  }
}

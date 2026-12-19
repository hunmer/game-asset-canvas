import { READY, poseAt, fit, seg, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "螺钻突袭",
  desc: "腾空蓄力，青紫螺纹在拳前凝成钻头，斜坠凿穿地面，抛起碎岩。",
  tags: ["move", "one-shot", "drill-dive", "螺钻突袭"],
  size: [344, 244], origin: [65, 201], duration: 2.2, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#160e30", "#6121bb", "#ba52fa", "#28bdeb", "#49fff5", "#ffffff"], seed: 23 },
};

const { sin, cos } = Math;
const dive = { lean: 9, fx: 18, fy: -16, bx: 15, by: -19, ffx: -6, ffy: -10, fbx: -13, fby: -17, ghost: 1 };
export const act = {
  target: { x: 177 },
  poses: [
    [0, READY], [0.17, { ...READY, crouch: 8, lean: 6 }],
    [0.53, { ...READY, x: 22, y: -103, fx: -9, fy: -32, ffy: -13, fby: -8, ghost: 1 }, "out"],
    [0.86, { ...dive, x: 24, y: -96 }],
    [1.24, { ...dive, x: 140, y: -15 }, "in"],
    [1.33, { ...READY, x: 148, crouch: 8, lean: 8, fx: 16, fy: -10 }],
    [1.64, { ...READY, x: 134, crouch: 5 }], [2.2, { ...READY, x: 134 }],
  ],
  hits: [{ t: 1.24, amp: 4, shake: 0.24, stop: 0.11, push: 4, straw: 28 }],
  dust: [{ t: 0.2, x: 2, n: 8 }, { t: 1.25, x: 179, n: 16 }],
};

export function draw(p, t, o) {
  const c = fit(o.palette, 6), q = poseAt(act.poses, t);
  if (t > 0.16 && t < 0.76) {
    for (let i = 0; i < 38; i++) {
      const u = seg(t, 0.16, 0.76), x = 44 * (rand(i, o.seed) - 0.5) + 18 * u;
      const y = -u * (30 + 105 * rand(o.seed, i));
      p.line(x, y, x - 2, y + 17, c[2 + i % 3], sin(Math.PI * u));
    }
  }
  const k = seg(t, 0.47, 0.85) * (1 - seg(t, 1.24, 1.4));
  if (k > 0) {
    const x = q.x + 15, y = q.y - 19;
    p.glowLine(x, y, x + 39, y + 27, 32, c[1], k * 1.8);
    for (let i = 0; i < 230; i++) {
      const v = i / 230, w = 22 * k * (1 - v);
      const X = x + 40 * v * k, Y = y + 28 * v * k;
      p.line(X - 0.57 * w, Y + 0.82 * w, X + 0.57 * w, Y - 0.82 * w, c[1], k);
    }
    for (let i = 0; i < 570; i++) {
      const v = i / 570, a = v * TAU * 5 - t * 38, w = 22 * k * (1 - v);
      const X = x + 40 * v * k - 0.57 * w * cos(a), Y = y + 28 * v * k + 0.82 * w * cos(a);
      p.circle(X, Y, 2, c[sin(a) > 0 ? 4 : 2], k);
      if (i % 12 === 0) p.glow(X, Y, 8, c[3], k * 0.54);
    }
    p.glow(x + 40 * k, y + 28 * k, 15, c[5], k * 1.8);
  }
  const u = seg(t, 1.24, 2.19);
  if (u <= 0 || u >= 1) return;
  p.glow(187, -6, 40, c[4], 3 * (1 - u) ** 6);
  for (let i = 0; i < 108; i++) {
    const dx = (rand(i, o.seed) - 0.5) * 164, h = 25 + rand(o.seed, i) * 99;
    const x = 187 + dx * Math.sqrt(u), y = -4 * h * u * (1 - u);
    if (i % 3) p.line(x, y, x - dx * 0.1, y + 17 * (1 - u), c[2 + i % 4], 1 - u);
    else {
      p.tri(x - 5, y, x + 3, y - 6, x + 4, y + 5, c[0], 1 - u);
      p.line(x - 5, y, x + 3, y - 6, c[4], 1 - u);
    }
  }
}

import { READY, poseAt, fit, seg, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "电轨飞板",
  desc: "踏上霓虹电轨高速磨滑，腾身翻板，借旋转板刃轰击目标。",
  tags: ["move", "one-shot", "rail-grind", "电轨飞板"],
  size: [366, 198], origin: [56, 145], duration: 2.3, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#0d1b39", "#593cec", "#ec36ce", "#13aaff", "#6bffff", "#ffffff"], seed: 23 },
};

const { sin, cos } = Math;
const ride = { lean: 6, crouch: 6, fx: -7, fy: -18, bx: 14, by: -27, ffx: 10, fbx: -10, turn: 1.4, ghost: 1 };
export const act = {
  target: { x: 234 },
  poses: [
    [0, READY], [0.19, { ...ride, x: 2 }], [0.4, { ...ride, x: 31, y: -25 }, "out"],
    [0.83, { ...ride, x: 128, y: -32, lean: -4, fx: -14, fy: -29, bx: 6 }, "line"],
    [1.03, { ...ride, x: 167, y: -36, crouch: 8 }, "line"],
    [1.26, { ...ride, x: 185, y: -69, yaw: 3.14, ffy: -13, fby: -8 }, "out"],
    [1.52, { ...ride, x: 202, y: -31, yaw: TAU, ffx: 14, ffy: -16 }, "in"],
    [1.76, { ...READY, x: 183, crouch: 7 }], [2.3, { ...READY, x: 181 }],
  ],
  hits: [{ t: 1.52, stop: 0.1, shake: 0.24, amp: 3, push: 3.5, straw: 17 }],
  dust: [{ t: 1.76, x: 183, n: 8 }],
};

export function draw(p, t, o) {
  if (t <= 0 || t >= 2.26) return;
  const c = fit(o.palette, 6), q = poseAt(act.poses, t);
  const rail = seg(t, 0.05, 0.35) * (1 - seg(t, 1.05, 1.54));
  if (rail > 0) {
    for (let i = 0; i < 8; i++) {
      const x = 21 + 20 * i;
      p.line(x, -15 - i * 1.6, x - 8, 0, c[1], rail);
      p.line(x, -15 - i * 1.6, x + 8, 0, c[1], rail);
    }
    p.glowLine(12, -15, 175, -28, 14, c[1], rail);
    for (let i = 0; i < 4; i++) p.line(12, -15 + i, 175, -28 + i, c[5 - i], rail);
  }
  for (let i = 0; i < 96; i++) {
    const h = 0.39 + 0.66 * rand(o.seed, i), u = (t - h) / 0.44;
    if (u <= 0 || u >= 1) continue;
    const b = poseAt(act.poses, h), x = b.x - u * 61, y = b.y + 7 - sin(u * 3.14) * rand(i, o.seed) * 35;
    p.line(x, y, x + 12, y + 2, c[2 + i % 4], 1 - u);
  }
  const flip = seg(t, 1.03, 1.52), a = -0.08 + flip * TAU * 1.92;
  const x = q.x + 24 * flip - 45 * seg(t, 1.52, 1.88), y = q.y + 4 + sin(flip * Math.PI) * 26;
  const k = seg(t, 0, 0.17) * (1 - seg(t, 1.54, 1.89));
  for (let i = -24; i <= 24; i++) {
    const h = 6 * (i / 24) ** 6, X = x + i * cos(a) + h * sin(a), Y = y + i * sin(a) - h * cos(a);
    p.circle(X, Y, 3.5, c[1], k);
    p.circle(X, Y, 1.5, c[i % 7 ? 4 : 2], k);
    if (i % 8 === 0) p.glow(X, Y, 13, c[3], k);
  }
  const u = seg(t, 1.52, 2.25);
  if (u <= 0 || u >= 1) return;
  p.glow(235, -30, 43, c[4], 3 * (1 - u) ** 5);
  for (let j = 0; j < 4; j++) {
    const pts = [];
    for (let i = 0; i <= 6; i++) {
      const b = TAU * i / 6 + j + u, r = 63 * Math.sqrt(u) * (1 - 0.19 * j);
      pts.push([235 + r * cos(b), -30 + r * sin(b)]);
    }
    p.polyline(pts, c[2 + j], 1 - u);
  }
}

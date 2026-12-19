import { READY, poseAt, fit, seg, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "犀角冲阵",
  desc: "双角蓄起赤金热流，低身破阵后猛抬双角将敌人顶飞。",
  tags: ["move", "one-shot", "bull-charge", "犀角冲阵"],
  size: [346, 185], origin: [76, 147], duration: 2.16, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#261523", "#9d2023", "#ff421a", "#ff9f19", "#ffe183", "#fffffd"], seed: 23 },
};

const { sin, cos } = Math;
const low = { lean: 11, crouch: 7, fx: 12, fy: -19, bx: 15, by: -19, ffx: 10, fbx: -9, hy: 2 };
export const act = {
  target: { x: 190 },
  poses: [
    [0, READY], [0.34, { ...low, x: -8 }], [0.58, { ...low, x: -13, fbx: -12 }],
    [0.78, { ...low, x: 56, ghost: 1, ffy: -9 }, "line"],
    [1, { ...low, x: 145, ghost: 1, fby: -10 }, "line"],
    [1.14, { ...READY, x: 161, y: -11, lean: -4, fx: 6, fy: -39, bx: 7, by: -38 }, "out"],
    [1.38, { ...low, x: 165, lean: 5 }], [2.16, { ...READY, x: 153 }],
  ],
  hits: [{ t: 1.05, stop: 0.11, shake: 0.26, amp: 4, push: 6, straw: 34 }],
  dust: [0.58, 0.76, 0.92, 1.35].map((t, i) => ({ t, x: [-8, 44, 98, 163][i], dir: -1, n: 9 })),
};

export function draw(p, t, o) {
  if (t <= 0 || t >= 2.12) return;
  const c = fit(o.palette, 6), q = poseAt(act.poses, t);
  const k = seg(t, 0.07, 0.49) * (1 - seg(t, 1.15, 1.51));
  const lift = seg(t, 1, 1.14);
  for (const s of [-1, 1]) {
    const x = q.x + 12, y = q.y - 18 + s * 6;
    for (let i = 0; i <= 64 && k > 0; i++) {
      const u = i / 64, a = lift * 1.11;
      const dx = 44 * u * k, dy = s * 12 * sin(u * TAU / 2) - 8 * u * u;
      const X = x + dx * cos(a) + dy * sin(a), Y = y - dx * sin(a) + dy * cos(a);
      const w = (1 - u) * 7 * k;
      p.circle(X, Y, w + 1, c[1], k);
      p.circle(X, Y, w, c[i % 10 < 3 ? 2 : 3], k);
      p.circle(X, Y - w * 0.45, w * 0.4, c[4], k);
      if (i % 10 === 0) p.glow(X, Y, 13, c[2], k);
    }
  }
  for (let i = 0; i < 55; i++) {
    const h = 0.57 + rand(i, o.seed) * 0.49, u = (t - h) / 0.38;
    if (u < 0 || u > 1) continue;
    const x = poseAt(act.poses, h).x - 34 * u, y = -rand(o.seed, i) * 34;
    p.line(x, y, x + 40, y + sin(i) * 4, c[2 + i % 3], 1 - u);
  }
  const u = seg(t, 1.05, 2.11);
  if (u <= 0 || u >= 1) return;
  p.glow(188, -22, 48, c[4], 3 * (1 - u) ** 7);
  for (let i = 0; i < 72; i++) {
    const x = 185 + (rand(o.seed, i) - 0.47) * 138 * Math.sqrt(u);
    const y = -8 - (29 + 95 * rand(i, o.seed)) * 4 * u * (1 - u);
    p.tri(x - 2, y, x, y - 14 * (1 - u), x + 3, y + 3, c[i % 6], 1 - u);
  }
}

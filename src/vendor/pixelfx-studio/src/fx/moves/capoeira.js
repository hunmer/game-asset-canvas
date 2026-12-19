import { READY, poseAt, fit, seg, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "风车定格",
  desc: "俯身撑地，双腿贴地轮扫，节拍光谱随定格骤然炸开。",
  tags: ["move", "one-shot", "capoeira", "风车定格"],
  size: [284, 166], origin: [66, 117], duration: 2.4, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#162138", "#207963", "#23ec8b", "#ebff42", "#ff4eca", "#ffffff"], seed: 23 },
};

const { sin, cos } = Math;
const low = { lean: 12, crouch: 10, fx: 12, fy: -4, bx: 5, by: -5, ffx: -15, ffy: -9, fbx: 14, fby: -6 };
const hold = { ...low, x: 80, lean: 14, ffx: -9, ffy: -24, fbx: 16, fby: -14, bx: 10, by: -29 };
export const act = {
  target: { x: 117 },
  poses: [
    [0, READY], [0.22, { ...READY, x: 21, fx: -11, fy: -26, lean: 2, crouch: 6 }],
    [0.42, { ...low, x: 44 }],
    [0.65, { ...low, x: 55, yaw: Math.PI, ffy: -15 }, "line"],
    [0.88, { ...low, x: 68, yaw: TAU, fby: -15 }, "line"],
    [1.12, { ...low, x: 76, yaw: TAU * 1.5, ffy: -13 }, "line"],
    [1.32, { ...low, x: 80, yaw: TAU * 2 }, "line"],
    [1.4, hold, "snap"], [1.83, hold],
    [2, { ...READY, x: 75, crouch: 7 }], [2.4, { ...READY, x: 75 }],
  ],
  hits: [0.86, 1.37].map(t => ({ t, amp: 2, stop: 0.07, shake: 0.15, push: 2, straw: 13 })),
};

export function draw(p, t, o) {
  if (t <= 0 || t >= 2.31) return;
  const c = fit(o.palette, 6), q = poseAt(act.poses, t);
  const k = seg(t, 0.12, 0.41) * (1 - seg(t, 1.82, 2.3));
  for (let i = 0; i < 288; i++) {
    const a = TAU * i / 288, x = q.x + 57 * cos(a), y = 16 * sin(a);
    p.dot(x, y, c[3], k);
    if (i % 8) continue;
    const h = (4 + 25 * rand(o.seed, i)) * (t < 1.4 ? 0.5 + 0.5 * sin(i + 21 * t) : 1);
    for (let j = 0; j < h; j += 3) p.line(x - 1, y - j, x + 1, y - j, c[j < 12 ? 2 : 4], k);
  }
  for (let j = 0; j < 160; j++) {
    const v = j / 160, h = t - 0.31 * v;
    if (h < 0.39 || h > 1.41) continue;
    for (const s of [-1, 1]) {
      const a = (h - 0.42) * 14, X = q.x + s * 41 * cos(a), Y = -8 + s * 12 * sin(a);
      p.circle(X, Y, 5 * (1 - v), c[s > 0 ? 2 : 4], 1 - v);
      if (j % 5 === 0) p.glow(X, Y, 12, c[3], 0.38 * (1 - v));
    }
  }
  const u = seg(t, 1.37, 2.28);
  if (u <= 0 || u >= 1) return;
  const r = 44 + 27 * Math.sqrt(u);
  for (const s of [-1, 1]) {
    for (const d of [-1, 1]) {
      const x = 81 + s * r, y = -17 + d * 0.51 * r;
      p.polyline([[x - 17 * s, y], [x, y], [x, y - 14 * d]], c[5], 1 - u);
      p.glow(x, y, 15, c[2], 1 - u);
    }
  }
  p.glow(114, -13, 39, c[3], 3 * (1 - u) ** 8);
}

import { READY, posed, poseAt, fit, seg, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "残像摆拳",
  desc: "两次闪身避拳，青橙分身绕至两翼，同时摆拳夹击。",
  tags: ["move", "one-shot", "echo-boxing", "残像摆拳"],
  size: [302, 174], origin: [66, 121], duration: 2.3, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#281632", "#1672f5", "#42faff", "#ed461e", "#ffb226", "#ffffee"], seed: 23 },
};

const { sin, cos } = Math;
const guard = { ...READY, fx: 8, fy: -32, bx: 10, by: -30, crouch: 4 };
const hook = { lean: 6, crouch: 4, fx: 19, fy: -25, bx: 9, by: -28, ffx: 11, fbx: -8, armsFront: true };
export const act = {
  target: { x: 114 },
  poses: [
    [0, guard], [0.24, { ...guard, x: -13, lean: -7, fx: -2, crouch: 8, ghost: 1 }],
    [0.41, { ...guard, x: 15, lean: 5 }], [0.62, { ...guard, x: 33, lean: 8, crouch: 10, ghost: 1 }],
    [0.86, { ...guard, x: 48, fx: -11, fy: -22, twist: 7 }],
    [1.04, { ...hook, x: 83, ghost: 1 }, "in"],
    [1.21, { ...guard, x: 72, bx: -8, by: -22 }],
    [1.43, { ...hook, x: 88, bx: 19, fx: 8, twist: -7 }, "in"],
    [1.7, { ...guard, x: 73 }], [2.3, { ...READY, x: 61 }],
  ],
  hits: [1.04, 1.43].map(t => ({ t, amp: 3, shake: 0.2, stop: 0.08, push: 2, straw: 17 })),
};

function glove(p, c, x, y, s, b, k) {
  p.beam(x - s * 12, y + 3, x, y, 8, c[b], k);
  p.circle(x, y, 8, c[b], k);
  p.circle(x + s * 2, y - 2, 5, c[b + 1], k);
  p.line(x, y - 5, x + s * 3, y - 4, c[5], k);
  p.glow(x, y, 17, c[b + 1], k);
}

export function draw(p, t, o) {
  if (t <= 0 || t >= 2.25) return;
  const c = fit(o.palette, 6);
  for (const [i, hit] of [0.24, 0.62].entries()) {
    const k = 1 - Math.abs(t - hit) / 0.18;
    if (k <= 0) continue;
    const x = 94 - k * (86 - 34 * i), y = -37 + 4 * i;
    p.glowLine(x, y, 100, y, 8, c[3], k);
    glove(p, c, x, y, -1, 3, k);
  }
  for (const hit of [1.04, 1.43]) {
    const u = (t - hit) / 0.29;
    if (u < -1 || u > 2.7) continue;
    for (const s of [-1, 1]) {
      const b = s > 0 ? 1 : 3, k = 1 - Math.abs(u);
      if (k > 0) {
        const x = 114 - s * (31 + 39 * (1 - k));
        const body = posed(poseAt(act.poses, 0.86 + 0.18 * k));
        for (let j = 0; j < body.n; j++) {
          p.dot(x + s * body.xs[j], body.ys[j] - 8, c[body.ink[j] ? b : b + 1], 0.73 * k);
        }
        for (let j = 0; j < 47; j++) {
          const v = j / 47, X = x + s * (24 - 39 * v), Y = -31 + s * 18 * sin(v * Math.PI);
          p.circle(X, Y, 5 * (1 - v), c[b + 1], k * (1 - v));
        }
        glove(p, c, x + s * 24, -31, s, b, k);
      }
    }
    if (u < 0) continue;
    const v = u / 2.7;
    p.glow(114, -31, 44, c[5], 2.7 * (1 - v) ** 8);
    for (let i = 0; i < 52; i++) {
      const a = TAU * rand(i, o.seed), r = (18 + 58 * rand(o.seed, i)) * Math.sqrt(v);
      const x = 114 + r * cos(a), y = -31 + r * sin(a);
      p.line(x, y, x - 12 * cos(a), y - 12 * sin(a), c[cos(a) > 0 ? 2 : 4], 1 - v);
    }
  }
}

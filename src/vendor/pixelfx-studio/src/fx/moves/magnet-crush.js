import { READY, poseAt, fit, seg, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "磁极合葬",
  desc: "张臂唤出两枚悬浮磁石，红蓝电弧交织，合掌夹击引爆磁暴。",
  tags: ["move", "one-shot", "magnet-crush", "磁极合葬"],
  size: [308, 184], origin: [54, 127], duration: 2.4, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#151735", "#ff2458", "#ffa676", "#138aff", "#56f8ff", "#ffffff"], seed: 23 },
};

const { sin, cos } = Math;
const open = { x: 8, fx: -16, fy: -31, bx: 16, by: -31, turn: 1.5, ffx: 9, fbx: -9 };
const close = { ...READY, x: 16, lean: 5, crouch: 5, fx: 18, fy: -24, bx: 17, by: -24, armsFront: true };
export const act = {
  target: { x: 123 },
  poses: [
    [0, READY], [0.29, { ...READY, crouch: 6, fy: -26, by: -26 }],
    [0.59, open, "out"], [1.02, { ...open, fy: -37, by: -37, lean: -1 }],
    [1.22, close, "in"], [1.58, { ...close, lean: 4 }], [2.4, READY],
  ],
  hits: [{ t: 1.22, stop: 0.14, amp: 4, shake: 0.28, push: 1.6, straw: 30 }],
};

export function draw(p, t, o) {
  const c = fit(o.palette, 6), q = poseAt(act.poses, t);
  const k = seg(t, 0.22, 0.52) * (1 - seg(t, 1.22, 1.37));
  const u = seg(t, 1.22, 2.35);
  for (const s of [-1, 1]) {
    const b = s < 0 ? 1 : 3;
    if (k > 0) {
      const x = 123 + s * (15 + 55 * (1 - seg(t, 1, 1.22) ** 2));
      const y = -29 + 4 * sin(t * 9 + s) - 47 * (1 - k);
      p.glow(q.x + (s < 0 ? q.fx : q.bx), q.y + (s < 0 ? q.fy : q.by), 16, c[b], k);
      p.glow(x, y, 48, c[b], k);
      for (let j = 0; j < 3; j++) {
        let X = x, Y = y;
        for (let i = 1; i <= 14; i++) {
          const v = i / 14, A = x + (123 - x) * v;
          const B = y + (-29 - y) * v + sin(v * Math.PI) * (j * 22 - 22 + 11 * rand(i, j, t * 22));
          p.line(X, Y, A, B, c[b + 1], k);
          X = A; Y = B;
        }
      }
      for (let d = 0; d < 4; d++) {
        const w = 17 - 3 * d, h = 26 - 3 * d;
        p.poly([[x - w, y], [x, y - h], [x + w, y], [x, y + h]], c[[b, b + 1, 0, b][d]], k);
      }
      p.line(x - 5, y, x + 5, y, c[5], k);
      if (s < 0) p.line(x, y - 6, x, y + 6, c[5], k);
    }
    if (u <= 0 || u >= 1) continue;
    for (let i = 0; i < 160; i++) {
      const a = i * TAU / 160 + s * u * 4, r = 88 * Math.sqrt(u);
      const X = 123 + r * cos(a), Y = -29 + r * (0.48 * sin(a) + s * 0.46 * cos(a));
      p.circle(X, Y, 2.3 * (1 - u), c[b + i % 2], 1 - u);
      if (i % 6 === 0) p.glow(X, Y, 14, c[b], 1 - u);
    }
    for (let j = 0; j < 45; j++) {
      const a = TAU * rand(o.seed, j, s), r = Math.sqrt(u) * (23 + 58 * rand(j, s));
      p.line(123 + r * cos(a), -29 + r * sin(a), 123 + r * cos(a) * 0.73, -29 + r * sin(a) * 0.73, c[b + j % 2], 1 - u);
    }
  }
  if (u > 0) {
    p.glow(123, -29, 73, c[5], 3 * (1 - u) ** 9);
    p.glowLine(123, -106, 123, 23, 9, c[5], 2 * (1 - u) ** 8);
  }
}

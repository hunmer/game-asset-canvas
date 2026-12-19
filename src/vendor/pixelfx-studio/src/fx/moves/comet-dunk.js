import { READY, poseAt, fit, seg, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "彗星灌篮",
  desc: "两次运球后跃起，拖着彗尾将篮球砸穿浮空篮筐。",
  tags: ["move", "one-shot", "comet-dunk", "彗星灌篮"],
  size: [330, 222], origin: [52, 179], duration: 2.5, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#291333", "#a43141", "#ff6524", "#ffbb24", "#5fe9ff", "#fffff0"], seed: 23 },
};

const { sin, cos } = Math;
const dribble = { ...READY, crouch: 6, lean: 5, fx: 13, fy: -13, bx: 9, by: -26 };
const jump = { fx: 6, fy: -43, bx: -9, by: -19, ffx: 8, ffy: -15, fbx: -10, fby: -9, ghost: 1 };
export const act = {
  target: { x: 178 },
  poses: [
    [0, READY], [0.2, { ...dribble, x: 13 }], [0.37, { ...READY, x: 32 }],
    [0.55, { ...dribble, x: 47 }], [0.7, { ...READY, x: 62, fy: -32 }],
    [1.05, { ...jump, x: 118, y: -83 }, "out"],
    [1.22, { ...jump, x: 149, y: -89, fx: 14, fy: -38, lean: 6 }],
    [1.35, { ...jump, x: 158, y: -69, fx: 19, fy: -24, lean: 8 }, "in"],
    [1.67, { ...READY, x: 152, crouch: 8, lean: 6 }, "in"],
    [2.5, { ...READY, x: 139 }],
  ],
  hits: [{ t: 1.63, stop: 0.1, amp: 4, shake: 0.25, push: 4, straw: 22 }],
  dust: [{ t: 0.62, x: 52, n: 8 }, { t: 1.67, x: 172, n: 12 }],
};

function ball(t) {
  const q = poseAt(act.poses, t);
  if (t < 0.7) return [q.x + 16, -22 + 15 * Math.abs(sin(t * TAU / 0.7))];
  if (t < 1.35) return [q.x + q.fx + 4, q.y + q.fy - 5];
  return [181, -98 + 79 * seg(t, 1.35, 1.63)];
}

export function draw(p, t, o) {
  if (t <= 0) return;
  const c = fit(o.palette, 6), k = seg(t, 0.29, 0.7) * (1 - seg(t, 1.36, 1.68));
  if (k > 0) {
    for (let i = 0; i < 2; i++) {
      const x = 202 + 5 * i;
      p.polyline([[x, -94], [x, -144], [x + 14, -150], [x + 14, -100], [x, -94]], c[4], k);
    }
    for (let i = -4; i <= 4; i++) {
      for (const s of [-1, 1]) p.line(181 + i * 5, -99, 181 + i * 2 + s * 6, -79, c[5], k);
    }
    p.ellipse(181, -99, 22, 4, c[2], k);
    p.ellipse(181, -99, 18, 2, c[0], k);
    p.glowLine(160, -99, 203, -99, 12, c[2], k);
  }
  for (let j = 60; j >= 0; j--) {
    const h = t - j / 155;
    if (h <= 0 || h > 1.63 || (j && h < 0.69)) continue;
    const [x, y] = ball(h), u = 1 - j / 61;
    p.circle(x, y, 8 * u, c[2], u);
    if (j % 6 === 0) p.glow(x, y, 17, c[2], u * 0.63);
    if (!j) {
      p.ring(x, y, 8, 1, c[3]);
      for (let i = 0; i < 4; i++) {
        const a = i * TAU / 4 + h * 11;
        p.line(x, y, x + 7 * cos(a), y + 7 * sin(a), c[0]);
      }
      p.circle(x - 3, y - 4, 1.6, c[5]);
    }
  }
  const u = seg(t, 1.63, 2.48);
  if (u <= 0 || u >= 1) return;
  p.glow(181, -17, 54, c[3], 3 * (1 - u) ** 5);
  for (let i = 0; i < 95; i++) {
    const x = 181 + (rand(i, o.seed) - 0.5) * 161 * Math.sqrt(u);
    const y = -13 - (32 + 91 * rand(o.seed, i)) * 4 * u * (1 - u);
    p.line(x, y, x - 4, y + 9 * cos(8 * u + i), c[2 + i % 4], 1 - u);
  }
}

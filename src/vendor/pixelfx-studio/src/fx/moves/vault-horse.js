import { READY, poseAt, fit, seg, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "木马腾越",
  desc: "撑压机械跳马，分腿腾空越过核心，落地时引爆蓄能舱。",
  tags: ["move", "one-shot", "vault-horse", "木马腾越"],
  size: [342, 196], origin: [46, 152], duration: 2.4, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#192339", "#4d6c90", "#5beeff", "#ff5d15", "#ffc134", "#ffffff"], seed: 23 },
};

const { sin, cos } = Math;
const straddle = { x: 97, y: -32, crouch: 7, lean: 5, fx: 0, fy: -8, bx: 9, by: -8, turn: 1.58, ffx: 16, ffy: -14, fbx: -16, fby: -14 };
export const act = {
  target: { x: 159 },
  poses: [
    [0, READY], [0.29, { ...READY, x: 42, crouch: 7, lean: 6, ghost: 1 }],
    [0.54, { ...straddle, x: 80, fx: 12, bx: 17, fy: -12, by: -12, lean: 9, ffx: -4 }, "out"],
    [0.72, straddle], [0.89, { ...straddle, x: 111, fx: -6, bx: 0, fy: -12, by: -12, lean: -3 }],
    [1.13, { ...READY, x: 147, y: -70, ffx: 13, ffy: -21, fbx: -13, fby: -18, fx: -14, fy: -31, bx: 16, by: -31, ghost: 1 }, "out"],
    [1.44, { ...READY, x: 194, crouch: 8, lean: 6 }, "in"],
    [1.68, { ...READY, x: 196, yaw: 3.14 }], [2.4, { ...READY, x: 203, yaw: 3.14 }],
  ],
  hits: [{ t: 1.44, stop: 0.12, amp: 4, shake: 0.29, push: 4, straw: 27 }],
  dust: [{ t: 0.32, x: 42, n: 6 }, { t: 1.44, x: 192, n: 10 }],
};

export function draw(p, t, o) {
  if (t <= 0 || t >= 2.38) return;
  const c = fit(o.palette, 6), q = poseAt(act.poses, t);
  const u = seg(t, 1.44, 2.38);
  if (!u) {
    const k = seg(t, 0, 0.25), y = -46 * k + 7 * sin(Math.PI * seg(t, 0.49, 0.95));
    for (const s of [-1, 1]) {
      const x = 101 + 18 * s;
      p.beam(x, y + 8, x + s * 6, 0, 9, c[0], k);
      p.line(x, y + 8, x + s * 6, 0, c[2], k);
    }
    for (let j = 0; j < 16; j++) p.line(73, y + j, 129, y + j, c[j < 2 ? 2 : j < 7 ? 1 : 0], k);
    const charge = seg(t, 0.5, 1.4);
    for (let j = 0; j < 9; j++) {
      const x = 77 + j * 6;
      p.beam(x, y + 12, x + 2, y + 9, 3, c[j < charge * 9 ? 4 : 1], k);
    }
    p.glow(101, y + 7, 46, c[3], charge ** 2 * 2);
    if (t > 0.49 && t < 0.95) p.glow(q.x + q.fx, q.y + q.fy, 16, c[2], 1.2);
    return;
  }
  p.glow(101, -29, 65, c[4], 3 * (1 - u) ** 5);
  for (let i = 0; i < 100; i++) {
    const a = TAU * i / 100, r = (40 + 84 * rand(i, o.seed)) * Math.sqrt(u);
    const x = 101 + r * cos(a), y = -18 + r * sin(a) * 0.42 - 62 * sin(u * Math.PI);
    if (i % 4) p.line(x, y, x - 14 * cos(a), y - 8 * sin(a), c[2 + i % 4], 1 - u);
    else {
      p.beam(x, y, x + 10 * cos(a + 13 * u), y + 10 * sin(a + 13 * u), 6, c[1], 1 - u);
      p.ring(x, y, 3, 1, c[2], 1 - u);
    }
  }
}

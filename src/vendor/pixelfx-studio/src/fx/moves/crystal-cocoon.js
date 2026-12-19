import { READY, poseAt, skeleton, fit, rand, seg } from "../../core/index.js";

export const meta = {
  name: "虹落劈腿",
  desc: "彩屑沿脚尖向上扬起，空中伸腿劈落，溅出两股粉蓝碎芒。",
  tags: ["move", "one-shot", "粒子", "axe-kick", "劈腿", "跳踢"],
  size: [324, 222], origin: [84, 167], duration: 2.29, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#65199f", "#b237e9", "#ff5fbe", "#56beff", "#aafffd", "#ffffff"], seed: 23 },
};

const { sin, cos } = Math;
const up = { lean: -7, fx: -12, fy: -22, bx: 8, by: -32, ffx: 7, ffy: -33, fbx: -4, fby: -8, ghost: 1 };
const poses = [
  [0, READY], [0.23, { ...READY, x: 8, crouch: 7, lean: 5 }],
  [0.52, { ...up, x: 53, y: -49, ffx: 15, ffy: -14 }, "out"],
  [0.81, { ...up, x: 71, y: -72 }],
  [1.02, { ...up, x: 81, y: -43, ffx: 15, ffy: -25 }, "in"],
  [1.15, { ...up, x: 87, y: -7, ffx: 16, ffy: -15 }, "line"],
  [1.27, { ...READY, x: 91, crouch: 8, lean: 7, ffx: 12 }],
  [1.66, { ...READY, x: 72 }], [2.29, { ...READY, x: 71 }],
];

export const act = {
  target: { x: 106 },
  poses,
  hits: [1.15].map(t => ({ t, stop: 0.065, amp: 3, shake: 0.16, push: 2.6, straw: 12 })),
};

// Sample the solved rig once so scrubbing and playback emit from the same points.
function track(joint, start, end, length = 0) {
  const count = Math.round((end - start) * 90);
  return Array.from({ length: count + 1 }, (_, i) => {
    const time = start + i * (end - start) / count;
    const q = poseAt(poses, time);
    const [x, y] = skeleton(q).joints[joint];
    const a = joint === "handF" ? q.sb ?? 0 : q.sa ?? 0;
    return [time, q.x + x + length * cos(a), q.y + y + length * sin(a)];
  });
}

const paths = [track("toeN", 0.16, 1.27), track("toeF", 0.22, 0.86)];

function wake(p, c, t, path, seed) {
  for (let i = 1; i < path.length; i++) {
    const [time, x, y] = path[i], [, X, Y] = path[i - 1];
    const age = t - time;
    if (age < 0) break;
    if (age > 0.64) continue;
    const dx = x - X, dy = y - Y, speed = Math.min(1, Math.hypot(dx, dy) / 4);
    const k = 1 - seg(age, 0, 0.29);
    if (k > 0) {
      for (let j = -4; j <= 4; j++) {
        const w = j * (0.48 + speed * 0.46 + age * 5), a = 13 * time + j * 0.32;
        p.line(X + w*cos(a), Y + w*sin(a), x + w*cos(a+0.15), y + w*sin(a+0.15),
          c[j === 0 ? 5 : Math.abs(j) < 3 ? 3 : 1], k);
      }
      if (i % 2 === 0) p.glow(x, y, 10, c[2], k * (0.31 + speed * 0.41));
    }
    for (let j = 0; j < 5; j++) {
      const life = 0.16 + 0.47 * rand(seed, i, j), u = age / life;
      if (u >= 1) continue;
      const a = rand(i, seed, j) * 6.283, r = (6 + 28 * rand(j, i, seed)) * Math.sqrt(u);
      const A = x + r * cos(a + 2*u), B = y + r * sin(a) + 22*u*u;
      const alpha = (1 - u) * (0.56 + 0.44 * speed);
      p.line(A, B, A - dx * alpha, B - dy * alpha, c[2 + j % 4], alpha);
      if (j === 0) p.glow(A, B, 5, c[3], alpha * 0.62);
    }
  }
}

export function draw(p, t, o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette, 6);
  paths.forEach((path, i) => wake(p, c, t, path, o.seed + i));
  for (const [n, hit] of act.hits.entries()) {
    const h = t - hit.t;
    if (h < 0 || h > 0.89) continue;
    const x = 104, y = -19;
    p.glow(x, y, 19, c[4], 1.2 * (1 - seg(h, 0, 0.15)));
    for (let i = 0; i < 150; i++) {
      const seed = o.seed + n, u = h / (0.27 + 0.61 * rand(i, seed));
      if (u >= 1) continue;
      const f = 1 - u, v = 1 - f ** 3;
      const dx = (i%2 ? 1 : -1)*(14 + 76*rand(seed,i));
      const height = 12 + 55 * rand(seed,i,2);
      const at = (s, g) => [x + dx*s, y + 14*s - 4*height*g*(1-g) + 7*sin(g*8+i)];
      const dt = 0.013 + 0.085 * rand(seed, i, 18);
      const [X, Y] = at(v, u);
      const [A, B] = at(Math.max(0, v - dt * f), Math.max(0, u - dt));
      p.line(X, Y, A, B, c[i % 5 + 1], f ** 0.66);
      if (i % 6 === 0) {
        p.dot(X, Y, c[5], f);
        p.glow(X, Y, 6, c[3], f * 0.8);
      }
    }
  }
}

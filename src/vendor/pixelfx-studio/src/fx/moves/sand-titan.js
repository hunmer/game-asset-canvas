import { READY, poseAt, skeleton, fit, rand, seg } from "../../core/index.js";

export const meta = {
  name: "炽砂坠肘",
  desc: "腾空屈臂，挟金砂沉肘砸地。亮屑贴地跳动，粗粒先落，细砂腾起。",
  tags: ["move", "one-shot", "粒子", "elbow", "落肘", "砂尘"],
  size: [324, 222], origin: [84, 167], duration: 2.5, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#622525", "#a64525", "#f88b28", "#ffbc3f", "#ffe4a1", "#fffff9"], seed: 23 },
};

const { sin, cos } = Math;
const cock = { lean: -4, fx: -5, fy: -39, bx: 11, by: -32, ffx: 9, ffy: -12, fbx: -9, fby: -7 };
const down = { lean: 11, crouch: 9, fx: 16, fy: -13, bx: 7, by: -23, ffx: 10, fbx: -10 };
const poses = [
  [0, READY], [0.26, { ...down, x: 8 }],
  [0.67, { ...cock, x: 49, y: -69, ghost: 1 }, "out"],
  [0.91, { ...cock, x: 65, y: -76, twist: 7 }],
  [1.12, { ...down, x: 90, y: -35, ghost: 1 }, "in"],
  [1.23, { ...down, x: 94 }, "line"], [1.62, { ...down, x: 93, crouch: 7 }],
  [2.5, { ...READY, x: 88 }],
];

export const act = {
  target: { x: 107 },
  poses,
  hits: [1.23].map(t => ({ t, stop: 0.065, amp: 3, shake: 0.16, push: 2.6, straw: 12 })),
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

const paths = [track("elbowN", 0.15, 1.35), track("handN", 0.44, 1.28), track("toeN", 0.85, 1.25)];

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
      const A = x + r*cos(a)*0.68, B = y + r*sin(a) - 33*u + 22*u*u;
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
    const x = 104, y = -5;
    p.glow(x, y, 19, c[4], 1.2 * (1 - seg(h, 0, 0.15)));
    for (let i = 0; i < 193; i++) {
      const seed = o.seed + n, u = h / (0.27 + 0.61 * rand(i, seed));
      if (u >= 1) continue;
      const f = 1 - u, v = 1 - f ** 3;
      const dx = (i%2 ? 1 : -1)*(29+87*rand(seed,i));
      const height = 9 + 84*rand(seed,i,8)**2;
      const bounce = g => Math.abs(sin(g*6.28))*height*(1-g);
      const at = (s, g) => [x + dx*(s*0.4+g*0.6), y - bounce(g)];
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

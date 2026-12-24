import { READY, poseAt, skeleton, fit, rand, seg } from "../../core/index.js";

export const meta = {
  name: "绯烬寸连",
  desc: "连续换肩打出三记短拳，红橙火屑层层向前推开，末拳爆出长焰。",
  tags: ["move", "one-shot", "粒子", "jab", "寸拳", "连打"],
  size: [336, 196], origin: [65, 129], duration: 2.28, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#671039", "#b81d32", "#ff4021", "#ff9527", "#ffde71", "#fffff3"], seed: 23 },
};

const { sin, cos } = Math;
const guard = { ...READY, fy: -28, by: -27, crouch: 5 };
const poses = [
  [0, guard], [0.3, { ...guard, x: 32, lean: 4, fx: -8, fy: -19 }],
  [0.52, { ...guard, x: 85, fx: 19, fy: -30, lean: 6, ghost: 1 }, "in"],
  [0.68, { ...guard, x: 68, bx: -5, by: -19, twist: 5 }],
  [0.83, { ...guard, x: 86, bx: 19, by: -22, lean: 7, armsFront: true }, "in"],
  [1.03, { ...guard, x: 53, lean: -3, fx: -13, fy: -29 }],
  [1.26, { ...guard, x: 90, lean: 7, fx: 20, fy: -26, ffx: 12, fbx: -11, ghost: 1 }, "in"],
  [1.62, { ...guard, x: 77 }], [2.28, { ...READY, x: 62 }],
];

export const act = {
  target: { x: 110 },
  poses,
  hits: [0.52, 0.83, 1.26].map(t => ({ t, stop: 0.065, amp: 3, shake: 0.16, push: 2.6, straw: 12 })),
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

const paths = [track("handN", 0.07, 0.62), track("handF", 0.44, 0.94), track("handN", 0.91, 1.38)];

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
      const A = x - r * (1 + cos(a)), B = y + r * sin(a) * 0.38 - 11*u*u;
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
    const x = 104 + n*2, y = [-30, -22, -26][n];
    p.glow(x, y, 19, c[4], 1.2 * (1 - seg(h, 0, 0.15)));
    for (let i = 0; i < 107; i++) {
      const seed = o.seed + n, u = h / (0.27 + 0.61 * rand(i, seed));
      if (u >= 1) continue;
      const f = 1 - u, v = 1 - f ** 3;
      const a = (rand(i,seed,8)-0.5)*1.42 - 0.24, r = (25 + 78*rand(seed,i))*(n===2 ? 1 : 0.65);
      const at = (s, g) => [x + s*r*cos(a), y + s*r*sin(a) + g*g*26];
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

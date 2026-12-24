import { READY, poseAt, skeleton, fit, rand, seg } from "../../core/index.js";

export const meta = {
  name: "碧潮双切",
  desc: "双剑上下开合，青绿流光沿刃尖剪切，交锋处的金色细屑分流飞散。",
  tags: ["move", "one-shot", "粒子", "twin-blade", "双剑", "剪切"],
  size: [326, 213], origin: [69, 135], duration: 2.64, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#073a4c", "#06886f", "#05d8a6", "#80ffcf", "#ffe46c", "#fffff3"], seed: 23 },
};

const { sin, cos } = Math;
const guard = { ...READY, weapon: "sword", offWeapon: "sword", sa: -0.93, sb: 0.22 };
const spread = { ...guard, fx: 6, fy: -39, bx: 10, by: -18, sa: -1.91, sb: 0.54 };
const cut = { ...guard, crouch: 4, lean: 5, fx: 17, fy: -28, bx: 15, by: -20, sa: 0.15, sb: -0.16 };
const poses = [
  [0, guard], [0.33, { ...spread, x: 12 }],
  [0.57, { ...spread, x: 43, sa: -1.03, sb: 0.48, ghost: 1 }],
  [0.76, { ...cut, x: 68 }, "in"],
  [0.98, { ...guard, x: 72, fx: 11, fy: -15, bx: 6, by: -39, sa: 0.55, sb: -1.41 }],
  [1.19, { ...guard, x: 44, fx: 3, fy: -17, bx: 8, by: -37, sa: 0.59, sb: -1.79 }],
  [1.42, { ...cut, x: 75, ghost: 1 }, "in"],
  [1.61, { ...spread, x: 76, sa: -1.27 }], [2.64, { ...guard, x: 65 }],
];

export const act = {
  target: { x: 111 },
  poses,
  hits: [0.76, 1.42].map(t => ({ t, stop: 0.065, amp: 3, shake: 0.16, push: 2.6, straw: 12 })),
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

const paths = [track("handN", 0.08, 1.69, 28), track("handF", 0.09, 1.71, 28)];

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
      const A = x + r*cos(a+u)*0.7, B = y + r*sin(a+u)*0.6 - 16*u;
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
    const x = 112, y = -24;
    p.glow(x, y, 19, c[4], 1.2 * (1 - seg(h, 0, 0.15)));
    for (let i = 0; i < 128; i++) {
      const seed = o.seed + n, u = h / (0.27 + 0.61 * rand(i, seed));
      if (u >= 1) continue;
      const f = 1 - u, v = 1 - f ** 3;
      const a = (i%2 ? -0.8 : 0.58) + 0.48*(rand(i,seed,4)-0.5);
      const r = 28 + 68*rand(seed,i);
      const at = (s, g) => [x + r*s*cos(a), y + r*s*sin(a) + g*g*13 - 11*sin(3*g)];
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

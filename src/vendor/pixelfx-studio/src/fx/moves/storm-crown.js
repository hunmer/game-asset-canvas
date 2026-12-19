import { READY, poseAt, skeleton, fit, rand, seg } from "../../core/index.js";

export const meta = {
  name: "紫霆斜断",
  desc: "蓄势举起重剑，俯身斜斩，剑尖的紫白电屑飞散成折线。",
  tags: ["move", "one-shot", "粒子", "greatsword", "斜斩", "雷屑"],
  size: [350, 229], origin: [81, 143], duration: 2.42, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#332370", "#7046e0", "#a954ff", "#dfa4ff", "#81ffff", "#ffffff"], seed: 23 },
};

const { sin, cos } = Math;
const guard = { ...READY, weapon: "greatsword", sa: -0.85 };
const poses = [
  [0, guard], [0.37, { ...guard, x: 12, lean: -3, fx: -9, fy: -35, sa: -2.85 }],
  [0.65, { ...guard, x: 28, fx: -5, fy: -41, sa: -2.18, ffx: 11 }],
  [0.89, { ...guard, x: 62, fx: 7, fy: -40, sa: -1.45, ghost: 1 }, "in"],
  [1.08, { ...guard, x: 79, lean: 6, fx: 19, fy: -29, sa: 0.04 }, "line"],
  [1.22, { ...guard, x: 94, lean: 8, crouch: 7, fx: 16, fy: -15, sa: 0.54 }, "out"],
  [1.69, { ...guard, x: 81, sa: 0.15 }], [2.42, { ...guard, x: 70 }],
];

export const act = {
  target: { x: 126 },
  poses,
  hits: [1.08].map(t => ({ t, stop: 0.065, amp: 3, shake: 0.16, push: 2.6, straw: 12 })),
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

const paths = [track("handN", 0.09, 1.42, 34), track("handN", 0.62, 1.31, 24)];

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
      const A = x + r * cos(a) + 9*u, B = y + r * sin(a) * 0.72 + 19*u;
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
    const x = 128, y = -27;
    p.glow(x, y, 19, c[4], 1.2 * (1 - seg(h, 0, 0.15)));
    for (let i = 0; i < 135; i++) {
      const seed = o.seed + n, u = h / (0.27 + 0.61 * rand(i, seed));
      if (u >= 1) continue;
      const f = 1 - u, v = 1 - f ** 3;
      const a = (i%3===0 ? -2.3 : 0.43)+(rand(seed,i)-0.5)*0.97;
      const r = 12 + 72*rand(seed,i,4);
      const kink = g => 7*sin(19*g+i)*g;
      const at = (s, g) => [x + r*s*cos(a) + kink(g), y + r*s*sin(a) + 15*g*g - kink(g)];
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

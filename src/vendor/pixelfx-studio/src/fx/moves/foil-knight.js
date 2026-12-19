import { READY, poseAt, skeleton, fit, rand, seg } from "../../core/index.js";

export const meta = {
  name: "流金贯刺",
  desc: "长枪回拉，低伏突进，金白火星沿枪路收束，破点后向前喷射。",
  tags: ["move", "one-shot", "粒子", "lunge", "枪刺", "突进"],
  size: [395, 236], origin: [85, 143], duration: 2.32, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#623315", "#b76515", "#f99214", "#ffc338", "#fff096", "#fffff8"], seed: 23 },
};

const { sin, cos } = Math;
const ready = { ...READY, weapon: "spear", sa: -0.86, fx: 11, fy: -22 };
const thrust = { ...ready, lean: 8, crouch: 6, fx: 17, fy: -22, bx: 7, by: -22, sa: -0.06, ffx: 12, fbx: -10 };
const poses = [
  [0, ready], [0.3, { ...ready, x: 9, fx: 5, fy: -33, sa: -1.46 }],
  [0.58, { ...ready, x: -4, fx: -10, fy: -20, crouch: 7, sa: 0.16 }],
  [0.82, { ...ready, x: 8, fx: -7, fy: -22, crouch: 6, sa: -0.07 }],
  [1.12, { ...thrust, x: 112, ghost: 1 }, "in"],
  [1.29, { ...thrust, x: 132, fby: -8 }, "out"],
  [1.61, { ...ready, x: 108, crouch: 6, sa: -0.1 }], [2.32, { ...ready, x: 96 }],
];

export const act = {
  target: { x: 174 },
  poses,
  hits: [1.12].map(t => ({ t, stop: 0.065, amp: 3, shake: 0.16, push: 2.6, straw: 12 })),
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

const paths = [track("handN", 0.08, 1.52, 47), track("handN", 0.56, 1.31, 35), track("toeF", 0.77, 1.18)];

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
      const A = x - r*(1+cos(a)), B = y + r*sin(a+u*5)*0.42;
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
    const x = 174, y = -25;
    p.glow(x, y, 19, c[4], 1.2 * (1 - seg(h, 0, 0.15)));
    for (let i = 0; i < 178; i++) {
      const seed = o.seed + n, u = h / (0.27 + 0.61 * rand(i, seed));
      if (u >= 1) continue;
      const f = 1 - u, v = 1 - f ** 3;
      const d = 17 + 104*rand(seed,i);
      const angle = (rand(i,seed,24)-0.5)*(i%5 ? 0.55 : 1.63);
      const at = (s, g) => [x + d*s*cos(angle), y + d*s*sin(angle) + g*g*22 - 12*g];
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

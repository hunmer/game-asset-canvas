import { READY, poseAt, skeleton, fit, rand, seg } from "../../core/index.js";

export const meta = {
  name: "幻步掠踢",
  desc: "两步变向后穿身回踢，靛蓝与玫红足迹错开，碎光逆着步伐飞散。",
  tags: ["move", "one-shot", "粒子", "dash", "变向", "回踢"],
  size: [350, 205], origin: [85, 143], duration: 2.6, fps: 30, bg: "ground", actor: 2, loop: false,
  options: { palette: ["#391264", "#762ed2", "#bc39ff", "#ff54b1", "#ffa8ec", "#ffffff"], seed: 23 },
};

const { sin, cos } = Math;
const step = { lean: 7, crouch: 5, fx: -6, fy: -20, bx: 12, by: -29, ffx: 10, fbx: -10, ghost: 1 };
const reverse = { ...READY, yaw: Math.PI };
const poses = [
  [0, READY], [0.16, { ...step, x: -8 }],
  [0.41, { ...step, x: 58, y: -18, ffy: -13 }, "line"],
  [0.62, { ...step, x: 19, y: 3, lean: -2, fby: -10 }, "line"],
  [0.82, { ...step, x: 73, y: -9, ffy: -10 }, "in"],
  [1.08, { ...step, x: 143, y: -34, yaw: 1.6, fby: -16 }, "line"],
  [1.29, { ...reverse, x: 128, y: -7, lean: -6, ffx: 17, ffy: -21, fx: -11, fy: -24 }, "in"],
  [1.52, { ...reverse, x: 148, crouch: 7 }], [2.6, { ...reverse, x: 157 }],
];

export const act = {
  target: { x: 104 },
  poses,
  hits: [1.29].map(t => ({ t, stop: 0.065, amp: 3, shake: 0.16, push: 2.6, straw: 12 })),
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

const paths = [track("toeN", 0.07, 1.44), track("toeF", 0.19, 1.24)];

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
      const A = x - dx*4*u + r*cos(a), B = y + 0.56*r*sin(a) - 13*u;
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
    const x = 106, y = -27;
    p.glow(x, y, 19, c[4], 1.2 * (1 - seg(h, 0, 0.15)));
    for (let i = 0; i < 150; i++) {
      const seed = o.seed + n, u = h / (0.27 + 0.61 * rand(i, seed));
      if (u >= 1) continue;
      const f = 1 - u, v = 1 - f ** 3;
      const d = 26 + 103*rand(seed,i), j = (rand(i,seed,12)-0.5)*47;
      const at = (s, g) => [x - d*s, y + s*j - 19*sin(7*g+i*0.08) + g*g*21];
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

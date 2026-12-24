import { fit, TAU, seg, rand, noise } from "../../core/index.js";

export const meta = {
  name: "烈焰连拳",
  desc: "两记火拳接上勾拳，四方流火汇入拳心，向右轰出锥形火浪，留下熔岩裂痕。",
  tags: ["fire", "melee", "combo", "directional", "one-shot", "火拳", "连击"],
  size: [400, 232], origin: [100, 144], duration: 6.4, fps: 30, loop: false, bg: "dark",
  options: {
    palette: ["#170f18", "#47202a", "#a62317", "#fc3b08", "#ff8d0a", "#ffdc18", "#fff89a", "#ffffff"],
    sparks: 1, seed: 17,
  },
  schema: {
    sparks: { label: "火星密度", group: "粒子", min: 0, max: 2, step: 0.1 },
    seed: { label: "种子", group: "随机", min: 0, max: 99, step: 1, type: "integer" },
  },
};

const { sin, cos, PI } = Math;

// Sample a curved stroke along its spine, tapering both ends.
function ribbon(p, path, color, alpha) {
  if (alpha <= 0) return;
  let [ax, ay] = path(0), bx = ax, by = ay;
  for (let i = 1; i <= 48; i++) {
    const u = i / 48, [x, y, dx, dy] = path(u);
    const w = sin(PI * u) ** 0.65;
    const X = x + dx * w, Y = y + dy * w, U = x - dx * w, V = y - dy * w;
    const steps = Math.ceil(1.5 * Math.max(Math.hypot(X - ax, Y - ay), Math.hypot(U - bx, V - by)));
    for (let j = 0; j < steps; j++) {
      const f = j / steps;
      p.line(ax + f * (X - ax), ay + f * (Y - ay), bx + f * (U - bx), by + f * (V - by), color, alpha);
    }
    ax = X; ay = Y; bx = U; by = V;
  }
}

function embers(p, c, o, t, x, y, reach) {
  for (let i = 0; i < 38 * o.sparks; i++) {
    const u = t / (0.22 + 0.55 * rand(o.seed, i));
    if (u <= 0 || u >= 1) continue;
    const a = i * 2.4, r = reach * (1 - (1 - u) ** 3) * rand(i, o.seed);
    const X = x + r * cos(a), Y = y + 0.55 * r * sin(a) - 24 * u;
    p.line(X, Y, X - cos(a) * 5 * (1 - u), Y - sin(a) * 3, c[3 + i % 4], 1 - u);
    p.glow(X, Y, 7, c[3], 1 - u);
  }
}

function combo(p, c, o, t) {
  for (const [start, x, y, tilt] of [[0, 36, -19, 0], [0.42, 49, -24, 0.38], [0.75, 67, -32, 1]]) {
    const h = t - start;
    if (h < 0 || h > 1) continue;
    const upper = tilt === 1, hit = h - (upper ? 0.2 : 0.14);
    const fade = seg(h, 0, 0.06) * (1 - seg(hit, 0, 0.14));
    if (fade > 0) {
      for (let j = 0; j < 6; j++) {
        ribbon(p, u => {
          const v = u * seg(hit, -0.16, 0) + seg(hit, 0, 0.14) * (1 - u);
          const w = (7 - j) * (1 + 0.4 * noise(10 * u + j, h * 21));
          const f = 3 * sin(8 * v + j + h * 22);
          if (upper) {
            const a = -1.55 + 3.5 * v;
            return [x - 40 + 22 * sin(a) + f, y + 32 * cos(a) - 31 * v, w * sin(a), w * cos(a)];
          }
          return [x - (1 - v) * (tilt ? 43 : 70), y + tilt * 34 * (1 - v) + f, 0, w];
        }, c[2 + j], fade);
      }
      p.glow(x - 15, y, 38, c[3], fade);
    }
    if (hit < 0) continue;
    const k = 1 - seg(hit, 0.035, 0.15);
    for (let i = 0; i < 12 && k > 0; i++) {
      const a = i < 4 ? -tilt * 0.55 + i * 0.14 - 0.25 : i * TAU / 8;
      const r = k * (i < 4 ? 52 - i * 6 : 10 + i);
      p.tri(x - 4 * sin(a), y + 4 * cos(a), x + 4 * sin(a), y - 4 * cos(a),
        x + r * cos(a), y + r * sin(a), c[i % 2 ? 4 : 3], k);
    }
    p.glow(x, y, 35, c[4], 2 * k);
    p.glow(x, y, 13, c[7], 3 * k);
    embers(p, c, o, hit, x - 10, y, 51);
  }
}

function charge(p, c, o, t) {
  const x = 23 + 16 * seg(t, 0.64, 1.02) + 28 * seg(t, 1.06, 1.16) ** 2;
  const y = -23 + 11 * seg(t, 1.04, 1.16);
  for (let i = 0; i < 10; i++) {
    const q = (t - i * 0.027) / 0.41;
    if (q <= 0 || q >= 1.55) continue;
    for (let j = 0; j < 3; j++) {
      ribbon(p, u => {
        const v = seg(q - 0.55 * (1 - u), 0, 1), a = PI + i * 0.36 + v * 0.8;
        const r = (1 - v) * (i > 5 ? 204 : 89);
        const w = (3.5 - j * 1.3) * (0.8 + noise(i + u * 7, t * 20) * 0.45);
        return [x + cos(a) * r, y + sin(a) * r * 0.5, -sin(a) * w, cos(a) * w];
      }, c[3 + j], seg(q, 0, 0.4) * (1 - seg(q, 1, 1.55)));
    }
  }
  const flash = Math.max(0, 1 - Math.abs(t - 0.56) / 0.12);
  const k = seg(t, 0.22, 0.5);
  p.glow(x, y, 22 + 37 * flash, c[3], k + flash);
  p.glow(x, y, 8 + 12 * flash, c[6], k * 1.8);
  if (flash > 0) {
    p.ring(x, y, 16 * flash, 1, c[5], flash);
    for (const d of [-1, 1]) {
      p.tri(x, y - 2, x, y + 2, x + d * 36 * flash, y, c[6], flash);
      p.tri(x - 2, y, x + 2, y, x, y + d * 36 * flash, c[6], flash);
    }
  }
  embers(p, c, o, t - 0.5, x, y, 23);
}

function ground(p, c, o, t) {
  const fade = 1 - seg(t, 2.85, 3.5);
  for (let i = 0; i < 7; i++) {
    let x = 80, y = 0;
    for (let j = 1; j <= 10; j++) {
      const X = 80 + j * 18 + 10 * rand(i, j, o.seed);
      const Y = j * (i - 3) * 0.93 + 9 * (rand(j, o.seed, i) - 0.5);
      const k = fade * seg(t, j * 0.007, j * 0.007 + 0.03);
      for (let d = 1; d <= 5; d++) p.line(x, y + d, X, Y + d, c[0], 0.87 * k);
      p.line(x, y, X, Y, c[j % 3 ? 3 : 4], k);
      p.glowLine(x, y, X, Y, 6, c[3], k * 0.43);
      x = X;
      y = Y;
    }
  }
  for (let i = 0; i < 38; i++) {
    const x = 89 + 170 * rand(o.seed, i), y = (x - 80) * 0.3 * (rand(i, o.seed) - 0.5);
    const u = (t * 2.3 + rand(i, 12)) % 1;
    const k = fade * seg(t, 0, 0.18) * sin(PI * u);
    const h = (5 + 15 * rand(i, 1)) * u;
    p.glow(x, y - h / 2, 15, c[3], k * 0.7);
    p.line(x - 2, y, x + 4 * sin(t * 18 + i), y - h, c[3], k);
    p.line(x, y, x, y - h * 0.6, c[5], k);
    p.circle(x + 3 * sin(i + u), y - 2 * h, 1, c[4], k);
  }
}

function blast(p, c, o, t) {
  ground(p, c, o, t);
  if (t > 0.85) return;
  const flash = 1 - seg(t, 0.08, 0.21);
  const hot = 1 - seg(t, 0.21, 0.48);
  const length = 185 * seg(t, -0.03, 0.06);
  p.glowLine(65, -14, 205, -14, 94, c[3], hot + flash);
  for (let i = 0; i < 24 && hot > 0; i++) {
    const slope = (rand(i, o.seed) - 0.6) * 0.59;
    ribbon(p, u => {
      const x = length * u * (0.68 + 0.32 * rand(i, 41));
      const w = 8 + u * 12 + 6 * noise(i + u * 6, t * 18);
      return [71 + x, -14 + hot * (x * slope + 7 * sin(i + 8 * u - 27 * t)), 0, w * hot];
    }, c[i < 10 ? 3 : i < 18 ? 4 : 5], hot);
  }
  for (let i = 0; i < 3; i++) {
    const x = 105 + i * 57 + 41 * seg(t, 0, 0.55);
    const r = 34 + 19 * i;
    const fade = seg(t, 0.025 * i, 0.025 * i + 0.07) * (1 - seg(t, 0.3, 0.85));
    for (let j = 0; j < 5; j++) {
      ribbon(p, u => {
        const a = u * 5.65 - 2.84 + j * 0.13 + t * 3;
        const R = r + j * 2 + 2 * sin(a * 5 + t * 12);
        if (j === 4) p.glow(x + R * (cos(a) * 0.39 + sin(a) * 0.2), -16 + R * sin(a), 18, c[3], 0.32 * hot * fade);
        return [x + R * (cos(a) * 0.39 + sin(a) * 0.2), -16 + R * sin(a),
          (j + 1) * cos(a), (j + 1) * sin(a)];
      }, j < 2 ? c[7] : c[j], fade * (j < 2 ? 0.16 : hot));
    }
    embers(p, c, o, t - 0.07 * i, x - 12, -r, 45);
  }
  if (flash > 0) {
    ribbon(p, u => [51 + (length + 30) * u, -18, 0, 113 * u], c[7], flash);
    p.glowLine(57, -15, 219, -15, 74, c[7], 3 * flash);
  }
  embers(p, c, o, t, 36, -8, 42);
}

export function draw(p, t, o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette, 8);
  if (t < 1.68) combo(p, c, o, t);
  else if (t < 2.84) charge(p, c, o, t - 1.68);
  else blast(p, c, o, t - 2.84);
}

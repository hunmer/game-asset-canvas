// Two magic rings, one overhead and one on the floor. Light drips down the gap and
// particles fall from the top ring onto the ground ring.
import { fit, cycle, WHITE, TAU } from "../../core/index.js";
import { floorRing } from "./_lib.js";

const D = 1.6;
const TOP = -108;
const TOP_SY = 0.46;
const RX = 52;
const SY = 0.5;

export const meta = {
  name: "Twin circle",
  desc: "A magic ring burns overhead and another sits on the floor, each holding a pentagram. Particles wander down from the top ring to the ground.",
  tags: ["arcane", "circle", "magic", "particles", "fall", "violet", "loop"],
  size: [168, 184],
  origin: [84, 140],
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#24104c", "#4a28a0", "#48c8f0", "#c060f0", "#f090ff", "#e8f6ff", "#ffffff", "#ffffff"],
    seed: 6,
  },
};

const COLS = [-46, -34, -22, -12, -2, 8, 20, 32, 44];

function sideLine(p, ax, ay, bx, by, cy, far, c) {
  const fa = ay < cy, fb = by < cy;
  if (fa !== fb) {
    const u = (cy - ay) / (by - ay), mx = ax + (bx - ax) * u;
    if (fa === far) { bx = mx; by = cy; }
    else { ax = mx; ay = cy; }
  } else if (fa !== far) return;
  p.line(ax, ay, bx, by, c);
}

function star(p, cy, rx, sy, far) {
  const rad = rx * 0.78, pts = [];
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 5;
    pts.push([Math.cos(a) * rad, cy + Math.sin(a) * rad * sy]);
  }
  for (let i = 0; i < 5; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 2) % 5];
    sideLine(p, ax, ay, bx, by, cy, far, WHITE);
  }
}

function ring(p, y, rx, sy, C, hot, far) {
  const keep = (g) => (Math.sin(g) < 0) === far;
  for (let i = 0; i < (hot ? 4 : 3); i++) {
    const r = rx - i * 1.15;
    floorRing(p, 0, y, r, sy, hot ? (i < 2 ? WHITE : C[5]) : i === 0 ? WHITE : i === 1 ? C[5] : C[4], 1, keep);
  }
  floorRing(p, 0, y, rx * 0.62, sy, (g) => (hot ? C[6] : Math.sin(g) < 0 ? C[3] : C[4]), 1, keep);
  star(p, y, rx, sy, far);
}

function swayX(x, y, i, t) {
  return x + Math.sin(y * 0.08 + i * 1.7 + (t / D) * TAU) * (5 + (i % 3) * 2) + Math.sin(y * 0.21 + i * 0.6) * 2.5;
}

function curtain(p, t, C) {
  const fall = (t / D) * 36;
  for (let i = 0; i < COLS.length; i++) {
    const x = COLS[i];
    const top = TOP + (RX - 4) * TOP_SY + 6;
    const bot = -8 - (i % 3) * 4;
    const body = i % 2 ? C[2] : C[3];
    for (let y = top; y <= bot; y++) {
      const h = (i * 13 + Math.floor(y - fall) * 5) % 9;
      if (h === 0) continue;
      const u = (y - top) / (bot - top);
      const c = u < 0.12 ? WHITE : u < 0.3 ? C[5] : h < 4 ? body : C[4];
      const xx = swayX(x, y, i, t);
      p.px(xx, y, c);
      if (h < 3) p.px(xx + 1, y, u < 0.35 ? C[6] : body);
    }
    const head = top + (((t / D) + i * 0.17) % 1) * (bot - top);
    const hx = swayX(x, head, i, t), hx2 = swayX(x, head - 8, i, t);
    p.line(hx2, head - 8, hx, head, WHITE);
    p.dot(hx, head, WHITE);
    p.glow(hx, head, 5, body, 0.28);
  }
}

function drops(p, t, C, seed) {
  cycle(t, D, 28, seed, (g) => g.range(0.85, 1.2), (age, life, r) => {
    const u = age / life;
    const a = r.range(0, TAU);
    const span = r.range(2, 42);
    const sway = r.range(8, 16);
    const freq = r.range(1.4, 3.1);
    const phase = r.range(0, TAU);
    const drift = r.range(-18, 18);
    const yWob = r.range(3, 9);
    const at = (q) => [
      Math.cos(a) * span + drift * q + Math.sin(q * freq * Math.PI + phase) * sway,
      TOP + (RX - 4) * TOP_SY + 4 + q * (-(RX - 4) * TOP_SY - TOP - 2) + Math.sin(q * freq * 2.2 + phase) * yWob,
    ];
    const [x, y] = at(u);
    const [x2, y2] = at(Math.max(0, u - 0.07));
    if (Math.abs(x) > 74 || y < TOP - 2 || y > 6) return;
    const k = Math.min(1, u * 5) * (1 - Math.max(0, (u - 0.84) / 0.16));
    if (k < 0.06) return;
    const kind = r.int(0, 2);
    const c = r.chance(0.4) ? C[2] : r.chance(0.5) ? WHITE : C[5];
    if (kind === 0) {
      p.line(x2, y2, x, y, u < 0.15 ? WHITE : c, k > 0.35 ? 1 : k);
      p.dot(x, y, WHITE, 1);
    } else if (kind === 1) {
      p.px(x, y, WHITE);
      p.px(x - 1, y, c);
      p.px(x + 1, y, c);
      p.px(x, y - 1, C[6]);
      p.px(x, y + 1, C[6]);
      p.glow(x, y, 5, C[3], 0.28 * k);
    } else {
      p.px(x, y - 2, WHITE);
      p.px(x - 1, y - 1, C[5]);
      p.px(x + 1, y - 1, C[2]);
      p.px(x, y, WHITE);
      p.px(x, y + 2, C[4]);
      p.glow(x, y, 4, C[4], 0.2 * k);
    }
  });
}

export function drawBack(p, t, o) {
  const C = fit(o.palette, 8);
  curtain(p, t, C);
  ring(p, 0, RX, SY, C, false, true);
  p.glow(0, TOP, 20, C[5], 0.28);
  p.glow(0, -4, 22, C[3], 0.16);
  drops(p, t, C, (o.seed ?? 1) + 1);
}

export function draw(p, t, o) {
  const C = fit(o.palette, 8);
  ring(p, TOP, RX - 4, TOP_SY, C, true, false);
  ring(p, TOP, RX - 4, TOP_SY, C, true, true);
  ring(p, 0, RX, SY, C, false, false);
  p.glow(0, TOP, 16, WHITE, 0.22);
  drops(p, t, C, o.seed ?? 1);
}

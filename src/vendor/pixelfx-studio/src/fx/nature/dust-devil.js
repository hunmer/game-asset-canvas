// Draft A: the classic dust devil - a squat hourglass funnel of sandy wind bands, a fluffy little
// mane riding its top round a dark vortex eye, leaves and pebbles spiralling up it, a dust skirt
// sweeping round its foot.
import { cycle, fit, rand, rng, smooth, clamp, lerp, TAU, WHITE, mix, tileNoise } from "../../core/index.js";
import { drawRock, stoneShape, drawLeaf } from "./_lib.js";

export const meta = {
  name: "Dust devil",
  desc: "A squat little dust devil: sandy wind bands climb an hourglass funnel to a tuft of fluff round a dark eye, leaves and pebbles spiral up it, a dust skirt sweeps its foot.",
  tags: ["nature", "wind", "dust", "tornado", "dust-devil", "ground", "loop"],
  size: [64, 52],
  origin: [32, 42],
  duration: 1.6,
  loop: true,
  fps: 30,
  bg: "ground",
  options: {
    palette: ["#241c14", "#3d2f1e", "#57432a", "#75603c", "#97824f", "#b8a26e", "#d8c394", "#f4e6ba"],
    leaves: ["#5a3212", "#8f5a22", "#bd8a3e", "#d9b46a", "#3d6b2c", "#5f8f3a", "#7fa84f", "#b5cf83"],
    height: 34,
    seed: 8,
  },
};

const SY = 0.22;

function geo(o, t) {
  const ph = (TAU * t) / meta.duration, FH = o.height;
  return {
    FH, ph,
    ax: (u) => 2.6 * Math.sin(ph - 2.2 * u) * (0.15 + 0.85 * u) + 1 * Math.sin(2 * ph + 1.1 - 3.5 * u) * u,
    rad: (u) => 2 + 8 * Math.pow(u, 1.8) + 2 * Math.pow(smooth(0.85, 1, u), 2),
  };
}

// the body: a translucent sandy column, edges densest, rows shearing past each other
function body(p, C, g, t, seed) {
  const { FH, ax, rad } = g;
  for (let y = -Math.ceil(FH) + 2; y <= 0; y++) {
    const u = -y / FH, cx = ax(u), r = rad(u), K = 2 + (u > 0.3 ? 1 : 0), rot = (TAU * K * t) / meta.duration;
    const fade = Math.min(1, u * 6 + 0.3) * (1 - smooth(0.88, 1.02, u));
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const c = (x + 0.5 - cx) / r;
      if (Math.abs(c) > 1) continue;
      // frequency must step in whole numbers per row, or the loop shows a seam at t = duration
      const freq = 3 + (u > 0.55 ? 1 : 0) + (u > 0.8 ? 1 : 0);
      const n = tileNoise(((Math.acos(c) + rot) * freq) / TAU, y * 0.4, 4, 0, seed), v = -c * 0.5 + 0.2 + n * 0.5;
      const col = v > 0.55 ? C[6] : v > 0.25 ? C[5] : v > -0.05 ? C[4] : C[3];
      p.blend(x, y, col, ((Math.abs(c) > 0.6 ? 0.26 : 0.18) + 0.4 * Math.sqrt(1 - c * c)) * fade);
    }
  }
}

// wind bands: short 1px streaks wrapped round the funnel, bright head, fading tail
function bands(p, C, g, t, seed, back) {
  const { FH, ax, rad } = g;
  for (let j = 0; j < 20; j++) {
    const R = rng(seed, j), u = (j + R.range(0.15, 0.85)) / 20, K = R.int(2, 3), span = R.range(0.6, 1.4), lvl = R.next();
    const cx = ax(u), r = rad(u) * R.range(1.0, 1.12), y0 = -u * FH, head = R.range(0, TAU) + (TAU * K * t) / meta.duration;
    if (u > 0.96) continue;
    for (let s = 0; s <= span; s += 0.5 / Math.max(2, r)) {
      const th = head - s, sn = Math.sin(th);
      if (sn > 0 === back) continue;
      const k = s / span, x = cx + r * Math.cos(th), y = y0 + r * SY * sn, lit = Math.cos(th) < 0.2;
      let i = lvl < 0.2 ? 3 : k < 0.15 && lvl > 0.5 ? 7 : k < 0.45 ? (lit ? 6 : 5) : lit ? 5 : 4;
      if (back) i = Math.max(2, i - 2);
      if (k < 0.5) p.dot(x, y, C[i]);
      else p.blend(x, y, C[i], 2 * (1 - k));
    }
    if (!back && lvl > 0.55 && Math.sin(head) > 0.3) p.dot(cx + r * Math.cos(head), y0 + r * SY * Math.sin(head), WHITE);
  }
}

// the tuft on top: soft puffs breathing and swaying with the spin, ringed dark so they read as one
function mane(p, C, g, t, seed, back) {
  const { FH, ax, ph } = g, sway = 1.1 * Math.sin(ph * TAU + 0.5);
  const puffs = [];
  for (let j = 0; j < 3; j++) {
    const R = rng(seed, j + 40), br = 0.82 + 0.24 * Math.sin(ph * TAU + j * 2.1);
    puffs.push({
      x: ax(1) + (j - 1) * 5.2 * br + sway * (j === 1 ? 0.3 : 1),
      y: -FH - 0.5 - (j === 1 ? 2.2 : R.range(0, 1.5)),
      r: (j === 1 ? 5.2 : 3.8) * br,
    });
  }
  // dark under-rim: only the lower crescent of each puff, a step lighter than full black
  if (!back)
    for (const q of puffs)
      for (let yy = Math.floor(q.y - q.r - 1); yy <= Math.ceil(q.y + q.r + 1); yy++)
        for (let xx = Math.floor(q.x - q.r - 1); xx <= Math.ceil(q.x + q.r + 1); xx++) {
          if (yy < q.y - q.r * 0.15) continue;
          const dx = (xx + 0.5 - q.x) / (q.r + 1), dy = (yy + 0.5 - (q.y + 0.8)) / (q.r + 1);
          if (dx * dx + dy * dy <= 1) p.dot(xx, yy, C[2], 0.85);
        }
  for (const q of puffs)
    for (let yy = Math.floor(q.y - q.r); yy <= Math.ceil(q.y + q.r); yy++)
      for (let xx = Math.floor(q.x - q.r); xx <= Math.ceil(q.x + q.r); xx++) {
        const dx = (xx + 0.5 - q.x) / q.r, dy = (yy + 0.5 - q.y) / q.r, d = dx * dx + dy * dy;
        if (d > 1) continue;
        const v = -dx * 0.45 + 0.25 - dy * 0.3 + rand(xx, yy + seed) * 0.22;
        // one curling shade line wound round each puff, so it reads as churn, not cotton
        const curl = Math.abs(dy - 0.25 - 0.45 * Math.sin(dx * 2.2 + g.ph * TAU + q.r));
        let col = v > 0.45 ? C[7] : v > 0.1 ? C[6] : C[5];
        if (curl < 0.3 && d < 0.8) col = C[4];
        p.dot(xx, yy, back ? C[3] : col);
      }
}

// the dark vortex eye where the funnel opens into the tuft; its bright rim rides the spin
function eye(p, C, g, t) {
  const { FH, ax } = g, x = ax(1), y = -FH + 3, rot = (TAU * t) / meta.duration;
  p.disc(x, y, 3, C[2], 0.5);
  p.disc(x, y + 0.4, 2.2, C[1], 0.65);
  p.disc(x - 0.4, y + 0.5, 1.1, C[0], 0.5);
  for (let a = -2.4 + rot; a < 0.9 + rot; a += 0.28) p.dot(x + Math.cos(a) * 3.4, y + 0.6 + Math.sin(a) * 3, C[6], 0.9);
}

// leaves, grass blades and pebbles spiralling up and flicked off the top
function debris(p, C, L, g, t, seed, back) {
  const { FH, ax, rad } = g;
  cycle(t, meta.duration, 7, seed, (q) => q.range(1, 1.5), (age, life, R, i) => {
    const k = age / life, skid = R.range(0.1, 0.25), q = clamp((k - skid) / (1 - skid)), u = lerp(0.05, 0.92, Math.pow(q, 0.85));
    const th = R.range(0, TAU) + R.range(2, 3.4) * TAU * k, sn = Math.sin(th);
    if (sn > 0 === back) return;
    const fling = smooth(0.7, 1, q), inward = 1 - smooth(0, skid, k), far = R.range(6, 9);
    const rr = lerp(Math.min(20, rad(u) * (1.04 + fling * 0.8) + R.range(1, 2.5)), far, inward);
    const x = ax(u) + rr * Math.cos(th), y = Math.min(-1, -u * FH + rr * SY * sn - fling * 5);
    const a = Math.min(1, k * 7) * (1 - smooth(0.82, 1, k)), kind = R.next(), spin = R.range(-12, 12) * age, dk = back ? 1 : 0;
    if (kind < 0.55) {
      const o = R.next() < 0.45 ? 0 : 4, pal = [L[o], L[o + 1], L[o + 2 - dk], L[o + 3 - dk]];
      drawLeaf(p, x, y, R.range(3.5, 5), R.range(1.2, 1.7), spin, age * R.range(5, 9), pal, a);
    } else if (kind < 0.8) {
      const ca = Math.cos(spin) * 1.6, sa = Math.sin(spin) * 1.6;
      p.line(x - ca, y - sa, x + ca, y + sa, back ? L[0] : L[4 + 1], a);
      p.dot(x + ca, y + sa, L[6], a);
    } else drawRock(p, x, y, R.range(1.1, 1.7), spin, stoneShape(R, 5), C, a);
  });
}

// at its foot: dust boiling round and out, grit hopping, scuffs swept round the floor
function skirt(p, C, g, t, seed, back) {
  const cx0 = g.ax(0);
  cycle(t, meta.duration, 30, seed, (q) => q.range(0.6, 1.1), (age, life, R) => {
    const k = age / life, th = R.range(0, TAU) + R.range(4, 7) * age, sn = Math.sin(th);
    if (sn > 0 === back) return;
    const rr = 2.5 + k * R.range(8, 15), x = cx0 + rr * Math.cos(th), y = -1 - k * R.range(2, 7) + rr * 0.28 * sn, s = R.range(2, 3.6) * (0.6 + 0.7 * k);
    const a = Math.min(1, k * 6) * (1 - k) * 0.55;
    p.disc(x, y + s * 0.2, s, C[back ? 1 : 2], a);
    p.disc(x - s * 0.2, y - s * 0.3, s * 0.55, C[back ? 2 : 3], a * 0.8);
  });
  if (back) return;
  cycle(t, meta.duration, 8, seed + 7, (q) => q.range(0.35, 0.55), (age, life, R) => {
    const th = R.range(0, TAU), v = R.range(14, 30), x = cx0 + Math.cos(th) * (2 + v * age), y = Math.sin(th) * 1.5 - R.range(18, 34) * age + 170 * age * age;
    if (y < 0.5) p.dot(x, Math.min(0, y), R.next() < 0.5 ? C[3] : C[4], 1 - age / life);
  });
  for (let j = 0; j < 4; j++) {
    const R = rng(seed + 3, j), rr = R.range(7, 15), th0 = R.range(0, TAU) + (TAU * 3 * t) / meta.duration, span = R.range(0.5, 1);
    for (let s = 0; s < span; s += 0.6 / rr) {
      const th = th0 - s;
      p.dot(cx0 + rr * Math.cos(th), 0.5 + rr * 0.18 * Math.sin(th), C[s < span * 0.4 ? 3 : 2], 1 - s / span);
    }
  }
}

export function drawBack(p, t, o) {
  const C = fit(o.palette, 8), g = geo(o, t);
  skirt(p, C, g, t, o.seed * 5 + 1, true);
  bands(p, C, g, t, o.seed * 3 + 5, true);
  debris(p, C, fit(o.leaves, 8), g, t, o.seed * 11 + 3, true);
  mane(p, C, g, t, o.seed * 3 + 2, true);
  body(p, C, g, t, o.seed);
}

export function draw(p, t, o) {
  const C = fit(o.palette, 8), g = geo(o, t);
  skirt(p, C, g, t, o.seed * 5 + 1, false);
  bands(p, C, g, t, o.seed * 3 + 5, false);
  debris(p, C, fit(o.leaves, 8), g, t, o.seed * 11 + 3, false);
  eye(p, C, g, t);
  mane(p, C, g, t, o.seed * 3 + 2, false);
  p.glowLine(g.ax(0.1), -g.FH * 0.1, g.ax(0.9), -g.FH * 0.9, 14, C[5], 0.07);
  p.glow(g.ax(0), -2, 16, C[4], 0.12);
}

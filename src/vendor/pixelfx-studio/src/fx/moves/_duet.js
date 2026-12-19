import { posed, luma, mix, rand as scatter } from "../../core/index.js";

// Draw the partner with the same skeleton as the player, tinted with the secondary ramp.
export function ally(p, q, c, alpha, o) {
  if (!o.partner || alpha <= 0) return;
  const r = posed(q), x = Math.round(q.x ?? 0), y = Math.round(q.y ?? 0);
  for (let i = 0; i < r.n; i++) {
    const light = luma(r.color[i]);
    const ink = light < 0.4 ? mix(c[0], c[2], light * 2.5) : mix(c[2], c[6], (light - 0.4) * 1.7);
    p.dot(x + r.xs[i], y + r.ys[i], ink, alpha);
  }
  p.glow(x, y - 23, 29, c[2], alpha * 0.32);
}

// Stretch fast particles along their velocity. Only the brightest grains carry a halo.
export function grain(p, c, band, x, y, vx, vy, energy, i) {
  if (energy < 0.035) return;
  const glow = energy * (i % 7 ? 0.68 : 1);
  const ink = c[energy > 0.87 && i % 3 === 0 ? 6 : energy > 0.56 ? band + 1 : band];
  p.line(x, y, x - vx, y - vy, ink, Math.min(1, 1.4 * energy));
  p.light(x, y, ink, glow);
  if (i % 5 === 0) p.glow(x, y, i % 3 ? 6 : 11, c[band], glow * 0.68);
  if (i % 23 === 0 && energy > 0.64) {
    p.line(x - 2, y, x + 2, y, ink, energy);
    p.line(x, y - 2, x, y + 2, ink, energy);
  }
}

// Sample the emitter at birth, then drift independently of the moving source.
export function stream(p, c, o, t, start, end, path, band, count, life, spread, drift = 0) {
  if (t < start || t >= end + life) return;
  const n = Math.round(count * o.density), seed = o.seed + band * 17;
  const lo = Math.max(0, Math.floor(n * (t - start - life) / (end - start)));
  const hi = Math.min(n, Math.ceil(n * (t - start) / (end - start)));
  for (let i = lo; i < hi; i++) {
    const v = (i + scatter(i, seed)) / n;
    const age = t - start - v * (end - start);
    const u = age / (life * (0.26 + 0.74 * scatter(seed, i)));
    if (u < 0 || u >= 1) continue;
    const [x,y] = path(v);
    const a = 6.283 * scatter(seed, i, 2);
    const speed = spread * (0.1 + scatter(seed, i, 3) ** 2);
    const dx = speed * Math.cos(a), dy = speed * Math.sin(a);
    const r = 0.075 + u * (1.8 - 0.8 * u);
    const k = (1 - u * u) * (0.63 + 0.37 * Math.cos(11 * u + a));
    const len = (1 - u) * (i % 4 ? 0.04 : 0.18);
    grain(p, c, band, x + r * dx, y + r * dy + drift*u*u, dx * len, (dy + drift*u*2) * len, k, i);
  }
}

export function burst(p, c, o, x, y, t, radius, bias = 0) {
  if (t < 0 || t > 1) return;
  p.glow(x, y, 0.62 * radius, c[5], 1.85 * Math.max(0, 1 - t * 6) ** 2);
  for (let i = 0; i < 320 * o.density; i++) {
    const u = (t - 0.07 * scatter(i, o.seed)) / (0.26 + 0.67 * scatter(o.seed, i));
    if (u < 0 || u >= 1) continue;
    const a = i * 2.4, dx = Math.cos(a), dy = Math.sin(a) * 0.7 - bias;
    const speed = radius * (0.18 + 0.82 * scatter(i, o.seed, 7) ** 1.6);
    const r = speed * (1 - (1-u)**3);
    const l = speed * (i % 5 ? 0.075 : 0.28) * (1-u)**3;
    grain(p,c,i%3 ? 4 : 2,x+r*dx,y+r*dy+18*u*u,l*dx,l*dy,1-u**1.4,i);
  }
}

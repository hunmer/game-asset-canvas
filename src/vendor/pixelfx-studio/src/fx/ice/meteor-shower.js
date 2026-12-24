import { rand, smooth, mix } from "../../core/index.js";
import { shower, showerMeta } from "../_meteor.js";

export const meta = showerMeta(true);

function cluster(p, x, y, t, s, seed, c) {
  if (t > 4.38) return;
  for (let i = 0; i < 11; i++) {
    const u = (i * 5 % 11) / 5 - 1;
    const a = u * 1.28 + (rand(seed, i) - 0.5) * 0.24;
    const k = smooth(0, 0.18 + 0.2 * rand(i, seed), t) * (1 - smooth(4, 4.08 + 0.16 * rand(seed, i), t));
    if (!k) continue;
    const dx = Math.sin(a), dy = -Math.cos(a);
    const r = s * k * (19 + rand(i, seed, 2) * 16) * (1 - i * 0.034);
    const w = s * k * (3 + rand(i, seed, 4) * 3);
    const X = x + 9 * u, Y = y - 5 + i * 0.56;
    const tx = X + dx * r, ty = Y + dy * r;
    const bx = X + dx * r * 0.72, by = Y + dy * r * 0.72;
    const shine = (0.5 + 0.5 * Math.sin(t * 4 + i)) ** 7;
    for (const side of [-1, 1]) {
      const px = bx + side * dy * w, py = by - side * dx * w;
      p.tri(X, Y, px, py, tx, ty, side < 0 ? c[1] : c[3]);
      p.tri(bx, by, px, py, tx, ty, side < 0 ? c[3] : c[5]);
    }
    p.line(X, Y, tx, ty, mix(c[3], c[6], shine));
    p.glow(tx, ty, 8, c[4], 0.22 + shine * 0.56);
  }
  const flash = smooth(3.89, 4.02, t) * (1 - smooth(4.02, 4.38, t));
  p.glow(x, y - 12, 39 * s, c[5], flash * 2.2);
}

export function draw(p, t, o) {
  shower(p, t, o, true, cluster);
}

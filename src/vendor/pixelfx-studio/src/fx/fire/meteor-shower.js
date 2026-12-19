import { rand, smooth, seg, mix, TAU } from "../../core/index.js";
import { shower, showerMeta } from "../_meteor.js";

export const meta = showerMeta(false);

function eruption(p, x, y, t, s, seed, c) {
  if (t >= 2.45) return;
  for (let i = 0; i < 24; i++) {
    const h = seg(t, 0, 1.1 + rand(seed, i) * 1.35);
    if (h >= 1) continue;
    const a = TAU * i / 24, u = rand(i, seed);
    const d = s * (9 + u * 25) * (1 - (1 - h) ** 5);
    const X = x + Math.cos(a) * d - 8 * h;
    const Y = y + Math.sin(a) * d * 0.48 - s * (6 + h * (19 + u * 32));
    const R = s * (5 + u * 9) * (0.55 + 0.45 * smooth(0, 0.14, h));
    const heat = 1 - smooth(0.04, 0.21 + rand(i, 3) * 0.33, h);
    p.disc(X, Y, R, mix(c[0], c[1], u), z => (1 - z ** 3) * (1 - h) * 0.79);
    if (!heat) continue;
    for (let j = 0; j < 5; j++) {
      const b = a + j * 2.4 + t * 3;
      const px = X + Math.cos(b) * R * 0.62, py = Y + Math.sin(b) * R * 0.62;
      const r = R * heat * (0.24 + 0.56 * rand(seed, i, j));
      p.disc(px, py, r, z => mix(c[3], c[5], (1 - z) * heat), heat);
      p.glow(px, py, r * 2, c[4], heat * 0.55);
    }
  }
}

export function draw(p, t, o) {
  shower(p, t, o, false, eruption);
}

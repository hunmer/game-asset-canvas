import { READY, fit, smooth, seg, TAU, rand } from "../../core/index.js";

export const meta = {
  name: "沧浪回卷", desc: "碧蓝水粒逆流抬升，白沫在浪峰向内翻卷，拍下后激起错落水花。",
  tags: ["move", "one-shot", "particles", "沧浪回卷", "surf", "spray", "浪峰", "水花"],
  size: [342, 222], origin: [78, 156], duration: 3.9, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#082441", "#0b4773", "#0c74a3", "#04aabc", "#21e5db", "#88fcff", "#c3ecff", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.25, { ...READY, x: -2, y: 0, fx: 3, fy: -16, bx: 9, by: -18, crouch: 6 }],
    [0.67, { ...READY, x: 3, y: 0, fx: 11, fy: -30, bx: 9, by: -29 }],
    [1.1, { ...READY, x: 5, y: -7, fx: -8, fy: -39, bx: 10, by: -38 }],
    [1.6, { ...READY, x: 4, y: -12, fx: -14, fy: -27, bx: 13, by: -30 }],
    [2.02, { ...READY, x: 4, y: -7, fx: 8, fy: -35, bx: 10, by: -36 }],
    [2.33, { ...READY, x: 14, y: 0, fx: 17, fy: -19, bx: 12, by: -20, lean: 5, crouch: 6 }],
    [2.67, { ...READY, x: 7, y: 0, fx: 9, fy: -20, bx: 8, by: -18, crouch: 4 }],
    [3.25, { ...READY, x: 0, y: 0, fx: 10, fy: -28, bx: -7, by: -24 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 2.33, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p, t, o) {
  const c = fit(o.palette, 8);
  const h = t - 2.33;
  const grow = smooth(0, 1.55, t), roll = smooth(.93, 2.32, t);
  if (h < .55) {
    for (let i = 0; i < 1840; i++) {
      const phase = rand(i, o.seed), s = rand(i, 1), z = rand(i, 2);
      const k = smooth(phase * .94, 1.45, t) * (1 - smooth(-.06, .11 + phase * .42, h));
      if (!k) continue;
      // Each droplet follows the rising back of the wave, then curls over the lip.
      const u = (phase + t * (.19 + z * .07)) % 1;
      const b = seg(u, 0, .57), f = seg(u, .57, 1);
      const a = PI + f * (1.36 + 2.34 * roll);
      const r = (54 - f * 21 * roll) * (.59 + .41 * s);
      const froth = s ** 6 * 13 * sin(z * 51 + t * 7);
      const drop = smooth(1.98 + phase * .26, 2.49, t);
      const x = 4 + grow * (b * (77 + 67 * roll) + r * cos(a) * b + froth);
      const y = -4 - grow * ((57 - r * sin(a)) * b ** 2 + froth * b) * (1 - drop) + z * 7;
      const w = k * (1 + 5 * z);
      const dx = u < .57 ? -w : w * sin(a);
      const dy = u < .57 ? w * b : w * cos(a);
      p.line(x, y, x + dx, y + dy, c[s > .91 ? 7 : s > .74 ? 5 : 2 + i % 3], k);
      if (i % 6 === 0) p.glow(x, y, 7, c[3], k * .34);
    }
  }
  if (h <= 0) return;
  for (let i = 0; i < 620; i++) {
    const u = (h - .2 * rand(i, 8)) / (.43 + .9 * rand(i, o.seed));
    if (u <= 0 || u >= 1) continue;
    const a = rand(i, 5) * 2 - 1, height = 9 + 93 * rand(i, 9) ** 3;
    const x = 151 + 97 * a * Math.sqrt(u), y = -6 - 4 * height * u * (1 - u) + 14 * u;
    const d = 9 * (1 - u);
    p.line(x, y, x - a * d, y + d * (1 - 2 * u), c[3 + i % 5], 1 - u);
    if (i % 3 === 0) p.glow(x, y, 6, c[5], .46 * (1 - u));
  }
}

import { READY, fit, smooth, seg, TAU, rand } from "../../core/index.js";

export const meta = {
  name: "银流穿脉", desc: "银蓝微尘自掌心螺旋喷射，三股流束交叉穿击，余流散成金色星屑。",
  tags: ["move", "one-shot", "particles", "银流穿脉", "silver", "helix", "螺旋", "穿刺"],
  size: [342, 222], origin: [78, 156], duration: 3.6, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#101538", "#193e88", "#3370dc", "#369df8", "#5cdeff", "#b3ffff", "#ffd884", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.29, { ...READY, x: -3, y: 0, fx: 6, fy: -29, bx: 7, by: -30, armsFront: true }],
    [0.61, { ...READY, x: 0, y: 0, fx: -12, fy: -36, bx: 13, by: -34 }],
    [1.02, { ...READY, x: 4, y: 0, fx: 13, fy: -37, bx: -8, by: -23 }],
    [1.44, { ...READY, x: 2, y: -6, fx: -8, fy: -31, bx: 11, by: -33 }],
    [1.65, { ...READY, x: 9, y: 0, fx: 16, fy: -26, bx: -7, by: -20, lean: 5 }],
    [2.16, { ...READY, x: 6, y: 0, fx: 8, fy: -35, bx: 7, by: -22 }],
    [2.48, { ...READY, x: 11, y: 0, fx: 18, fy: -23, bx: -7, by: -26, lean: 5, crouch: 5 }],
    [2.9, { ...READY, x: 4, y: 0, fx: 9, fy: -26, bx: 7, by: -27 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 2, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 2.36, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 2.72, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p, t, o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette, 8);
  for (let n = 0; n < act.hits.length; n++) {
    const age = t - act.hits[n].t;
    if (age < -1.94 || age > .84) continue;
    for (let i = 0; i < 350; i++) {
      const phase = rand(o.seed, i, n) * TAU;
      const delay = rand(i, 1, n) ** 1.5;
      const q = age - .47 * delay;
      const u = seg(q, -.53, 0);
      const charge = smooth(-1.94 + .73 * delay, -.63, q);
      const f = charge * (1 - smooth(.01, .12 + .25 * rand(i, 2), q));
      if (!f) continue;
      // The rotating stream narrows at the knuckles and again at the hit.
      const a = n * TAU / 3 + 12 * t - 8 * u + phase * .46;
      const w = rand(i, 4) ** 3;
      const r = (1 - u) * (12 + w * 30) + sin(PI * u) * (17 + w * 9);
      const drift = smooth(0, .46, q);
      const x = 11 + 145 * u + (1 - u) * (r * cos(a) - 44 * delay) + drift * (54 + 39 * w);
      const y = -30 + 7 * u + r * sin(a) + (5 + 45 * drift) * sin(phase);
      const d = (1 + 9 * u) * (1 - delay) * f;
      p.line(x, y, x - d, y + d * .39 * cos(a), c[2 + i % 4], f);
      if (i % 4 === 0) p.glow(x, y, 6, c[3], f * .34);
      if (i % 17 === 0) p.dot(x, y, c[7], f);
    }
    if (age < 0) continue;
    for (let i = 0; i < 166; i++) {
      const u = age / (.22 + .61 * rand(n, i, 9));
      if (u >= 1) continue;
      const a = (rand(o.seed, n, i) - .5) * (i % 4 ? 1.3 : TAU);
      const r = (26 + 69 * rand(i, n)) * (1 - (1 - u) ** 4);
      const x = 156 + r * cos(a), y = -23 + r * .73 * sin(a) + 8 * u;
      const d = 15 * (1 - u) ** 4;
      p.line(x, y, x - d * cos(a), y - d * sin(a), c[4 + i % 4], 1 - u);
      if (i % 3 === 0) p.glow(x, y, 7, c[5], .54 * (1 - u));
    }
  }
}

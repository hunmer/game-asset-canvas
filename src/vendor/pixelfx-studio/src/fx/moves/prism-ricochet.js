import { READY, fit, smooth, seg, TAU, rand, sparkle } from "../../core/index.js";

export const meta = {
  name: "棱镜折射", desc: "扬手抛出三面水晶镜，虹彩光束逐镜折转，聚焦迸射。",
  tags: ["move", "one-shot", "prism-ricochet", "棱镜折射"],
  size: [316, 204], origin: [78, 156], duration: 2.6, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#110d38", "#451d9d", "#944def", "#fe62ca", "#1fcdf5", "#85fff7", "#fff3a8", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.22, { ...READY, lean: -3, crouch: 6, fx: -8, fy: -17 }],
    [0.42, { ...READY, lean: 3, fx: 10, fy: -40, bx: -7, by: -23, toeB: true }],
    [0.84, { ...READY, fx: 7, fy: -33, bx: 3, by: -31 }],
    [1, { ...READY, x: 6, lean: 5, fx: 18, fy: -26, bx: -6, by: -24, ffx: 12 }],
    [1.68, { ...READY, x: 6, lean: 5, fx: 18, fy: -26, bx: -6, by: -24 }],
    [1.96, { ...READY, lean: -3, fx: 6, fy: -31 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 1.36, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p, t, o) {
  const c = fit(o.palette, 8);
  const pts = [[24,-26], [70,-111], [98,-31], [180,-95], [156,-23]];
  for (let i = 1; i <= 3; i++) {
    const u = smooth(0.31 + i * 0.045, 0.66 + i * 0.1, t);
    const k = u * (1 - smooth(1.7 + i * 0.07, 2.18 + i * 0.07, t));
    if (!k) continue;
    const x = 10 + u * (pts[i][0] - 10), y = -38 + u * (pts[i][1] + 38) - 32 * sin(PI * u);
    const a = 7 * (1 - u) + (i - 2) * 0.35;
    const corners = [];
    for (let j = 0; j < 4; j++) {
      const dx = cos(j * PI / 2) * 18 * k, dy = sin(j * PI / 2) * 10 * k;
      corners.push([x + dx * cos(a) - dy * sin(a), y + dy * cos(a) + dx * sin(a)]);
    }
    p.glow(x, y, 28, c[2], k);
    for (let j = 0; j < 4; j++) {
      const A = corners[j], B = corners[(j + 1) % 4];
      p.tri(x, y, ...A, ...B, c[j + 1], k);
      p.line(...A, ...B, c[5 + j % 3], k);
    }
    sparkle(p, x, y, k * 7, c[7], c[5]);
  }
  for (let i = 0; i < 4; i++) {
    const q = seg(t, 1 + i * 0.09, 1.09 + i * 0.09), k = 1 - smooth(1.53 + i * 0.06, 1.8 + i * 0.06, t);
    if (!q || !k) continue;
    const [x,y] = pts[i], dx = pts[i+1][0] - x, dy = pts[i+1][1] - y;
    const X = x + dx * q, Y = y + dy * q;
    p.glowLine(x, y, X, Y, 13, c[2 + i], k);
    for (let j = -1; j <= 1; j++) {
      const a = j * 0.033 * k;
      p.line(x + dy*a, y - dx*a, X + dy*a, Y - dx*a, c[j ? j < 0 ? 3 : 5 : 7], k);
    }
    p.glow(X, Y, 21, c[5], k);
  }
  const u = seg(t, 1.36, 2.26);
  if (u > 0 && u < 1) {
    p.glow(156, -23, 53, c[3], 2 * (1-u) ** 4);
    for (let i = 0; i < 48; i++) {
      const a = TAU * i / 48, r = (1 - (1-u) ** 4) * (18 + 45 * rand(o.seed, i));
      const x = 156 + cos(a)*r, y = -23 + sin(a)*r + 8*u;
      p.tri(x,y, x+3*(1-u),y-1, x-10*cos(a)*(1-u),y-10*sin(a)*(1-u), c[3+i%5], 1-u);
    }
  }
}

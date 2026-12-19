import { READY, fit, smooth, seg, TAU, rand, sparkle } from "../../core/index.js";

export const meta = {
  name: "万剑归鞘", desc: "剑指引动九柄青锋，绕身列阵后连贯穿刺，弧光倒卷归鞘。",
  tags: ["move", "one-shot", "orbit-blades", "万剑归鞘"],
  size: [328, 216], origin: [78, 156], duration: 3.4, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#091535", "#143f77", "#146898", "#13b9ba", "#48edd6", "#b6fffd", "#ffc961", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.24, { ...READY, crouch: 6, fx: -4, fy: -17, bx: -8, by: -19 }],
    [0.64, { ...READY, fx: -9, fy: -40, bx: 11, by: -38, crouch: 0 }],
    [1.16, { ...READY, y: -13, fx: -14, fy: -31, bx: 14, by: -31, ffy: -7, fby: -3 }],
    [1.36, { ...READY, x: 8, lean: 5, fx: 18, fy: -26, bx: -7, by: -21, ffx: 13, toeB: true }],
    [1.9, { ...READY, x: 8, lean: 5, fx: 18, fy: -26, bx: -7, by: -21 }],
    [2.4, { ...READY, fx: 5, fy: -39, bx: -7, by: -18 }],
    [2.95, { ...READY, fx: -6, fy: -18, bx: -8, by: -17, crouch: 5 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 1.6, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 1.83, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 2.06, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

function path(i, t) {
  const a = i * TAU / 9 + t * 6;
  const rise = smooth(0.15 + i * 0.03, 0.68, t);
  const rank = smooth(0.79, 1.2, t);
  let x = -6 + rise * (6 + 50 * cos(a)), y = -18 - rise * (36 - 22 * sin(a));
  x += (30 + 13 * sin(i * PI / 8) - x) * rank;
  y += (-112 + i * 12 - y) * rank;
  const fire = seg(t, 1.34 + i * 0.055, 1.68 + i * 0.055);
  x += (202 - x) * fire;
  y += (-23 + (i - 4) * 2 - y) * fire;
  const back = smooth(2.16 + i * 0.038, 2.65 + i * 0.038, t);
  return [x - 208 * back, y + (-18 - y) * back - (55 + i * 5) * sin(PI * back)];
}

export function draw(p, t, o) {
  const c = fit(o.palette, 8);
  for (let i = 0; i < 9; i++) {
    const k = smooth(0.15 + i * 0.03, 0.68, t) * (1 - smooth(2.53 + i * 0.038, 2.66 + i * 0.038, t));
    if (!k) continue;
    const [x,y] = path(i,t);
    for (let j = 1; j <= 9; j++) {
      const [X,Y] = path(i, t - j * 0.013);
      p.line(x,y,X,Y,c[j < 3 ? 5 : 3], k * (1-j/10));
      p.glow(X,Y,8,c[3],k*0.19);
    }
    const a = (1 - smooth(0.68, 1.18, t)) * (i*TAU/9 + t*6 + PI/2)
      + Math.atan2(-23 - y, Math.max(1, 156 - x)) * smooth(0.8, 1.15, t)
      - PI * smooth(2.05 + i*0.038, 2.3 + i*0.038, t);
    const dx = cos(a)*k, dy = sin(a)*k;
    p.line(x-8*dx,y-8*dy,x,y,c[6]);
    p.line(x-5*dy,y+5*dx,x+5*dy,y-5*dx,c[6]);
    for (const s of [-1,1]) p.tri(x,y,x+2*dy*s,y-2*dx*s,x+22*dx,y+22*dy,c[s>0?4:7]);
    p.glowLine(x,y,x+21*dx,y+21*dy,7,c[4],0.46*k);
  }
  for (let i = 0; i < 56; i++) {
    const u = seg(t, 1.55 + i*0.009, 1.98 + i*0.009);
    if (!u || u === 1) continue;
    const a = TAU * rand(i,o.seed), r = 58 * (1-(1-u)**2);
    p.line(156+cos(a)*r,-23+sin(a)*r,156+cos(a)*(r-11*(1-u)),-23+sin(a)*(r-11*(1-u)),c[i%2?4:6],1-u);
  }
  const f = sin(PI * seg(t, 2.56, 3.25));
  if (f > 0.01) sparkle(p,-6,-18,17*f,c[7],c[4]);
}

import { READY, fit, smooth, seg, TAU, rand } from "../../core/index.js";

export const meta = {
  name: "星尘坍缩", desc: "散星卷入倾斜引力流，四周尘埃加速坍缩，撞击后沿两极喷出。",
  tags: ["move", "one-shot", "particles", "星尘坍缩", "gravity", "stardust", "星尘", "引力"],
  size: [342, 222], origin: [78, 156], duration: 3.55, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#171034", "#352179", "#633acc", "#8055ff", "#5db0ff", "#9df4ff", "#ffd48f", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.25, { ...READY, x: 0, y: 0, fx: -6, fy: -20, bx: 10, by: -29 }],
    [0.59, { ...READY, x: 0, y: 0, fx: -10, fy: -38, bx: 12, by: -20 }],
    [0.94, { ...READY, x: 3, y: 0, fx: 12, fy: -34, bx: -7, by: -24 }],
    [1.25, { ...READY, x: 3, y: -8, fx: 10, fy: -21, bx: -9, by: -37 }],
    [1.61, { ...READY, x: 3, y: -8, fx: -10, fy: -31, bx: 10, by: -23 }],
    [1.96, { ...READY, x: 3, y: -12, fx: -13, fy: -34, bx: 13, by: -34 }],
    [2.38, { ...READY, x: 8, y: 0, fx: 13, fy: -26, bx: 12, by: -25, lean: 4, crouch: 5 }],
    [2.66, { ...READY, x: 5, y: 0, fx: 8, fy: -29, bx: 7, by: -26 }],
    [3.03, { ...READY, x: 0, y: 0, fx: -6, fy: -26, bx: 12, by: -24 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 2.39, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p, t, o) {
  const c = fit(o.palette, 8);
  const h = t - 2.39, close = smooth(1.85, 2.41, t);
  if (h < .19) {
    for (let i = 0; i < 1770; i++) {
      const seed = rand(o.seed,i), lane = i%5, depth = rand(i,5);
      const k = smooth(seed*.97,1.37,t)*(1-smooth(0,.08+.1*depth,h));
      if (!k) continue;
      const u = (seed + t * .32) % 1;
      const r = (8 + 110 * (1-u)**1.18) * (1-close);
      const a = lane*TAU/5 + u*5.6 + t*1.2 + depth**3*1.6 + 2.7*close;
      const tilt = .38 + .23*sin(t*3);
      const x = 116 + 40*close + r*cos(a);
      const y = -53 + 30*close + r*(tilt*sin(a) - .22*cos(a)) + (depth-.5)*15;
      const f = k * sin(PI*u)**.46;
      const d = (1 + 4*depth + 12*close) * f;
      p.line(x, y, x+d*(sin(a)+.6*cos(a)), y-d*tilt*cos(a), c[i%9===0?6:2+i%4], f);
      if(i%4===0)p.glow(x,y,7,c[i%3?3:4],.32*f);
      if(i%31===0)p.circle(x,y,1.3,c[7],f);
    }
  }
  if(h<=0)return;
  for(let i=0;i<784;i++){
    const u=(h-.12*rand(o.seed,i))/(.28+.72*rand(i,3));
    if(u<=0||u>=1)continue;
    const r=(24+69*rand(i,o.seed))*(1-(1-u)**4);
    const a=(i%2?PI:0)-.53+(rand(i,2)-.5)*(.35+u*.92)*(i%5?1:5);
    const x=156+r*cos(a),y=-23+r*sin(a)*.78;
    const d=(1-u)**3*(3+19*rand(i,8));
    p.line(x,y,x-d*cos(a),y-d*sin(a)*.78,c[3+i%5],1-u);
    if(i%4===0)p.glow(x,y,7,c[4],.55*(1-u));
  }
}

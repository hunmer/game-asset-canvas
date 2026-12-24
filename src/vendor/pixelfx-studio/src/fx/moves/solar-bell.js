import { READY, fit, smooth, seg, TAU, rand, sparkle } from "../../core/index.js";

export const meta = {
  name: "震天金钟", desc: "踏步蓄拳，撞响悬空日纹巨钟，层层声浪荡开金色火花。",
  tags: ["move", "one-shot", "solar-bell", "震天金钟"],
  size: [328, 220], origin: [78, 156], duration: 2.9, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#380c1b", "#81351c", "#ba5521", "#ec8324", "#ffc03d", "#ffea76", "#fff3c3", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.35, { ...READY, x: -6, lean: -3, fx: -10, fy: -30, bx: 11, by: -25, crouch: 5 }],
    [0.72, { ...READY, x: -11, lean: -5, fx: -13, fy: -24, bx: 9, by: -22, crouch: 6 }],
    [0.88, { ...READY, x: 14, lean: 5, fx: 19, fy: -28, bx: -8, by: -20, ffx: 13, fbx: -11, toeB: true, ghost: 1 }, "line"],
    [1.13, { ...READY, x: 14, lean: 5, fx: 19, fy: -28, bx: -8, by: -20 }],
    [1.38, { ...READY, x: 4, lean: -5, fx: 8, fy: -35, bx: 9, by: -28, y: -6 }],
    [1.65, { ...READY, crouch: 6, fx: 9, fy: -18 }],
    [2.16, { ...READY, fx: 12, fy: -29, bx: 7, by: -26 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 1.17, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 1.48, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 1.79, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p,t,o) {
  const c = fit(o.palette,8), q = Math.max(0,t-0.88);
  const k = smooth(0,0.52,t)*(1-smooth(1.94,2.66,t));
  const swing = sin(q*20)*Math.exp(-q*2)*0.26;
  const X = 63, Y = -84 - (1-k)*38;
  if (k > 0) {
    p.glow(X,Y+38,56,c[3],0.63*k);
    p.ring(X,Y-6,6,2,c[5],k);
    for (let j=0;j<=63;j++) {
      const x = X + j*swing, y = Y+j;
      const r = 6 + 13*Math.sqrt(seg(j,0,13)) + 10*(j/63)**5;
      const rim = [5,12,15,47,51,60,62].includes(j);
      p.line(x-r,y,x+r,y,c[rim?5:2],k);
      if (!rim) {
        p.line(x-r*0.89,y,x+r*0.52,y,c[3],k);
        p.line(x-r*0.62,y,x-r*0.27,y,c[4],k);
        p.dot(x-r*0.56,y,c[6],k);
      }
      p.dot(x+r,y,c[5],k);
    }
    const x = X + 31*swing;
    p.ellipse(X+63*swing,Y+63,29,5,c[5],k);
    p.ellipse(X+63*swing,Y+64,26,4,c[1],k);
    p.circle(X+66*swing,Y+66,5,c[4],k);
    p.ring(x,Y+31,8,2,c[6],k);
    for (let i=0;i<12;i++) {
      const a=i*TAU/12;
      p.line(x+10*cos(a),Y+31+10*sin(a),x+14*cos(a),Y+31+14*sin(a),c[6],k);
    }
  }
  const f = sin(PI*seg(t,0.58,1.18));
  if (f>0.01) {
    const x = -24 + 57*seg(t,0.72,0.88);
    p.glow(x,-28,30,c[3],f*2);
    sparkle(p,x,-28,21*f,c[7],c[5]);
  }
  for (let i=0;i<3;i++) {
    const u=seg(q,i*0.31,i*0.31+0.85);
    if (!u || u===1) continue;
    const x=80+145*(1-(1-u)**2), r=14+53*u, a=1-smooth(0.42,1,u);
    for (let j=0;j<300;j++) {
      const b=TAU*j/300, dx=cos(b)*r*0.28, dy=sin(b)*r;
      p.line(x+dx,-30+dy,x+dx+3*a,-30+dy,c[6],a);
      p.dot(x+dx-5,-30+dy,c[3],a);
      if (j%6===0) p.glow(x+dx,-30+dy,12,c[4],a*0.49);
    }
    for (let j=0;j<36;j++) {
      const h=rand(o.seed,j,i)*2-1;
      p.line(x-30*u,-30+r*h,x-7*u,-30+r*h,c[4],a*0.55);
    }
  }
}

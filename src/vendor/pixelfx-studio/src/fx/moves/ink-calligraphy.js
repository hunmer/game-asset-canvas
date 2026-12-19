import { READY, fit, smooth, seg, TAU, rand, sparkle, poseAt } from "../../core/index.js";

export const meta = {
  name: "狂草飞白", desc: "挥毫写下凌空剑气般的「天」字，飞白墨迹散开，朱印镇落。",
  tags: ["move", "one-shot", "ink-calligraphy", "狂草飞白"],
  size: [342, 222], origin: [78, 156], duration: 3.2, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#090b15", "#202331", "#474456", "#898796", "#d22a2d", "#ff5c39", "#ffe7b6", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.24, { ...READY, x: 0, y: 0, fx: -6, fy: -36, bx: 8, by: -22 }],
    [0.5, { ...READY, x: 5, y: 0, fx: 14, fy: -35, bx: -8, by: -21, lean: 3 }],
    [0.65, { ...READY, x: 0, y: 0, fx: -9, fy: -30, bx: 10, by: -23 }],
    [0.94, { ...READY, x: 7, y: 0, fx: 16, fy: -28, bx: -8, by: -23, lean: 4 }],
    [1.08, { ...READY, x: 5, y: 0, fx: 9, fy: -39, bx: 7, by: -20 }],
    [1.4, { ...READY, x: -3, y: 0, fx: -9, fy: -18, bx: 11, by: -27, crouch: 6 }],
    [1.55, { ...READY, x: 0, y: 0, fx: 7, fy: -34, bx: -7, by: -20 }],
    [1.84, { ...READY, x: 9, y: 0, fx: 16, fy: -17, bx: -9, by: -27, lean: 5, crouch: 6 }],
    [2.04, { ...READY, x: 6, y: 0, fx: 9, fy: -39, bx: 8, by: -34 }],
    [2.27, { ...READY, x: 12, y: 0, fx: 17, fy: -20, bx: 13, by: -18, lean: 6, crouch: 6 }],
    [2.65, { ...READY, x: 5, y: 0, fx: 9, fy: -22, bx: 7, by: -20 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 2.27, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

const strokes = [[.22,.5,88,-116,151,-124],[.63,.94,68,-82,175,-93],[1.04,1.42,129,-118,64,-19],[1.52,1.84,122,-82,184,-25]];

export function draw(p,t,o) {
  const c=fit(o.palette,8), q=poseAt(act.poses,t);
  const k=smooth(0,.18,t)*(1-smooth(2.38,2.98,t));
  if(k) {
    const x=q.x+q.fx,y=q.fy;
    p.line(x-7,y-13,x+8,y+7,c[5],k);
    p.tri(x+6,y+6,x+11,y+4,x+15,y+16,c[0],k);
    p.glow(125,-73,77,c[6],k*.45);
  }
  for(const [a,b,x,y,X,Y] of strokes){
    const u=seg(t,a,b);
    if(!u||!k)continue;
    for(let j=0;j<=124*u;j++){
      const v=j/124, w=(2+6*sin(PI*v)**.6)*k;
      const A=x+(X-x)*v+(a===1.04?17:0)*sin(PI*v),B=y+(Y-y)*v+4*sin(PI*v);
      const dx=(Y-y)*w/80,dy=(x-X)*w/80;
      p.line(A-dx,B-dy,A+dx,B+dy,c[0],k);
      p.dot(A+dx,B+dy,c[6],k);
      if(j%7!==0)p.dot(A-.54*dx,B-.54*dy,c[3],k);
      if(j%4===0)p.circle(A+26*(rand(o.seed,j)-.5),B+26*(rand(j,o.seed)-.5),rand(j,9)*2,c[1],k);
    }
    if(u<1)sparkle(p,x+(X-x)*u,y+(Y-y)*u,7,c[6],c[5]);
  }
  const v=seg(t,1.98,2.27),f=1-smooth(2.63,3.16,t);
  if(v&&f){
    const y=-125+102*v*v, r=30-13*v;
    for(let j=-r;j<=r;j++){
      p.line(156-r,y+j,156+r,y+j,c[4],f);
      if(j%4===0)p.dot(156+r,y+j,c[6],f);
    }
    for(const d of [-1,1]){
      p.line(156-r+2,y+d*(r-2),156+r-2,y+d*(r-2),c[6],f);
      p.line(156+d*(r-2),y-r+2,156+d*(r-2),y+r-2,c[6],f);
      p.line(146,y+5*d,166,y+5*d,c[6],f);
      p.line(156+6*d,y-10,156+6*d,y+10,c[6],f);
    }
    p.line(156,y-11,156,y+11,c[6],f);
    const hit=seg(t,2.27,3.15);
    if(hit)for(let i=0;i<64;i++){
      const a=i*TAU/64,R=22+49*rand(i,o.seed)*Math.sqrt(hit);
      p.circle(156+R*cos(a),y+R*sin(a),3*(1-hit),c[i%2?0:5],1-hit);
    }
  }
}

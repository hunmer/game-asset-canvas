import { READY, fit, smooth, seg, TAU, rand, sparkle, poseAt } from "../../core/index.js";

export const meta = {
  name: "绫舞无双", desc: "双袖翻舞，绯绫与金丝交织成八字，回身拽紧缚敌。",
  tags: ["move", "one-shot", "silk-infinity", "绫舞无双"],
  size: [342, 222], origin: [78, 156], duration: 3, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#510d37", "#98265a", "#d52567", "#f7437e", "#ff928f", "#ffe078", "#ffe6d3", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.25, { ...READY, x: -4, y: 0, fx: -11, fy: -22, bx: 10, by: -32, crouch: 5 }],
    [0.56, { ...READY, x: 5, y: -6, fx: 12, fy: -38, bx: -8, by: -25, toeB: true }],
    [0.9, { ...READY, x: 10, y: 0, fx: 15, fy: -21, bx: -9, by: -35, lean: 3 }],
    [1.26, { ...READY, x: 7, y: -9, fx: -9, fy: -37, bx: 14, by: -21, ffy: -6 }],
    [1.62, { ...READY, x: 10, y: 0, fx: 15, fy: -24, bx: -8, by: -30, lean: 3 }],
    [1.97, { ...READY, x: 14, y: 0, fx: 16, fy: -27, bx: 12, by: -30, lean: 4 }],
    [2.18, { ...READY, x: 0, y: 0, fx: -9, fy: -26, bx: 4, by: -25, lean: -4, crouch: 5 }],
    [2.59, { ...READY, x: -5, y: 0, fx: -9, fy: -18, bx: 11, by: -22 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 2.18, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p,t,o) {
  const c=fit(o.palette,8), q=poseAt(act.poses,t);
  const pull=smooth(1.78,2.18,t), k=smooth(0,.35,t)*(1-smooth(2.18,2.68,t));
  for (const s of [-1,1]) {
    const hx=(q.x??0)+(s>0?q.fx:q.bx),hy=(q.y??0)+(s>0?q.fy:q.by);
    let lastX=hx,lastY=hy;
    for(let j=0;j<=430*k;j++) {
      const u=j/430, a=u*TAU+t*4.9;
      const v=smooth(0,.26,u), r=1-.84*pull;
      const X=92+64*pull+88*r*cos(a),Y=-39+16*pull+s*44*r*sin(2*a);
      const x=hx+(X-hx)*v, y=hy+(Y-hy)*v+9*(1-v)*sin(u*14+t*9);
      const w=(4+3*sin(4*a+s))*k*(1-u**9);
      p.line(x,y-w,x,y+w,c[s>0?3:2],k);
      p.line(lastX,lastY,x,y-w,c[s>0?5:4],k);
      lastX=x;lastY=y-w;
      if(j%10===0) p.glow(x,y,11,c[3],.29*k);
    }
  }
  const u=seg(t,2.14,2.95);
  if(!u||u===1)return;
  sparkle(p,156,-23,35*(1-u)**4,c[7],c[5]);
  for(let i=0;i<58;i++){
    const a=i*2.4+u,r=(20+55*rand(i,o.seed))*(1-(1-u)**3);
    const x=156+r*cos(a), y=-23+.74*r*sin(a)+20*u*u;
    p.line(x,y,x+5*cos(a+1),y+4*sin(a+1),c[3+i%4],1-u);
  }
}

import { READY, fit, smooth, seg, TAU, rand, sparkle } from "../../core/index.js";

export const meta = {
  name: "流星双棒", desc: "红蓝双棒交替翻飞，接棒转腕，两记流星先后破空。",
  tags: ["move", "one-shot", "juggle-clubs", "流星双棒"],
  size: [342, 222], origin: [78, 156], duration: 3, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#271840", "#5544a4", "#287beb", "#4cdfff", "#e4412c", "#ff9940", "#fff1a0", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.24, { ...READY, x: 0, y: 0, fx: -9, fy: -17, bx: 10, by: -21, crouch: 5 }],
    [0.47, { ...READY, x: 0, y: 0, fx: -8, fy: -37, bx: 11, by: -18 }],
    [0.71, { ...READY, x: 4, y: 0, fx: -11, fy: -20, bx: 12, by: -38 }],
    [0.96, { ...READY, x: 2, y: 0, fx: -10, fy: -34, bx: 10, by: -21 }],
    [1.24, { ...READY, x: 2, y: 0, fx: -11, fy: -22, bx: 13, by: -34 }],
    [1.52, { ...READY, x: 5, y: 0, fx: 13, fy: -34, bx: -9, by: -23 }],
    [1.71, { ...READY, x: 11, y: 0, fx: 18, fy: -28, bx: -10, by: -26, lean: 6, toeB: true }],
    [1.92, { ...READY, x: 9, y: 0, fx: -8, fy: -26, bx: 13, by: -35 }],
    [2.11, { ...READY, x: 17, y: 0, fx: 15, fy: -25, bx: 17, by: -26, lean: 5, armsFront: true }],
    [2.48, { ...READY, x: 9, y: 0, fx: 9, fy: -20, bx: -9, by: -23, crouch: 6 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 1.96, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 2.36, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p,t,o) {
  const c=fit(o.palette,8);
  for (let i=0;i<2;i++) {
    const start=.25+.23*i, end=1.71+.4*i, u=seg(t,start,end), fly=seg(t,end,end+.25);
    const a=u*PI*3, b=a*4-PI/2+fly*PI*2.5;
    const x=(i?1:-1)*18*cos(a)+8*u+(156-(i?-10:26))*fly;
    const y=-24-85*Math.abs(sin(a))**.82-16*sin(PI*fly);
    const k=smooth(0,.23,t)*(1-smooth(end+.25,end+.29,t));
    const col=3+i*2;
    if(k){
      const dx=cos(b)*k,dy=sin(b)*k;
      if(fly) p.glowLine(x,y,x-48*fly,y-7,10,c[col],.9*k);
      for(let j=-10;j<=16;j++){
        const w=(j<0?1:1+4*sin(j*PI/16))*k;
        p.line(x+j*dx+w*dy,y+j*dy-w*dx,x+j*dx-w*dy,y+j*dy+w*dx,c[j<0||j===5||j===12?6:col-1],k);
        p.dot(x+j*dx+dy,y+j*dy-dx,c[7],k);
      }
      p.glow(x+10*dx,y+10*dy,18,c[col],k);
      for(let j=0;j<28;j++){
        const r=b-j*.05;
        p.dot(x+15*cos(r),y+15*sin(r),c[col],(1-j/28)*k);
      }
    }
    const hit=seg(t,end+.25,end+.83);
    if(!hit||hit===1)continue;
    sparkle(p,156,-24,32*(1-hit)**3,c[7],c[col]);
    for(let j=0;j<30;j++){
      const r=(24+39*rand(o.seed,j))*Math.sqrt(hit),h=TAU*j/30;
      p.line(156+r*cos(h),-24+r*sin(h),156+.74*r*cos(h),-24+.74*r*sin(h),c[col],1-hit);
    }
  }
}

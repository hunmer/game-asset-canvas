import { READY, fit, smooth, seg, TAU, rand, sparkle } from "../../core/index.js";

export const meta = {
  name: "命牌揭幕", desc: "五张鎏金命牌弧形展开，翻出星月日蚀，光辉交汇引爆。",
  tags: ["move", "one-shot", "tarot-fan", "命牌揭幕"],
  size: [342, 222], origin: [78, 156], duration: 3.3, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#140d33", "#312269", "#7341b3", "#b567e9", "#ffad69", "#ffe790", "#b3fbff", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.28, { ...READY, x: 0, y: 0, fx: 6, fy: -26, bx: 8, by: -29, armsFront: true }],
    [0.56, { ...READY, x: -3, y: 0, fx: -10, fy: -31, bx: 13, by: -28 }],
    [0.86, { ...READY, x: 6, y: 0, fx: 16, fy: -35, bx: -9, by: -21, lean: 4 }],
    [1.28, { ...READY, x: 2, y: 0, fx: 5, fy: -39, bx: 12, by: -28 }],
    [1.62, { ...READY, x: 4, y: 0, fx: 11, fy: -32, bx: 8, by: -33, armsFront: true }],
    [1.89, { ...READY, x: 0, y: 0, fx: -9, fy: -37, bx: 13, by: -35 }],
    [2.2, { ...READY, x: 8, y: 0, fx: 15, fy: -23, bx: 13, by: -25, lean: 5, armsFront: true }],
    [2.5, { ...READY, x: 4, y: 0, fx: 11, fy: -28, bx: 5, by: -24 }],
    [2.81, { ...READY, x: -4, y: 0, fx: 8, fy: -21, bx: -7, by: -20 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 2.3, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p,t,o) {
  const c=fit(o.palette,8);
  for(let i=-2;i<=2;i++){
    const u=smooth(.23+(i+2)*.074,.77+(i+2)*.074,t);
    const flip=smooth(1.12+i*.12,1.43+i*.12,t);
    const k=smooth(0,.26,t)*(1-smooth(2.29,2.71,t));
    if(!k)continue;
    const x=8+u*(126+44*i),y=-27-u*(86-11*i*i);
    const w=15*cos(flip*PI)*k,h=22*k,b=i*u*.16;
    const pt=(X,Y)=>[x+X*w*cos(b)-Y*h*sin(b),y+Y*h*cos(b)+X*w*sin(b)];
    p.glow(x,y,32,c[2],k);
    for(let j=-22;j<=22;j++){
      const r=j/22;
      p.line(...pt(-1,r),...pt(1,r),c[Math.abs(j)>=21?5:flip>.5?0:1],k);
    }
    for(const s of [-1,1]){
      p.line(...pt(s,-1),...pt(s,1),c[5],k);
      p.line(...pt(s*.85,-.9),...pt(s*.85,.9),c[3],k);
    }
    if(flip<.72){
      for(let a=0;a<8;a++)p.line(...pt(.66*cos(a*PI/4),.61*sin(a*PI/4)),...pt(.66*cos((a+3)*PI/4),.61*sin((a+3)*PI/4)),c[5],k);
    }else{
      const r=8*k;
      if(!i) {
        p.circle(x,y,r,c[5],k);
        for(let j=0;j<12;j++){
          const a=j*TAU/12+t;
          p.line(x+9*k*cos(a),y+9*k*sin(a),x+12*k*cos(a),y+12*k*sin(a),c[4],k);
        }
      } else if(Math.abs(i)===1){
        p.circle(x,y,r,c[6],k);
        p.circle(x+4*k*Math.sign(i),y-3*k,r*.88,c[0],k);
      } else {
        p.ring(x,y,r,1,c[4],k);
        sparkle(p,x,y,11*k,c[7],c[3]);
      }
      const v=smooth(1.86,2.3,t);
      if(v){
        const X=x+(156-x)*v,Y=y+(-23-y)*v;
        p.glowLine(x,y,X,Y,8,c[i%2?3:4],k*.69);
        p.line(x,y,X,Y,c[i%2?6:5],k);
      }
    }
  }
  const v=seg(t,2.28,3.24);
  if(!v||v===1)return;
  p.glow(156,-23,59,c[3],2*(1-v)**3);
  p.glowRing(156,-23,54*Math.sqrt(v),8,c[5],1-v);
  for(let i=0;i<34;i++){
    const a=i*2.4+v,r=(18+58*rand(i,o.seed))*Math.sqrt(v);
    sparkle(p,156+r*cos(a),-23+r*sin(a),5*(1-v),c[7],c[i%2?3:5]);
  }
}

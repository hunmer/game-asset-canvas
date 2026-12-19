import { READY, fit, smooth, seg, TAU, rand, sparkle, poseAt } from "../../core/index.js";

export const meta = {
  name: "琵琶裂弦", desc: "怀抱琵琶连扫三弦，音符化作金色弯刃，末奏破空。",
  tags: ["move", "one-shot", "pipa-blades", "琵琶裂弦"],
  size: [342, 222], origin: [78, 156], duration: 2.8, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#301027", "#692332", "#bd5432", "#f59438", "#ffd052", "#fff984", "#fff5cb", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.26, { ...READY, x: 0, y: 0, fx: 5, fy: -17, bx: 12, by: -36, armsFront: true }],
    [0.5, { ...READY, x: -3, y: 0, fx: 1, fy: -28, bx: 10, by: -38, armsFront: true }],
    [0.68, { ...READY, x: 2, y: 0, fx: 9, fy: -16, bx: 13, by: -36, armsFront: true }],
    [0.89, { ...READY, x: -1, y: 0, fx: 2, fy: -29, bx: 10, by: -38, armsFront: true }],
    [1.04, { ...READY, x: 3, y: 0, fx: 9, fy: -17, bx: 12, by: -37, armsFront: true }],
    [1.35, { ...READY, x: -5, y: 0, fx: -6, fy: -28, bx: 8, by: -38, lean: -3, armsFront: true }],
    [1.57, { ...READY, x: 6, y: 0, fx: 13, fy: -16, bx: 13, by: -37, lean: 3, armsFront: true }],
    [2.01, { ...READY, x: 4, y: 0, fx: 6, fy: -21, bx: 12, by: -35 }],
    [2.39, { ...READY, x: 0, y: 0, fx: 4, fy: -20, bx: 10, by: -31 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 1.04, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 1.4, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 1.93, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p,t,o) {
  const c=fit(o.palette,8),q=poseAt(act.poses,t),k=smooth(0,.25,t)*(1-smooth(2.15,2.66,t));
  if(k){
    const x=q.x+5,y=-18;
    for(let j=0;j<39;j++){
      const r=j<23?3+7*sin(PI*(j+3)/26)**1.7:2;
      const X=x+(j-8)*.38,Y=y+7-j;
      p.line(X-r,Y,X+r,Y,c[4],k);
      p.line(X-r+1,Y,X+r-1,Y,c[j<23?2:1],k);
      if(j>22&&j%3===0)p.line(X-r-1,Y,X+r+1,Y,c[5],k);
    }
    for(let j=-2;j<=2;j++)p.line(x+j,y+4,x+11+j,y-29,c[j%2?6:4],k);
    p.circle(x+12,y-32,3,c[4],k);
    p.glow(q.x+q.fx,q.fy,9,c[5],k);
  }
  for(let i=0;i<3;i++){
    const u=seg(t,.64+[0,.36,.89][i],1.18+[0,.36,.89][i]);
    if(!u||u===1)continue;
    const f=1-smooth(.75,1,u),x=12+192*u,y=-24+sin(PI*u)*(i-1)*14;
    const r=(30+12*i)*smooth(0,.24,u);
    for(let j=0;j<140;j++){
      const a=(j/140-.5)*2.72,X=x-r*(1-cos(a)),Y=y+r*sin(a);
      const w=(3+i*2)*sin(PI*j/140);
      p.line(X-w,Y,X,Y,c[4],f);
      p.dot(X,Y,c[7],f);
      if(j%7===0)p.glow(X,Y,12,c[4],f*.59);
    }
    for(let j=-2;j<=2;j++){
      for(let d=0;d<91;d++) {
        const v=d/90;
        p.dot(x-v*82*u,y+j*4+5*sin(v*8+i*3),c[5],f*(1-v));
      }
    }
    const hit=sin(PI*seg(u,.7,1));
    if(hit>.01)sparkle(p,156,-24,hit*22,c[7],c[4]);
    for(let j=0;j<12;j++){
      const X=x-u*96*rand(j,o.seed),Y=y+32*sin(j*2.4+u*4);
      p.circle(X,Y,1.8,c[5],f);
      p.line(X+1,Y,X+1,Y-7,c[5],f);
      p.line(X+1,Y-7,X+4,Y-5,c[5],f);
    }
  }
}

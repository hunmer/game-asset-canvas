import { fit, poseAt, rand, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "雷鼓齐鸣", desc: "连击三面雷鼓，电光凝成奔兽，最后一击雷霆贯地。",
  tags: ["move","drum","lightning","雷兽","one-shot"],
  size: [364, 190], origin: [66, 145], duration: 3.4, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 31, palette: ["#130d32","#432361","#954ebc","#ffb852","#5850f1","#4ccfff","#c6f9ff","#ffffff"] },
};

const beats = [[0.61,35,-18],[1.17,35,-51],[1.73,12,-73]];
export const act = {
  target: { x: 207 },
  poses: [[0,READY], ...beats.flatMap(([t], i) => [
    [t-0.21,{ ...READY,lean:-3,crouch:3,fx:-8,fy:-36,bx:8,by:-25 }],
    [t,{ ...READY,lean:i===2?0:5,crouch:i===0?6:0,fx:[15,15,6][i],fy:[-18,-36,-43][i],bx:-7,by:-25,ffx:11 },"in"],
  ]), [1.96,{...READY,lean:5,fx:17,fy:-24,bx:-10}], [2.65,READY], [3.4,READY]],
  hits: beats.map(([t],i)=>({t:t+0.51,stop:0.06,shake:0.17,amp:2+i,push:i===2?3:1,straw:14})),
};

const { sin, cos, PI } = Math;
function arc(p,c,x,y,X,Y,seed,k) {
  let a=x, b=y;
  for (let i=1;i<=14;i++) {
    const u=i/14, s=sin(u*PI)*13;
    const A=x+(X-x)*u+s*(rand(i,seed)-0.5), B=y+(Y-y)*u+s*(rand(seed,i)-0.5);
    p.line(a,b,A,B,c[7],k);
    p.glowLine(a,b,A,B,7,c[4],k);
    a=A; b=B;
  }
}
export function draw(p,t,o) {
  if(t<=0 || t>=meta.duration) return;
  const c=fit(o.palette,8), k=smooth(0,0.35,t)*(1-smooth(1.84,2.32,t));
  const q=poseAt(act.poses,t);
  let tipX=q.fx+3, tipY=q.fy-19;
  for(const [at,x,y] of beats) {
    const h=t-at, f=1-smooth(0,0.27,Math.abs(h));
    tipX+=(x-tipX)*f; tipY+=(y-tipY)*f;
    const r=14*k+3*f;
    if(k>0) {
      p.circle(x,y,r,c[1],k);
      p.ring(x,y,r,2,c[3],k);
      p.ring(x,y,r*0.72,1,c[2],k);
      for(let i=0;i<12;i++) {
        const a=i*PI/6+t;
        p.dot(x+r*0.85*cos(a),y+r*0.85*sin(a),c[7],k);
        p.circle(x+5*cos(a),y+5*sin(a),1+i%4*0.47,c[5],k);
      }
      p.glow(x,y,31,c[5],f*1.6);
    }
    if(h<=0 || h>1.36) continue;
    const u=Math.min(1,h/0.51), X=x+(207-x)*u,Y=y+(-24-y)*u-13*sin(PI*u);
    const seed=o.seed+Math.floor(h*24), life=1-smooth(0.5,0.74,h);
    if(life>0) {
      const w=at>1.6?1.38:1;
      for(const d of [-1,1]) {
        arc(p,c,X,Y+d*6,X-57*u,Y+d*13,seed+d,life);
        const pts=[[14,0],[6,d*7],[-5,d*10],[-20,d*18],[-12,d*6],[-25,0]];
        const path=pts.map(([a,b])=>[X+a*w,Y+b*w]);
        p.poly(path,c[1],life); p.polyline(path,c[5],life);
        p.line(X-4,Y+d*6,X+4,Y+d*3,c[7],life);
        p.glow(X+3,Y+d*4,13,c[5],life);
      }
      p.glow(X,Y,34,c[4],life*0.7);
    }
    if(h>0.51) {
      const burst=1-smooth(0.51,at>1.6?1.34:0.93,h);
      p.glow(207,-24,47,c[5],burst*1.5);
      for(let i=0;i<8;i++) {
        const a=i*PI/4;
        arc(p,c,207,-24,207+51*cos(a),-24+39*sin(a),seed+i,burst);
      }
      if(at>1.6) for(let j=-1;j<=1;j++) arc(p,c,207,0,207+j*24,-132,seed+j,burst);
    }
  }
  if(k>0) {
    p.beam(q.fx,q.fy,tipX,tipY,2,c[3],k); p.circle(tipX,tipY,3,c[7],k);
  }
}

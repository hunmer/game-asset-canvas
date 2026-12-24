import { READY, fit, TAU, seg, smooth, rand } from "../../core/index.js";

export const meta = {
  name: "焰芯悠悠球", desc: "甩出喷气飞轮穿过目标，绕背拉回，反向绕腕蓄速后再一次弹射收线。",
  tags: ["move", "yoyo", "喷气", "悠悠球", "one-shot"],
  size: [368, 184], origin: [72, 137], duration: 2.8, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#11142c","#374586","#0eb4ff","#82fcff","#ff492a","#ffbd43","#fff9eb"], seed: 59 },
};

const throwPose={...READY,lean:5,fx:17,fy:-27,bx:-10,by:-23,ffx:11};
const pull={...READY,lean:-4,fx:1,fy:-32,bx:9,by:-22,crouch:5};
export const act = {
  target:{x:159},
  poses:[[0,READY],[0.28,pull],[0.45,throwPose,"out"],[0.93,{...throwPose,fy:-36}],
    [1.24,pull],[1.54,{...pull,fx:-6,fy:-39}],[1.79,throwPose,"out"],[2.12,throwPose],[2.45,pull],[2.8,READY]],
  hits:[0.64,0.98,1.89,2.28].map(t=>({t,stop:0.04,shake:0.13,amp:2,push:1.9,straw:8})),
};

const { sin, cos, PI } = Math;
function path(t) {
  if(t<1.3){
    const u=seg(t,0.32,1.3);
    return [9+205*sin(PI*u)**2,-27+26*sin(TAU*u)*sin(PI*u)-8*u];
  }
  if(t<1.7){
    const a=TAU*seg(t,1.3,1.7);
    return [9-42*sin(a),-35-33*(1-cos(a))];
  }
  const u=seg(t,1.7,2.47);
  return [9+216*sin(PI*u),-35+15*sin(PI*u)+7*sin(2*PI*u)];
}

export function draw(p,t,o) {
  if(t<=0 || t>=2.72)return;
  const c=fit(o.palette,7), [x,y]=path(t);
  const k=smooth(0,0.23,t)*(1-smooth(2.45,2.72,t));
  if(k<0.03)return;
  const arm=9+8*smooth(0.32,0.5,t)-8*smooth(0.97,1.2,t);
  const slack=6*sin(t*13);
  for(let i=0;i<2;i++){
    const mid=(arm+x)*0.5, h=(-28+y)*0.5+slack+i*4;
    p.polyline([[arm,-28],[mid,h],[x,y]],c[2+i],k);
    p.glowLine(mid,h,x,y,5,c[2],k*0.4);
  }
  for(let j=42;j>=1;j--){
    const [X,Y]=path(t-j*0.004), f=1-j/43;
    p.circle(X,Y,5*f,c[j>18?4:5],f*k);
    p.glow(X,Y,12,c[4],0.35*f*k);
    if(j%3===0)p.dot(X,Y+20*(rand(j,o.seed)-0.5),c[6],f*k);
  }
  p.circle(x,y,13*k,c[0]);
  p.ring(x,y,12*k,2*k,c[3]);
  p.ring(x,y,8*k,2*k,c[1]);
  for(let i=0;i<5;i++){
    const a=t*28+i*TAU/5;
    p.line(x+4*k*cos(a),y+4*k*sin(a),x+10*k*cos(a+0.6),y+10*k*sin(a+0.6),c[5]);
  }
  p.circle(x,y,4*k,c[6]);
  p.glow(x,y,19,c[2],k);
  for(const hit of act.hits){
    const u=seg(t,hit.t,hit.t+0.36);
    if(u<=0 || u>=1)continue;
    const Y=path(hit.t)[1];
    p.glow(159,Y,34,c[5],1.6*(1-u)**3);
    for(let i=0;i<34;i++){
      const a=i*2.4,d=(14+43*rand(i,o.seed))*(1-(1-u)**3);
      const X=159+d*cos(a), H=Y+d*sin(a)*0.73;
      p.line(X,H,X+8*(1-u)*cos(a),H+8*(1-u)*sin(a),c[3+i%4],1-u);
    }
  }
}

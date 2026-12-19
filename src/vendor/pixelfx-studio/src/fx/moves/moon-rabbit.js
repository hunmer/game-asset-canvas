import { fit, rand, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "岚压三叠", desc: "三股风压拧成高速涡流，携着银青碎屑贯穿目标后卷散。",
  tags: ["move","wind","pressure","风压","碎屑","particles","one-shot"],
  size: [400, 258], origin: [54, 200], duration: 4, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#112747","#2b5066","#367d83","#56baac","#87ebdd","#c8fbf2","#ffffff"] },
};

const lift={...READY,fx:3,fy:-40,bx:7,by:-34,crouch:0};
const beats=[1.08,1.79,2.5];
export const act={
  target:{x:232},
  poses:[[0,READY],...beats.flatMap(t=>[[t-0.43,lift],[t,{...READY,crouch:8,lean:4,fx:15,fy:-15,bx:12,by:-17},"in"]]),
    [3.13,{...READY,fx:13,fy:-32}],[4,READY]],
  hits:beats.map(t=>({t:t+0.56,amp:3,stop:0.065,push:2.1,shake:0.18,straw:20})),
};
const {sin,cos,PI,min,max}=Math;

// Tail length follows velocity. Hot fragments cool into dim, isolated sparks.
function mote(p,c,x,y,dx,dy,u,power){
  const f=power*(1-u*u), color=c[min(6,1+Math.floor(5.4*(1-u)))];
  if(f<=0)return;
  p.line(x,y,x-dx,y-dy,color,min(1,f));
  p.light(x,y,color,f*0.39);
  if(power>0.96)p.glow(x,y,3+power*1.6,color,f*0.115);
}

function burst(p,c,seed,x,y,t,width,height,life,count){
  if(t<0||t>=life)return;
  for(let i=0;i<count;i++){
    const u=t/(life*(0.24+0.76*rand(seed,i)));
    if(u>=1)continue;
    const a=i*2.4, r=rand(i,seed,2)**1.5;
    const vx=cos(a)*r*width, vy=sin(a)*r*height;
    const f=1-(1-u)**3, h=0.18*(1-u)**3;
    const Y=y+vy*f-0.36*height*sin(PI*u)+18*u*u;
    mote(p,c,x+vx*f,Y>0?-Y*0.36:Y,vx*h,vy*h-2,u,0.58+1.43*rand(i,seed,8)**3);
  }
}

export function draw(p,t,o){
  if(t<=0||t>=meta.duration)return;
  const c=fit(o.palette,7), s=o.seed;
  for(const [j,at] of beats.entries()){
    const h=t-at;
    if(h< -1.05||h>1.51)continue;
    burst(p,c,s+j,232,-23,h-0.56,89,73,0.9,174);
    for(let i=0;i<426;i++){
      const d=rand(s,i), u=(h-0.34*d)/0.56;
      const a=i*2.4+(j%2?1:-1)*t*12+d*7;
      const amp=rand(i,s);
      if(u<0){
        const w=smooth(-0.97,-0.19,h);
        const r=(46-32*w)*amp;
        if(i<122)mote(p,c,20+r*cos(a),-35+r*sin(a),-6*sin(a),6*cos(a),0.68*d,w*1.24);
        continue;
      }
      if(u>1.49)continue;
      const f=smooth(0.98,1.49,u);
      const x=20+212*min(1,u)+f*(48+18*cos(i));
      const r=(12+31*sin(PI*min(1,u))+44*f)*(0.61+0.39*amp);
      const y=-24-24*sin(PI*u)+r*sin(a);
      const dx=3+13*amp,dy=0.38*r*cos(a)*(j%2?1:-1);
      mote(p,c,x,y,dx,dy,0.78*d+0.4*f,(1-f)*(0.69+0.81*amp));
      if(i%23===0)p.tri(x,y,x-dx,y-dy,x-3,y+3,c[5],0.72*(1-f));
    }
  }
}

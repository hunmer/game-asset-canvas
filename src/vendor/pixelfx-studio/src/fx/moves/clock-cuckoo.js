import { fit, rand, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "霜瀑崩裂", desc: "冰雾随手势升空，碎冰从高处倾泻，触地弹开成冷蓝冰屑。",
  tags: ["move","frost","waterfall","冰瀑","破碎","particles","one-shot"],
  size: [400, 258], origin: [54, 200], duration: 3.8, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#0b2350","#174981","#327edf","#24c6ea","#8ceafa","#c7faff","#ffffff"] },
};

const wind={...READY,fx:13,fy:-35,bx:9,by:-28};
export const act={
  target:{x:223},
  poses:[[0,READY],[0.4,wind],[0.72,{...wind,fx:4,fy:-18,bx:15,by:-21}],
    [1.14,wind],[1.52,{...wind,fx:4,fy:-18,bx:15,by:-21}],
    [1.83,{...READY,fx:3,fy:-43,crouch:0}],[2.12,{...READY,fx:19,fy:-25,lean:5},"in"],
    [2.64,{...READY,fx:10,fy:-20}],[3.8,READY]],
  hits:[{t:2.18,stop:0.09,amp:3,shake:0.25,push:3,straw:24}],
};
const {sin,cos,PI,min}=Math;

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
  for(let i=0;i<469;i++){
    const d=rand(s,i), u=(t-d*1.03)/(0.7+0.47*rand(i,4));
    if(u<=0||u>=1)continue;
    const x=13+211*u+22*sin(i+u*10)*u;
    const y=-22-124*(1-(1-u)**3)+15*sin(9*u+i);
    mote(p,c,x,y,6,-11*(1-u),0.95-u*0.73,1.4*sin(u*PI));
  }
  for(let i=0;i<785;i++){
    const d=rand(s,i), e=rand(i,2), a=i*2.4;
    const delay=(d-0.5)**3*4.4;
    const h=t-2.18-delay, u=1+h/(0.39+0.21*e);
    const x=223+75*cos(a)*e;
    if(u>0&&u<1){
      const X=x-32*(1-u)+7*sin(u*4+i),Y=-166+164*u*u;
      const l=(3+17*e)*u;
      mote(p,c,X,Y,l*0.17,l,0.52*(1-u)+0.37*d,0.6+rand(i,s)*1.32);
      if(i%12===0){
        p.tri(X,Y,X-l*0.39,Y-l*0.65,X-l*0.21,Y-l,c[4]);
        p.line(X,Y,X-l*0.21,Y-l,c[6]);
      }
    }
    if(h>0){
      const f=h/(0.37+0.6*rand(i,1));
      if(f>=1)continue;
      const vx=cos(a)*22+17*sin(i),height=15+66*rand(i,s);
      const Y=-height*(f<0.65?sin(PI*f/0.65):0.24*sin(PI*(f-0.65)/0.35));
      mote(p,c,x+vx*f,Y,vx*0.07,-cos(PI*f/0.65)*6*(1-f),f,1.08);
    }
  }
  burst(p,c,s,223,-6,t-2.18,108,93,1.53,273);
}

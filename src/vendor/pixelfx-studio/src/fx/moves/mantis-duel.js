import { fit, rand, smooth, noise, READY } from "../../core/index.js";

export const meta = {
  name: "错相雷暴", desc: "紫蓝电荷交替穿刺，错开的分叉电弧击碎成细密离子流。",
  tags: ["move","lightning","ion","闪电","连击","particles","one-shot"],
  size: [400, 258], origin: [54, 200], duration: 3.3, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#180b46","#42108d","#6734e8","#6474ff","#4adaff","#aafaff","#ffffff"] },
};

const slash={...READY,lean:6,fx:18,fy:-18,bx:-7,by:-29,crouch:5,ffx:12};
export const act={
  target:{x:202},
  poses:[[0,READY],[0.49,{...READY,fx:5,fy:-37,bx:-7,by:-35}],
    [0.95,{...READY,lean:-3,fx:-9,fy:-36}],[1.23,slash,"in"],
    [1.57,{...READY,fx:11,fy:-38,bx:-10}],[1.84,{...slash,fx:-5,bx:18,by:-22},"in"],
    [2.1,{...READY,fx:13,fy:-34,bx:10,by:-33}],[2.34,{...slash,bx:16,by:-22},"in"],
    [2.91,READY],[3.3,READY]],
  hits:[1.23,1.84,2.34].map(t=>({t,stop:0.07,shake:0.21,amp:3,push:1.7,straw:17})),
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
  for(const [j,at] of [1.23,1.84,2.34].entries()){
    const h=t-at, d=j%2?-1:1;
    burst(p,c,s+j,202,-24,h,107,84,0.89,247);
    if(h>0.34||h< -1.21)continue;
    for(let i=0;i<103;i++){
      const f=smooth(-1.19,-0.23,h)*(1-smooth(-0.1,0.04,h));
      const u=(rand(i,s)+t*1.7)%1,a=i*2.4+d*4*u;
      const r=(1-u)*42;
      mote(p,c,17+r*cos(a),-32+0.7*r*sin(a),-4*cos(a),-3*sin(a),1-u,1.3*f);
    }
    for(let b=0;b<10;b++){
      const u=(h+0.23-b*0.019)/0.28;
      if(u<0||u>1.3)continue;
      const n=s+j*11+b+Math.floor(t*16);
      let X=17,Y=-27;
      for(let i=0;i<=53;i++){
        const v=i/53;
        if(v>u*1.53)break;
        const a=sin(v*PI);
        const x=17+185*v+noise(i*0.48,n)*5;
        const y=-27+a*(d*(b%3-1)*39+noise(i*0.31,n)*19-13)+noise(i,n)*7;
        const k=(1-smooth(0.35,1.28,u))*min(1,2*v+0.5);
        p.line(X,Y,x,y,c[b%3?4:6],k);
        if(i%2===0)p.glow(x,y,10,c[2],0.82*k);
        for(let m=0;m<3;m++){
          const r=rand(i,m,n);
          mote(p,c,x+8*sin(i+m),y+26*(r-0.5),3*r,8*(r-0.5),r,1.13*k);
        }
        X=x;Y=y;
      }
    }
  }
}

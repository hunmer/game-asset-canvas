import { fit, rand, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "熔潮连喷", desc: "赤热火星沿地表窜动，五股熔流先后喷发，洒落成焦红余烬。",
  tags: ["move","fire","fountain","流火","熔岩","particles","one-shot"],
  size: [400, 258], origin: [54, 200], duration: 3.8, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#3c0a21","#831229","#cb2122","#ff5012","#ffaa1e","#ffe375","#fffdeb"] },
};

const low={...READY,lean:6,crouch:9,fx:12,fy:-10,bx:6,by:-14};
export const act={
  target:{x:235},
  poses:[[0,READY],[0.46,low],[0.84,{...low,fx:16,fy:-16}],
    [1.27,{...READY,fx:14,fy:-32,lean:2}],[1.84,{...READY,fx:4,fy:-42,crouch:0}],
    [2.24,{...READY,lean:5,fx:18,fy:-19,crouch:5}],[3,READY],[3.8,READY]],
  hits:Array.from({length:5},(_,i)=>({t:2+i*0.17,push:0.8,stop:0.035,amp:2,shake:0.14,straw:10})),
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
  for(let i=0;i<283;i++){
    const u=(t-0.65*rand(i,s))/0.89;
    if(u<0||u>=1)continue;
    mote(p,c,17+181*u,-8-21*sin(PI*u)*rand(i,5)+7*cos(i),12,3*sin(i),0.71*(1-u),1.23);
  }
  for(let j=0;j<5;j++){
    const h=t-2-0.17*j;
    burst(p,c,s+j,235,-8,h,87,69,1.08,115);
    for(let i=0;i<192;i++){
      const d=rand(s,i,j),u=1+(h-0.23*d)/(0.85+0.21*rand(i,1));
      if(u<=0||u>=1)continue;
      const vx=179-j*31+33*sin(i)*d, height=76+j*17+19*rand(i,s);
      const x=235-vx*(1-u)+24*cos(i*2.4)*d+5*sin(u*12+i);
      const y=-7-height*4*u*(1-u);
      const l=0.012+0.031*(1-d);
      mote(p,c,x,y,l*vx,-l*height*4*(1-2*u),0.16+0.54*d,1.83-0.91*d);
      if(i%20===0){
        p.circle(x,y,1.2,c[4],0.91);
        p.glow(x,y,10,c[3],0.58);
      }
    }
  }
}

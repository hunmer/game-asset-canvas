import { fit, rand, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "极昼星雨", desc: "炽白星尘聚成四重流星，从侧上方掠过，撞碎为金橙色火雨。",
  tags: ["move","meteor","fire","星雨","侧掠","particles","one-shot"],
  size: [400, 258], origin: [54, 200], duration: 4, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#2c102c","#7f2338","#d14920","#ff8125","#ffc448","#fff89b","#ffffff"] },
};

const aim={...READY,fx:18,fy:-31,lean:4,bx:-8,by:-19,ffx:11};
export const act={
  target:{x:239},
  poses:[[0,READY],[0.43,{...READY,lean:-3,fx:2,fy:-42,bx:4,by:-31}],
    [1.16,{...READY,crouch:0,fx:9,fy:-42,bx:-12,by:-29}],[1.39,aim,"in"],
    [1.78,{...aim,fy:-24}],[2.24,{...aim,fy:-17,crouch:6}],[3.1,READY],[4,READY]],
  hits:[1.88,2.09,2.3,2.51].map(t=>({t,stop:0.035,push:1.4,shake:0.16,amp:3,straw:15})),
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
  for(let j=0;j<4;j++){
    const h=t-1.88-j*0.21, X=239+11*sin(j*5),Y=-22+j*3;
    burst(p,c,s+j,X,Y,h,92,83,1.41,189);
    if(h>0.31)continue;
    const x0=-16+8*j,y0=-142+23*j;
    for(let i=0;i<184;i++){
      const a=i*2.4+3*t, d=rand(i,s,j), speed=0.43+d*0.16;
      const u=1+(h-0.32*d)/speed;
      if(u>=1)continue;
      const charge=smooth(0.08+j*0.15,1.23+j*0.12,t);
      if(u<0){
        const r=(1-charge)*25+14*d;
        const x=x0+10+r*cos(a),y=y0+r*sin(a)+34*(1-charge);
        if(i<62)mote(p,c,x,y,-sin(a)*3,cos(a)*3,1-charge*0.92,1.2*charge);
        continue;
      }
      const v=u*(0.55+0.45*u), w=(0.5+rand(s,i))*d*(18+24*(1-v))+4;
      const x=x0+(X-x0)*v,y=y0+(Y-y0)*v+sin(a)*w+6*sin(8*v+j);
      const len=(2+23*(1-d)**4)*(0.55+u);
      mote(p,c,x,y,len,len*(Y-y0)/(X-x0),0.14+0.81*d,0.7+1.3*(1-d));
      if(i%24===0)p.glowLine(x,y,x-len,y-len*0.4,8,c[4],0.35);
    }
  }
}

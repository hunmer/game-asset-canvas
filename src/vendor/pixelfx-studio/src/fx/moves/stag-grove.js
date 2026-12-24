import { fit, rand, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "逆星悬晶", desc: "幽绿晶尘逆重力上浮，折射闪烁，瞬间坍缩成高压碎晶喷流。",
  tags: ["move","crystal","gravity","悬浮","碎晶","particles","one-shot"],
  size: [400, 258], origin: [54, 200], duration: 3.9, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#142648","#075364","#00888b","#17d7ac","#6effc5","#c6ff99","#ffffff"] },
};

const open={...READY,crouch:0,fx:12,fy:-37,bx:-11,by:-30};
export const act={
  target:{x:210},
  poses:[[0,READY],[0.46,{...READY,lean:5,crouch:7,fx:12,fy:-11}],
    [1.03,open],[1.51,{...open,y:-14,ffy:-7,fx:6,fy:-42}],
    [2.16,{...READY,lean:4,crouch:6,fx:16,fy:-18},"in"],[2.81,open],[3.9,READY]],
  hits:[{t:2.16,stop:0.09,push:3.6,shake:0.29,amp:4,straw:27}],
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
  for(let i=0;i<672;i++){
    const a=i*2.4, d=rand(s,i), h=t-0.05-rand(i,8)*0.91;
    if(h<=0)continue;
    const u=smooth(0,1.04+d*0.21,h), v=smooth(1.78+d*0.18,2.16,t);
    const X=9+201*smooth(0,1.06,h)+cos(a+u*3)*(16+80*d)*u*sin(3.14*rand(i,s))**0.56;
    const Y=-4-u*(41+113*rand(i,s))+6*sin(t*5+i);
    const x=X+(210-X)*v, y=Y+(-26-Y)*v;
    if(v>=1)continue;
    const f=0.5+0.5*sin(i+9*t);
    mote(p,c,x,y,6*(1-u)+0.4*(210-X)*v*(1-v),-6*(1-u)+0.5*(-26-Y)*v*(1-v),0.61*(1-f),(0.45+rand(i,20))*smooth(0,0.14,h));
    if(i%17===0&&u>0.53){
      const r=(3+6*f)*(1-v);
      p.tri(x-r*0.4,y,x+2,y-r,x,y+r,c[3],u);
      p.tri(x+r*0.4,y,x+2,y-r,x,y+r,c[5],u);
      p.glow(x,y,12,c[4],0.48*f);
    }
  }
  burst(p,c,s,210,-26,t-2.16,112,104,1.59,435);
  for(let i=0;i<445;i++){
    const u=(t-2.16-0.12*rand(i,8))/(0.62+rand(i,s)*0.9);
    if(u<=0||u>=1)continue;
    const a=i*2.4+u*6,r=sin(u*PI)*(11+67*rand(i,5));
    const y=-18-156*(1-(1-u)**3)+94*u*u;
    mote(p,c,210+r*cos(a),y+r*sin(a)*0.18,-6*sin(a),-22*(1-u)**4+4*u,u,1.39);
  }
}

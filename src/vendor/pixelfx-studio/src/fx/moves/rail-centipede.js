import { fit, rand, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "紫电跳链", desc: "电浆沿三条错位弧线连续弹地，每次碰撞溅出紫焰，汇聚后连爆。",
  tags: ["move","plasma","bounce","连锁","电浆","particles","one-shot"],
  size: [400, 258], origin: [54, 200], duration: 3.7, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#200c46","#551e8d","#8834cf","#b44bfd","#fe76f8","#ffc6ff","#ffffff"] },
};

const crank={...READY,crouch:7,lean:3,fx:13,fy:-15,bx:8,by:-13};
export const act={
  target:{x:224},
  poses:[[0,READY],[0.36,crank],[0.76,{...READY,lean:-4,fx:1,fy:-33,bx:-2,by:-30}],
    [1.19,{...READY,fx:8,fy:-40,bx:6,by:-37,crouch:1}],
    [1.65,{...READY,lean:5,fx:18,fy:-29,bx:12,by:-24}],
    [2.01,crank,"in"],[2.63,{...crank,fx:7,fy:-23}],[3.7,READY]],
  hits:[2.01,2.29,2.57].map(t=>({t,shake:0.17,amp:3,push:1.5,stop:0.04,straw:16})),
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
  for(let j=0;j<3;j++){
    const h=t-0.42-j*0.28;
    if(h< -0.42)continue;
    for(let b=0;b<3;b++){
      const x0=16+b*69, at=h-b*0.53;
      const height=119-25*b-12*j;
      burst(p,c,s+j+b,x0+69,-10,at-0.53,b===2?94:45,b===2?87:50,b===2?1.09:0.65,b===2?214:84);
      if(at< -0.42||at>0.92)continue;
      for(let i=0;i<226;i++){
        const a=i*2.4+17*t,d=rand(i,s,j),u=(at-d*0.36)/0.53;
        if(u<=0&&b===0){
          const w=smooth(-0.42,0,h);
          if(i<61)mote(p,c,16+22*d*cos(a),-19+19*d*sin(a),-4*sin(a),4*cos(a),0.49*d,w);
        }
        if(u<=0||u>=1)continue;
        const r=(6+18*d)*sin(PI*u);
        const X=x0+69*u+r*cos(a),Y=-10-4*height*u*(1-u)+r*sin(a);
        mote(p,c,X,Y,3,-16*(1-2*u)*(1-d),0.13+0.78*d,1.64-0.73*d);
      }
    }
  }
}

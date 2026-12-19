import { fit, rand, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "裂地回震", desc: "重压沿地面掀起两道尘锋，砂砾回卷聚拢，再向两侧爆散。",
  tags: ["move","dust","shockwave","砂尘","回震","particles","one-shot"],
  size: [400, 258], origin: [54, 200], duration: 3.7, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#32192c","#75332d","#b55b39","#e2854b","#ffb765","#ffdf92","#fff8cf"] },
};

const pull={...READY,lean:-4,crouch:6,fx:3,fy:-26,bx:5,by:-20,ffx:12};
export const act={
  target:{x:173},
  poses:[[0,READY],[0.36,{...READY,lean:5,fx:17,fy:-31,bx:12,by:-25}],
    [0.8,pull],[1.05,{...READY,fx:4,fy:-43,crouch:0}],
    [1.33,{...READY,fx:13,fy:-11,crouch:8,lean:5},"in"],[1.93,pull],
    [2.37,{...pull,x:-7,fx:-4,bx:1}],[3.01,{...READY,x:-4}],[3.7,READY]],
  hits:[{t:1.33,stop:0.09,amp:4,shake:0.27,push:1.8,straw:21},{t:2.38,stop:0.11,amp:4,shake:0.33,push:2.1,straw:27}],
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
  for(let i=0;i<342;i++){
    const u=(t-rand(s,i)*0.63)/0.67;
    if(u<=0||u>=1)continue;
    const x=10+163*u*u,y=sin(i)*12-99*rand(i,s)*sin(PI*u);
    mote(p,c,x,y,12*u,-6*cos(PI*u),0.75*(1-u),1.36);
  }
  for(const [j,at] of [1.33,2.38].entries()){
    const h=t-at;
    if(h<=0||h>=1.31)continue;
    burst(p,c,s+j,173,-4,h,126,58,1.28,213);
    for(let i=0;i<494;i++){
      const u=h/(0.61+rand(s,i)*0.67);
      if(u>=1)continue;
      const d=i%2?1:-1, a=i*2.4, b=rand(i,7);
      const v=j?1-(1-u)**4:sin(PI*u);
      const x=173+d*(92+55*b)*v+11*sin(a+u*12);
      const y=9*cos(a)-rand(i,s)*sin(PI*u)*(18+69*b*b);
      if(i%4===0)p.disc(x,y,3+10*u,c[1+i%3],0.29*sin(PI*u));
      const dx=d*(j?19*(1-u)**3:12*cos(PI*u));
      mote(p,c,x,y,dx,0.23*dx*sin(a),u,0.56+rand(s,i,6));
      if(i%12===0)p.line(x,y,x-2,y-3,c[4],1-u);
    }
  }
}

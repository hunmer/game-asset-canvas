import { fit, rand, smooth, READY, poseAt } from "../../core/index.js";

export const meta = {
  name: "竹海弹弓", desc: "压弯翠竹，借竹梢回弹飞身横踢，落地卷起一阵竹叶。",
  tags: ["move", "bamboo-spring", "one-shot"],
  size: [384, 228], origin: [64, 186], duration: 3.2, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#102c2c","#155445","#289553","#8ed74c","#d4fd82","#fffdd4","#61fbbc"] },
};

const kick={...READY,lean:-3,fx:11,fy:-30,bx:-11,by:-23,ffx:20,ffy:-19,fbx:-9,fby:-10,ghost:1};
export const act={
  target:{x:210},
  poses:[[0,READY],[0.33,{...READY,x:12,y:-44,ffy:-9,crouch:0},"out"],
    [0.63,{...READY,x:27,y:-34,crouch:5}],[1,{...READY,x:30,y:-14,crouch:9,lean:5,fx:13,fy:-12}],
    [1.28,{...READY,x:76,y:-89,fx:15,fy:-34,bx:-9,fby:-10,ghost:1},"out"],
    [1.49,{...kick,x:139,y:-61},"line"],[1.66,{...kick,x:191,y:-9},"in"],
    [1.98,{...READY,x:150,y:-55,ffy:-9,fby:-7},"out"],[2.35,{...READY,x:121,crouch:7},"in"],
    [3.2,{...READY,x:121}]],
  hits:[{t:1.66,stop:0.11,shake:0.27,amp:4,push:3.4,straw:24}],
  dust:[{t:2.35,x:121,n:9}],
};
const {sin,cos,PI}=Math;
export function draw(p,t,o){
  if(t<=0 || t>=meta.duration) return;
  const c=fit(o.palette,7), k=smooth(0,0.42,t)*(1-smooth(2.24,3.13,t));
  const bend=smooth(0.41,1,t)-smooth(1,1.28,t);
  for(let j=-1;j<=1;j++){
    let x=49+18*j,y=0;
    const length=(j?79:100)*k, f=j?0.38:bend;
    for(let i=1;i<=9;i++){
      const u=i/9;
      const X=49+18*j+(j?j*24:27-46*f)*u*u+(t>1.26?9*sin(t*21)*Math.exp(-(t-1.26)*3)*u:0);
      const Y=-length*u*(1-0.86*f*u);
      p.beam(x,y,X,Y,j?4:8,c[j?1:2],k);
      p.line(x-1,y,X-1,Y,c[4],k);
      p.line(X-4,Y,X+4,Y,c[3],k);
      if(i%2===1) for(const d of [-1,1]) p.tri(X,Y,X+d*14,Y-8,X+d*23,Y-6+sin(t*6+i)*5,c[2+i%3],k);
      x=X; y=Y;
    }
  }
  if(t>1 && t<1.99){
    const q=poseAt(act.poses,t);
    for(let i=1;i<=38;i++){
      const a=poseAt(act.poses,Math.max(1,t-i*0.012));
      const h=sin(i*0.35)*8, f=(1-i/39)*(1-smooth(1.66,1.99,t));
      p.line(a.x,a.y-14+h,a.x+4,a.y-15+h,c[4],f);
      p.glow(a.x,a.y-16,19,c[6],f*0.22);
    }
    p.glow(q.x+16,q.y-16,29,c[4],0.87);
  }
  for(let i=0;i<124;i++){
    const u=(t-(i%2?1.04:1.66))/(0.51+rand(i,o.seed)*0.99);
    if(u<=0||u>=1) continue;
    const x=(i%2?57:210)+87*cos(2.4*i)*u, y=-24-105*rand(o.seed,i)*sin(PI*u)+28*u;
    const a=i+11*u;
    p.tri(x,y,x+10*cos(a),y+10*sin(a),x-3*sin(a),y+3*cos(a),c[2+i%4],1-u*u);
  }
  if(t>=1.66) p.glow(210,-26,56,c[5],1.9*(1-smooth(1.66,2,t)));
}

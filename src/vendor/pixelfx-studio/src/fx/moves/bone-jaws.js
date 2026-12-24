import { fit, rand, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "白骨噬界", desc: "跺地撕裂地面，召出白骨巨颚连续咬合，碎骨迸飞。",
  tags: ["move", "bone-jaws", "one-shot"],
  size: [360, 250], origin: [52, 188], duration: 3.2, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#140d22","#412139","#962340","#c7a685","#f3e4c7","#fffff2","#ff323c"] },
};

const claw={...READY,lean:4,fx:16,fy:-35,bx:14,by:-16,ffx:12};
export const act={
  target:{x:166},
  poses:[[0,READY],[0.28,{...READY,ffy:-14,lean:-3,fx:4,fy:-36}],
    [0.48,{...READY,crouch:8,lean:6,fx:15,fy:-15},"in"],[1.12,claw],
    [1.32,{...claw,fx:15,fy:-24,by:-23},"in"],[1.71,{...claw,fy:-36}],
    [1.92,{...claw,crouch:7,fy:-19,by:-20},"in"],[2.76,READY],[3.2,READY]],
  hits:[1.32,1.92].map(t=>({t,amp:4,shake:0.24,stop:0.08,push:1.1,straw:22})),
  dust:[{t:0.48,x:10,n:10}],
};
const {sin,cos,PI} = Math;
export function draw(p,t,o){
  if(t<0.4 || t>=meta.duration) return;
  const c=fit(o.palette,7), k=smooth(0.4,0.82,t)*(1-smooth(2.1,2.76,t));
  p.ellipse(166,0,92*k,11*k,c[0],k);
  for(let i=0;i<41;i++){
    const x=14+i*6, y=6* sin(i*2.7);
    if(t>0.41+i*0.007) p.line(x,y,x+6,6*sin((i+1)*2.7),c[6],k);
  }
  const shut=smooth(1.13,1.32,t)-smooth(1.39,1.7,t)+smooth(1.74,1.92,t);
  const gap=(44-37*shut)*k, y=-24*k;
  if(k>0){
    for(const d of [-1,1]){
      const X=166+d*61;
      p.beam(X,y-gap-9,X,y+gap+7,9,c[1],k);
      p.circle(X,y,9,c[3],k); p.circle(X,y,5,c[0],k);
      p.tri(X-d*20,y-gap-22,X+d*3,y-gap-12,X+d*18,y-gap-67,c[3],k);
    }
    p.ellipse(166,y-gap-22,55,32,c[3],k);
    p.ellipse(166,y-gap-26,50,28,c[4],k);
    for(const d of [-1,1]){
      const x=166+25*d;
      p.ellipse(x,y-gap-26,18,14,c[0],k);
      p.line(x-d*9,y-gap-22,x+d*10,y-gap-30,c[6],k);
      p.glow(x,y-gap-25,21,c[6],k);
    }
    p.tri(166,y-gap-23,158,y-gap-8,174,y-gap-8,c[1],k);
    for(const d of [-1,1]){
      const Y=y+gap*d;
      p.ellipse(166,Y+6*d,65,10,c[3],k);
      for(let j=0;j<11;j++){
        const X=110+j*11+(d===1?3:0), h=j===1||j===9?22:13;
        p.tri(X-5,Y+d*6,X+5,Y+d*6,X-d*3,Y-d*h,c[4],k);
        p.line(X-5,Y+d*6,X-d*3,Y-d*h,c[5],k);
      }
    }
  }
  for(const at of [1.32,1.92]){
    const v=t-at;
    if(v<=0 || v>=1.2) continue;
    p.glowLine(106,-24,226,-24,34,c[6],1.5*(1-smooth(0,0.31,v)));
    for(let i=0;i<65;i++){
      const u=v/(0.42+rand(o.seed,i)*0.71);
      if(u>=1) continue;
      const x=166+121*cos(i*2.4)*u,Y=-24+30*u-95*rand(i,3)*sin(PI*u);
      p.beam(x,Y,x+6*cos(i+u*9),Y+6*sin(i+u*9),2,c[3+i%4],1-u);
    }
  }
}

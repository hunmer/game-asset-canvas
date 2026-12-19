import { fit, rand, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "玄龟御城", desc: "双掌撑起玄龟甲阵，城楼破甲升起，三门机关炮齐射。",
  tags: ["move", "turtle-fort", "one-shot"],
  size: [384, 228], origin: [64, 186], duration: 3.8, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#14212e","#195058","#308c7b","#79d5a4","#a43932","#f3bc50","#fff6bc"] },
};

const guard={...READY,crouch:5,lean:3,fx:15,fy:-25,bx:14,by:-18,ffx:10};
export const act={
  target:{x:225},
  poses:[[0,READY],[0.31,{...guard,crouch:8,fy:-14}],[0.65,guard],
    [1.3,{...guard,fx:8,fy:-40,bx:7,by:-36,crouch:0}],
    [1.61,{...guard,lean:-3,fx:5}],[1.85,guard,"out"],
    [2.49,{...guard,fx:13,fy:-30}],[3.3,READY],[3.8,READY]],
  hits:[2.18,2.39,2.6].map(t=>({t,stop:0.04,amp:3,shake:0.18,push:1.8,straw:18})),
};
const {sin,cos,PI}=Math;
export function draw(p,t,o){
  if(t<=0||t>=meta.duration) return;
  const c=fit(o.palette,7), k=smooth(0.12,0.76,t)*(1-smooth(2.99,3.77,t));
  const tower=smooth(0.65,1.52,t)*(1-smooth(2.72,3.49,t)), y=-47*k;
  if(k>0){
    for(const d of [-1,1]){
      p.ellipse(69+32*d,-5,11,10,c[1],k);
      p.line(69+32*d,-6,72+32*d,2,c[3],k);
    }
    p.ellipse(116,-16*k,19,11,c[2],k);
    p.ellipse(126,-18*k,4,2,c[6],k);
    p.line(125,-12*k,134,-12*k,c[0],k);
    p.ellipse(69,y/2,51*k,27*k,c[1],k);
    for(let j=-2;j<=2;j++){
      const X=69+j*17,Y=y/2+Math.abs(j)*5;
      const pts=Array.from({length:7},(_,i)=>[X+10*k*cos(i*PI/3), Y+16*k*sin(i*PI/3)]);
      p.poly(pts,c[2],k);p.polyline(pts,c[5],k);
      p.circle(X,Y,3,c[3],k);
    }
    p.beam(20,-9*k,118,-9*k,5,c[5],k);
    p.glow(69,-15,52,c[3],0.34*k);
  }
  if(tower>0){
    for(let i=0;i<3;i++){
      const Y=y-28*(i+1)*tower, w=35-7*i;
      p.rect(69-w,Y,w*2,28*tower,c[4],tower);
      p.rect(73-w,Y+3,2*w-8,20*tower,c[0],tower);
      for(let j=-1;j<=1;j++) p.rect(67+j*(w-10),Y+6,5,11*tower,c[5],tower);
      p.tri(61-w,Y+4,77+w,Y+4,69,Y-14*tower,c[1],tower);
      p.polyline([[58-w,Y-3],[69-w,Y+4],[69+w,Y+4],[80+w,Y-3]],c[5],tower);
      p.beam(69+w-3,Y+14,86+w,Y+14,7,c[0],tower);
      p.rect(82+w,Y+9,5,10,c[5],tower);
    }
  }
  for(let i=0;i<3;i++){
    const h=t-1.81-0.21*i;
    if(h<0||h>1.09) continue;
    const u=Math.min(1,h/0.37), x=121-i*7, Y=-61-i*28;
    p.glow(x,Y,23,c[5],1.7*(1-smooth(0,0.18,h)));
    for(let j=0;j<18;j++){
      const f=u-j*0.014;
      if(f<0) continue;
      const X=x+(225-x)*f, B=Y+(-21-Y)*f-18*sin(PI*f), k=(1-j/18)*(1-smooth(0.37,0.53,h));
      p.circle(X,B,5*k,c[6],k);p.glow(X,B,14,c[5],0.41*k);
    }
    if(h<0.37) continue;
    p.glow(225,-21,45,c[5],1.85*(1-smooth(0.37,0.63,h)));
    for(let j=0;j<42;j++){
      const f=(h-0.37)/(0.3+rand(o.seed,j)*0.4);
      if(f>=1) continue;
      p.circle(225+f*66*cos(j*2.4),-21-58*rand(j,6)*sin(f*PI),2,c[4+j%3],1-f);
    }
  }
}

import { fit, rand, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "蜂巢出击", desc: "指尖织起六角蜂巢，三队金蜂结阵穿刺后回巢。",
  tags: ["move", "wasp-hive", "one-shot"],
  size: [384, 228], origin: [64, 186], duration: 3.5, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#251829","#723323","#bf6519","#f3aa23","#ffea64","#fffacc","#abf5ff"] },
};

const point={...READY,lean:4,fx:18,fy:-26,bx:-7,by:-22};
export const act={
  target:{x:217},
  poses:[[0,READY],[0.39,{...READY,fx:3,fy:-38,bx:2,by:-33}],
    [0.83,{...point,fx:11,fy:-37}],[1.1,point,"out"],[1.29,{...point,fx:13,fy:-34}],
    [1.46,point,"out"],[1.62,{...point,fx:14,fy:-18}],[1.8,point,"out"],
    [2.3,{...point,lean:1,fx:12,fy:-33}],[2.84,{...READY,fx:3,fy:-21}],[3.5,READY]],
  hits:[1.76,2.1,2.44].map(t=>({t,stop:0.04,shake:0.14,amp:2,push:1,straw:12})),
};
const {sin,cos,PI,abs}=Math;
export function draw(p,t,o){
  if(t<=0||t>=meta.duration) return;
  const c=fit(o.palette,7);
  for(let a=-2;a<=2;a++) for(let b=-2;b<=2;b++){
    const d=Math.max(abs(a),abs(b),abs(a+b));
    if(d>2) continue;
    const k=smooth(0.05+d*0.17,0.37+d*0.17,t)*(1-smooth(2.77+d*0.14,3.15+d*0.14,t));
    if(!k) continue;
    const x=64+15*a,y=-62+17*b+8.5*a;
    const hex=r=>Array.from({length:7},(_,i)=>[x+r*k*cos(i*PI/3),y+r*k*sin(i*PI/3)]);
    p.poly(hex(10),c[2],k);p.polyline(hex(10),c[4],k);
    const open=smooth(0.69,1.11,t)*(1-smooth(2.4,3,t));
    p.poly(hex(7*open),c[0],k);
    p.glow(x,y,14,c[3],(1-open*0.68)*k);
  }
  for(let j=0;j<3;j++){
    const h=t-0.94-0.34*j;
    for(let i=0;i<11;i++){
      const u=(h-abs(i-5)*0.026)/0.82;
      if(u<=0||u>=1.71) continue;
      const r=u<=1?u:1-(u-1)/0.71, f=sin(PI*r);
      const x=64+153*r+f*(5-abs(i-5))*4;
      const y=-62+39*r+((j-1)*47-14)*f+(i-5)*(5+2*f)+4*sin(i+t*18);
      const d=u<=1?1:-1, k=smooth(0,0.16,r);
      p.glowLine(x-d*13,y-3,x,y,6,c[3],k*0.5);
      p.tri(x+d*4,y-1,x+d*4,y+1,x+d*10,y,c[5],k);
      p.ellipse(x,y,5,3,c[0],k);
      for(const v of [-2,1]) p.rect(x+v,y-2,2,5,c[4],k);
      p.dot(x+d*4,y-1,c[5],k);
      p.ellipse(x-d*2,y-4,3,1.5+1.4*sin(t*58+i),c[6],k*0.85);
    }
    if(h<0.82||h>1.46) continue;
    const k=1-smooth(0.9,1.46,h);
    p.glow(217,-23,36,c[4],1.65*k);
    for(let i=0;i<39;i++){
      const a=i*2.4,r=(h-0.82)*(50+rand(i,o.seed)*85);
      const x=217+r*cos(a),y=-23+r*0.66*sin(a);
      p.line(x,y,x+7*cos(a),y+5*sin(a),c[3+i%3],k);
    }
  }
}

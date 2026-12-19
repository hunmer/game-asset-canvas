import { fit, rand, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "星海鲸落", desc: "托起星海，巨鲸破浪而出，翻身撞落炸开星潮。",
  tags: ["move", "whale-breach", "one-shot"],
  size: [384, 250], origin: [64, 198], duration: 3.6, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#0d103d","#283176","#4746c7","#368fe6","#55ddff","#e2ffff","#ffd786"] },
};

export const act = {
  target: {x:202},
  poses: [[0,READY],[0.36,{...READY,crouch:8,lean:4,fx:8,fy:-11}],
    [0.93,{...READY,fx:6,fy:-43,bx:-5,by:-39,crouch:0}],
    [1.61,{...READY,y:-9,fx:8,fy:-42,bx:-12,by:-30}],
    [2.18,{...READY,crouch:7,lean:5,fx:16,fy:-12,bx:9,by:-13},"in"],
    [2.8,{...READY,fx:15,fy:-20}],[3.6,READY]],
  hits:[{t:2.18,stop:0.12,amp:5,shake:0.34,push:3.4,straw:34}],
};
const {sin,cos,PI} = Math;
export function draw(p,t,o) {
  if (t<=0 || t>=meta.duration) return;
  const c=fit(o.palette,7), k=smooth(0,0.54,t)*(1-smooth(2.61,3.56,t));
  for(let j=0;j<17;j++){
    const y=j-8,w=129*k*Math.sqrt(1-y*y/78);
    p.line(130-w,y,130+w,y,c[j%5?1:3],k);
  }
  for(let i=0;i<110;i++){
    const a=i*2.4+t*0.59, X=130+126*k*cos(a), Y=sin(a)*9;
    p.light(X,Y,c[4],k); p.glow(X,Y,11,c[3],0.28*k);
  }
  const u=(t-0.47)/1.85;
  if(u>0 && u<1){
    const x=60+160*u, y=-30-93*sin(PI*u), a=1.57*u-0.81;
    const point=(s,h)=>[x+s*cos(a)-h*sin(a), y+s*sin(a)+h*cos(a)];
    const shape=(pts,color)=>p.poly(pts.map(([s,h])=>point(s,h)),c[color],fade);
    const fade=smooth(0,0.12,u)*(1-smooth(0.86,1,u));
    const flap=11*sin(11*u);
    shape([[-47,flap],[-83,flap-27],[-79,flap-7],[-67,flap],[-83,flap+23],[-67,flap+18]],3);
    shape([[-41,-7],[-37,-31],[-16,-14]],2);
    for(let j=-61;j<=53;j++){
      const h=(7+22*smooth(-61,15,j))*Math.sqrt(1-(j/62)**2);
      const b=flap*(1-smooth(-61,-20,j)), r=h*(1-smooth(41,54,j))**0.45;
      p.line(...point(j,b-r),...point(j,b+r),c[1],fade);
      p.line(...point(j,b-r),...point(j,b-0.45*r),c[2],fade);
      p.line(...point(j,b+0.42*r),...point(j,b+r),c[4],fade);
      p.dot(...point(j,b-r),c[5],fade);
      if(j%5===0) p.line(...point(j,b+r*0.5),...point(j-2,b+r*0.9),c[3],fade);
    }
    shape([[3,5],[-39,37],[-15,32],[13,12]],3);
    for(let j=0;j<34;j++) p.dot(...point(-34+rand(j,o.seed)*71,-11+rand(j,6)*17),c[5],fade);
    p.circle(...point(29,2),4,c[0],fade); p.circle(...point(30,1),2,c[6],fade);
    p.glow(...point(29,2),12,c[6],fade);
    p.line(...point(29,8),...point(49,5),c[0],fade);
  }
  for(const [at,x,h] of [[0.54,65,86],[2.14,202,133]]){
    const v=t-at;
    if(v<=0 || v>1.36) continue;
    p.glow(x,-9,60,c[4],1.65*(1-smooth(0,0.4,v)));
    for(let i=0;i<134;i++){
      const f=v/(0.52+rand(o.seed,i)*0.79);
      if(f>=1) continue;
      const X=x+cos(i*2.4)*f*(x===65?93:103),Y=-h*rand(i,3)*sin(f*PI);
      p.line(X,Y,X+cos(i*2.4)*3,Y+10*(1-f),c[3+i%4],1-f);
      p.glow(X,Y,7,c[4],1-f);
    }
  }
}

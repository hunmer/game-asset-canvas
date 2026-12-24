import { fit, rand, smooth, READY, poseAt } from "../../core/index.js";

export const meta = {
  name: "熔炉铸刃", desc: "唤出火山铁砧，两次重锤锻红刀坯，淬火拔刀斩出苍焰。",
  tags: ["move", "volcano-forge", "one-shot"],
  size: [384, 244], origin: [64, 186], duration: 3.8, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#21162a","#4c3743","#94818a","#f63213","#ff9513","#fff191","#4acbf9","#eaffff"] },
};

const up={...READY,crouch:0,lean:-2,fx:1,fy:-42,bx:6,by:-34};
const strike={...READY,lean:5,crouch:6,fx:17,fy:-21,bx:12,by:-21,ffx:11};
export const act={
  target:{x:206},
  poses:[[0,READY],[0.42,up],[0.72,strike,"in"],[1.09,up],[1.32,strike,"in"],
    [1.73,{...strike,fx:14,fy:-18}],[2.12,{...up,weapon:"sword",sa:-1.8}],
    [2.41,{...strike,weapon:"sword",sa:0.56,fx:18,fy:-25},"in"],
    [2.94,{...READY,weapon:"sword",sa:0.32}],[3.44,READY],[3.8,READY]],
  hits:[{t:2.88,shake:0.32,amp:4,stop:0.11,push:3.2,straw:26}],
  dust:[{t:0.72,x:37,n:6},{t:1.32,x:37,n:9}],
};
const {sin,cos,PI}=Math;
export function draw(p,t,o){
  if(t<=0||t>=meta.duration) return;
  const c=fit(o.palette,8), k=smooth(0,0.36,t)*(1-smooth(2.14,2.62,t));
  if(k>0){
    p.rect(21,-6,45,9,c[1],k);
    p.rect(31,-19,25,15,c[0],k);
    p.poly([[19,-22],[82,-22],[58,-11],[26,-11]],c[2],k);
    p.line(20,-22,81,-22,c[7],k);
    for(let i=0;i<6;i++){
      p.rect(33+4*i,-10,2,5,c[3],k);
      p.glow(34+4*i,-7,11,c[3],k*0.54);
    }
    const q=poseAt(act.poses,t);
    if(t<1.78){
      const angle=-2.35+1.94*(smooth(0.42,0.72,t)-smooth(0.78,1.09,t)+smooth(1.09,1.32,t));
      const x=q.fx+21*cos(angle),y=q.fy+21*sin(angle);
      p.beam(q.fx,q.fy,x,y,3,c[1],k);
      p.beam(x+7*sin(angle),y-7*cos(angle),x-7*sin(angle),y+7*cos(angle),11,c[2],k);
      p.circle(x,y,4,c[0],k);
    }
    const a=-1.8*smooth(1.76,2.12,t),x=19+Math.min(0,q.fx-17)*smooth(1.74,2.1,t),y=-25-16*smooth(1.76,2.12,t);
    const length=23+13*smooth(0.7,0.87,t)+16*smooth(1.31,1.49,t);
    const X=x+length*cos(a),Y=y+length*sin(a);
    const f=1-smooth(2.02,2.17,t);
    p.beam(x,y,X,Y,5,c[t<1.76?4:7],k*f);
    p.glowLine(x,y,X,Y,16,c[t<1.76?3:6],k*f);
  }
  for(const at of [0.72,1.32,1.78,2.88]){
    const h=t-at;
    if(h<=0 || h>0.89) continue;
    const x=at>2?206:39, cold=at>1.5;
    p.glow(x,-24,53,c[cold?6:4],2*(1-smooth(0,0.23,h)));
    for(let i=0;i<82;i++){
      const u=h/(0.32+rand(o.seed,i)*0.52);
      if(u>=1) continue;
      const X=x+83*cos(i*2.4)*u,Y=-24+31*u-rand(i,7)*89*sin(PI*u);
      if(at===1.78) p.disc(X,-24-92*u,10*u,c[7],0.39*(1-u));
      else p.line(X,Y,X-cos(i*2.4)*6,Y+5,c[cold?6+i%2:3+i%3],1-u);
    }
  }
  if(t<2.32||t>3.16) return;
  const u=smooth(2.32,2.88,t), x=47+159*u, f=1-smooth(2.88,3.16,t);
  for(let j=0;j<=96;j++){
    const v=j/96, X=x-41*(2*v-1)**2, Y=-101+129*v;
    const k=sin(v*PI)*f;
    p.line(X,Y,X-44*k,Y,c[6],0.57*k);
    p.line(X,Y,X-10*k,Y,c[7],k);
    if(j%5===0) p.glow(X,Y,17,c[6],k*0.69);
  }
}

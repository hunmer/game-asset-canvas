import { READY, fit, smooth, poseAt, TAU, seg, rand } from "../../core/index.js";
import { ally, grain, stream, burst } from "./_duet.js";

export const meta = {
  name: "两极坍缩",
  desc: "冷暖粒流沿偏心轨道螺旋内落，合掌时压成一点，细碎光尘沿地面和斜上方分层扩散。",
  tags: ["move", "粒子合击", "one-shot", "yin-yang", "两极坍缩"],
  size: [408, 232], origin: [78, 172], duration: 4.05, fps: 30, loop: false, bg: "ground", actor: 2,
  schema: { density: { label: "粒子密度", min: 0.3, max: 2, step: 0.1 }, partner: { label: "显示搭档", type: "integer", min: 0, max: 1, step: 1 } },
  options: { palette: ["#091631", "#0d448c", "#1ddbe8", "#d5fffe", "#f33631", "#ffb837", "#fffff5"], seed: 27, density: 1, partner: 1 },
};

const up={...READY,fx:3,fy:-41,bx:9,by:-22,lean:-2};
const down={...READY,fx:13,fy:-20,bx:6,by:-38,crouch:5};
const seal={...READY,x:13,lean:5,fx:16,fy:-28,bx:13,by:-30,ffx:10,fbx:-10};
export const act={
  target:{x:124},
  poses:[[0,READY],[0.48,down],[0.93,up],[1.37,down],[1.88,up],[2.24,down],
    [2.52,{...up,x:-9}],[2.73,seal,"in"],[3.14,seal],[4.05,READY]],
  hits:[{t:2.74,stop:0.15,amp:4,shake:0.27,push:3.8,straw:28}],
  dust:[{t:2.72,x:8,dir:-1,n:10},{t:2.72,x:239,dir:1,n:10}],
};
const reflection=act.poses.map(([t,q])=>[t,{...q,x:248-(q.x??0),face:-1,fy:q.by,by:q.fy}]);
export function draw(p,t,o) {
  const c=fit(o.palette,7), {sin,cos,PI}=Math;
  ally(p,poseAt(reflection,t),c,smooth(0,0.38,t)*(1-smooth(3.27,3.97,t)),o);
  const crush=smooth(2.2,2.74,t);
  if(t<2.75)for(let i=0;i<3000*o.density;i++){
    const start=0.13+2.1*rand(o.seed,i);
    const u=seg(t,start,start+1.46);
    if(!u)continue;
    const s=i%2?1:-1;
    const w=rand(i,o.seed), fuzz=rand(i,o.seed,3)**3;
    const a=(u*1.4+t*0.17+crush*0.49)*TAU+0.4*w+0.33*fuzz;
    const r=(113-89*u+12*sin(7*u+i%4)+20*fuzz)*(1-crush);
    const z=sin(a)*r*s;
    const x=124+s*r*cos(a)+z*0.27;
    const y=-53+10*(1-u)+z*(0.31+0.19*w)+sin(i*2.4)*fuzz*24*(1-crush)-6*u;
    const dl=(0.018+0.054*w)*(1-fuzz);
    const brightness=smooth(0,0.18,u)*(0.85+0.15*sin(6*t+i))*(1-smooth(2.68,2.75,t));
    grain(p,c,s===1?2:4,x,y,-dl*z,dl*r*cos(a)*s*0.54,brightness,i);
  }
  burst(p,c,o,124,-59,(t-2.72)/1.06,116);
  for(let i=0;i<1350*o.density;i++){
    const u=(t-2.73-0.08*rand(o.seed,i))/(0.52+0.68*rand(i,o.seed));
    if(u<=0 || u>=1)continue;
    const a=TAU*rand(o.seed,i,2),r=(87+73*rand(i,3,o.seed))*(1-(1-u)**4);
    const x=124+r*cos(a),y=-59+r*(0.18*sin(a)-0.24*cos(a))+22*u*u;
    grain(p,c,i%2?2:4,x,y,cos(a)*15*(1-u)**3,3*sin(a)*(1-u),1-u*u,i);
  }
}

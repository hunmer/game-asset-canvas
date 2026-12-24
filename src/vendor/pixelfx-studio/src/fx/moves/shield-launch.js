import { READY, fit, smooth, poseAt, seg, rand } from "../../core/index.js";
import { ally, grain, stream, burst } from "./_duet.js";

export const meta = {
  name: "拔地流金",
  desc: "脚下冷焰喷射托起枪手，旋枪甩出一弧熔金，落地时金屑贴地弹跳。",
  tags: ["move", "粒子合击", "one-shot", "shield-launch", "拔地流金"],
  size: [408, 232], origin: [78, 172], duration: 3.4, fps: 30, loop: false, bg: "ground", actor: 2,
  schema: { density: { label: "粒子密度", min: 0.3, max: 2, step: 0.1 }, partner: { label: "显示搭档", type: "integer", min: 0, max: 1, step: 1 } },
  options: { palette: ["#10132b", "#304eb5", "#54baff", "#c7fdff", "#f67520", "#ffd652", "#fffff3"], seed: 27, density: 1, partner: 1 },
};

const ready={...READY,weapon:"spear",sa:-0.72};
const tuck={...ready,ffy:-11,fby:-10,sa:-1.25,ghost:1};
const dive={...ready,fx:13,fy:-19,lean:5,sa:0.89,ffx:12,fbx:-11,ghost:1};
export const act={
  target:{x:215},
  poses:[[0,ready],[0.27,{...ready,crouch:7}],[0.53,{...tuck,x:37,y:-36},"out"],
    [0.74,{...ready,x:61,y:-20,crouch:6},"in"],[0.87,{...tuck,x:76,y:-58},"line"],
    [1.24,{...tuck,x:126,y:-104,sa:0.15},"out"],[1.51,{...dive,x:142,y:-95}],
    [1.78,{...dive,x:179,y:-36},"in"],[1.92,{...dive,x:205,y:0,crouch:8},"line"],
    [2.4,{...ready,x:204,sa:0.35}],[3.4,{...ready,x:204}]],
  hits:[{t:1.78,stop:0.12,shake:0.23,amp:4,push:3.5,straw:24}],
  dust:[{t:0.78,x:60,n:9},{t:1.92,x:208,n:22}],
};
const brace={...READY,x:57,lean:3,fx:10,fy:-27,bx:4,by:-26,crouch:7};
const lift={...brace,crouch:0,fx:-6,fy:-41,bx:8,by:-41};
const support=[[0,{...READY,x:57}],[0.65,brace],[0.75,brace],[0.91,lift,"out"],[1.32,lift],[1.95,brace]];
export function draw(p,t,o) {
  const c=fit(o.palette,7);
  ally(p,poseAt(support,t),c,smooth(0,0.35,t)*(1-smooth(1.8,2.4,t)),o);
  for(let j=0;j<5;j++){
    const spout=v=>[60+v*(j-1)*11+5*Math.sin(9*v+j),-12-98*v*(1-0.12*Math.abs(2-j))];
    stream(p,c,o,t,0.55+j*0.033,1.23+j*0.015,spout,2,380,0.66,21,18);
  }
  const tip=v=>{
    const q=poseAt(act.poses,0.86+v*0.99);
    return [q.x+q.fx+46*Math.cos(q.sa), Math.max(-152,q.y+q.fy+46*Math.sin(q.sa))];
  };
  stream(p,c,o,t,0.86,1.85,tip,4,1270,0.58,14,12);
  for(let j=-1;j<=1;j++){
    const fall=v=>[138+73*v+9*Math.sin(10*v+j),-126+110*v+5*j];
    stream(p,c,o,t,1.45,1.81,fall,4,290,0.44,21);
  }
  burst(p,c,o,212,-13,(t-1.79)/0.84,78,0.42);
  for(let i=0;i<430*o.density;i++){
    const u=(t-1.8-0.14*rand(i,o.seed))/(0.65+0.75*rand(o.seed,i));
    if(u<0 || u>=1)continue;
    const vx=(i%2?1:-1)*(19+89*rand(i,3,o.seed));
    const X=211+vx*u*(1.65-0.65*u);
    const Y=-2-68*rand(i,7,o.seed)*Math.abs(Math.sin(8*u))*(1-u)**2;
    grain(p,c,i%5?4:2,X,Y,vx*0.055*(1-u),-4*Math.sin(16*u)*(1-u),1-u*u,i);
  }
}

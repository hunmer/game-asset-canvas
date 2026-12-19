import { READY, fit, smooth, poseAt, seg } from "../../core/index.js";
import { ally, grain, stream, burst } from "./_duet.js";

export const meta = {
  name: "焰雪交锋",
  desc: "冰蓝与赤金两道粒子尾迹交叉穿行，失速的碎光短暂停留，再沿原路倒卷引爆。",
  tags: ["move", "粒子合击", "one-shot", "dusk-cross", "焰雪交锋"],
  size: [408, 232], origin: [78, 172], duration: 3.1, fps: 30, loop: false, bg: "ground", actor: 2,
  schema: { density: { label: "粒子密度", min: 0.3, max: 2, step: 0.1 }, partner: { label: "显示搭档", type: "integer", min: 0, max: 1, step: 1 } },
  options: { palette: ["#101432", "#1842ab", "#29cfff", "#a5fbff", "#ff403e", "#ffb544", "#fffff1"], seed: 27, density: 1, partner: 1 },
};

const guard = { ...READY, weapon: "sword", sa: -0.8 };
const low = { ...guard, crouch: 7, sa: 2.8, lean: 5, fx: -5, fy: -21 };
const dash = { ...guard, ghost: 1, lean: 6, sa: -0.3, fx: 16, fy: -24, fbx: -13 };
export const act = {
  target: { x: 131 },
  poses: [[0,guard],[0.49,low],[0.79,{...dash,x:61,y:-7},"in"],
    [1.03,{...dash,x:135,y:-31,sa:-0.72},"line"],[1.27,{...dash,x:212,y:-50},"line"],
    [1.58,{...low,x:258},"in"],[1.98,{...guard,x:258,face:-1,sa:0.6}],[3.1,{...guard,x:258,face:-1}]],
  hits: [1,2.03].map(t=>({t,stop:0.11,shake:0.18,amp:3,push:2.8,straw:18})),
  dust: [{t:0.5,x:0,dir:-1,n:10},{t:1.58,x:258,n:10}],
};
const second = act.poses.map(([t,q,mode])=>[t,{...q,x:262-(q.x??0),face:q.face===-1?1:-1},mode]);
export function draw(p,t,o) {
  const c=fit(o.palette,7);
  ally(p,poseAt(second,t),c,smooth(0,0.32,t)*(1-smooth(2.58,3.05,t)),o);
  for (const s of [-1,1]) {
    const band=s===1?4:2;
    const sweep=v=>[131+s*(v-0.5)*261,-22-60*v+10*Math.sin(6.28*v)];
    stream(p,c,o,t,0.14,0.56,v=>[131-s*(130-13*v),-24-v*10],band,190,0.4,25,-9);
    stream(p,c,o,t,0.48,1.5,sweep,band,1600,0.79,35,9);
    for (let j=0;j<3;j++) {
      const arc=v=>{
        const [x,y]=sweep(v);
        return [x,y+(j-1)*12*Math.sin(Math.PI*v)*Math.sin(8*v+j)];
      };
      stream(p,c,o,t,0.51,1.48,arc,band,490,0.44,7);
    }
    for (let i=0;i<410*o.density;i++) {
      const u=seg(t-0.14*Math.sin(i),1.43,2.03);
      if (u<=0 || u>=1) continue;
      const v=i/(410*o.density);
      const [x,y]=sweep(v);
      const d=1-u*u;
      const X=131+(x-131)*d, Y=-38+(y+38+10*Math.sin(i*22+t*6))*d;
      grain(p,c,band,X,Y,-(x-131)*0.078*u,-(y+38)*0.06*u,Math.sin(Math.PI*u),i);
    }
  }
  burst(p,c,o,131,-48,(t-1)/0.62,58);
  burst(p,c,o,131,-33,(t-2.03)/1.02,102);
}

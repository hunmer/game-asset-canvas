import { READY, fit, smooth, poseAt, seg, TAU } from "../../core/index.js";
import { ally, grain, stream, burst } from "./_duet.js";

export const meta = {
  name: "逐电连击",
  desc: "掌间带电微粒高速往返，沿途甩出锯齿状的余电，最后一击由高处贯落。",
  tags: ["move", "粒子合击", "one-shot", "thunder-rally", "逐电连击"],
  size: [408, 232], origin: [78, 172], duration: 3.8, fps: 30, loop: false, bg: "ground", actor: 2,
  schema: { density: { label: "粒子密度", min: 0.3, max: 2, step: 0.1 }, partner: { label: "显示搭档", type: "integer", min: 0, max: 1, step: 1 } },
  options: { palette: ["#101434", "#432792", "#b85aff", "#f5bbff", "#1ad8be", "#b8ff44", "#ffffff"], seed: 27, density: 1, partner: 1 },
};

const wait={...READY,fx:10,fy:-29};
const hit={...wait,lean:5,fx:16,fy:-27,ffx:12,fbx:-12};
const high={...wait,fx:7,fy:-40,bx:-8,by:-25,y:-82,ffy:-9,fby:-13};
const times=[0.4,1.02,1.5,1.88,2.16,2.39,2.79,2.97];
export const act={
  target:{x:140},
  poses:[[0,wait],[0.28,{...wait,fx:-7}],[0.4,hit],[0.8,wait],[1.33,{...wait,crouch:6}],
    [1.5,hit],[1.83,wait],[2.16,hit],[2.37,{...wait,crouch:6}],[2.73,{...high,x:77},"out"],
    [2.82,{...high,x:88,fx:16,fy:-26,lean:5}],[3.19,{...wait,x:103,crouch:8},"in"],[3.8,{...wait,x:103}]],
  hits:[0.71,1.26,1.69,2.02,2.27,2.97].map(t=>({t,stop:t>2.9?0.13:0.02,shake:0.12,amp:t>2.9?4:1,push:1.5,straw:6})),
};
const teammate=[[0,wait],[0.8,wait],[1.02,hit],[1.36,wait],[1.88,hit],[2.15,wait],[2.39,{...hit,fy:-37}],[2.9,wait]];
function ball(t){
  if(t<=0.4)return [21,-27-37*Math.sin(t/0.4*Math.PI)];
  const i=times.findIndex(time=>time>t)-1;
  if(i<0)return [140,-21];
  const u=seg(t,times[i],times[i+1]);
  if(i===5)return [249-149*u,-37-75*u-45*Math.sin(u*Math.PI)];
  if(i===6)return [100+40*u,-112+91*u];
  return [21+227*(i%2?1-u:u),-28-11*Math.sin(Math.PI*u)];
}
export function draw(p,t,o) {
  const c=fit(o.palette,7);
  ally(p,{...poseAt(teammate,t),x:269,face:-1},c,smooth(0,0.26,t)*(1-smooth(3.16,3.72,t)),o);
  stream(p,c,o,t,0.02,0.4,v=>ball(v*0.4),2,250,0.36,17);
  for(let i=0;i<7;i++){
    const start=times[i],end=times[i+1],band=i%2?2:4;
    if(t<start || t>end+0.58)continue;
    const trace=v=>ball(start+v*(end-start));
    stream(p,c,o,t,start,end,trace,band,770,0.49,21,6);
    for(let j=1;j<=3;j++){
      const fork=v=>{
        const [x,y]=trace(v);
        const s=Math.sin(v*Math.PI);
        const amp=5*j*s;
        return [x+amp*Math.sin(16*v+2*j),y+amp*(Math.sin(v*23+i+j)+0.4*Math.sin(74*v+j))];
      };
      stream(p,c,o,t,start,end,fork,band,310,0.24,5);
    }
    if(t<end){
      const [x,y]=ball(t);
      p.glow(x,y,21,c[band],1.15);
      for(let n=0;n<42;n++){
        const a=TAU*n/42+t*16,r=5+3*Math.sin(n*3.67);
        grain(p,c,band,x+r*Math.cos(a),y+r*Math.sin(a),3*Math.cos(a),3*Math.sin(a),1,n);
      }
    }
    if(i<6){
      const [x,y]=trace(1);
      burst(p,c,o,x,y,(t-end)/0.41,i===5?44:29);
    }
  }
  burst(p,c,o,140,-24,(t-2.97)/0.82,87,0.29);
}

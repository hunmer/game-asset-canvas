import { READY, fit, smooth, TAU, seg, poseAt } from "../../core/index.js";
import { ally, grain, stream, burst } from "./_duet.js";

export const meta = {
  name: "彗雨齐坠",
  desc: "两束星尘在空中分叉并短暂悬浮，三波彗雨拖着细尾折向同一落点。",
  tags: ["move", "粒子合击", "one-shot", "twin-comets", "彗雨齐坠"],
  size: [408, 232], origin: [78, 172], duration: 3.6, fps: 30, loop: false, bg: "ground", actor: 2,
  schema: { density: { label: "粒子密度", min: 0.3, max: 2, step: 0.1 }, partner: { label: "显示搭档", type: "integer", min: 0, max: 1, step: 1 } },
  options: { palette: ["#0b1636", "#184882", "#36cfef", "#b5fff1", "#fa4e82", "#ffc45a", "#ffffff"], seed: 27, density: 1, partner: 1 },
};

const bow={...READY,weapon:"bow",sa:-0.15};
const pull={...bow,fx:13,fy:-35,bx:-5,by:-29,pull:1,nocked:true,sa:-0.55};
const loose={...pull,bx:-13,by:-27,pull:0,nocked:false};
export const act={
  target:{x:197},
  poses:[[0,bow],[0.34,{...bow,lean:3,crouch:6}],[0.64,{...pull,y:-49,ffy:-9,fby:-13},"out"],
    [0.9,{...loose,y:-53,ffy:-9,fby:-8},"snap"],[1.35,{...bow,crouch:7},"in"],
    [1.87,pull],[2.19,loose,"snap"],[2.66,{...bow,lean:-3}],[3.6,bow]],
  hits:[2.34,2.48,2.64].map(t=>({t,stop:0.04,shake:0.1,amp:2,push:1.65,straw:10})),
};
const archer=[[0,bow],[0.68,pull],[0.91,loose,"snap"],[1.48,bow],[1.88,pull],[2.2,loose,"snap"],[2.85,bow]];
export function draw(p,t,o) {
  const c=fit(o.palette,7);
  ally(p,{...poseAt(archer,t),x:48},c,smooth(0,0.43,t)*(1-smooth(2.7,3.35,t)),o);
  for(let j=0;j<16;j++){
    const side=j%2, band=side?2:4, b=TAU*j/16;
    const launch=0.87+0.024*j, fall=1.82+0.15*(j%3)+0.07*Math.sin(j*21);
    const X=184+91*Math.sin(b),Y=-109-26*Math.cos(3*b);
    const path=v=>{
      const h=launch+(fall+0.55-launch)*v;
      const u=1-(1-seg(h,launch,fall))**3;
      const d=seg(h,fall,fall+0.55)**2;
      const x=(side?61:13)*(1-u)+X*u+13*Math.sin(b+u*4)*u;
      const y=(side?-35:-87)*(1-u)+Y*u-22*Math.sin(Math.PI*u);
      return [x+(197-x)*d+8*Math.sin(d*Math.PI)*Math.cos(b),y+(-24-y)*d];
    };
    stream(p,c,o,t,launch,fall+0.55,path,band,335,0.46,11,12);
    const v=seg(t,launch,fall+0.55);
    if(v>0 && v<1){
      const [x,y]=path(v),[x0,y0]=path(Math.max(0,v-0.022));
      p.glow(x,y,13,c[band],0.81);
      grain(p,c,band,x,y,x-x0,y-y0,1,0);
    }
  }
  for(const hit of act.hits)burst(p,c,o,197,-26,(t-hit.t)/0.89,77,0.24);
}

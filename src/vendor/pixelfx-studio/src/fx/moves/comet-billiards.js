import { READY, fit, smooth, seg, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "星桌清台",
  desc: "俯身瞄准一杆开球，母球撞散三角星阵，彩球沿发光库边反弹后依次击中目标。",
  tags: ["move", "one-shot", "comet-billiards", "星桌清台"],
  size: [384, 224], origin: [84, 166], duration: 3.25, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#081e2a", "#006264", "#08d9a0", "#ff376d", "#ffb43e", "#7e70ff", "#fffbdc"], seed: 27 },
};

const aim={...READY,lean:7,crouch:7,fx:-3,fy:-21,bx:16,by:-22,ffx:12,fbx:-12};
export const act={
  target:{x:200},
  poses:[[0,READY],[0.42,aim],[0.8,{...aim,fx:-7,fy:-20}],
   [0.93,{...aim,fx:13,fy:-22,x:6},"in"],[1.36,aim],[1.82,{...READY,fx:4,fy:-36}],[3.25,READY]],
  hits:[1.69,1.85,2.01,2.17,2.33,2.49].map(t=>({t,stop:0.033,push:1.2,amp:1,shake:0.12,straw:6})),
};

function ball(p,c,x,y,i,k){
  p.circle(x,y,6,c[0],k);
  p.circle(x,y-1,5,c[i],k);
  p.circle(x-2,y-3,1.5,c[6],k);
  p.glow(x,y,13,c[i],0.57*k);
}

export function draw(p,t,o){
  if(t<=0 || t>=3.19)return;
  const c=fit(o.palette,7),{cos,sin}=Math;
  const k=smooth(0,0.4,t)*(1-smooth(2.42,2.88,t));
  for(const y of [-86,24]){
    p.rect(24,y-3,230,6,c[1],k);
    p.glowLine(24,y,254,y,8,c[2],0.69*k);
    p.line(24,y,254,y,c[2],k);
    for(let i=0;i<9;i++)p.circle(32+i*27,y,1.6,c[6],k);
  }
  const tip=28-15*smooth(0.4,0.8,t)+27*smooth(0.8,0.93,t);
  if(t<1.35){
    const f=k*(1-smooth(0.96,1.35,t));
    p.beam(tip-71,-16,tip,-22,3,c[4],f);
    p.line(tip-70,-17,tip,-23,c[6],f);
  }
  const v=seg(t,0.93,1.16);
  if(t<1.55)ball(p,c,44+64*v,-22,6,k*(1-smooth(1.16,1.55,t)));
  p.glow(111,-22,34,c[6],Math.max(0,1-Math.abs(t-1.16)/0.14));
  for(let i=0;i<6;i++){
    const col=i===0?0:i<3?1:2;
    const X=116+col*11,Y=-22+12*(i-col*(col+1)/2)-6*col;
    const hit=act.hits[i].t, u=seg(t,1.16,hit);
    const edgeX=61+31*i, edgeY=i%2?-80:18;
    const pos=q=>q<0.5?[X+(edgeX-X)*q*2,Y+(edgeY-Y)*q*2]:
      [edgeX+(200-edgeX)*(q*2-1),edgeY+(-24-edgeY)*(q*2-1)];
    const color=2+i%4;
    if(t<hit){
      for(let j=1;j<17 && u>0;j++){
        const [x,y]=pos(Math.max(0,u-j*0.009));
        p.glow(x,y,7,c[color],0.53*(1-j/17));
        p.dot(x,y,c[color],1-j/17);
      }
      ball(p,c,...pos(u),color,k);
    }else{
      const h=seg(t,hit,hit+0.61);
      p.glow(200,-24,35,c[color],1.9*(1-h)**4);
      for(let n=0;n<28;n++){
        const a=n*TAU/28+i,d=(22+41*rand(n,o.seed))*Math.sqrt(h);
        p.line(200+d*cos(a),-24+d*sin(a),200+0.82*d*cos(a),-24+0.82*d*sin(a),c[color],1-h);
      }
    }
  }
}

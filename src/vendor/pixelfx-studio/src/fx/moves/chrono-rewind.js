import { READY, fit, smooth, posed, poseAt, TAU, seg, rand } from "../../core/index.js";

export const meta = {
  name: "逆秒折返",
  desc: "留下三道青色时影跃击敌人，拨动时针倒退回起点，时影按相反顺序引爆。",
  tags: ["move", "one-shot", "chrono-rewind", "逆秒折返"],
  size: [384, 224], origin: [84, 166], duration: 3.2, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#0b1436", "#153d72", "#158db0", "#24f9dd", "#ffc044", "#fff9d8"], seed: 27 },
};

const leap = { ...READY, fx: 13, fy: -34, bx: -9, by: -27, ffy: -11, fby: -7, lean: 4, ghost: 1 };
const run = [
  [0, READY], [0.3, { ...READY, crouch: 7, lean: 5 }],
  [0.56, { ...leap, x: 42, y: -41 }, "out"],
  [0.85, { ...leap, x: 99, y: -65, fx: -5, fy: -40, fby: -14 }, "line"],
  [1.1, { ...leap, x: 147, y: -38, fx: 10, fy: -36 }, "in"],
  [1.32, { ...READY, x: 184, lean: 6, crouch: 6, fx: 17, fy: -24, ffx: 13 }, "in"],
];
export const act = {
  target: { x: 207 },
  poses: [...run, [1.65, run[5][1]], ...run.slice(0,5).reverse().map(([t,q]) => [1.65+(1.32-t)*0.61,q]), [3.2, READY]],
  hits: [1.32,1.85,2.08,2.31].map(t=>({t,stop:0.05,shake:0.13,amp:2,push:1.8,straw:8})),
};

export function draw(p,t,o) {
  if (t <= 0 || t >= 3.14) return;
  const c=fit(o.palette,6), {cos,sin}=Math;
  const k=smooth(0,0.32,t)*(1-smooth(2.32,2.77,t));
  const a=TAU*(smooth(0,1.32,t)-smooth(1.65,2.46,t));
  p.ring(0,-52,39,1,c[2],k);
  p.glowRing(0,-52,39,8,c[2],0.45*k);
  for(let i=0;i<60;i++){
    const b=i*TAU/60, d=i%5?37:32;
    p.line(d*cos(b),-52+d*sin(b),39*cos(b),-52+39*sin(b),c[i%5?3:4],k);
  }
  for(const b of [a,a/4+2]){
    const x=31*sin(b),y=-52-31*cos(b);
    p.line(0,-52,x,y,c[5],k);
    p.glowLine(0,-52,x,y,5,c[4],k);
  }
  for(let j=0;j<3;j++){
    const [at,q]=run[4-j], fire=1.85+j*0.23;
    if(t<at || t>fire+0.54) continue;
    const u=smooth(fire-0.14,fire,t);
    const x=q.x+(205-q.x)*u,y=q.y*(1-u);
    if(u<1){
      const sprite=posed(poseAt(run,at));
      for(let i=0;i<sprite.n;i++) p.dot(x+sprite.xs[i],y+sprite.ys[i],c[i%4?2:3],0.72);
      p.glow(x,y-23,32,c[2],0.74);
      p.glowLine(q.x,q.y-24,x,y-24,6,c[3],u);
    }
  }
  for(const hit of act.hits){
    const u=seg(t,hit.t,hit.t+0.68);
    if(u<=0 || u>=1) continue;
    p.glow(205,-25,43,c[5],2.4*(1-u)**6);
    for(let i=0;i<43;i++){
      const b=i*2.4, r=(23+50*rand(i,o.seed))*(1-(1-u)**4);
      const x=205+r*cos(b), y=-25+r*sin(b)*0.74;
      p.line(x,y,x-12*cos(b),y-9*sin(b),c[3+i%3],1-u);
      p.glow(x,y,7,c[3],1-u);
    }
  }
}

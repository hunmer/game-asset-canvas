import { READY, fit, smooth, TAU, rand, seg } from "../../core/index.js";

export const meta = {
  name: "裂隙巨拳",
  desc: "左右拳交替打入面前的小裂隙，巨型装甲拳从敌人前后和头顶三道空门依次轰出。",
  tags: ["move", "one-shot", "portal-fist", "裂隙巨拳"],
  size: [384, 224], origin: [84, 166], duration: 3.15, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#100927", "#492082", "#b32ef1", "#f65ca3", "#ffac39", "#fff3cf"], seed: 27 },
};

const punch = { ...READY, x: 6, fx: 17, fy: -28, lean: 5, toeB: true };
const lift = { ...READY, fx: -5, fy: -40, bx: 7, by: -40, lean: -2 };
export const act = {
  target: { x: 172 },
  poses: [[0,READY],[0.4,{...READY,fx:-10,fy:-29}],[0.6,punch,"in"],[0.78,READY],
    [1.02,{...punch,fx:-4,bx:16,by:-27,armsFront:true},"in"],[1.3,READY],
    [1.67,{...lift,y:-24}],[1.84,{...punch,fy:-16,by:-17,crouch:8},"in"],[2.16,punch],[3.15,READY]],
  hits: [0.67,1.09,1.93].map(t=>({t,stop:0.075,shake:0.16,amp:t>1.5?4:2,push:2,straw:14})),
};

function gate(p,c,x,y,a,r,t,k) {
  if(k<=0)return;
  const {sin,cos}=Math;
  for(let i=0;i<144;i++) {
    const b=i*TAU/144, u=r*k*cos(b)*0.3, v=r*k*sin(b);
    const X=x+u*cos(a)-v*sin(a),Y=y+v*cos(a)+u*sin(a);
    p.line(x,y,X,Y,c[0],0.9*k);
    p.dot(X,Y,c[i%6?3:5],k);
    if(i%6===0)p.glow(X,Y,10,c[2],k*(0.6+0.4*sin(b*4+t*18)));
  }
}
export function draw(p,t,o) {
  const c=fit(o.palette,6), {cos,sin,PI}=Math;
  gate(p,c,26,-26,0,20,t,smooth(0.08,0.38,t)*(1-smooth(1.83,2.12,t)));
  for (let i=0;i<3;i++){
    const h=t-act.hits[i].t;
    if(h< -0.41 || h>0.79)continue;
    const a=[0,PI,PI/2][i], dx=cos(a),dy=sin(a), s=i===2?1.38:1;
    const x=172-dx*81*s,y=-25-dy*81*s;
    const k=smooth(-0.41,-0.17,h)*(1-smooth(0.26,0.55,h));
    gate(p,c,x,y,a,28*s,t,k);
    const reach=smooth(-0.17,0,h)*(1-smooth(0.09,0.34,h));
    const point=(u,v)=>[x+s*(dx*u*reach-dy*v*k),y+s*(dy*u*reach+dx*v*k)];
    if(reach>0){
      for(let j=-11;j<=11;j++)p.line(...point(0,j),...point(59,j),c[Math.abs(j)>8?2:1],k);
      for(let j=0;j<4;j++){
        const v=j*9-18, end=80-(j-1.5)**2*2;
        p.poly([point(49,v),point(end,v),point(end+3,v+5),point(end,v+9),point(52,v+8)],c[3+j%2],k);
        p.line(...point(52,v),...point(end,v),c[5],k);
        p.line(...point(end,v+8),...point(49,v+8),c[0],k);
      }
      p.beam(...point(52,16),...point(65,5),10*s,c[4],k);
      for (const j of [12,27,42])p.line(...point(j,-12),...point(j,12),c[5],k);
      p.glowLine(...point(0,-13),...point(78,-13),11,c[2],k);
    }
    const u=seg(h,0,0.7);
    if(!u || u===1)continue;
    p.glow(172,-25,52,c[4],2.8*(1-u)**6);
    for(let j=0;j<50;j++){
      const b=j*2.4,r=(18+56*rand(j,o.seed))*(1-(1-u)**3);
      p.line(172+r*cos(b),-25+r*sin(b),172+0.8*r*cos(b),-25+0.8*r*sin(b),c[3+j%3],1-u);
    }
  }
}

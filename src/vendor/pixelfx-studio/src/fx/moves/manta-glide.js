import { fit, rand, smooth, READY, poseAt } from "../../core/index.js";

export const meta = {
  name: "雷鳐滑翔", desc: "踏上雷鳐，振翼俯冲，在目标上方展开电网。",
  tags: ["move", "manta-glide", "one-shot"],
  size: [414, 236], origin: [64, 186], duration: 3.5, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#101236","#282875","#394fc4","#269edc","#3bf3ff","#eaffff","#e9a4ff"] },
};

const ride={...READY,crouch:6,lean:4,fx:16,fy:-25,bx:-11,by:-23,ffx:11,fbx:-11};
export const act={
  target:{x:179},
  poses:[[0,READY],[0.31,{...READY,crouch:8}],[0.67,{...ride,x:20,y:-48},"out"],
    [0.94,{...ride,x:42,y:-34},"in"],[1.46,{...ride,x:116,y:-101}],
    [1.94,{...ride,x:179,y:-66,fx:12,fy:-13},"line"],
    [2.34,{...ride,x:230,y:-44,fx:9,fy:-34},"line"],
    [2.7,{...READY,x:247,y:-67,fby:-9},"out"],[3.04,{...READY,x:255,crouch:7},"in"],
    [3.5,{...READY,x:255}]],
  hits:[1.88,2.07,2.28].map(t=>({t,stop:0.04,amp:2,shake:0.15,push:1.4,straw:11})),
};
const {sin,cos}=Math;
export function draw(p,t,o){
  if(t<=0.3||t>=3.2) return;
  const c=fit(o.palette,7), q=poseAt(act.poses,Math.max(0.94,Math.min(t,2.48)));
  const k=smooth(0.3,0.93,t)*(1-smooth(2.46,3.14,t));
  const x=q.x,y=q.y+6+12*(1-k), flap=sin(t*8);
  for(let i=0;i<93;i++){
    const Y=y+sin(i/14+t*8)*i*0.16;
    p.circle(x-i,Y,3-i/34,c[3],k);
    p.light(x-i,Y,c[5],k);
    if(i%6===0) p.glow(x-i,Y,11,c[3],k*0.7);
  }
  for(const d of [-1,1]){
    for(let j=0;j<48;j++){
      const u=j/48, X=x-37*u+d*17*u, Y=y+d*j*(0.74+flap*0.22);
      const w=37*(1-u)**1.4;
      p.line(X-w,Y,X+w,Y,c[1+(j%9===0?2:1)],k);
      p.line(X-w,Y+d,X+w,Y+d,c[2],k);
      p.dot(X+w,Y,c[5],k);
      if(j%4===0) p.glow(X+w,Y,8,c[4],k*0.64);
    }
    p.polyline([[x+25,y+d*5],[x+40,y+d*12],[x+48,y+d*7]],c[4],k);
  }
  p.ellipse(x,y,33,11,c[1],k);
  for(const d of [-1,1]) {
    p.line(x+17,y+d*8,x+26,y+d*5,c[5],k);
    p.glow(x+22,y+d*6,10,c[4],k);
    for(let i=0;i<4;i++) p.line(x-i*6,y,x-i*6-4,y+d*7,c[3],k);
  }
  for(const at of [1.88,2.07,2.28]){
    const f=smooth(at-0.12,at,t)*(1-smooth(at,at+0.34,t));
    if(!f) continue;
    for(let j=-1;j<=1;j++){
      let X=x+21,Y=y;
      for(let i=1;i<=13;i++){
        const u=i/13, R=rand(i+j*17,o.seed+Math.floor(t*32));
        const A=(x+21)*(1-u)+(179+j*24)*u+(R-0.5)*19,B=y*(1-u);
        p.line(X,Y,A,B,c[5],f); p.glowLine(X,Y,A,B,9,c[j?3:6],f*0.9);
        X=A;Y=B;
      }
      p.glow(X,0,28,c[4],f);
    }
  }
}

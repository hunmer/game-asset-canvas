import { fit, rand, smooth, READY, poseAt } from "../../core/index.js";

export const meta = {
  name: "机蛛伏猎", desc: "投出机械核心，八足铰链依次组装，压低重心跃起钳击。",
  tags: ["move", "clockwork-spider", "one-shot"],
  size: [384, 228], origin: [64, 186], duration: 3.6, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 29, palette: ["#15182c","#354062","#879aaf","#d4e8e4","#e57224","#ffc34e","#62ffff"] },
};

export const act={
  target:{x:214},
  poses:[[0,READY],[0.39,{...READY,lean:-4,fx:-12,fy:-34,bx:10,by:-19}],
    [0.59,{...READY,lean:5,fx:18,fy:-28,ffx:11},"in"],
    [1.21,{...READY,fx:14,fy:-19,bx:10,by:-22}],
    [1.69,{...READY,crouch:6,lean:-2,fx:2,fy:-20}],
    [1.94,{...READY,lean:6,fx:20,fy:-29,bx:-6},"out"],[2.56,{...READY,fx:14,fy:-24}],[3.6,READY]],
  hits:[{t:2.32,amp:4,shake:0.28,stop:0.08,push:3,straw:23}],
};
const {sin,cos,PI}=Math;
export function draw(p,t,o){
  if(t<=0||t>=meta.duration) return;
  const c=fit(o.palette,7), q=poseAt(act.poses,t);
  const throwU=smooth(0.59,1.05,t), jump=smooth(1.8,2.32,t);
  const x=t<0.59?q.fx:18+63*throwU+121*jump;
  const y=t<0.59?q.fy:-28+16*throwU-44*sin(PI*throwU)-12*smooth(1.1,1.51,t)+12*smooth(1.51,1.78,t)-88*sin(PI*jump);
  const k=smooth(0,0.35,t)*(1-smooth(2.89,3.48,t));
  for(let j=0;j<8;j++){
    const d=j%2?1:-1, n=Math.floor(j/2);
    const u=smooth(1+j*0.042,1.25+j*0.042,t)*(1-smooth(2.66+j*0.03,3.12+j*0.03,t));
    if(!u) continue;
    const X=x+d*(15+n*5)*u, Y=y-(24-n*5)*u;
    const foot=x+d*(21+n*8)*u, h=y+(-y+5-n*3-97*sin(PI*jump))*u;
    for(const [A,B,W] of [[x,y,6],[foot,h,4]]){
      p.beam(X,Y,A,B,W,c[0],k); p.beam(X,Y,A,B,W-2,c[2],k);
      p.line(X,Y,A,B,c[3],k);
    }
    p.circle(X,Y,5,c[1],k); p.circle(X,Y,2,c[5],k);
    p.tri(foot-3,h-6,foot+2,h-6,foot+d*3,h+1,c[4],k);
  }
  const a=smooth(1.05,1.46,t)*k;
  if(a>0){
    p.ellipse(x-10,y,18,12,c[1],a);
    for(let i=0;i<4;i++) p.line(x-25+i*4,y-5,x-21+i*4,y+3,c[5],a);
    for(const d of [-1,1]){
      const Y=y+d*(15-10*smooth(2.15,2.32,t));
      p.beam(x+6,y,x+23,Y,5,c[2],a);
      p.tri(x+20,Y-d*4,x+24,Y+d*3,x+32,y,c[3],a);
    }
  }
  const r=7+6*a;
  p.circle(x,y,r,c[0],k);p.ring(x,y,r-1,2,c[2],k);
  for(let j=0;j<10;j++){
    const b=j*PI/5+t*5;
    p.circle(x+r*cos(b),y+r*sin(b),2,c[4],k);
  }
  p.circle(x,y,r*0.53,c[6],k); p.glow(x,y,19,c[6],k*0.75);
  for(const at of [1.05,2.32,3.03]){
    const X=at===1.05?81:207;
    const v=t-at;
    if(v<=0||v>0.55) continue;
    p.glow(X,-12,40,c[5],1.8*(1-smooth(0,0.21,v)));
    for(let j=0;j<79;j++){
      const u=v/(0.22+rand(o.seed,j)*0.32);
      if(u>=1) continue;
      const A=X+76*u*cos(j*2.4), B=-10-64*rand(j,5)*sin(PI*u);
      p.line(A,B,A+cos(j*2.4)*5,B-5,c[4+j%3],1-u);
    }
  }
}

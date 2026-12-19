import { fit, poseAt, smooth, rand, READY } from "../../core/index.js";

export const meta = {
  name: "幽冥列车", desc: "提灯唤醒鬼门，冥火机车沿灵轨冲过敌人，驶进彼岸。",
  tags: ["move","train","ghost","冥火","one-shot"],
  size: [428, 194], origin: [52, 154], duration: 4, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 44, palette: ["#080c23","#201a44","#46376c","#276376","#24cec6","#76ffcd","#ecffff","#ffcc60"] },
};
export const act = {
  target: { x: 212 },
  poses: [[0,READY],[0.36,{...READY,lean:-3,fx:-6,fy:-22,crouch:6}],
    [0.77,{...READY,fx:5,fy:-43,bx:-11,by:-26,crouch:0}],
    [1.07,{...READY,lean:5,fx:19,fy:-28,bx:-8,ffx:11},"in"],
    [2.1,{...READY,lean:3,fx:18,fy:-25,bx:-7}],
    [2.42,{...READY,crouch:6,lean:-3,fx:8,fy:-22}],
    [3.2,READY],[4,READY]],
  hits: [{t:2.01,stop:0.09,shake:0.33,amp:4,push:4,straw:32},{t:2.42,shake:0.1,amp:2,push:2}],
};

const {sin,cos,PI} = Math;
function gate(p,c,x,k,t) {
  if(k<=0) return;
  p.ellipse(x,-33,18*k,46*k,c[0],k);
  for(let i=0;i<150;i++) {
    const a=i*PI/75+t*4, r=(18+sin(a*7+t*10)*2)*k;
    const X=x+r*cos(a),Y=-33+46*k*sin(a);
    p.light(X,Y,c[5],k);
    if(i%3===0) p.glow(X,Y,12,c[4],k*0.58);
    if(i%9===0) p.line(X,Y,X-6,Y-8,c[5],k);
  }
}
function carriage(p,c,x,t,engine,k) {
  p.rect(x-69,-13,70,6,c[3],k);
  p.line(x-69,-13,x,-13,c[5],k);
  for(const dx of [-53,-21]) {
    const X=x+dx;
    p.circle(X,-7,9,c[0],k);
    p.ring(X,-7,8,1,c[5],k);
    for(let i=0;i<6;i++) {
      const a=t*24+i*PI/3;
      p.line(X,-7,X+7*cos(a),-7+7*sin(a),c[3],k);
    }
    p.circle(X,-7,2,c[7],k);
  }
  p.rect(x-67,-49,engine?25:63,35,c[1],k);
  p.rect(x-70,-52,engine?31:69,5,c[3],k);
  p.line(x-70,-52,x-(engine?39:1),-52,c[5],k);
  for(let i=0;i<(engine?1:3);i++) {
    const X=x-62+20*i;
    p.rect(X,-42,13,17,c[0],k);
    p.rect(X+1,-41,11,15,c[4],k);
    p.circle(X+6,-33+sin(t*8+i)*2,4,c[6],k);
    for(const d of [-2,2]) p.dot(X+6+d,-33+sin(t*8+i)*2,c[0],k);
    p.glow(X+6,-34,15,c[4],k*0.6);
  }
  if(!engine) return;
  p.rect(x-42,-37,38,23,c[2],k);
  p.rect(x-42,-23,38,9,c[0],k);
  for(let i=0;i<4;i++) p.rect(x-41+i*10,-37,2,23,c[3],k);
  p.rect(x-22,-55,9,18,c[1],k); p.rect(x-25,-56,15,5,c[4],k);
  p.tri(x-10,-16,x+4,-4,x-10,-4,c[4],k);
  p.ellipse(x-5,-26,7,13,c[0],k);
  p.circle(x-3,-26,5,c[7],k);
  p.glowLine(x,-26,x+24,-26,21,c[5],k);
  p.glow(x,-26,17,c[6],k);
}
export function draw(p,t,o) {
  if(t<=0 || t>=meta.duration) return;
  const c=fit(o.palette,8), q=poseAt(act.poses,t);
  const lantern=smooth(0,0.32,t)*(1-smooth(2.77,3.39,t));
  const x=q.fx+5*sin(t*7),y=q.fy+11;
  p.line(q.fx,q.fy,x,y,c[7],lantern);
  p.rect(x-4,y-5,9,12,c[2],lantern);
  p.rect(x-3,y-4,7,10,c[5],lantern);
  p.glow(x,y,27,c[4],lantern);
  const track=smooth(0.73,1.31,t)*(1-smooth(3.2,3.97,t));
  if(track<=0) return;
  for(let i=0;i<30;i++) p.line(54+i*9,-5,49+i*9,7,c[3],track);
  for(const d of [-2,4]) {
    p.line(52,d,321,d,c[5],track); p.glowLine(52,d,321,d,11,c[4],track*0.52);
  }
  gate(p,c,317,track,t);
  const head=58+(t-1.23)*198;
  for(let i=2;i>=0;i--) {
    const X=head-74*i;
    const k=smooth(54,118,X)*(1-smooth(306,362,X));
    if(k>0) carriage(p,c,X,t,i===0,k);
  }
  gate(p,c,56,track,-t);
  for(let i=0;i<88;i++) {
    const u=(rand(i,o.seed)+t*1.64)%1;
    const X=head-18-u*119, Y=-53-63*u+8*cos(i+u*6);
    const k=smooth(55,90,X)*(1-smooth(284,320,X))*(1-u);
    if(k<=0) continue;
    p.disc(X,Y,5+7*u,c[i%3?3:5],k*0.53);
    p.glow(X,Y,14,c[4],k*0.23);
  }
  for(let i=0;i<84;i++) {
    const u=(t-2.01)/(0.41+rand(o.seed,i)*0.77);
    if(u<=0 || u>=1) continue;
    const X=212+136*u*rand(i,6), Y=-20+37*u-104*rand(i,5)*sin(PI*u);
    p.line(X,Y,X-7,Y+3,c[4+i%4],1-u);
    p.glow(X,Y,9,c[5],1-u);
  }
}

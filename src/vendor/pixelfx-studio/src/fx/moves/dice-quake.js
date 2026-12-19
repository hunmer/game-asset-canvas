import { READY, fit, TAU, rand, smooth, seg } from "../../core/index.js";

export const meta = {
  name: "命运掷骰", desc: "托起翡翠魔骰，掷出后翻滚弹跳，第三次落地掷出六点，六枚金钉同时破土。",
  tags: ["move", "dice", "骰子", "弹跳", "one-shot"],
  size: [356, 208], origin: [64, 163], duration: 2.9, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#071f30","#035b58","#00bb89","#7bffd4","#ffbc3f","#fffadc"], seed: 35 },
};

const toss = { ...READY, x: 7, lean: 5, fx: 17, fy: -32, bx: -7, by: -24, toeB:true };
export const act = {
  target:{ x:177 },
  poses:[[0,READY],[0.27,{...READY,fx:-9,fy:-22,crouch:6}],[0.5,toss,"out"],
    [0.89,{...toss,fy:-20}],[1.36,{...READY,fx:4,fy:-40}],[1.59,{...toss,crouch:7,fy:-17},"in"],[2.23,toss],[2.9,READY]],
  hits:[{t:1.6,stop:0.12,shake:0.25,amp:4,push:3,straw:25}],
  dust:[{t:0.97,x:95,n:9},{t:1.33,x:145,n:10},{t:1.6,x:177,n:22}],
};

function die(p,c,x,y,r,a,n) {
  const u=Math.cos(a)*r,v=Math.sin(a)*r;
  const pt=(i,j)=>[x+i*u-j*v,y+i*v+j*u];
  const face=[pt(-1,-1),pt(1,-1),pt(1,1),pt(-1,1)];
  const lower=face.map(([X,Y])=>[X+0.31*r,Y+0.34*r]);
  p.poly(lower,c[0]);
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    p.poly([face[i],face[j],lower[j],lower[i]],c[1+i%2]);
  }
  p.poly(face,c[1]);
  p.polyline([...face,face[0]],c[3]);
  p.poly([-1,1].flatMap(i=>[pt(0,i*0.95),pt(-i*0.95,0)]),c[2]);
  for(const d of [-1,1]){
    if(n>=2)p.circle(...pt(d*0.55,d*0.55),r*0.15,c[5]);
    if(n>=4)p.circle(...pt(-d*0.55,d*0.55),r*0.15,c[5]);
    if(n===6)p.circle(...pt(d*0.55,0),r*0.15,c[5]);
  }
  if(n%2)p.circle(x,y,r*0.17,c[5]);
  p.glow(x,y,2.3*r,c[2],0.46);
}

export function draw(p,t,o) {
  if(t<=0 || t>=2.83)return;
  const c=fit(o.palette,6), {sin,cos,PI}=Math;
  const u=seg(t,0.5,0.97),v=seg(t,0.97,1.33),w=seg(t,1.33,1.6);
  const x=16+79*u+50*v+32*w;
  const y=-45+22*u-4*(78*u*(1-u)+49*v*(1-v)+25*w*(1-w));
  const k=smooth(0,0.44,t)*(1-smooth(1.94,2.28,t));
  if(k>0.03) {
    p.ellipse(x,0,22*k,4*k,c[0],0.74);
    die(p,c,x,y,(11+6*u)*k,TAU*(u+v*0.5+w*0.5),t<1.6?1+Math.floor(t*12)%5:6);
  }
  for(const [at,X] of [[0.97,95],[1.33,145],[1.6,177]]){
    const q=seg(t,at,at+0.5);
    if(!q || q===1)continue;
    const r=(at===1.6?87:37)*(1-(1-q)**3);
    for(let i=0;i<150;i++){
      const a=TAU*i/150;
      p.dot(X+r*cos(a),0.26*r*sin(a),c[4],1-q);
      if(i%4===0)p.glow(X+r*cos(a),0.26*r*sin(a),8,c[2],1-q);
    }
  }
  if(t<1.6)return;
  p.glow(177,-18,59,c[4],2*(1-smooth(1.6,1.84,t)));
  for(let i=0;i<6;i++){
    const a=i*TAU/6+0.24,X=177+54*cos(a),Y=15*sin(a);
    const h=(52+23*rand(i,o.seed))*smooth(1.6,1.78,t)*(1-smooth(2,2.6,t));
    if(h<1)continue;
    const tip=X+h*0.28*cos(a);
    p.tri(X-8,Y,X+8,Y,tip,Y-h,c[4]);
    p.tri(X-6,Y,X,Y-9,tip,Y-h,c[5]);
    p.glowLine(X,Y,tip,Y-h,12,c[4],0.72);
  }
  for(let i=0;i<72;i++){
    const q=seg(t,1.6,2+0.8*rand(o.seed,i)),a=i*2.4;
    const X=177+96*q*cos(a),Y=-28-72*q*sin(a)+52*q*q;
    if(Y>8)continue;
    p.line(X,Y,X+2,Y-4,c[3+i%3],1-q);
  }
}

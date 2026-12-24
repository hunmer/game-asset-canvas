import { READY, fit, seg, smooth, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "裁夜巨剪", desc: "双手扯开虚空，召出紫金巨剪咬合两次，沿切口撕出星海。",
  tags: ["move", "scissors", "剪刀", "虚空", "one-shot"],
  size: [368, 236], origin: [68, 157], duration: 2.8, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#080621","#431276","#8e28ff","#db72ff","#ffbd57","#fff2de"], seed: 56 },
};

const open = { ...READY, fx: -10, fy: -39, bx: 12, by: -21, lean: -3 };
const shut = { ...READY, x: 8, fx: 16, fy: -27, bx: 15, by: -28, crouch: 5, lean: 5 };
export const act = {
  target: { x: 169 },
  poses: [[0,READY],[0.56,open],[0.75,shut,"in"],[0.94,shut],[1.38,{...open,y:-13}],
    [1.55,shut,"in"],[1.95,{...shut,crouch:2}],[2.8,READY]],
  hits: [0.75,1.55].map(t=>({t, stop:0.1, amp:3, shake:0.17, push:2.5, straw:16})),
};

function shears(p,c,s,a,x,y) {
  const u=Math.cos(a)*s, v=Math.sin(a)*s;
  const pt=(d,w)=>[x+d*u-w*v,y+d*v+w*u];
  p.poly([pt(-9,-5),pt(65,-8),pt(119,0),pt(0,4)],c[1]);
  p.tri(...pt(0,1),...pt(65,-7),...pt(119,0),c[3]);
  p.line(...pt(-2,3),...pt(119,0),c[5]);
  p.glowLine(...pt(0,3),...pt(117,0),7,c[2],0.92);
  p.beam(...pt(-29,0),x,y,5*s,c[4]);
  p.ring(...pt(-38,0),13*s,4*s,c[4]);
  p.ring(...pt(-38,0),11*s,s,c[5]);
}

export function draw(p,t,o) {
  if (t<=0 || t>=2.75) return;
  const c=fit(o.palette,6), {cos,sin}=Math;
  const s=smooth(0.08,0.54,t)*(1-smooth(1.66,2.04,t));
  const a=0.55*(1-smooth(0.61,0.76,t))+0.6*smooth(0.95,1.39,t)*(1-smooth(1.4,1.56,t));
  const tilt=0.13-0.36*smooth(0.83,1.39,t);
  const x=79+29*smooth(0.9,1.5,t), y=-34;
  for (const cut of [0.75,1.55]) {
    const u=seg(t,cut,cut+1.1);
    if (!u || u===1) continue;
    const k=1-smooth(0.42,1,u), r=113*smooth(0,0.2,u);
    const slope=cut<1?0.13:-0.23;
    for(let i=-r;i<r;i++){
      const h=sin(Math.PI*u)*15*(1-(i/r)**2)*(1+0.13*sin(i*0.45));
      const X=164+i,Y=-29+slope*i;
      p.line(X,Y-h,X,Y+h,c[0],k);
      p.dot(X,Y+h,c[3],k);
      p.dot(X,Y-h,c[5],k);
      if(i%6<1 && i%6>=0)p.glow(X,Y-h,13,c[2],k);
    }
    for(let i=0;i<83;i++){
      const b=TAU*rand(i,o.seed), d=(15+55*rand(o.seed,i))*(1-(1-u)**4);
      const X=165+d*cos(b),Y=-30+d*sin(b);
      p.line(X,Y,X+cos(b)*9*k,Y+sin(b)*9*k,c[3+i%3],k);
      p.glow(X,Y,6,c[2],k);
    }
    p.glow(167,-28,58,c[5],2*(1-seg(u,0,0.15)));
  }
  if(s<0.05)return;
  for(const side of [-1,1]){
    p.glowLine(12,-28,x-30*s,y-side*a*33,5,c[2],s);
    shears(p,c,s,tilt+side*(a-0.05),x,y);
  }
  p.circle(x,y,8*s,c[0]);
  p.ring(x,y,7*s,2*s,c[4]);
  p.circle(x,y,3*s,c[5]);
}

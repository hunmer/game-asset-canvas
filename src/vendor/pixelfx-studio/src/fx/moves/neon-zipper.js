import { READY, fit, smooth, poseAt, rand, seg } from "../../core/index.js";

export const meta = {
  name: "开天拉链",
  desc: "抓住银色拉扣跃起拉开夜幕，裂隙里巨眼锁定猎物，落地时将空间一把拉合。",
  tags: ["move", "one-shot", "neon-zipper", "开天拉链"],
  size: [384, 224], origin: [84, 166], duration: 3.5, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#09051a", "#281251", "#6033b7", "#c16eff", "#48eeff", "#ffe380", "#ffffff"], seed: 27 },
};

const grip={...READY,fx:14,fy:-30,bx:12,by:-28,lean:4};
const fly={...grip,ffy:-13,fby:-9,ghost:1};
export const act={
  target:{x:159},
  poses:[[0,READY],[0.38,{...grip,x:16,crouch:6}],[0.66,{...fly,x:28,y:-42},"out"],
    [1.1,{...fly,x:99,y:-93},"out"],[1.57,{...fly,x:203,y:-64},"line"],
    [1.96,{...grip,x:237,crouch:7},"in"],[2.35,{...READY,x:237,face:-1}],
    [2.63,{...grip,x:229,face:-1,fy:-18}],[3.5,{...READY,x:224,face:-1}]],
  hits:[{t:2.55,stop:0.11,push:3,straw:18,shake:0.25,amp:4}],
  dust:[{t:1.95,x:237,n:12}],
};

export function draw(p,t,o){
  if(t<=0 || t>=3.44)return;
  const c=fit(o.palette,7),{cos,sin,PI}=Math;
  const k=smooth(0,0.36,t)*(1-smooth(2.62,3.11,t));
  const q=poseAt(act.poses,t);
  const open=seg(q.x ?? 0,16,237)*(1-smooth(2.33,2.55,t));
  const height=x=>-28-43*sin(PI*x/222);
  const width=x=>Math.max(0,sin(PI*x/222))*48*smooth(x/222-0.26,x/222+0.03,open)*(1-smooth(2.36,2.55,t));
  if(k>0){
    for(let x=0;x<=222;x++){
      const y=height(x),r=width(x);
      p.line(32+x,y-r,32+x,y+r,c[0],k);
      for(const s of [-1,1]){
        p.dot(32+x,y+s*r,c[3],k);
        if(x%6===0){
          p.rect(31+x,y+s*(r+3)-2,4,5,c[s>0?4:6],k);
          p.glow(32+x,y+s*r,11,c[2],0.78*k);
        }
      }
    }
    for(let i=0;i<99;i++){
      const x=222*rand(i,o.seed),r=width(x);
      const y=height(x)+r*(2*rand(o.seed,i)-1);
      p.dot(32+x,y,c[3+i%4],k*(0.6+0.4*cos(11*t+i)));
    }
    const eye=smooth(1.18,1.77,t)*(1-smooth(2.3,2.43,t));
    if(eye>0){
      for(let x=-46;x<=46;x++){
        const h=23*(1-Math.abs(x/46)**1.5)*eye;
        p.line(143+x,-71-h,143+x,-71+h,c[3]);
      }
      const X=143+13*sin(t*7);
      p.ellipse(X,-71,16*eye,20*eye,c[5]);
      p.ellipse(X,-71,5*eye,19*eye,c[0]);
      p.circle(X+5,-80,3*eye,c[6]);
      p.glow(X,-73,38,c[2],eye);
    }
    const x=222*open,y=height(x);
    if(t>0.38 && t<1.96){
      const hx=q.x+q.fx,hy=q.y+q.fy;
      p.line(hx,hy,32+x,y,c[6]);
      p.glowLine(hx,hy,32+x,y,4,c[5],0.85);
    }
    p.rect(24+x,y-6,16,12,c[1],k);
    p.ring(32+x,y,8,3,c[5],k);
    p.glow(32+x,y,16,c[5],k);
  }
  const u=seg(t,2.52,3.39);
  if(!u)return;
  p.glowLine(50,-48,239,-48,34,c[4],1.8*(1-u)**8);
  for(let i=0;i<84;i++){
    const a=i*2.4,r=(29+81*rand(i,o.seed))*(1-(1-u)**3);
    const X=159+r*cos(a),Y=-39+r*0.73*sin(a);
    p.line(X,Y,X-8*cos(a),Y-8*sin(a),c[3+i%4],1-u);
    p.glow(X,Y,7,c[3],1-u);
  }
}

import { READY, fit, smooth, TAU, seg, rand } from "../../core/index.js";

export const meta = {
  name: "低音风暴",
  desc: "双手搓动黑胶唱盘，音箱脉冲逐拍推进，最后抬手让霓虹频谱沿地面齐升。",
  tags: ["move", "one-shot", "bass-scratch", "低音风暴"],
  size: [384, 224], origin: [84, 166], duration: 3.75, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#080d24", "#293365", "#794bfa", "#f12daa", "#16e7f8", "#ffda42", "#ffffff"], seed: 27 },
};

const mix={...READY, fx:8, fy:-22, bx:13, by:-22, lean:3};
const beat=[0.67,1.04,1.41,1.78,2.15,2.52];
export const act={
  target:{x:204},
  poses:[[0,READY],[0.35,mix],
    ...beat.map((t,i)=>[t,{...mix,fx:i%2?-5:12,fy:i%2?-28:-21,by:i%2?-22:-33,crouch:i%2?6:2}]),
    [2.72,{...READY,fx:-9,fy:-40,bx:11,by:-39,y:-10}],[3.1,mix],[3.75,READY]],
  hits:beat.map(t=>({t:t+0.3,stop:0.033,shake:0.13,amp:t>2.5?4:1,push:1.5,straw:6})),
};
export function drawBack(p,t,o){
  const c=fit(o.palette,7);
  const k=smooth(0.01,0.48,t)*(1-smooth(3.08,3.6,t));
  const bass=Math.max(...beat.map(b=>Math.max(0,1-Math.abs(t-b)/0.22)));
  if(!k)return;
  for(const x of [-39,45]){
    const y=-64*k;
    p.rect(x-17,y,34,64*k,c[0],k);
    p.rect(x-15,y+2,30,60*k,c[1],k);
    for(const r of [9,14]){
      const Y=y+(r===9?14:43)*k;
      p.circle(x,Y,r*k,c[0],k);
      p.ring(x,Y,(r-3+2*bass)*k,1.6,c[x<0?3:4],k);
      p.circle(x,Y,(3+2*bass)*k,c[6],k);
      p.glow(x,Y,20,c[x<0?3:4],bass*k);
    }
  }
}
export function draw(p,t,o){
  if(t<=0 || t>=3.72)return;
  const c=fit(o.palette,7), {sin,cos,abs}=Math;
  const k=smooth(0.16,0.51,t)*(1-smooth(2.96,3.53,t));
  if(k>0){
    p.rect(-20,-21,49,12,c[1],k);
    for(let i=0;i<11;i++)p.rect(-17+i*4,-14,2,3,c[2+(i+Math.floor(12*t))%4],k);
    for(const x of [-7,16]){
      p.ellipse(x,-21,11,5,c[0],k);
      p.ellipse(x,-21,4,2,c[x<0?3:4],k);
      const a=t*8+sin(17*t)*2;
      p.line(x,-21,x+10*cos(a),-21+5*sin(a),c[6],k);
    }
  }
  const drop=smooth(2.42,2.82,t)*(1-smooth(2.85,3.52,t));
  for(let j=0;j<29;j++){
    const x=62+7*j;
    const wave=Math.max(...beat.map(b=>Math.max(0,1-abs(t-b-(x-45)/530)/0.15)));
    const h=(32*wave+86*drop)*(0.35+0.65*rand(j,o.seed));
    for(let i=0;i<h;i+=6){
      const color=i>h-7?6:i>h*0.7?3:i>h*0.33?2:4;
      p.rect(x,-i-4,5,4,c[color],Math.min(1,h/8));
    }
    p.glow(x,-h,13,c[3],h/135);
  }
  beat.forEach((b,i)=>{
    const u=seg(t,b,b+0.36);
    if(u<=0 || u>=1)return;
    const x=45+191*u;
    for(let j=0;j<96;j++){
      const a=TAU*j/96,r=(14+19*u)*(i===5?1.45:1);
      const X=x+r*0.32*cos(a),Y=-28+r*sin(a);
      p.dot(X,Y,c[6]);
      if(j%4===0)p.glow(X,Y,8,c[i%2?3:4],0.81);
    }
  });
  p.glow(204,-31,56,c[4],1.9*drop);
}

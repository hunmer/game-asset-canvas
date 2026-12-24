import { READY, fit, smooth, seg, TAU, rand, sparkle } from "../../core/index.js";

export const meta = {
  name: "棋局围杀", desc: "掌开九路棋盘，四子封气，提取白子，棋阵碎散。",
  tags: ["move", "one-shot", "chess-siege", "棋局围杀"],
  size: [342, 222], origin: [78, 156], duration: 3.5, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#110e1c", "#322035", "#905128", "#c78238", "#f7bc5b", "#ffe69d", "#cce3f4", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.28, { ...READY, x: 0, y: 0, fx: -8, fy: -21, bx: 10, by: -24, crouch: 6 }],
    [0.55, { ...READY, x: 6, y: 0, fx: 15, fy: -21, bx: 12, by: -24, lean: 4 }],
    [0.74, { ...READY, x: 2, y: 0, fx: 5, fy: -38, bx: 11, by: -22 }],
    [0.91, { ...READY, x: 6, y: 0, fx: 16, fy: -20, bx: 10, by: -25, lean: 4 }],
    [1.2, { ...READY, x: 0, y: 0, fx: 4, fy: -37, bx: 11, by: -24 }],
    [1.37, { ...READY, x: 5, y: 0, fx: 16, fy: -21, bx: 11, by: -25, lean: 4 }],
    [1.6, { ...READY, x: 3, y: 0, fx: 9, fy: -38, bx: 9, by: -23 }],
    [1.79, { ...READY, x: 8, y: 0, fx: 15, fy: -22, bx: 8, by: -24, lean: 4 }],
    [2.1, { ...READY, x: -3, y: 0, fx: -6, fy: -39, bx: 12, by: -26 }],
    [2.31, { ...READY, x: 11, y: 0, fx: 17, fy: -17, bx: 12, by: -19, crouch: 6, lean: 5 }],
    [2.7, { ...READY, x: 5, y: 0, fx: 8, fy: -34, bx: -7, by: -23 }],
    [3, { ...READY, x: 0, y: 0, fx: 11, fy: -25, bx: 9, by: -24 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 2.31, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 2.66, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p,t,o) {
  const c=fit(o.palette,8),k=smooth(0,.61,t)*(1-smooth(2.72,3.42,t));
  if(!k)return;
  const pt=(i,j)=>[156+(18*i+j*2)*k,-13+10*j*k];
  p.poly([pt(-4.3,-4.3),pt(4.3,-4.3),pt(4.3,4.3),pt(-4.3,4.3)],c[1],k*.86);
  for(let i=-4;i<=4;i++){
    p.line(...pt(i,-4),...pt(i,4),c[4],k);
    p.line(...pt(-4,i),...pt(4,i),c[4],k);
    if(Math.abs(i)===4){
      p.glowLine(...pt(i,-4),...pt(i,4),9,c[3],k*.66);
      p.glowLine(...pt(-4,i),...pt(4,i),9,c[3],k*.66);
    }
  }
  const stones=[[0,0,.6],[0,-1,.91],[-1,0,1.37],[1,0,1.79],[0,1,2.31]];
  for(const [i,j,end] of stones){
    const u=seg(t,end-.31,end);
    if(!u)continue;
    const white=!i&&!j, lift=white?smooth(2.36,2.67,t):0;
    const [X,Y]=pt(i,j),x=X-(white?0:135)*(1-u)**2,y=Y-(white?18:76)*sin(PI*u)-lift*64;
    const a=k*(white?1-smooth(2.61,2.73,t):1);
    p.glow(x,y,21,c[white?6:4],a*.82);
    p.ellipse(x,y,10,7,c[white?6:4],a);
    p.ellipse(x,y-2,9,6,c[white?7:0],a);
    p.ellipse(x-3,y-5,3,1,c[white?6:7],a*.7);
    const v=seg(t,end,end+.26);
    if(v&&v<1)p.glowRing(X,Y,24*v,5,c[5],1-v);
  }
  const v=seg(t,2.63,3.43);
  if(!v)return;
  sparkle(p,156,-77,32*(1-v)**3,c[7],c[5]);
  for(let i=0;i<42;i++){
    const a=TAU*i/42,r=rand(i,o.seed)*68*Math.sqrt(v);
    p.circle(156+r*cos(a),-77+r*sin(a)+68*v*v,2.5*(1-v),c[i%2?6:4],1-v);
  }
}

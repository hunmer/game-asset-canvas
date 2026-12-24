import { READY, fit, smooth, seg, TAU, rand, sparkle } from "../../core/index.js";

export const meta = {
  name: "飞环过隙", desc: "掷出翠金竖环，跃身穿环后凌空下压，锁环扣地。",
  tags: ["move", "one-shot", "halo-vault", "飞环过隙"],
  size: [342, 222], origin: [78, 156], duration: 2.9, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#10243e", "#175863", "#098c91", "#24dfc5", "#73ffd9", "#ffd24a", "#fff9aa", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.25, { ...READY, x: -4, y: 0, fx: -7, fy: -23, bx: 10, by: -25, crouch: 6 }],
    [0.48, { ...READY, x: 9, y: 0, fx: 18, fy: -33, bx: -8, by: -23, lean: 5 }],
    [0.7, { ...READY, x: 26, y: 0, fx: 11, fy: -20, bx: 3, by: -20, crouch: 6 }],
    [0.95, { ...READY, x: 65, y: -43, fx: 15, fy: -32, bx: -10, by: -25, ffy: -8, fby: -5, ghost: 1 }],
    [1.14, { ...READY, x: 93, y: -55, fx: -6, fy: -38, bx: 10, by: -39, ffy: -7, fby: -4 }],
    [1.42, { ...READY, x: 103, y: -14, fx: 15, fy: -19, bx: 11, by: -19, lean: 4, ghost: 1 }],
    [1.56, { ...READY, x: 106, y: 0, fx: 15, fy: -17, bx: 11, by: -17, lean: 5, crouch: 6 }],
    [1.97, { ...READY, x: 101, y: 0, fx: 11, fy: -26, bx: 7, by: -22 }],
    [2.33, { ...READY, x: 54, y: -14, fx: 9, fy: -31, bx: -7, by: -24, ffy: -6, fby: -4 }],
    [2.6, { ...READY, x: 0, y: 0, fx: 10, fy: -19, bx: 8, by: -20, crouch: 5 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 1.55, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

function halo(p,t,o,back) {
  const c=fit(o.palette,8), k=smooth(0,.36,t)*(1-smooth(1.78,2.31,t));
  if(!k)return;
  const toss=smooth(.31,.77,t), cast=smooth(.98,1.38,t), drop=smooth(1.28,1.55,t);
  const x=8+57*toss+91*cast,y=-24-39*toss-27*cast+87*drop;
  const w=(15+22*cast)*k,h=(18+25*toss-33*cast)*k;
  for(let j=0;j<=140;j++){
    const a=(j/140-.5)*PI+(back?PI:0);
    const X=x+w*cos(a),Y=y+h*sin(a);
    p.line(X,Y,x+(w+3)*cos(a),y+(h+3)*sin(a),c[3],k);
    p.dot(x+(w+5)*cos(a),y+(h+5)*sin(a),c[5],k);
    if(j%5===0)p.glow(X,Y,12,c[3],.54*k);
    if((j+Math.floor(t*60))%28===0)sparkle(p,X,Y,6*k,c[7],c[5]);
  }
}

export function drawBack(p,t,o) { halo(p,t,o,true); }

export function draw(p,t,o) {
  halo(p,t,o,false);
  const c=fit(o.palette,8),u=seg(t,1.54,2.58);
  if(!u||u===1)return;
  p.glow(156,-4,55,c[4],2*(1-u)**5);
  for(let i=0;i<76;i++){
    const a=i*TAU/76,r=36+44*u;
    const x=156+r*cos(a),y=12*sin(a)-rand(o.seed,i)*56*sin(PI*u);
    p.line(x,y,x+cos(a)*3,y-8*(1-u),c[3+i%5],1-u);
  }
}

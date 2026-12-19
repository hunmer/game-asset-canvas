import { READY, fit, smooth, seg, TAU, rand } from "../../core/index.js";

export const meta = {
  name: "极光骤雨", desc: "薄荷色光尘起伏如纱，雨丝两次斜坠汇击，细密光点贴地反弹。",
  tags: ["move", "one-shot", "particles", "极光骤雨", "aurora", "rain", "极光", "光雨"],
  size: [342, 222], origin: [78, 156], duration: 4.05, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#0b1843", "#2c247c", "#5540c8", "#5070ff", "#21cbdb", "#55ffc5", "#adffe7", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.22, { ...READY, x: 0, y: 0, fx: 6, fy: -18, bx: 10, by: -17, crouch: 5 }],
    [0.64, { ...READY, x: 1, y: 0, fx: 12, fy: -33, bx: 9, by: -36 }],
    [1, { ...READY, x: 0, y: 0, fx: -9, fy: -38, bx: 11, by: -35 }],
    [1.42, { ...READY, x: 4, y: 0, fx: 14, fy: -31, bx: -8, by: -26 }],
    [1.7, { ...READY, x: 9, y: 0, fx: 13, fy: -39, bx: 9, by: -33 }],
    [2.04, { ...READY, x: 6, y: 0, fx: -8, fy: -37, bx: 14, by: -29 }],
    [2.4, { ...READY, x: 10, y: 0, fx: 16, fy: -31, bx: 11, by: -33, lean: 4 }],
    [2.7, { ...READY, x: 14, y: 0, fx: 16, fy: -18, bx: 12, by: -18, lean: 5, crouch: 6 }],
    [3.23, { ...READY, x: 4, y: 0, fx: 9, fy: -27, bx: 8, by: -24 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 2.76, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 3.02, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p,t,o){
  const c=fit(o.palette,8);
  for(let i=0;i<1560;i++){
    const seed=rand(i,o.seed),lane=rand(i,11), z=rand(i,4);
    const u=(seed+t*(.15+.04*lane))%1;
    const k=smooth(.8*seed,1.47,t)*(1-smooth(1.99+lane*.46,2.85+lane*.23,t))*sin(PI*u)**.5;
    if(!k)continue;
    const x=1+227*u+12*lane;
    const y=-62-34*sin(u*7+t*2)-15*sin(16*u+t*3)-32*lane+7*z;
    const h=k*(1+21*z**4);
    p.line(x,y,x-3*z,y+h,c[lane<.4?2+i%2:4+i%3],k*.8);
    if(i%3===0)p.glow(x,y,8,c[lane<.4?3:5],.26*k);
  }
  for(const {t:hit} of act.hits){
    const h=t-hit;
    for(let i=0;i<545;i++){
      const a=rand(o.seed,i), z=rand(i,5), delay=.31*(z-.38);
      const u=seg(h-delay,-.52,0);
      const k=smooth(-.5,-.23,h-delay)*(1-seg(h-delay,0,.08));
      const X=156+(a-.5)*92*z;
      if(k){
        const x=X+28*(1-u*u)+34*(a-.5)*(1-u);
        const y=-138+118*u*u+13*a+37*rand(i,15)*(1-u);
        const d=(3+16*u)*k*z;
        p.line(x,y,x+.37*d,y-d,c[3+i%5],k);
        if(i%4===0)p.glow(x,y,8,c[4],k*.44);
      }
      const v=(h-delay)/(.24+.57*rand(i,9));
      if(v<=0||v>=1)continue;
      const dx=rand(i,7)-.5;
      const x=X+91*dx*v,y=-16+14*v-43*sin(PI*v)*a;
      p.line(x,y,x-4*dx,y+4*cos(PI*v),c[4+i%4],1-v);
      if(i%5===0)p.glow(x,y,6,c[5],.54*(1-v));
    }
  }
}

import { READY, fit, smooth, seg, TAU, rand } from "../../core/index.js";

export const meta = {
  name: "霜脉连冲", desc: "指尖积起冰蓝冷雾，四次短促拍击推出层叠霜粒，碎冰沿地面迸散。",
  tags: ["move", "one-shot", "particles", "霜脉连冲", "frost", "pulse", "霜雾", "连冲"],
  size: [342, 222], origin: [78, 156], duration: 3.85, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#101a44", "#243a99", "#3863d8", "#558aff", "#65baff", "#78ecff", "#c1f5ff", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.26, { ...READY, x: 0, y: 0, fx: 8, fy: -19, bx: 12, by: -19, crouch: 5 }],
    [0.62, { ...READY, x: 2, y: 0, fx: -7, fy: -35, bx: 10, by: -36 }],
    [1, { ...READY, x: 0, y: 0, fx: 8, fy: -18, bx: 14, by: -24, lean: 3 }],
    [1.24, { ...READY, x: 2, y: 0, fx: 13, fy: -26, bx: 8, by: -18, lean: 3 }],
    [1.53, { ...READY, x: 4, y: 0, fx: 9, fy: -18, bx: 14, by: -25, lean: 4 }],
    [1.82, { ...READY, x: 6, y: 0, fx: 15, fy: -26, bx: 11, by: -18, lean: 3 }],
    [2.1, { ...READY, x: 8, y: 0, fx: 11, fy: -19, bx: 15, by: -24, lean: 4 }],
    [2.39, { ...READY, x: 4, y: 0, fx: -7, fy: -36, bx: 10, by: -35 }],
    [2.64, { ...READY, x: 8, y: 0, fx: 13, fy: -16, bx: 15, by: -17, lean: 5, crouch: 6 }],
    [3.14, { ...READY, x: 3, y: 0, fx: 9, fy: -22, bx: 8, by: -23 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 1.59, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 2.1, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 2.68, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 3.09, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p,t,o){
  const c=fit(o.palette,8);
  for(let i=0;i<440;i++){
    const u=(rand(o.seed,i)+t*.93)%1;
    const k=sin(PI*u)*smooth(0,.78,t)*(1-smooth(2.42,2.96,t));
    if(!k)continue;
    const x=19-57*(1-u)+24*sin(u*4+i)*u*(1-u);
    const y=-24+17*(1-u)*sin(9*u+i)-23*rand(i,1)*(1-u);
    p.line(x,y,x-3,y+cos(9*u+i)*2,c[2+i%5],k);
    if(i%6===0)p.glow(x,y,6,c[3],.38*k);
  }
  for(let n=0;n<4;n++){
    const h=t-act.hits[n].t;
    if(h<-.69||h>.73)continue;
    for(let i=0;i<660;i++){
      const seed=rand(o.seed,i,n), z=rand(i,9), b=rand(n,i,11);
      const u=seg(h-.24*z**3,-.62,.33);
      const k=smooth(0,.23,u)*(1-smooth(.67,1,u));
      if(!k)continue;
      // Compression at the front, eddies in the slipstream.
      const f=(seed-.5)*2, w=(22+n*8)*sin(PI*u);
      const trail=17*z*z;
      const x=15+216*u-42*f*f+trail*sin(f*8+u*11);
      const y=-23+w*f+trail*cos(8*f+u*11)+10*(b-.5);
      const d=(1+14*b**4)*k;
      p.line(x,y,x-d,y+d*.3*f,c[z>.84?3:4+i%4],k);
      if(i%5===0)p.glow(x,y,8,c[3],k*.44);
    }
    for(let i=0;i<154;i++){
      const v=h/(.21+.5*rand(o.seed,i));
      if(v<=0||v>=1)continue;
      const a=TAU*rand(i,9,n),r=(14+69*rand(i,3))*Math.sqrt(v);
      const x=156+r*cos(a),y=-23+.7*r*sin(a)+19*v*v;
      p.line(x,y,x-7*cos(a)*(1-v),y-7*sin(a)*(1-v),c[4+i%4],1-v);
      if(i%4===0)p.glow(x,y,7,c[5],.47*(1-v));
    }
  }
}

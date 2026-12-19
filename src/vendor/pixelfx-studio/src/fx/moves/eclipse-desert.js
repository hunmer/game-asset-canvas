import { READY, fit, smooth, seg, TAU, rand } from "../../core/index.js";

export const meta = {
  name: "燎金沸砂", desc: "赤金流砂贴地翻腾，三次爆燃掀起高低不一的火泉，细屑带着余光落回地面。",
  tags: ["move", "one-shot", "particles", "燎金沸砂", "sand", "geyser", "火泉", "流砂"],
  size: [342, 222], origin: [78, 156], duration: 4.1, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#391326", "#73172a", "#b5351e", "#ee5320", "#ff9422", "#ffc23f", "#ffe688", "#fffbdb"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.28, { ...READY, x: 0, y: 0, fx: 6, fy: -25, bx: 7, by: -25 }],
    [0.68, { ...READY, x: -3, y: 0, fx: -8, fy: -38, bx: 8, by: -39 }],
    [1.11, { ...READY, x: -4, y: 0, fx: -13, fy: -28, bx: 11, by: -32, lean: -3 }],
    [1.53, { ...READY, x: 3, y: 0, fx: 12, fy: -21, bx: 8, by: -19, crouch: 5 }],
    [1.83, { ...READY, x: -5, y: 0, fx: -10, fy: -32, bx: 11, by: -24 }],
    [2, { ...READY, x: 10, y: 0, fx: 17, fy: -24, bx: -9, by: -25, lean: 5 }],
    [2.21, { ...READY, x: 8, y: 0, fx: 4, fy: -37, bx: 12, by: -21 }],
    [2.4, { ...READY, x: 13, y: 0, fx: 16, fy: -21, bx: -8, by: -30, lean: 5 }],
    [2.59, { ...READY, x: 6, y: 0, fx: -8, fy: -35, bx: 12, by: -30 }],
    [2.82, { ...READY, x: 17, y: 0, fx: 18, fy: -21, bx: -7, by: -26, lean: 6, crouch: 5 }],
    [3.28, { ...READY, x: 5, y: 0, fx: 9, fy: -23, bx: -6, by: -22 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 2.36, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 2.76, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 3.16, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p,t,o){
  const c=fit(o.palette,8);
  for(let i=0;i<1390;i++){
    const seed=rand(o.seed,i), z=rand(i,4);
    const u=(seed+t*(.34+z*.13))%1;
    const k=smooth(seed*.9,1.38,t)*(1-smooth(2.94,3.48+z*.42,t))*sin(PI*u)**.5;
    if(!k)continue;
    const x=-25+236*u;
    const ridge=.5+.5*sin(u*12-t*6+z*2);
    const y=-5-35*ridge**3*z-14*sin(PI*u)*rand(i,7)+10*sin(i);
    p.line(x,y,x-4*z,y+2*sin(12*u-t*6),c[2+i%4],k);
    if(i%4===0)p.glow(x,y,8,c[3],.31*k);
  }
  for(let n=0;n<3;n++){
    const h=t-act.hits[n].t;
    if(h<-.46||h>.93)continue;
    for(let i=0;i<760;i++){
      const seed=rand(o.seed,i,n),z=rand(i,3),w=rand(i,4);
      if(h<0){
        const u=seg(h,-.46,0);
        const x=156+(seed-.58)*214*(1-u),y=-5-20*z*sin(PI*u)-9*w;
        p.line(x,y,x+(seed-.58)*14,y+2,c[3+i%3],u);
        continue;
      }
      const v=(h-.18*z*z)/(.31+.43*w);
      if(v<=0||v>=1)continue;
      const height=(21+n*8+96*seed**2)*(1-.51*z);
      const sway=(n-1)*.32*height;
      const x=156+(z-.5)*(27+71*v)+sway*sin(PI*v)+15*sin(6*v+i)*v;
      const y=-8-4*v*(1-v)*height+13*v;
      const d=(1-v)**2*(3+16*seed)*cos(PI*v);
      p.line(x,y,x-d*(n-1)*.26,y+d,c[3+i%5],1-v);
      if(i%4===0)p.glow(x,y,8,c[4],.44*(1-v));
    }
  }
}

import { READY, fit, smooth, seg, TAU, rand, sparkle } from "../../core/index.js";

export const meta = {
  name: "月扇回旋", desc: "展扇引月，旋身掷出花纹折扇，月弧绕敌折返，在掌中合拢。",
  tags: ["move", "one-shot", "lunar-fan", "月扇回旋"],
  size: [330, 222], origin: [78, 156], duration: 2.8, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#201132", "#643492", "#ae4ac8", "#ff6baa", "#ffbbcf", "#78daff", "#ddfaff", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.3, { ...READY, fx: 12, fy: -29, bx: 8, by: -27 }],
    [0.6, { ...READY, fx: -12, fy: -32, bx: 12, by: -26, lean: -2 }],
    [0.78, { ...READY, yaw: 3.14, fx: -14, fy: -28, bx: 9, by: -23, ghost: 1 }],
    [0.95, { ...READY, yaw: 6.28, x: 7, lean: 4, fx: 17, fy: -29, bx: -10, by: -26, toeB: true, ghost: 1 }],
    [1.5, { ...READY, yaw: 6.28, fx: 12, fy: -22, crouch: 5 }],
    [1.94, { ...READY, yaw: 6.28, fy: -33, fx: 14, lean: 2 }],
    [2.15, { ...READY, yaw: 6.28, fx: 13, fy: -28, lean: -1 }],
    [2.55, { ...READY, fx: 9, fy: -22 }, "snap"],
    [meta.duration, READY],
  ],
  hits: [{ t: 1.29, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }, { t: 1.67, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

function position(t) {
  if (t<0.95) return [12-24*smooth(0.3,0.6,t)+36*smooth(0.75,0.95,t),-29];
  const u=seg(t,0.95,2.05);
  return [24-11*u+175*sin(u*PI),-29-33*sin(TAU*u)-29*sin(PI*u)];
}

export function draw(p,t,o) {
  const c=fit(o.palette,8);
  const k=smooth(0,0.23,t)*(1-smooth(2.45,2.72,t));
  if (!k) return;
  const u=seg(t,0.95,2.05);
  const [x,y]=position(t);
  const angle=-PI/2+TAU*4*u-1.2*smooth(0.31,0.61,t)+1.2*smooth(0.61,0.95,t);
  const spread=0.08+1.34*smooth(0.18,0.48,t)*(1-smooth(2.12,2.5,t));
  for (let i=0;i<96;i++) {
    const h=t-i*0.003;
    if (h<=0.95 || h>=2.05) continue;
    const [X,Y]=position(h), f=1-i/96;
    p.glow(X,Y,17,c[2],f*0.22);
    p.circle(X,Y,3*f,c[5],f);
    p.dot(X,Y+7,c[4],f);
    if (i%4===0) {
      const a=rand(o.seed,Math.floor(h*90))*TAU;
      p.circle(X+18*cos(a),Y+18*sin(a),1.5*f,c[3],f);
    }
  }
  p.glow(x,y,36,c[2],0.69*k);
  for (let j=0;j<=112;j++) {
    const a=angle+(j/56-1)*spread, dx=cos(a)*k, dy=sin(a)*k;
    const r=33+sin(PI*(j%8)/8);
    p.line(x+10*dx,y+10*dy,x+r*dx,y+r*dy,c[1+Math.floor(j/28)%3]);
    p.line(x+29*dx,y+29*dy,x+r*dx,y+r*dy,c[5]);
    if (j%8===0) p.line(x,y,x+r*dx,y+r*dy,c[4]);
    if (j%16===4) sparkle(p,x+23*dx,y+23*dy,3*k,c[7],c[4]);
  }
  p.circle(x,y,3*k,c[6]);
  if (u>0 && u<1) {
    for (let j=0;j<180;j++) {
      const a=angle+TAU*j/180, w=sin(PI*u)*sin(PI*j/180);
      p.line(x+37*cos(a),y+37*sin(a),x+(37-5*w)*cos(a),y+(37-5*w)*sin(a),c[6],w);
    }
  }
}

import { READY, fit, seg, smooth, rand, TAU } from "../../core/index.js";

export const meta = {
  name: "千羽折阵", desc: "掌上红笺折成纸鹤，振翅分身，循双螺线俯冲合围，炸成漫天金箔。",
  tags: ["move", "origami", "纸鹤", "群袭", "one-shot"],
  size: [356, 224], origin: [66, 166], duration: 3.1, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#400e30","#b62042","#ff4d50","#ffab49","#ffe491","#fff8e8"], seed: 25 },
};

const fold = { ...READY, fx: 8, fy: -30, bx: 10, by: -29, crouch: 4 };
const cast = { ...READY, x: 5, fx: 13, fy: -35, bx: -6, by: -24, lean: 4 };
export const act = {
  target: { x: 193 },
  poses: [[0,READY],[0.4,fold],[0.53,{ ...fold, fy: -34 }],[0.75,cast,"out"],
    [1.4,{ ...cast, fx: 6, fy: -42, lean: -1 }],[1.75,{ ...cast, fy: -22, lean: 6 }, "in"],
    [2.2,fold],[3.1,READY]],
  hits: [1.78,1.96,2.15].map(t => ({ t, stop: 0.035, push: 1.4, shake: 0.1, amp: 1, straw: 6 })),
};

function crane(p,c,x,y,w,flap) {
  const tri = (a,b,d,col) => p.tri(x+a[0]*w,y+a[1]*w,x+b[0]*w,y+b[1]*w,x+d[0]*w,y+d[1]*w,c[col]);
  tri([-0.5,0],[0.4,0],[0.36,-flap],3);
  tri([-1,-0.4],[0.6,-0.1],[0,0.32],2);
  tri([0.15,0.22],[0.65,-0.7],[0.54,0],5);
  tri([0.65,-0.7],[0.53,-0.5],[1,-0.33],3);
  tri([-0.53,0],[-0.77,-flap],[0.25,0.15],5);
  tri([-0.53,0],[-0.77,-flap],[-0.16,0],4);
}

export function draw(p,t,o) {
  if (t <= 0 || t >= 3) return;
  const c = fit(o.palette,6), { sin,cos } = Math;
  if (t < 0.6) {
    const r = smooth(0,0.26,t)*13, y = -32 - smooth(0.33,0.6,t)*11;
    p.glow(10,y,26,c[2],r/15);
    p.tri(10-r,y,10,y-r,10+r,y,c[2]);
    p.tri(10-r,y,10,y+r*(1-2*smooth(0.28,0.58,t)),10+r,y,c[5]);
  }
  for (let i=0;i<12;i++) {
    const u = (t-0.6-i*0.037)/1.18;
    if (u < 0 || u >= 1) continue;
    const path = v => {
      const a = TAU*v*1.18 + i*2.4, r = 4*v*(1-v);
      return [15+178*v+18*r*cos(a), -43+16*v-r*(53+36*sin(a))];
    };
    const [x,y] = path(u);
    for (let j=1; j<=14; j++) {
      const [X,Y] = path(Math.max(0,u-j*0.007));
      p.dot(X,Y,c[i%2?2:4],1-j/15);
      if (j%3===0) p.glow(X,Y,7,c[2],0.36);
    }
    p.glow(x,y,16,c[2],0.5);
    crane(p,c,x,y,i===0?14:6+4*rand(o.seed,i),1.23*sin(t*18+i));
  }
  if (t < 1.78) return;
  p.glow(193,-26,46,c[3],1.3*(1-smooth(2.16,2.47,t)));
  for (let i=0;i<108;i++) {
    const u=(t-1.78-0.37*rand(i,o.seed))/0.82;
    if (u<0 || u>1) continue;
    const a=i*2.4, r=(26+49*rand(o.seed,i))*(1-(1-u)**4);
    const x=193+r*cos(a)+5*sin(15*u+i), y=-26+r*sin(a)*0.8-21*u+41*u*u;
    p.tri(x,y,x+5*cos(12*u+i),y+2,x-2,y+4,c[2+i%4],1-u*u);
    p.glow(x,y,6,c[3],1-u);
  }
}

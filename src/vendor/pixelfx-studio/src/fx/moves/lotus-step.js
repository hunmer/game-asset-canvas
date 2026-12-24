import { fit, TAU, rand, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "步步生莲", desc: "踏三朵碧莲凌空而起，绽放千瓣金心莲，乘花雨轻盈落地。",
  tags: ["move","lotus","jump","莲花","one-shot"],
  size: [352, 234], origin: [53, 204], duration: 3.8, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 13, palette: ["#15595a","#61eab9","#882151","#f05594","#ffaccc","#fff6ed","#ffcc58"] },
};
const jump = { ...READY, lean: 3, crouch: 0, fx: 14, fy: -35, bx: -10, by: -23, ffy: -12, fby: -4, toeB: true };
const steps = [[0.3,0,0],[0.8,44,-32],[1.3,88,-64],[1.8,132,-96]];
export const act = {
  poses: [[0,READY], ...steps.flatMap(([t,x,y], i) => [
    [t, { ...READY, x, y, crouch: 7, lean: 2, fx: 11, fy: -16, bx: -7 }, "in"],
    [t + 0.22, { ...jump, x: x + 20, y: y - 45, ffy: i % 2 ? -4 : -12, fby: i % 2 ? -12 : -4 }, "out"],
  ]), [2.39,{ ...jump,x:161,y:-134,fx:16,fy:-27,bx:-14,by:-29 }],
  [2.89,{ ...jump,x:186,y:-44,ffy:0 },"in"],
  [3.08,{ ...READY,x:194,crouch:8,lean:5 },"line"], [3.8,{ ...READY,x:194 }]],
  dust: [{t:3.08,x:194,n:10}],
};

const {sin,cos,PI} = Math;
function petal(p, c, x, y, a, length, width, k, leaf) {
  for (let i = 0; i <= length; i++) {
    const u = i / length, w = width * sin(PI * u) ** 0.78;
    const X = x + i * sin(a), Y = y - i * cos(a);
    const dx = cos(a) * w, dy = sin(a) * w;
    p.line(X-dx,Y-dy,X+dx,Y+dy,c[leaf ? 0 : u < 0.4 ? 2 : u < 0.76 ? 3 : 4],k);
    p.dot(X+dx,Y+dy,c[leaf ? 1 : 5],k);
    p.dot(X,Y,c[leaf ? 1 : 4],k);
  }
}

export function draw(p,t,o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette,7);
  for (const [at,x,y] of [...steps,[3.08,194,0]]) {
    const u = t - at, big = at === 1.8;
    const k = smooth(-0.18,0.04,u) * (1 - smooth(big ? 0.61 : 0.3, big ? 1.18 : 0.7,u));
    if (!k) continue;
    const r = (big ? 48 : 22) * k;
    p.glow(x,y,r*1.7,c[3],k*0.6);
    for (let i = -4; i <= 4; i++) petal(p,c,x,y+5,i*0.41,r,0.17*r,k,true);
    for (let n = 4; n >= 0; n--) for (const d of n ? [-1,1] : [1]) {
      petal(p,c,x,y+4,d*n*(0.19+0.18*smooth(-0.05,0.32,u)),r*(0.76+n*0.06),r*0.19,k,false);
    }
    p.glow(x,y-4,r,c[6],k);
    for (let j = 0; j < 16; j++) {
      const a = j * TAU / 16 + t * 2;
      p.circle(x+cos(a)*r*0.42,y+sin(a)*r*0.1,1,c[6],k);
    }
  }
  for (let i = 0; i < 102; i++) {
    const u = (t - 1.95 - rand(o.seed,i)*0.47) / (0.66+rand(i,8)*0.66);
    if (u <= 0 || u >= 1) continue;
    const a = i*2.4, x = 132 + 121*cos(a)*u + 8*sin(10*u+a);
    const y = -108 - (40+40*rand(i,10))*sin(PI*u) + 109*u*u;
    petal(p,c,x,y,a+u*9,5+rand(i,4)*5,2,sin(PI*u)**0.5,false);
    p.glow(x,y,7,c[i%2 ? 4 : 6],0.45*sin(PI*u));
  }
}

import { READY, fit, smooth, poseAt, seg } from "pixelfx";
import { posed, luma, mix, rand as scatter } from "pixelfx";

// Draw the partner with the same skeleton as the player, tinted with the secondary ramp.
function ally(p, q, c, alpha, o) {
  if (!o.partner || alpha <= 0) return;
  const r = posed(q), x = Math.round(q.x ?? 0), y = Math.round(q.y ?? 0);
  for (let i = 0; i < r.n; i++) {
    const light = luma(r.color[i]);
    const ink = light < 0.4 ? mix(c[0], c[2], light * 2.5) : mix(c[2], c[6], (light - 0.4) * 1.7);
    p.dot(x + r.xs[i], y + r.ys[i], ink, alpha);
  }
  p.glow(x, y - 23, 29, c[2], alpha * 0.32);
}

// Stretch fast particles along their velocity. Only the brightest grains carry a halo.
function grain(p, c, band, x, y, vx, vy, energy, i) {
  if (energy < 0.035) return;
  const glow = energy * (i % 7 ? 0.68 : 1);
  const ink = c[energy > 0.87 && i % 3 === 0 ? 6 : energy > 0.56 ? band + 1 : band];
  p.line(x, y, x - vx, y - vy, ink, Math.min(1, 1.4 * energy));
  p.light(x, y, ink, glow);
  if (i % 5 === 0) p.glow(x, y, i % 3 ? 6 : 11, c[band], glow * 0.68);
  if (i % 23 === 0 && energy > 0.64) {
    p.line(x - 2, y, x + 2, y, ink, energy);
    p.line(x, y - 2, x, y + 2, ink, energy);
  }
}

// Sample the emitter at birth, then drift independently of the moving source.
function stream(p, c, o, t, start, end, path, band, count, life, spread, drift = 0) {
  if (t < start || t >= end + life) return;
  const n = Math.round(count * o.density), seed = o.seed + band * 17;
  const lo = Math.max(0, Math.floor(n * (t - start - life) / (end - start)));
  const hi = Math.min(n, Math.ceil(n * (t - start) / (end - start)));
  for (let i = lo; i < hi; i++) {
    const v = (i + scatter(i, seed)) / n;
    const age = t - start - v * (end - start);
    const u = age / (life * (0.26 + 0.74 * scatter(seed, i)));
    if (u < 0 || u >= 1) continue;
    const [x,y] = path(v);
    const a = 6.283 * scatter(seed, i, 2);
    const speed = spread * (0.1 + scatter(seed, i, 3) ** 2);
    const dx = speed * Math.cos(a), dy = speed * Math.sin(a);
    const r = 0.075 + u * (1.8 - 0.8 * u);
    const k = (1 - u * u) * (0.63 + 0.37 * Math.cos(11 * u + a));
    const len = (1 - u) * (i % 4 ? 0.04 : 0.18);
    grain(p, c, band, x + r * dx, y + r * dy + drift*u*u, dx * len, (dy + drift*u*2) * len, k, i);
  }
}

function burst(p, c, o, x, y, t, radius, bias = 0) {
  if (t < 0 || t > 1) return;
  p.glow(x, y, 0.62 * radius, c[5], 1.85 * Math.max(0, 1 - t * 6) ** 2);
  for (let i = 0; i < 320 * o.density; i++) {
    const u = (t - 0.07 * scatter(i, o.seed)) / (0.26 + 0.67 * scatter(o.seed, i));
    if (u < 0 || u >= 1) continue;
    const a = i * 2.4, dx = Math.cos(a), dy = Math.sin(a) * 0.7 - bias;
    const speed = radius * (0.18 + 0.82 * scatter(i, o.seed, 7) ** 1.6);
    const r = speed * (1 - (1-u)**3);
    const l = speed * (i % 5 ? 0.075 : 0.28) * (1-u)**3;
    grain(p,c,i%3 ? 4 : 2,x+r*dx,y+r*dy+18*u*u,l*dx,l*dy,1-u**1.4,i);
  }
}

export const meta = {
  name: "焰雪交锋",
  desc: "冰蓝与赤金两道粒子尾迹交叉穿行，失速的碎光短暂停留，再沿原路倒卷引爆。",
  tags: ["move", "粒子合击", "one-shot", "dusk-cross", "焰雪交锋"],
  size: [408, 232], origin: [78, 172], duration: 3.1, fps: 30, loop: false, bg: "ground", actor: 2,
  schema: { density: { label: "粒子密度", min: 0.3, max: 2, step: 0.1 }, partner: { label: "显示搭档", type: "integer", min: 0, max: 1, step: 1 } },
  options: { palette: ["#101432", "#1842ab", "#29cfff", "#a5fbff", "#ff403e", "#ffb544", "#fffff1"], seed: 27, density: 1, partner: 1 },
};

const guard = { ...READY, weapon: "sword", sa: -0.8 };
const low = { ...guard, crouch: 7, sa: 2.8, lean: 5, fx: -5, fy: -21 };
const dash = { ...guard, ghost: 1, lean: 6, sa: -0.3, fx: 16, fy: -24, fbx: -13 };
export const act = {
  target: { x: 131 },
  poses: [[0,guard],[0.49,low],[0.79,{...dash,x:61,y:-7},"in"],
    [1.03,{...dash,x:135,y:-31,sa:-0.72},"line"],[1.27,{...dash,x:212,y:-50},"line"],
    [1.58,{...low,x:258},"in"],[1.98,{...guard,x:258,face:-1,sa:0.6}],[3.1,{...guard,x:258,face:-1}]],
  hits: [1,2.03].map(t=>({t,stop:0.11,shake:0.18,amp:3,push:2.8,straw:18})),
  dust: [{t:0.5,x:0,dir:-1,n:10},{t:1.58,x:258,n:10}],
};
const second = act.poses.map(([t,q,mode])=>[t,{...q,x:262-(q.x??0),face:q.face===-1?1:-1},mode]);
export function draw(p,t,o) {
  const c=fit(o.palette,7);
  ally(p,poseAt(second,t),c,smooth(0,0.32,t)*(1-smooth(2.58,3.05,t)),o);
  for (const s of [-1,1]) {
    const band=s===1?4:2;
    const sweep=v=>[131+s*(v-0.5)*261,-22-60*v+10*Math.sin(6.28*v)];
    stream(p,c,o,t,0.14,0.56,v=>[131-s*(130-13*v),-24-v*10],band,190,0.4,25,-9);
    stream(p,c,o,t,0.48,1.5,sweep,band,1600,0.79,35,9);
    for (let j=0;j<3;j++) {
      const arc=v=>{
        const [x,y]=sweep(v);
        return [x,y+(j-1)*12*Math.sin(Math.PI*v)*Math.sin(8*v+j)];
      };
      stream(p,c,o,t,0.51,1.48,arc,band,490,0.44,7);
    }
    for (let i=0;i<410*o.density;i++) {
      const u=seg(t-0.14*Math.sin(i),1.43,2.03);
      if (u<=0 || u>=1) continue;
      const v=i/(410*o.density);
      const [x,y]=sweep(v);
      const d=1-u*u;
      const X=131+(x-131)*d, Y=-38+(y+38+10*Math.sin(i*22+t*6))*d;
      grain(p,c,band,X,Y,-(x-131)*0.078*u,-(y+38)*0.06*u,Math.sin(Math.PI*u),i);
    }
  }
  burst(p,c,o,131,-48,(t-1)/0.62,58);
  burst(p,c,o,131,-33,(t-2.03)/1.02,102);
}

import { READY, fit, smooth, poseAt, seg, rand } from "pixelfx";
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
  name: "拔地流金",
  desc: "脚下冷焰喷射托起枪手，旋枪甩出一弧熔金，落地时金屑贴地弹跳。",
  tags: ["move", "粒子合击", "one-shot", "shield-launch", "拔地流金"],
  size: [408, 232], origin: [78, 172], duration: 3.4, fps: 30, loop: false, bg: "ground", actor: 2,
  schema: { density: { label: "粒子密度", min: 0.3, max: 2, step: 0.1 }, partner: { label: "显示搭档", type: "integer", min: 0, max: 1, step: 1 } },
  options: { palette: ["#10132b", "#304eb5", "#54baff", "#c7fdff", "#f67520", "#ffd652", "#fffff3"], seed: 27, density: 1, partner: 1 },
};

const ready={...READY,weapon:"spear",sa:-0.72};
const tuck={...ready,ffy:-11,fby:-10,sa:-1.25,ghost:1};
const dive={...ready,fx:13,fy:-19,lean:5,sa:0.89,ffx:12,fbx:-11,ghost:1};
export const act={
  target:{x:215},
  poses:[[0,ready],[0.27,{...ready,crouch:7}],[0.53,{...tuck,x:37,y:-36},"out"],
    [0.74,{...ready,x:61,y:-20,crouch:6},"in"],[0.87,{...tuck,x:76,y:-58},"line"],
    [1.24,{...tuck,x:126,y:-104,sa:0.15},"out"],[1.51,{...dive,x:142,y:-95}],
    [1.78,{...dive,x:179,y:-36},"in"],[1.92,{...dive,x:205,y:0,crouch:8},"line"],
    [2.4,{...ready,x:204,sa:0.35}],[3.4,{...ready,x:204}]],
  hits:[{t:1.78,stop:0.12,shake:0.23,amp:4,push:3.5,straw:24}],
  dust:[{t:0.78,x:60,n:9},{t:1.92,x:208,n:22}],
};
const brace={...READY,x:57,lean:3,fx:10,fy:-27,bx:4,by:-26,crouch:7};
const lift={...brace,crouch:0,fx:-6,fy:-41,bx:8,by:-41};
const support=[[0,{...READY,x:57}],[0.65,brace],[0.75,brace],[0.91,lift,"out"],[1.32,lift],[1.95,brace]];
export function draw(p,t,o) {
  const c=fit(o.palette,7);
  ally(p,poseAt(support,t),c,smooth(0,0.35,t)*(1-smooth(1.8,2.4,t)),o);
  for(let j=0;j<5;j++){
    const spout=v=>[60+v*(j-1)*11+5*Math.sin(9*v+j),-12-98*v*(1-0.12*Math.abs(2-j))];
    stream(p,c,o,t,0.55+j*0.033,1.23+j*0.015,spout,2,380,0.66,21,18);
  }
  const tip=v=>{
    const q=poseAt(act.poses,0.86+v*0.99);
    return [q.x+q.fx+46*Math.cos(q.sa), Math.max(-152,q.y+q.fy+46*Math.sin(q.sa))];
  };
  stream(p,c,o,t,0.86,1.85,tip,4,1270,0.58,14,12);
  for(let j=-1;j<=1;j++){
    const fall=v=>[138+73*v+9*Math.sin(10*v+j),-126+110*v+5*j];
    stream(p,c,o,t,1.45,1.81,fall,4,290,0.44,21);
  }
  burst(p,c,o,212,-13,(t-1.79)/0.84,78,0.42);
  for(let i=0;i<430*o.density;i++){
    const u=(t-1.8-0.14*rand(i,o.seed))/(0.65+0.75*rand(o.seed,i));
    if(u<0 || u>=1)continue;
    const vx=(i%2?1:-1)*(19+89*rand(i,3,o.seed));
    const X=211+vx*u*(1.65-0.65*u);
    const Y=-2-68*rand(i,7,o.seed)*Math.abs(Math.sin(8*u))*(1-u)**2;
    grain(p,c,i%5?4:2,X,Y,vx*0.055*(1-u),-4*Math.sin(16*u)*(1-u),1-u*u,i);
  }
}

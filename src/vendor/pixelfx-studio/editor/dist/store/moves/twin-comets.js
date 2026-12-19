import { READY, fit, smooth, TAU, seg, poseAt } from "pixelfx";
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
  name: "彗雨齐坠",
  desc: "两束星尘在空中分叉并短暂悬浮，三波彗雨拖着细尾折向同一落点。",
  tags: ["move", "粒子合击", "one-shot", "twin-comets", "彗雨齐坠"],
  size: [408, 232], origin: [78, 172], duration: 3.6, fps: 30, loop: false, bg: "ground", actor: 2,
  schema: { density: { label: "粒子密度", min: 0.3, max: 2, step: 0.1 }, partner: { label: "显示搭档", type: "integer", min: 0, max: 1, step: 1 } },
  options: { palette: ["#0b1636", "#184882", "#36cfef", "#b5fff1", "#fa4e82", "#ffc45a", "#ffffff"], seed: 27, density: 1, partner: 1 },
};

const bow={...READY,weapon:"bow",sa:-0.15};
const pull={...bow,fx:13,fy:-35,bx:-5,by:-29,pull:1,nocked:true,sa:-0.55};
const loose={...pull,bx:-13,by:-27,pull:0,nocked:false};
export const act={
  target:{x:197},
  poses:[[0,bow],[0.34,{...bow,lean:3,crouch:6}],[0.64,{...pull,y:-49,ffy:-9,fby:-13},"out"],
    [0.9,{...loose,y:-53,ffy:-9,fby:-8},"snap"],[1.35,{...bow,crouch:7},"in"],
    [1.87,pull],[2.19,loose,"snap"],[2.66,{...bow,lean:-3}],[3.6,bow]],
  hits:[2.34,2.48,2.64].map(t=>({t,stop:0.04,shake:0.1,amp:2,push:1.65,straw:10})),
};
const archer=[[0,bow],[0.68,pull],[0.91,loose,"snap"],[1.48,bow],[1.88,pull],[2.2,loose,"snap"],[2.85,bow]];
export function draw(p,t,o) {
  const c=fit(o.palette,7);
  ally(p,{...poseAt(archer,t),x:48},c,smooth(0,0.43,t)*(1-smooth(2.7,3.35,t)),o);
  for(let j=0;j<16;j++){
    const side=j%2, band=side?2:4, b=TAU*j/16;
    const launch=0.87+0.024*j, fall=1.82+0.15*(j%3)+0.07*Math.sin(j*21);
    const X=184+91*Math.sin(b),Y=-109-26*Math.cos(3*b);
    const path=v=>{
      const h=launch+(fall+0.55-launch)*v;
      const u=1-(1-seg(h,launch,fall))**3;
      const d=seg(h,fall,fall+0.55)**2;
      const x=(side?61:13)*(1-u)+X*u+13*Math.sin(b+u*4)*u;
      const y=(side?-35:-87)*(1-u)+Y*u-22*Math.sin(Math.PI*u);
      return [x+(197-x)*d+8*Math.sin(d*Math.PI)*Math.cos(b),y+(-24-y)*d];
    };
    stream(p,c,o,t,launch,fall+0.55,path,band,335,0.46,11,12);
    const v=seg(t,launch,fall+0.55);
    if(v>0 && v<1){
      const [x,y]=path(v),[x0,y0]=path(Math.max(0,v-0.022));
      p.glow(x,y,13,c[band],0.81);
      grain(p,c,band,x,y,x-x0,y-y0,1,0);
    }
  }
  for(const hit of act.hits)burst(p,c,o,197,-26,(t-hit.t)/0.89,77,0.24);
}

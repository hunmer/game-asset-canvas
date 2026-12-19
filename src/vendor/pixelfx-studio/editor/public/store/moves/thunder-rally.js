import { READY, fit, smooth, poseAt, seg, TAU } from "pixelfx";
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
  name: "逐电连击",
  desc: "掌间带电微粒高速往返，沿途甩出锯齿状的余电，最后一击由高处贯落。",
  tags: ["move", "粒子合击", "one-shot", "thunder-rally", "逐电连击"],
  size: [408, 232], origin: [78, 172], duration: 3.8, fps: 30, loop: false, bg: "ground", actor: 2,
  schema: { density: { label: "粒子密度", min: 0.3, max: 2, step: 0.1 }, partner: { label: "显示搭档", type: "integer", min: 0, max: 1, step: 1 } },
  options: { palette: ["#101434", "#432792", "#b85aff", "#f5bbff", "#1ad8be", "#b8ff44", "#ffffff"], seed: 27, density: 1, partner: 1 },
};

const wait={...READY,fx:10,fy:-29};
const hit={...wait,lean:5,fx:16,fy:-27,ffx:12,fbx:-12};
const high={...wait,fx:7,fy:-40,bx:-8,by:-25,y:-82,ffy:-9,fby:-13};
const times=[0.4,1.02,1.5,1.88,2.16,2.39,2.79,2.97];
export const act={
  target:{x:140},
  poses:[[0,wait],[0.28,{...wait,fx:-7}],[0.4,hit],[0.8,wait],[1.33,{...wait,crouch:6}],
    [1.5,hit],[1.83,wait],[2.16,hit],[2.37,{...wait,crouch:6}],[2.73,{...high,x:77},"out"],
    [2.82,{...high,x:88,fx:16,fy:-26,lean:5}],[3.19,{...wait,x:103,crouch:8},"in"],[3.8,{...wait,x:103}]],
  hits:[0.71,1.26,1.69,2.02,2.27,2.97].map(t=>({t,stop:t>2.9?0.13:0.02,shake:0.12,amp:t>2.9?4:1,push:1.5,straw:6})),
};
const teammate=[[0,wait],[0.8,wait],[1.02,hit],[1.36,wait],[1.88,hit],[2.15,wait],[2.39,{...hit,fy:-37}],[2.9,wait]];
function ball(t){
  if(t<=0.4)return [21,-27-37*Math.sin(t/0.4*Math.PI)];
  const i=times.findIndex(time=>time>t)-1;
  if(i<0)return [140,-21];
  const u=seg(t,times[i],times[i+1]);
  if(i===5)return [249-149*u,-37-75*u-45*Math.sin(u*Math.PI)];
  if(i===6)return [100+40*u,-112+91*u];
  return [21+227*(i%2?1-u:u),-28-11*Math.sin(Math.PI*u)];
}
export function draw(p,t,o) {
  const c=fit(o.palette,7);
  ally(p,{...poseAt(teammate,t),x:269,face:-1},c,smooth(0,0.26,t)*(1-smooth(3.16,3.72,t)),o);
  stream(p,c,o,t,0.02,0.4,v=>ball(v*0.4),2,250,0.36,17);
  for(let i=0;i<7;i++){
    const start=times[i],end=times[i+1],band=i%2?2:4;
    if(t<start || t>end+0.58)continue;
    const trace=v=>ball(start+v*(end-start));
    stream(p,c,o,t,start,end,trace,band,770,0.49,21,6);
    for(let j=1;j<=3;j++){
      const fork=v=>{
        const [x,y]=trace(v);
        const s=Math.sin(v*Math.PI);
        const amp=5*j*s;
        return [x+amp*Math.sin(16*v+2*j),y+amp*(Math.sin(v*23+i+j)+0.4*Math.sin(74*v+j))];
      };
      stream(p,c,o,t,start,end,fork,band,310,0.24,5);
    }
    if(t<end){
      const [x,y]=ball(t);
      p.glow(x,y,21,c[band],1.15);
      for(let n=0;n<42;n++){
        const a=TAU*n/42+t*16,r=5+3*Math.sin(n*3.67);
        grain(p,c,band,x+r*Math.cos(a),y+r*Math.sin(a),3*Math.cos(a),3*Math.sin(a),1,n);
      }
    }
    if(i<6){
      const [x,y]=trace(1);
      burst(p,c,o,x,y,(t-end)/0.41,i===5?44:29);
    }
  }
  burst(p,c,o,140,-24,(t-2.97)/0.82,87,0.29);
}

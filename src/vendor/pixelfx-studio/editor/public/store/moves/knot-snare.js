import { READY, fit, smooth, poseAt, TAU, seg, rand } from "pixelfx";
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
  name: "绯流绞击",
  desc: "赤金微粒从两侧涌入，随双手高低交错翻卷，骤然收束后化作倾斜的火雨。",
  tags: ["move", "粒子合击", "one-shot", "knot-snare", "绯流绞击"],
  size: [408, 232], origin: [78, 172], duration: 3.65, fps: 30, loop: false, bg: "ground", actor: 2,
  schema: { density: { label: "粒子密度", min: 0.3, max: 2, step: 0.1 }, partner: { label: "显示搭档", type: "integer", min: 0, max: 1, step: 1 } },
  options: { palette: ["#260f24", "#912147", "#f43861", "#ff8a5c", "#ffa630", "#ffe389", "#fff9de"], seed: 27, density: 1, partner: 1 },
};

const high={...READY,fx:8,fy:-40,bx:13,by:-20};
const low={...READY,fx:11,fy:-19,bx:8,by:-37,crouch:6};
const tug={...READY,lean:-6,ffx:11,fbx:-9,fx:3,fy:-27,bx:9,by:-30};
export const act={
  target:{x:132},
  poses:[[0,READY],[0.43,high],[0.71,low],[1.03,high],[1.36,low],[1.71,high],
    [2.03,{...low,x:16,lean:4}],[2.34,{...tug,x:-14},"out"],[2.72,tug],[3.65,READY]],
  hits:[{t:2.33,stop:0.13,shake:0.24,amp:3,push:2.4,straw:19}],
  dust:[{t:0.83,x:265,n:8},{t:2.32,x:0,n:12}],
};
const second=[[0,{...READY,x:42}],[0.4,{...high,x:137,y:-90,ffy:-12,fby:-8},"out"],
  [0.83,{...low,x:264,face:-1},"in"],...act.poses.slice(3).map(([t,q])=>[t,{...q,fx:q.bx,fy:q.by,bx:q.fx,by:q.fy,x:264-(q.x??0),face:-1}])];
export function draw(p,t,o) {
  const c=fit(o.palette,7), {sin,cos,PI}=Math;
  ally(p,poseAt(second,t),c,smooth(0,0.31,t)*(1-smooth(2.91,3.54,t)),o);
  const leap=v=>[42+222*v,-24-90*Math.sin(v*PI)];
  stream(p,c,o,t,0.02,0.84,leap,2,760,0.55,19,17);
  const close=smooth(1.92,2.33,t);
  for(let i=0;i<2350*o.density;i++){
    const side=i%2?1:-1, band=i%4<2?2:4;
    const start=0.46+rand(i,o.seed)*1.23+(side===1?0.22:0);
    const u=seg(t,start,start+0.91);
    if(u===0 || t>2.4)continue;
    const v=u+(1-u)*close;
    const speed=rand(o.seed,i);
    const phase=6.4*v+start*4.2+(band===2?0:PI);
    const radius=(23+speed*41)*sin(v*PI)*(1-close);
    const dx=radius*cos(phase)*0.39;
    const x=132+side*((1-v)*115+dx)+sin(i*2.4)*speed*10;
    const y=-29-(1-v)*5-radius*(0.28+0.91*sin(phase))+speed*9*cos(i*3.1);
    const k=sin(u*PI*0.89)*(1-smooth(2.28,2.4,t));
    grain(p,c,band,x,y,-side*(2+speed*3),-4*cos(phase)*speed,k,i);
  }
  burst(p,c,o,132,-30,(t-2.33)/0.73,94,0.23);
  for(let i=0;i<470*o.density;i++){
    const u=(t-2.33-0.16*rand(i,o.seed))/(0.6+0.52*rand(o.seed,i));
    if(u<=0||u>=1)continue;
    const dx=184*(rand(i,o.seed,8)-0.5),h=28+76*rand(i,o.seed,4);
    const x=132+dx*(1-(1-u)**3)+49*u*u,y=-32-4*h*u*(1-u)+64*u*u;
    grain(p,c,i%2?2:4,x,y,dx*0.04*(1-u)+2*u,(2*u-1)*h*0.086,1-u*u,i);
  }
}

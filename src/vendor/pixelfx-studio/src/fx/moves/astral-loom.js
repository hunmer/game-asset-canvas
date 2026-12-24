import { READY, fit, smooth, seg, TAU, rand, sparkle, poseAt } from "../../core/index.js";

export const meta = {
  name: "星轨织网", desc: "双手交错牵引星丝，织出旋转星座牢笼，合掌收网绞碎星辰。",
  tags: ["move", "one-shot", "astral-loom", "星轨织网"],
  size: [330, 228], origin: [78, 156], duration: 3.1, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#15103a", "#313697", "#6256ff", "#b274ff", "#ff96ce", "#64e4ff", "#fff1ae", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.36, { ...READY, fx: 5, fy: -29, bx: 4, by: -30, armsFront: true }],
    [0.72, { ...READY, fx: -11, fy: -39, bx: 11, by: -17, armsFront: true }],
    [1.07, { ...READY, fx: 13, fy: -18, bx: 10, by: -38, lean: 3, armsFront: true }],
    [1.44, { ...READY, fx: -10, fy: -38, bx: 12, by: -20, armsFront: true }],
    [1.8, { ...READY, fx: -13, fy: -32, bx: 14, by: -34, lean: -2 }],
    [2.04, { ...READY, fx: 13, fy: -27, bx: 12, by: -27, lean: 4, armsFront: true, crouch: 5 }],
    [2.36, { ...READY, fx: 12, fy: -27, bx: 11, by: -27, lean: 3, crouch: 5 }],
    [2.72, { ...READY, fx: 5, fy: -22, bx: 7, by: -23 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 2.04, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

export function draw(p,t,o) {
  const c=fit(o.palette,8);
  const pose=poseAt(act.poses,t);
  const k=smooth(0.1,0.43,t)*(1-smooth(2.04,2.32,t));
  const close=smooth(1.76,2.05,t);
  const x=156,y=-27;
  if (k) {
    const stars=[];
    for (let i=0;i<12;i++) {
      const u=smooth(0.31+i*0.063,0.76+i*0.063,t);
      const a=i*TAU/12+t*1.35+close*2.4;
      const r=(i%2?48:71)*(1-close);
      const X=10+u*(x+r*cos(a)-10);
      const Y=-28+u*(y+r*sin(a)-3)+sin(PI*u)*(i%2?32:-55);
      stars.push([X,Y]);
    }
    for (let i=0;i<12;i++) {
      const [X,Y]=stars[i], f=smooth(0.34+i*0.063,0.82+i*0.063,t)*k;
      if(!f) continue;
      for (const n of [1,5]) {
        const [A,B]=stars[(i+n)%12];
        const u=smooth(0.67+i*0.068,1.16+i*0.068,t);
        if (!u) continue;
        p.line(X,Y,X+(A-X)*u,Y+(B-Y)*u,c[n===1?5:3],f);
        p.glowLine(X,Y,X+(A-X)*u,Y+(B-Y)*u,5,c[2],0.59*f);
      }
      sparkle(p,X,Y,(i%2?5:9)*f,c[7],c[i%2?5:4]);
      p.glow(X,Y,17,c[3],f);
    }
    for (const s of [-1,1]) {
      const [hx,hy]=s<0?[pose.fx,pose.fy]:[pose.bx,pose.by];
      const [X,Y]=stars[s<0?2:8];
      p.glow(hx,hy,15,c[5],k);
      for(let j=0;j<150;j++) {
        const u=j/150, h=sin(PI*u)*sin(8*u-12*t)*11*s;
        const A=hx+(X-hx)*u,B=hy+(Y-hy)*u+h;
        p.dot(A,B,c[s<0?4:5],k);
        if(j%6===0) p.glow(A,B,7,c[2],k*0.5);
      }
    }
  }
  const u=seg(t,2.04,3.03);
  if (!u || u>=1) return;
  const f=(1-u)**4;
  p.glow(x,y,68,c[3],2*f);
  sparkle(p,x,y,49*f,c[7],c[5]);
  for(let i=0;i<68;i++) {
    const a=i*2.4+u, r=(1-(1-u)**4)*(24+57*rand(o.seed,i));
    const X=x+r*cos(a),Y=y+r*sin(a);
    p.line(X,Y,X-13*f*cos(a),Y-13*f*sin(a),c[3+i%5],1-u);
    if(i%4===0) sparkle(p,X,Y,5*(1-u),c[7],c[4]);
  }
}

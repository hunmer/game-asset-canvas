import { READY, fit, smooth, seg, TAU, rand, sparkle, poseAt } from "../../core/index.js";

export const meta = {
  name: "天鸢引火", desc: "牵线迎风起凤鸢，彩翎拖曳焰尾，俯冲点燃火羽风暴。",
  tags: ["move", "one-shot", "phoenix-kite", "天鸢引火"],
  size: [342, 222], origin: [78, 156], duration: 3.2, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#480c25", "#952030", "#cf2630", "#f6531d", "#ff9736", "#ffdf58", "#fff5ab", "#ffffff"], seed: 18 },
};

const { cos, sin, PI } = Math;
export const act = {
  target: { x: 156 },
  poses: [
    [0, READY],
    [0.31, { ...READY, x: -6, y: 0, fx: -8, fy: -22, bx: 10, by: -29, lean: -2 }],
    [0.62, { ...READY, x: 4, y: 0, fx: 13, fy: -36, bx: 7, by: -31, lean: 3 }],
    [0.92, { ...READY, x: -4, y: 0, fx: 4, fy: -28, bx: 8, by: -29, lean: -4 }],
    [1.26, { ...READY, x: -11, y: 0, fx: -6, fy: -29, bx: 7, by: -35, lean: -4 }],
    [1.54, { ...READY, x: -5, y: 0, fx: 10, fy: -38, bx: 6, by: -31 }],
    [1.82, { ...READY, x: -14, y: 0, fx: -9, fy: -18, bx: 5, by: -24, lean: -5, crouch: 6 }],
    [2.09, { ...READY, x: -7, y: 0, fx: 6, fy: -29, bx: 8, by: -24 }],
    [2.48, { ...READY, x: 2, y: 0, fx: 12, fy: -28, bx: -8, by: -24 }],
    [2.91, { ...READY, x: 0, y: 0, fx: 9, fy: -22, bx: 7, by: -20 }],
    [meta.duration, READY],
  ],
  hits: [{ t: 2.08, stop: 0.055, shake: 0.14, amp: 2, push: 1.5, straw: 12 }],
};

function kite(t){
  const u=smooth(.15,1.21,t),v=seg(t,1.55,2.08);
  return [14+94*u+48*v+14*sin(PI*v),-34-70*u+81*v*v-6*sin(8*t)];
}

export function draw(p,t,o){
  const c=fit(o.palette,8),q=poseAt(act.poses,t),k=smooth(.02,.54,t)*(1-smooth(2.07,2.21,t));
  if(k){
    const [x,y]=kite(t),a=-1.01+2.33*smooth(.88,1.9,t);
    const pt=(u,v)=>[x+k*(u*cos(a)-v*sin(a)),y+k*(u*sin(a)+v*cos(a))];
    p.line(q.x+q.fx,q.fy,x,y,c[6],k);
    p.glow(x,y,32,c[3],.92*k);
    for(let j=-1;j<=1;j++){
      for(let i=0;i<85;i++){
        const u=i/85,[X,Y]=kite(t-u*.48);
        const X1=X-40*u,Y1=Y+23*u+10*u*sin(u*8-12*t)+j*13*u;
        p.circle(X1,Y1,2*(1-u),c[j+4],(1-u)*k);
        if(i%8===0)p.glow(X1,Y1,10,c[3],.36*k*(1-u));
      }
    }
    for(const s of [-1,1]){
      for(let j=0;j<10;j++){
        const r=j/9,d=(14+24*r)*s,flap=sin(9*t)*r*7;
        const tip=pt(-27+34*r+flap,d);
        p.tri(...pt(7,0),...pt(-10,d*.54),...tip,c[j%2?3:4],k);
        p.line(...pt(3,0),...tip,c[5],k);
      }
      p.line(...pt(13,0),...pt(5,8*s),c[6],k);
    }
    p.tri(...pt(20,0),...pt(-13,-5),...pt(-13,5),c[5],k);
    p.line(...pt(-14,0),...pt(20,0),c[7],k);
    p.circle(...pt(13,0),4*k,c[6],k);
  }
  const v=seg(t,2.06,3.16);
  if(!v||v===1)return;
  sparkle(p,156,-23,48*(1-v)**4,c[7],c[5]);
  p.glow(156,-23,68,c[3],2*(1-v)**2);
  for(let i=0;i<78;i++){
    const a=TAU*i/78+v*1.4,r=(20+61*rand(o.seed,i))*(1-(1-v)**4);
    const x=156+r*cos(a),y=-23+.6*r*sin(a)-23*sin(v*PI);
    const w=1-v;
    p.tri(x,y,x-5*w,y+5*w,x-17*w*cos(a+1),y-17*w*sin(a+1),c[i%4+2],w);
    p.glow(x,y,10,c[3],w*.78);
  }
}

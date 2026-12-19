import { fit, rand, smooth, READY } from "../../core/index.js";

export const meta = {
  name: "流砂封棺", desc: "卷起两道金砂，在敌人身侧合成金字塔，封印之眼亮起，塔身碎裂。",
  tags: ["move","sand","pyramid","封印","one-shot"],
  size: [344, 202], origin: [46, 166], duration: 3.5, fps: 30, actor: 2, bg: "ground", loop: false,
  options: { seed: 17, palette: ["#281832","#69393a","#b35d30","#e79e46","#ffcf60","#fff2a7","#42efec"] },
};

const summon = { ...READY, crouch: 1, lean: -2, fx: 4, fy: -43, bx: -6, by: -40 };
export const act = {
  target: { x: 160 },
  poses: [[0,READY], [0.38,{ ...READY,crouch:8,lean:5,fx:14,fy:-9,bx:4,by:-11 }],
    [1.08,summon], [1.54,{...summon,fx:9,bx:5}], [1.76,{ ...READY,lean:4,fx:17,fy:-29,bx:12,by:-30 }],
    [2.1,{ ...READY,lean:4,fx:16,fy:-29,bx:11,by:-30 }], [2.2,{ ...READY,crouch:6,lean:6,fx:17,fy:-15,bx:-7 },"out"],
    [2.96,READY],[3.5,READY]],
  hits: [{t:1.52,stop:0.05,shake:0.2,amp:2,push:0},{t:2.2,stop:0.1,shake:0.31,amp:4,push:3,straw:28}],
};

const { sin, cos, PI } = Math;
export function draw(p,t,o) {
  if (t <= 0 || t >= meta.duration) return;
  const c = fit(o.palette,7), build = smooth(0.5,1.57,t), burst = t-2.2;
  for (let i = 0; i < 410; i++) {
    const u = (t - 0.25 - rand(i,o.seed)*0.9)/0.62;
    if (u <= 0 || u >= 1) continue;
    const a = i*2.4 + 8*u, r = (1-u)*(55+rand(i,2)*36);
    const x = 160+r*cos(a), y = -100*u + r*0.25*sin(a)+rand(i,3)*10;
    p.line(x,y,x+4*sin(a),y+3,c[2+i%4],sin(PI*u));
    if (i%6 === 0) p.glow(x,y,10,c[3],sin(PI*u)*0.6);
  }
  for (let j = 0; j < 13*build; j++) {
    const w = 65 - j*5, n = 13-j;
    for (let i = 0; i < n; i++) {
      const id = i+17*j;
      const u = Math.max(0,burst)/(0.56+rand(id,o.seed)*0.66);
      if (u >= 1) continue;
      const x = 160 - w + i*10 + (rand(id,5)-0.5)*u*100;
      const y = 4 - j*8 - 44*sin(PI*u) + u*u*(12+j*8);
      const k = 1-smooth(0.5,1,u);
      p.rect(x,y,10,8,c[1],k);
      p.rect(x,y,9,7,c[j===12 ? 5 : i<n*0.58 ? 3 : 2],k);
      p.line(x,y,x+8,y,c[i<n*0.58 ? 4 : 3],k);
      p.dot(x+2,y+4,c[2],k);
    }
  }
  const eye = smooth(1.25,1.67,t)*(1-smooth(2.2,2.43,t));
  if (eye > 0) {
    p.poly([[130,-29],[160,-77],[190,-29]],c[0],eye);
    p.polyline([[130,-29],[160,-77],[190,-29],[130,-29]],c[5],eye);
    p.ellipse(160,-44,15,7*eye,c[6],eye);
    p.ellipse(160,-44,3,7*eye,c[0],eye);
    p.glow(160,-44,39,c[6],eye*0.66);
  }
  if (burst >= 0) {
    const f = 1-smooth(0,0.38,burst);
    p.glowLine(79,-44,241,-44,24,c[5],f*1.6);
    p.glow(160,-44,91,c[4],f*1.8);
    for (let i = 0; i < 172; i++) {
      const u = burst/(0.54+rand(o.seed,i)*0.7);
      if (u >= 1) continue;
      const x = 160 + 118*cos(i*2.4)*u, y = -38 + 52*u*u - rand(i,3)*94*sin(PI*u);
      p.circle(x,y,1.6*(1-u),c[i%4+2],1-u);
    }
  }
}

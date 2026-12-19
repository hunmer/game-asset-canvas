import { READY, fit, rand, seg, smooth, TAU } from "../../core/index.js";

export const meta = {
  name: "极光全垒打", desc: "抛起霓虹球，拧身蓄力，用光棒将球击穿三扇加速门，炸开彩色音障。",
  tags: ["move", "bat", "baseball", "棒球", "加速门", "one-shot"],
  size: [368, 184], origin: [78, 141], duration: 2.4, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#25163c","#8143fd","#ff3999","#28e4ff","#b2ff43","#fffbe1"], seed: 34 },
};

const wind = { ...READY, crouch: 6, lean: -4, fx: -12, fy: -29, bx: 9, by: -31, fbx: -10 };
const strike = { ...READY, x: 10, lean: 6, fx: 17, fy: -28, bx: 11, by: -27, toeB: true };
export const act = {
  target: { x: 201 },
  poses: [[0, READY], [0.22, { ...READY, bx: 14, by: -37 }], [0.65, wind],
    [0.76, { ...wind, fx: -5, fy: -37 }], [0.86, strike, "in"],
    [1.06, { ...strike, fx: 3, fy: -37, twist: 1.25 }], [1.55, { ...strike, fx: 11, fy: -31 }], [2.4, READY]],
  hits: [{ t: 0.86, stop: 0.06, target: false }, { t: 1.22, stop: 0.1, shake: 0.17, amp: 3, push: 4, straw: 20 }],
  dust: [{ t: 0.83, x: 1, n: 9, dir: -1 }],
};

export function draw(p, t, o) {
  if (t <= 0 || t >= 2.3) return;
  const c = fit(o.palette, 6), { sin, cos, PI } = Math;
  const k = smooth(0, 0.16, t) * (1 - smooth(1.08, 1.39, t));
  const swing = smooth(0.7, 0.94, t);
  for (let j = 32; j >= 0 && k > 0; j--) {
    const s = Math.max(0, swing - j * 0.021);
    const a = -2.78 + 3.26 * s, x = -10 + 37 * s, y = -29 - 6 * sin(s * PI);
    const X = x + 33 * cos(a), Y = y + 33 * sin(a);
    if (j === 0) {
      p.beam(x,y,X,Y,5,c[1],k);
      p.glowLine(x,y,X,Y,10,c[3],k);
      p.line(x,y,X,Y,c[5],k);
    } else if (s > 0 && t < 1.05) {
      p.line(X,Y,X - 12*cos(a),Y - 12*sin(a),c[1 + j % 3],k * (1-j/33));
      p.glow(X,Y,9,c[2],0.4 * k);
    }
  }
  for (let i = 0; i < 3; i++) {
    const x = 86 + 38*i, h = t - 0.93 - i * 0.085;
    const f = smooth(-0.44,-0.09,h) * (1 - smooth(0,0.35,h));
    if (!f) continue;
    const r = 18 + 17 * smooth(0,0.3,h);
    for (let j = 0; j < 105; j++) {
      const a = j * TAU / 105 + t * 4;
      const X = x + 0.32 * r * cos(a), Y = -28 + r * sin(a);
      p.dot(X,Y,c[2+i],f);
      if (j % 5 === 0) p.glow(X,Y,7,c[2+i],f*0.52);
    }
  }
  if (t <= 1.22) {
    const u = seg(t,0.16,0.86), v = seg(t,0.86,1.22);
    const x = 11 + 40*u + 150*v, y = -28 - 58 * 4*u*(1-u);
    for (let j = 0; j < 4; j++) {
      const y0 = y + 4*(j-1.5);
      p.glowLine(x - 87*v,y0,x,y,6,c[j+1],v > 0 ? 1 : 0);
      p.line(x - 87*v,y0,x,y,c[j+1],smooth(0,0.06,v));
    }
    p.circle(x,y,6,c[5],k);
    p.glow(x,y,21,c[4],k);
  }
  const h = t - 1.22;
  if (h < 0) return;
  p.glow(201,-28,59,c[5],2*(1-seg(h,0.03,0.21)));
  for (let i = 0; i < 90; i++) {
    const u = seg(h,0,0.38 + 0.65*rand(i,o.seed)), a = i*2.4;
    const r = (19+60*rand(o.seed,i)) * (1-(1-u)**3);
    const x = 201+r*cos(a), y = -28 + 0.64*r*sin(a) + 27*u*u;
    p.line(x,y,x+7*cos(a)*(1-u),y+7*sin(a)*(1-u),c[1+i%5],1-u);
    p.glow(x,y,9,c[1+i%4],1-u);
  }
}

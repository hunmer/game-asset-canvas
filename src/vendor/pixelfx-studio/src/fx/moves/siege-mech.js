import { READY, fit, smooth, TAU, rand, seg } from "../../core/index.js";

export const meta = {
  name: "钢翼合体",
  desc: "背甲从空中落锁，肩炮与推进翼分段展开，双管轮流开火，后坐力将机身推向后方。",
  tags: ["move", "one-shot", "siege-mech", "钢翼合体"],
  size: [384, 224], origin: [84, 166], duration: 3.75, fps: 30, loop: false, bg: "ground", actor: 2,
  options: { palette: ["#080e26", "#273956", "#55759b", "#a4d8e9", "#ff5425", "#ffd74c", "#fffcec"], seed: 27 },
};

const brace={...READY,crouch:6,ffx:11,fbx:-12,fx:11,fy:-25,bx:13,by:-27};
const shots=[1.27,1.52,1.77,2.02,2.27,2.52];
export const act={
  target:{x:208},
  poses:[[0,READY],[0.29,{...READY,fx:-9,fy:-38,bx:9,by:-38}],[0.61,brace],
    ...shots.flatMap(t=>[[t,{...brace,lean:4}],[t+0.07,{...brace,lean:-4}]]),
    [3.01,brace],[3.75,READY]],
  hits:shots.map(t=>({t:t+0.18,stop:0.032,shake:0.12,amp:2,push:1.6,straw:7})),
  dust:[{t:0.61,x:0,n:13}],
};
export function drawBack(p,t,o){
  const c=fit(o.palette,7);
  const k=smooth(0.04,0.59,t)*(1-smooth(3.19,3.7,t));
  if(!k)return;
  const y=-31-91*(1-k), wing=smooth(0.6,1.09,t)*(1-smooth(2.91,3.23,t));
  p.rect(-16,y-15,29,34,c[0],k);
  p.rect(-15,y-13,24,29,c[2],k);
  p.rect(-10,y-17,17,6,c[3],k);
  for(let i=0;i<3;i++){
    const x=-12-(47-i*8)*wing,Y=y-4+(i*24-41)*wing;
    p.poly([[-11,y-6+i*4],[x,Y],[x+6,Y+14],[-10,y+12+i*4]],c[1],k);
    p.line(-10,y-5+i*4,x,Y,c[3],k);
    p.line(x+4,Y+5,-14,y+7+i*4,c[4],k);
    p.glowLine(x+3,Y+7,x-13,Y+9,10,c[4],wing*(0.65+0.3*Math.sin(t*36+i)));
  }
}
export function draw(p,t,o){
  const c=fit(o.palette,7),{sin,cos}=Math;
  const k=smooth(0.58,1.15,t)*(1-smooth(2.82,3.24,t));
  if(k>0)for(let j=0;j<2;j++){
    const y=-45+23*j;
    const kick=shots.reduce((v,time,i)=>i%2===j?Math.max(v,1-Math.abs(t-time-0.04)/0.12):v,0);
    const x=10+41*k-11*kick;
    p.rect(5,y-6,x-5,12,c[0],k);
    p.rect(7,y-5,x-9,7,c[2],k);
    p.rect(8,y-5,x-9,2,c[3],k);
    p.rect(x-9,y-8,12,16,c[1],k);
    p.rect(x,y-6,3,12,c[5],k);
    for(let z=0;z<4;z++)p.rect(9+z*5,y,3,2,c[4],k);
    p.glow(x+4,y,27,c[5],kick*2);
  }
  shots.forEach((at,i)=>{
    const u=(t-at)/0.18;
    if(u<0 || u>4.3)return;
    const y=-45+23*(i%2);
    if(u<1){
      const X=51+157*u,Y=y+(-25-y)*u-23*sin(Math.PI*u);
      p.glowLine(X-19,Y,X,Y,10,c[4],1.2);
      p.beam(X-11,Y,X,Y,5,c[6]);
    }else{
      const h=(u-1)/3.3;
      p.glow(208,-25,37,c[4],2*(1-h)**4);
      for(let j=0;j<23;j++){
        const a=j*TAU/23+i,r=(15+46*rand(o.seed,j))*Math.sqrt(h);
        const X=208+r*cos(a),Y=-25+r*sin(a);
        p.line(X,Y,X-8*cos(a),Y-8*sin(a),c[4+j%3],1-h);
        p.glow(X,Y,7,c[4],1-h);
      }
    }
  });
}

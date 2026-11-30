import { fit, clamp, TAU, WHITE, Rng } from "pixelfx";

export const meta = {
  name: "星辰漩涡",
  desc: "商店示例特效：螺旋旋转的像素星云漩涡，伴随闪烁星尘与能量旋臂，可调旋臂数量、半径、粒子密度与扭曲度。",
  tags: ["store", "cosmic", "galaxy", "vortex", "stars", "loop"],
  size: [120, 120],
  origin: [60, 60],
  duration: 2.4,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#0c061d", "#281258", "#5b24b8", "#a855f7", "#f472b6", "#fde047", "#ffffff"],
    arms: 3,
    radius: 44,
    twist: 3.2,
    density: 1,
    seed: 77,
  },
  schema: {
    arms: { label: "旋臂数量", group: "形态", type: "integer", min: 2, max: 6, step: 1 },
    radius: { label: "漩涡半径", group: "形态", min: 18, max: 54, step: 1, unit: "px" },
    twist: { label: "螺旋扭曲度", group: "形态", min: 0.8, max: 7, step: 0.2 },
    density: { label: "星尘粒子密度", group: "粒子", min: 0.2, max: 2.5, step: 0.1, unit: "×" },
  },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 7);
  const ph = (t % meta.duration) / meta.duration;
  const arms = Math.max(2, Math.round(o.arms ?? 3));
  const R = o.radius ?? 44;
  const twist = o.twist ?? 3.2;
  const den = o.density ?? 1;
  const rot = ph * TAU;

  const rng = new Rng(o.seed ?? 77);
  const count = Math.round(140 * den);

  for (let i = 0; i < count; i++) {
    const arm = i % arms;
    const baseU = rng.next();
    const u = (baseU - ph + 1) % 1;
    const r = 3 + Math.pow(u, 0.85) * R;
    const jitter = rng.range(-0.35, 0.35) * (0.4 + u);
    const a = (arm / arms) * TAU + u * twist - rot + jitter;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    const edgeFade = Math.min(1, u * 5) * clamp(1.15 - u);
    const idx = clamp(Math.floor((1 - u) * 5.8), 1, 6);
    const col = C[idx];
    p.dot(x, y, col, edgeFade);
    if (i % 7 === 0 && edgeFade > 0.3) {
      const tw = 0.5 + 0.5 * Math.sin(ph * TAU * 4 + i);
      if (tw > 0.6) {
        p.px(x, y, WHITE);
        p.glow(x, y, 4, col, 0.35 * tw * edgeFade);
      }
    }
  }

  // Bright star core
  const pulse = 0.85 + 0.15 * Math.sin(ph * TAU * 2);
  p.glow(0, 0, R * 0.85, C[3], 0.32 * pulse);
  p.glow(0, 0, 14, C[4], 0.55 * pulse);
  p.circle(0, 0, 4 * pulse, C[5]);
  p.circle(0, 0, 2, WHITE);
}

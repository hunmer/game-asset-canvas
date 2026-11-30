import { fit, mix, clamp, TAU, WHITE, Rng } from "pixelfx";

export const meta = {
  name: "霓虹脉冲波",
  desc: "商店示例特效：由核心向外扩散的赛博像素脉冲环与四散扫描火花，支持环数、半径、火花密度与扩散速度参数化。",
  tags: ["store", "cyber", "neon", "pulse", "ring", "loop"],
  size: [112, 112],
  origin: [56, 56],
  duration: 1.5,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#1a0516", "#4b0d42", "#9e1c80", "#f53cd1", "#ff8ae8", "#ffffff"],
    accent: ["#041418", "#0c5260", "#18b4b0", "#4ce8d8", "#b4fff0"],
    rings: 3,
    radius: 42,
    density: 1,
    thickness: 2,
    seed: 11,
  },
  schema: {
    palette: { label: "主霓虹色板", group: "颜色" },
    accent: { label: "青色扫描色板", group: "颜色" },
    rings: { label: "脉冲环数", group: "形态", type: "integer", min: 1, max: 6, step: 1 },
    radius: { label: "最大半径", group: "形态", min: 16, max: 52, step: 1, unit: "px" },
    thickness: { label: "环带粗细", group: "形态", min: 1, max: 5, step: 0.5, unit: "px" },
    density: { label: "像素火花密度", group: "粒子", min: 0, max: 2.5, step: 0.1, unit: "×" },
  },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 6);
  const A = fit(o.accent, 5);
  const ph = (t % meta.duration) / meta.duration;
  const rings = Math.max(1, Math.round(o.rings ?? 3));
  const maxR = o.radius ?? 42;
  const thick = o.thickness ?? 2;
  const den = o.density ?? 1;

  // Expanding concentric neon rings
  for (let i = 0; i < rings; i++) {
    const u = (ph + i / rings) % 1;
    const r = 4 + u * maxR;
    const fade = 1 - u;
    const steps = Math.max(24, Math.round(r * 5));
    const col = fade > 0.7 ? C[5] : fade > 0.45 ? C[3] : fade > 0.2 ? C[2] : C[1];
    for (let s = 0; s < steps; s++) {
      const a = (s / steps) * TAU + u * 0.6;
      const jitter = ((s + i * 3) % 5 === 0) ? 1 : 0;
      const x = Math.cos(a) * (r + jitter);
      const y = Math.sin(a) * (r + jitter);
      p.dot(x, y, col, fade);
      if (thick > 1.5 && s % 2 === 0) {
        p.dot(Math.cos(a) * (r - thick * 0.6), Math.sin(a) * (r - thick * 0.6), C[2], fade * 0.65);
      }
    }
    p.glowRing(0, 0, r, thick + 3, i % 2 === 0 ? C[3] : A[3], 0.35 * fade);
  }

  // Rotating cyan cross-hair scan ticks
  for (let k = 0; k < 4; k++) {
    const a = ph * TAU + (k * TAU) / 4;
    const r0 = 8 + Math.sin(ph * TAU * 2) * 2;
    const r1 = maxR * 0.72;
    p.line(Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * r1, Math.sin(a) * r1, A[2], 0.45);
    p.dot(Math.cos(a) * r1, Math.sin(a) * r1, A[4], 0.9);
  }

  // Orbiting & flying digital sparks
  const rng = new Rng(o.seed ?? 11);
  const count = Math.round(28 * den);
  for (let i = 0; i < count; i++) {
    const baseA = rng.range(0, TAU);
    const off = rng.next();
    const u = (ph + off) % 1;
    const dist = 6 + u * (maxR + 4);
    const a = baseA + u * rng.range(-0.6, 0.6);
    const x = Math.cos(a) * dist;
    const y = Math.sin(a) * dist;
    const k = clamp(1 - u);
    const c = i % 3 === 0 ? A[3] : k > 0.5 ? C[4] : C[3];
    p.dot(x, y, c, k);
    if (k > 0.4) p.glow(x, y, 4, c, 0.3 * k);
  }

  // Pulsing core
  const pulse = 0.75 + 0.25 * Math.sin(ph * TAU * 2);
  p.circle(0, 0, 4.5 * pulse, C[3]);
  p.circle(0, 0, 2.5 * pulse, WHITE);
  p.glow(0, 0, 22 * pulse, mix(C[3], A[3], 0.3), 0.55);
}

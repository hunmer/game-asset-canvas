import { fit, clamp, TAU, WHITE, Rng } from "pixelfx";

export const meta = {
  name: "等离子双螺旋",
  desc: "商店示例特效：水平射出的双螺旋等离子能量束，伴随交织波峰与溢出电弧，支持射程、振幅、波数与火花密度调节。",
  tags: ["store", "energy", "beam", "helix", "plasma", "loop"],
  size: [152, 64],
  origin: [16, 32],
  duration: 1.2,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#051024", "#123478", "#2670e8", "#48b8ff", "#a8ecff", "#ffffff"],
    length: 120,
    amplitude: 11,
    waves: 2.5,
    density: 1,
    seed: 31,
  },
  schema: {
    length: { label: "光束长度", group: "形态", min: 48, max: 132, step: 4, unit: "px" },
    amplitude: { label: "螺旋振幅", group: "形态", min: 3, max: 22, step: 1, unit: "px" },
    waves: { label: "螺旋波数", group: "形态", min: 1, max: 5, step: 0.5 },
    density: { label: "电火花密度", group: "粒子", min: 0, max: 2.5, step: 0.1, unit: "×" },
  },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 6);
  const ph = (t % meta.duration) / meta.duration;
  const L = o.length ?? 120;
  const amp = o.amplitude ?? 11;
  const waves = o.waves ?? 2.5;
  const den = o.density ?? 1;

  // Core straight beam
  p.glowLine(0, 0, L, 0, 12, C[3], 0.35);
  for (let x = 0; x <= L; x++) {
    const u = x / L;
    const taper = Math.min(1, u * 8) * Math.min(1, (1 - u) * 5);
    p.dot(x, 0, C[4], 0.75 * taper);
    if (taper > 0.6) p.dot(x, -1, C[2], 0.4), p.dot(x, 1, C[2], 0.4);
  }

  // Twin counter-phase helices
  for (let strand = 0; strand < 2; strand++) {
    const offset = strand * Math.PI;
    for (let x = 0; x <= L; x++) {
      const u = x / L;
      const env = Math.sin(u * Math.PI);
      const a = u * waves * TAU - ph * TAU * 2 + offset;
      const y = Math.sin(a) * amp * env;
      const z = Math.cos(a);
      const col = z > 0.35 ? C[5] : z > -0.2 ? C[3] : C[1];
      p.dot(x, y, col, 0.95);
      if (z > 0.2) p.dot(x, y + 1, C[3], 0.65);
      if (x % 8 === 0 && z > 0) p.glow(x, y, 6, C[3], 0.32);
    }
  }

  // Sparks shedding along the beam
  const rng = new Rng(o.seed ?? 31);
  const n = Math.round(24 * den);
  for (let i = 0; i < n; i++) {
    const off = rng.next();
    const u = (ph + off) % 1;
    const x = rng.range(6, L - 6) + u * 18;
    const y = rng.range(-amp, amp) * (0.4 + u * 0.9);
    const k = clamp(1 - u);
    if (x <= L + 6) {
      p.dot(x, y, k > 0.5 ? WHITE : C[4], k);
      p.glow(x, y, 3, C[3], 0.3 * k);
    }
  }

  // Emitter muzzle flash
  const fl = 0.8 + 0.2 * Math.sin(ph * TAU * 4);
  p.circle(0, 0, 4 * fl, C[4]);
  p.circle(0, 0, 2, WHITE);
  p.glow(0, 0, 18 * fl, C[3], 0.6);
}

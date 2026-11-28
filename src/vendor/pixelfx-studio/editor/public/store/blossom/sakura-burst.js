import { fit, clamp, ease, TAU, WHITE, Rng } from "pixelfx";

export const meta = {
  name: "樱花爆发",
  desc: "商店示例特效：一次柔光绽放后向四周飘散旋转的像素樱花花瓣，可调花瓣数量、爆发半径、下落重力与飘动幅度。",
  tags: ["store", "blossom", "sakura", "petals", "burst", "one-shot"],
  size: [128, 128],
  origin: [64, 68],
  duration: 1.8,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#4a1228", "#8f244d", "#d94c7a", "#ff8ab3", "#ffc7dc", "#ffffff"],
    count: 36,
    radius: 46,
    gravity: 28,
    sway: 6,
    seed: 19,
  },
  schema: {
    count: { label: "花瓣数量", group: "粒子", type: "integer", min: 8, max: 80, step: 2 },
    radius: { label: "爆发半径", group: "形态", min: 18, max: 60, step: 2, unit: "px" },
    gravity: { label: "飘落重力", group: "运动", min: 0, max: 70, step: 2 },
    sway: { label: "微风摆幅", group: "运动", min: 0, max: 16, step: 1, unit: "px" },
  },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 6);
  const D = meta.duration;
  const u = clamp(t / D);
  if (u >= 1) return;

  const count = Math.max(1, Math.round(o.count ?? 36));
  const R = o.radius ?? 46;
  const grav = o.gravity ?? 28;
  const sway = o.sway ?? 6;

  // Initial soft bloom ring & flash
  if (u < 0.25) {
    const fu = u / 0.25;
    const fk = 1 - fu;
    p.glowRing(0, 0, 6 + ease.outCubic(fu) * R * 0.75, 4, C[3], 0.55 * fk);
    if (fu < 0.45) {
      const ck = 1 - fu / 0.45;
      p.circle(0, 0, 7 * ck, C[4]);
      p.circle(0, 0, 4 * ck, WHITE);
      p.glow(0, 0, 26 * ck, C[3], 0.65 * ck);
    }
  }

  // Petals fluttering outward and drifting down
  const rng = new Rng(o.seed ?? 19);
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, TAU);
    const dist = R * rng.range(0.35, 1.05);
    const life = rng.range(0.55, 0.98);
    const phase = rng.range(0, TAU);
    const freq = rng.range(5, 10);
    const shade = rng.int(2, 4);
    const pu = u / life;
    if (pu >= 1) continue;

    const k = 1 - pu;
    const burst = ease.outCubic(clamp(pu * 2.2));
    const x = Math.cos(a) * dist * burst + Math.sin(t * freq + phase) * sway * pu;
    const y = Math.sin(a) * dist * burst + grav * pu * pu;
    const flip = Math.cos(t * freq + phase);
    const col = pu < 0.15 ? C[5] : C[shade];

    p.dot(x, y, col, k);
    if (Math.abs(flip) > 0.35) {
      p.dot(x + (flip > 0 ? 1 : -1), y, C[Math.min(5, shade + 1)], k * 0.85);
      p.dot(x, y + 1, C[Math.max(1, shade - 1)], k * 0.7);
    }
    if (i % 5 === 0 && k > 0.3) {
      p.glow(x, y, 4, C[3], 0.22 * k);
    }
  }
}

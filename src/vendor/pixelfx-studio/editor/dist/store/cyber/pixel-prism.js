import { fit, clamp, TAU, WHITE, Rng } from "pixelfx";

export const meta = {
  name: "全息棱镜核心",
  desc: "商店示例特效：悬浮旋转的晶体棱镜与环绕能量碎片，支持尺寸、悬浮幅度、碎片数量与旋转速度调节。",
  tags: ["store", "cyber", "crystal", "prism", "sci-fi", "loop"],
  size: [96, 112],
  origin: [48, 58],
  duration: 2,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#08162a", "#144272", "#228be6", "#4ce8d8", "#b4fff0", "#ffffff"],
    size: 16,
    hover: 4,
    shards: 8,
    swirl: 1,
    seed: 23,
  },
  schema: {
    size: { label: "棱镜尺寸", group: "形态", min: 8, max: 28, step: 1, unit: "px" },
    hover: { label: "悬浮振幅", group: "运动", min: 0, max: 10, step: 0.5, unit: "px" },
    shards: { label: "环绕碎片数", group: "粒子", type: "integer", min: 0, max: 20, step: 1 },
    swirl: { label: "旋转圈数", group: "运动", type: "integer", min: 1, max: 4, step: 1 },
  },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 6);
  const ph = (t % meta.duration) / meta.duration;
  const S = o.size ?? 16;
  const bob = Math.sin(ph * TAU) * (o.hover ?? 4);
  const spin = ph * TAU * Math.max(1, Math.round(o.swirl ?? 1));
  const shards = Math.max(0, Math.round(o.shards ?? 8));

  const rng = new Rng(o.seed ?? 23);
  const orbiters = Array.from({ length: shards }, (_, i) => ({
    a0: (i / Math.max(1, shards)) * TAU + rng.range(-0.2, 0.2),
    r: S * rng.range(1.15, 1.7),
    yOff: rng.range(-S * 0.45, S * 0.45),
    sz: rng.chance(0.4) ? 2 : 1,
  }));

  // Back shards
  for (const q of orbiters) {
    const a = q.a0 + spin;
    if (Math.sin(a) >= 0) continue;
    const x = Math.cos(a) * q.r;
    const y = bob + q.yOff + Math.sin(a) * q.r * 0.28;
    p.rect(Math.round(x), Math.round(y), q.sz, q.sz, C[2]);
    p.glow(x, y, 4, C[2], 0.25);
  }

  // Main faceted diamond prism
  const w = S * 0.65;
  const h = S;
  const facet = Math.sin(spin) * w * 0.55;
  p.shade(-w - 2, bob - h - 2, w + 2, bob + h + 2, (x, y) => {
    const dy = (y - bob) / h;
    if (Math.abs(dy) > 1) return;
    const hw = w * (1 - Math.abs(dy));
    if (Math.abs(x) > hw) return;
    if (Math.abs(hw - Math.abs(x)) < 1.1) return C[5];
    const ridge = facet * (1 - Math.abs(dy));
    const lit = x < ridge ? (dy < 0 ? 4 : 3) : (dy < 0 ? 2 : 1);
    return C[lit];
  });

  // Inner bright highlight ridge
  p.line(0, bob - h + 1, facet, bob, WHITE, 0.85);
  p.line(facet, bob, 0, bob + h - 1, C[4], 0.65);

  // Front shards
  for (const q of orbiters) {
    const a = q.a0 + spin;
    if (Math.sin(a) < 0) continue;
    const x = Math.cos(a) * q.r;
    const y = bob + q.yOff + Math.sin(a) * q.r * 0.28;
    p.rect(Math.round(x), Math.round(y), q.sz + 1, q.sz, C[4]);
    p.glow(x, y, 6, C[3], 0.45);
  }

  // Holographic glow & floor reflection
  const br = 0.8 + 0.2 * Math.sin(ph * TAU * 2);
  p.glow(0, bob, S * 2.2, C[3], 0.42 * br);
  p.glow(0, bob, S * 0.8, WHITE, 0.22 * br);
  p.ellipse(0, h + 12, S * 0.75 * clamp(1 - bob / 20), 3, C[2], 0.35);
}

import { Rng, fit, clamp, lerp, seg, smooth, ease, noise, TAU, WHITE, hex, mix, scale } from "pixelfx";

export const meta = {
  name: "奥术风暴",
  desc: "俯视角终极法术：一道紫色奥术雷霆劈落施法者脚下，荡开层层椭圆涟漪，随后数十道粗壮锯齿雷柱接连轰击四周地面，每处炸开发光法阵圆盘、晶状碎芒与跳动电弧，最后只余焦黑雷痕上闪烁的残余电火，逐渐熄灭。",
  tags: ["store", "arcane", "lightning", "storm", "ultimate", "aoe", "top-down", "one-shot"],
  size: [320, 200],
  origin: [160, 112],
  duration: 3.2,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#140c2a", "#2a1a5c", "#4630a0", "#6a48e0", "#9a78ff", "#c4a8ff", "#e8dcff", "#ffffff"],
    scorch: "#0c0912",
    strikes: 16,
    spread: 1,
    ripples: 3,
    seed: 4,
  },
  schema: {
    scorch: { label: "焦痕颜色", group: "颜色" },
    strikes: { label: "落雷数量", group: "形态", min: 4, max: 24, step: 1 },
    spread: { label: "落雷范围", group: "形态", min: 0.5, max: 1, step: 0.05, unit: "×" },
    ripples: { label: "涟漪圈数", group: "形态", min: 0, max: 5, step: 1 },
  },
};

const CAST = 0.06; // first bolt on the caster
const STORM0 = 0.5, STORM1 = 2.25; // strikes window
const BOLT_LIFE = 0.34;
const DISC_LIFE = 0.85;
const END_FADE0 = 2.55, END_FADE1 = 3.1;
const PERSP = 0.42; // ground ellipse squash (top-down 3/4 view)

export function create(o) {
  const C = fit(o.palette, 8);
  const SCORCH = hex(o.scorch ?? "#0c0912");
  const NS = Math.max(1, Math.round(o.strikes ?? 16));
  const SPREAD = o.spread ?? 1;
  const NR = Math.max(0, Math.round(o.ripples ?? 3));
  const SEED = o.seed ?? 4;
  const S = SEED * 43;
  const rng = new Rng(SEED);
  const [W, H] = meta.size;
  const [OX, OY] = meta.origin;
  const XMIN = -OX + 1, XMAX = W - OX - 2, YMIN = -OY + 1, YMAX = H - OY - 2;
  const endFade = () => 1 - smooth(END_FADE0, END_FADE1, t);

  // ---- strikes: caster bolt first, then the storm
  const strikes = [{ x: 0, y: 0, t0: CAST, s: 1.25, caster: true }];
  for (let i = 0; i < NS; i++) {
    let x, y, tries = 0;
    do {
      const a = rng.range(0, TAU);
      const r = rng.range(0.28, 1);
      x = Math.cos(a) * r * 128 * SPREAD;
      y = Math.sin(a) * r * 64 * SPREAD + 6;
      tries++;
    } while (tries < 30 && strikes.some((s) => Math.hypot(s.x - x, (s.y - y) * 2) < 34));
    // more strikes in the middle of the window, like the reference's third panel
    const u = (i + rng.range(0, 0.8)) / NS;
    const tt = lerp(STORM0, STORM1, 0.5 * u + 0.5 * ease.inOutSine(u));
    strikes.push({ x: clamp(x, XMIN + 22, XMAX - 22), y: clamp(y, YMIN + 60, YMAX - 10), t0: tt, s: rng.range(0.75, 1.25), caster: false });
  }
  for (const st of strikes) {
    st.topX = st.x + rng.range(-24, 24);
    st.ph = rng.range(0, 100);
    st.shards = [];
    for (let k = 0; k < 7; k++) {
      st.shards.push({ a: -rng.range(0.25, Math.PI - 0.25), len: rng.range(5, 12) * st.s, w: rng.range(1.2, 2.4), sp: rng.range(0.6, 1.2) });
    }
    st.cracks = [];
    for (let k = 0; k < 5; k++) {
      const a = rng.range(0, TAU);
      const pts = [[0, 0]];
      let px = 0, py = 0, ang = a;
      for (let j = 0; j < 3; j++) {
        ang += rng.range(-0.6, 0.6);
        const L = rng.range(3, 6) * st.s;
        px += Math.cos(ang) * L;
        py += Math.sin(ang) * L * PERSP;
        pts.push([px, py]);
      }
      st.cracks.push(pts);
    }
  }
  strikes.sort((a, b) => a.y - b.y); // depth order

  let t = 0;

  // ---------------- helpers
  /** Translucent ellipse ring on the ground (perimeter sampled, cheap for big rings). */
  function ringE(p, cx, cy, rx, w, c, a) {
    if (a <= 0.01 || rx < 1) return;
    const ry = rx * PERSP;
    const n = Math.ceil(TAU * rx * 1.1);
    for (let j = 0; j < w; j++) {
      const r = rx - j, rr = ry - j * PERSP;
      if (r <= 0) break;
      const aa = a * (j === 0 ? 1 : 0.55);
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * TAU;
        const x = Math.round(cx + Math.cos(ang) * r), y = Math.round(cy + Math.sin(ang) * rr);
        if (x < XMIN || x > XMAX || y < YMIN || y > YMAX) continue;
        p.blend(x, y, c, aa / Math.max(1, n / (TAU * r)));
      }
    }
  }

  /** Translucent filled ground ellipse with radial falloff. */
  function discE(p, cx, cy, rx, c, a, hot) {
    if (a <= 0.01 || rx < 1) return;
    const ry = rx * PERSP;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        if (x < XMIN || x > XMAX || y < YMIN || y > YMAX) continue;
        const dx = (x - cx) / rx, dy = (y - cy) / ry;
        const d = dx * dx + dy * dy;
        if (d > 1) continue;
        const f = Math.sqrt(d);
        if (hot && f < 0.35) p.blend(x, y, hot, a * (1 - f / 0.35) * 0.9 + a * 0.3);
        else p.blend(x, y, c, a * (0.25 + 0.75 * (1 - f)));
      }
    }
  }

  function boltPath(st, frameSeed) {
    const z = new Rng(frameSeed);
    const top = YMIN + 5;
    const n = 9;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      let x = lerp(st.topX, st.x, ease.inQuad(u) * 0.6 + u * 0.4);
      const y = lerp(top, st.y, u);
      if (i > 0 && i < n) x += z.range(-6, 6) * st.s;
      pts.push([x, y]);
    }
    const branches = [];
    for (let b = 0; b < 2; b++) {
      const i0 = z.int(2, n - 2);
      let [x, y] = pts[i0];
      const dir = z.chance(0.5) ? 1 : -1;
      const bp = [[x, y]];
      for (let j = 0; j < 3; j++) {
        x += dir * z.range(3, 8);
        y += z.range(5, 12);
        bp.push([x, y]);
      }
      branches.push(bp);
    }
    return { pts, branches };
  }

  function drawBolt(p, st) {
    const e = t - st.t0;
    if (e < 0 || e > BOLT_LIFE) return;
    const k = e / BOLT_LIFE;
    // stutter: bright, dip, bright, fade
    const flick = e < 0.04 ? 1 : e < 0.07 ? 0.45 : 1 - smooth(0.5, 1, k);
    const frameSeed = SEED * 1000 + Math.floor(st.ph) * 7 + Math.floor(e * 15);
    const { pts, branches } = boltPath(st, frameSeed);
    const w = (st.caster ? 6.5 : 5.5) * st.s * (0.6 + 0.4 * flick);
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const ww = w * lerp(0.55, 1, i / pts.length);
      p.beam(x0, y0, x1, y1, ww + 2, C[3], flick);
      p.beam(x0, y0, x1, y1, ww, C[5], flick);
      p.beam(x0, y0, x1, y1, Math.max(1, ww * 0.4), C[7]);
    }
    for (const bp of branches) {
      for (let i = 1; i < bp.length; i++) {
        p.line(bp[i - 1][0], bp[i - 1][1], bp[i][0], bp[i][1], i === 1 ? C[6] : C[4], flick);
      }
    }
    p.glowLine(pts[0][0], pts[0][1] + 12, st.x, st.y, 10 * st.s, C[4], 0.3 * flick);
    p.glow(st.x, st.y, 26 * st.s, C[5], 0.55 * flick);
  }

  function drawImpactFront(p, st) {
    const e = t - st.t0;
    if (e < 0) return;
    // crystal shards bursting up out of the strike point
    if (e < 0.32) {
      const k = e / 0.32;
      for (const sh of st.shards) {
        const r0 = 2 + 10 * ease.outCubic(k) * sh.sp;
        const ca = Math.cos(sh.a), sa = Math.sin(sh.a);
        const bx = st.x + ca * r0, by = st.y + sa * r0 * 0.7;
        const L = sh.len * (1 - k * 0.6);
        const nx = -sa * sh.w, ny = ca * sh.w;
        const tx = bx + ca * L, ty = clamp(by + sa * L, YMIN, YMAX);
        p.tri(bx + nx, by + ny, bx - nx, by - ny, tx, ty, k < 0.5 ? C[7] : C[5], 1 - smooth(0.6, 1, k));
      }
    }
    // dancing small arcs at the spot, lingering a long time
    const life = (1 - seg(e, 0.15, 1.6)) * 0.9 + 0.35 * (e > 0.15 ? 1 : 0);
    const a = Math.min(1, life) * endFade();
    if (a > 0.05 && e > 0.05) {
      const step = Math.floor(t * 12);
      const z = new Rng(SEED * 77 + Math.floor(st.ph) * 13 + step);
      const show = e < 0.9 || z.chance(0.45);
      if (show) {
        const n = e < 0.9 ? 3 : 1;
        for (let b = 0; b < n; b++) {
          let x = st.x + z.range(-8, 8) * st.s, y = st.y + z.range(-3, 3) * st.s;
          for (let j = 0; j < 3; j++) {
            const nx = x + z.range(-4, 4), ny = y - z.range(1, 4);
            p.line(x, y, nx, ny, j === 0 ? C[6] : C[4], a);
            x = nx; y = ny;
          }
        }
      }
    }
  }

  function drawGround(p, st) {
    const e = t - st.t0;
    if (e < -0.02) return;
    const ef = endFade();
    // scorch mark with cracks, persists until the end
    const sa = smooth(0.0, 0.25, e) * ef;
    if (sa > 0.01) {
      discE(p, st.x, st.y, 11 * st.s, SCORCH, 0.75 * sa);
      const glowK = 1 - seg(e, 0.2, 1.4);
      for (const cr of st.cracks) {
        for (let i = 1; i < cr.length; i++) {
          p.line(st.x + cr[i - 1][0], st.y + cr[i - 1][1], st.x + cr[i][0], st.y + cr[i][1], glowK > 0.3 ? C[4] : C[2], sa);
        }
      }
      // faint ember ring in the aftermath
      if (e > 0.6) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 9 + st.ph);
        ringE(p, st.x, st.y, 9 * st.s, 1, C[3], 0.35 * ef * (0.5 + 0.5 * pulse));
      }
    }
    // glowing sigil disc + ring
    if (e >= 0 && e < DISC_LIFE) {
      const k = e / DISC_LIFE;
      const fa = (1 - smooth(0.35, 1, k)) * ef;
      const r = lerp(10, 20, ease.outCubic(seg(e, 0, 0.18))) * st.s * (st.caster ? 1.25 : 1);
      discE(p, st.x, st.y, r, C[3], 0.55 * fa, C[6]);
      ringE(p, st.x, st.y, r, 2, C[5], 0.9 * fa);
      ringE(p, st.x, st.y, r * lerp(1.05, 1.9, ease.outCubic(k)), 1, C[4], 0.6 * fa);
      p.glow(st.x, st.y, r * 2, C[3], 0.3 * fa);
    }
  }

  function drawRipples(p) {
    const caster = strikes.find((s) => s.caster);
    for (let i = 0; i < NR; i++) {
      const t0 = CAST + 0.05 + i * 0.22;
      const e = t - t0;
      if (e < 0 || e > 1.7) continue;
      const k = e / 1.7;
      const rx = lerp(14, 150, ease.outCubic(k));
      const a = (1 - smooth(0.3, 1, k)) * 0.55;
      ringE(p, caster.x, caster.y, rx, 3, mix(C[2], C[4], 1 - k), a);
    }
  }

  return {
    update(dt) {
      t += dt;
    },
    drawBack(p) {
      if (t >= meta.duration - 1e-6) return;
      drawRipples(p);
      for (const st of strikes) drawGround(p, st);
    },
    draw(p) {
      if (t >= meta.duration - 1e-6) return;
      for (const st of strikes) {
        drawImpactFront(p, st);
        drawBolt(p, st);
      }
    },
  };
}

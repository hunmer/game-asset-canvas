import { Rng, fit, clamp, lerp, seg, smooth, ease, noise, TAU, WHITE, hex, mix, scale } from "pixelfx";

export const meta = {
  name: "等离子集束炮",
  desc: "枪口闪出紫色弧形护盾光，五枚拖着细长光尾的等离子飞弹扇形散开后汇聚扑向被锁定的目标，命中后炸开巨大的半透明紫色能量穹顶，内部闪烁电路状故障纹与放射光线，底部粉白核心炽亮，碎石与烟尘向外飞散，最终穹顶淡出消散。",
  tags: ["store", "energy", "plasma", "missile", "gun", "dome", "explosion", "one-shot"],
  size: [336, 150],
  origin: [30, 94],
  duration: 2.6,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#1a0f3a", "#2e1f7a", "#4a2fc0", "#7a3cf0", "#b04cff", "#e060ff", "#ff9cf5", "#fff0ff"],
    rim: "#6a86ff",
    rock: "#15121e",
    smoke: "#6a6288",
    missiles: 5,
    distance: 216,
    radius: 62,
    ground: 26,
    debris: 1,
    seed: 3,
  },
  schema: {
    rim: { label: "穹顶边缘色", group: "颜色" },
    rock: { label: "碎石颜色", group: "颜色" },
    smoke: { label: "烟尘颜色", group: "颜色" },
    missiles: { label: "飞弹数量", group: "形态", min: 1, max: 7, step: 1 },
    distance: { label: "射击距离", group: "形态", min: 140, max: 220, step: 4, unit: "px" },
    radius: { label: "穹顶半径", group: "形态", min: 32, max: 64, step: 1, unit: "px" },
    ground: { label: "地面高度", group: "形态", min: 12, max: 40, step: 1, unit: "px" },
    debris: { label: "碎石密度", group: "粒子", min: 0, max: 2, step: 0.1, unit: "×" },
  },
};

const LAUNCH = 0.14; // first missile leaves the muzzle
const STAGGER = 0.025;
const IMPACT = 0.98; // all missiles converge on the target

export function create(o) {
  const C = fit(o.palette, 8);
  const RIM = hex(o.rim ?? "#6a86ff");
  const ROCK = hex(o.rock ?? "#15121e");
  const SMK = hex(o.smoke ?? "#6a6288");
  const NM = Math.max(1, Math.round(o.missiles ?? 5));
  const DIST = o.distance ?? 216;
  const R = o.radius ?? 62;
  const G = o.ground ?? 26;
  const DEB = o.debris ?? 1;
  const SEED = o.seed ?? 3;
  const S = SEED * 37;
  const rng = new Rng(SEED);
  const [W, H] = meta.size;
  const [OX, OY] = meta.origin;
  const XMIN = -OX + 1, XMAX = W - OX - 2, YMIN = -OY + 1;
  const cx = DIST;

  // ---- missiles: fan out, then converge on the target
  const missiles = [];
  for (let i = 0; i < NM; i++) {
    const v = NM === 1 ? 0 : (i / (NM - 1)) * 2 - 1; // -1 top .. 1 bottom
    const s = v < 0 ? v * 34 : v * 18; // more room above than toward the ground
    missiles.push({
      p0: [6, v * 2],
      p1: [62 + rng.range(-6, 6), s * 1.6 - 6],
      p2: [DIST * 0.66 + rng.range(-8, 8), s * 1.1 - 3],
      p3: [DIST - 2, v * 2.5],
      start: LAUNCH + Math.abs(v) * STAGGER * 2 + rng.range(0, 0.02),
      ph: rng.range(0, TAU),
    });
  }

  const bez = (m, u) => {
    const a = 1 - u;
    const b0 = a * a * a, b1 = 3 * a * a * u, b2 = 3 * a * u * u, b3 = u * u * u;
    return [
      b0 * m.p0[0] + b1 * m.p1[0] + b2 * m.p2[0] + b3 * m.p3[0],
      b0 * m.p0[1] + b1 * m.p1[1] + b2 * m.p2[1] + b3 * m.p3[1],
    ];
  };
  const progress = (m, tt) => {
    const k = seg(tt, m.start, IMPACT);
    return 0.55 * k + 0.45 * ease.inQuad(k);
  };

  // ---- dome internals
  const glitches = [];
  for (let i = 0; i < 30; i++) {
    let gx, gy, tries = 0;
    do {
      gx = rng.range(-0.82, 0.82);
      gy = -rng.range(0.08, 0.88);
      tries++;
    } while (gx * gx + gy * gy > 0.72 && tries < 20);
    glitches.push({
      x: gx, y: gy,
      kind: rng.pick(["h", "v", "L", "L", "box", "h"]),
      a: rng.range(3, 12),
      b: rng.range(3, 9),
      dir: rng.chance(0.5) ? 1 : -1,
      hot: rng.chance(0.35),
      ph: rng.range(0, 50),
    });
  }

  const rays = [];
  for (let i = 0; i < 26; i++) {
    rays.push({
      ang: -rng.range(0.08, Math.PI - 0.08),
      r0: rng.range(0.15, 0.5),
      len: rng.range(0.12, 0.35),
      speed: rng.range(0.9, 1.6),
      ph: rng.next(),
    });
  }

  const baseRocks = [];
  for (let i = 0; i < 16; i++) {
    const u = rng.range(-0.75, 0.75);
    baseRocks.push({
      x: u,
      h: rng.range(3, 9) * (1 - Math.abs(u) * 0.6),
      w: rng.range(2, 4.5),
      lean: rng.range(-0.6, 0.6),
      delay: rng.range(0, 0.08),
    });
  }

  // ---- particles
  const chunks = [];
  const motes = [];
  const puffs = [];
  let t = 0;
  let launched = false;
  let impacted = false;

  function spawnPuff(x, y, vx, vy, r0, r1, life, a, col) {
    puffs.push({ x, y, vx, vy, r0, r1, life, max: life, a, col });
  }

  // ---------------- muzzle
  function drawMuzzle(p) {
    // charge glow before the launch
    const ch = seg(t, 0, LAUNCH) * (1 - seg(t, LAUNCH, LAUNCH + 0.08));
    if (ch > 0.02) {
      p.circle(3, 0, 1 + 2.5 * ch, C[5], ch);
      p.glow(3, 0, 12 * ch + 4, C[4], 0.4 * ch);
    }
    // crescent shield flash, like a disc opening in front of the barrel
    const f = seg(t, LAUNCH - 0.02, LAUNCH + 0.28);
    if (f > 0 && f < 1) {
      const s = f < 0.2 ? ease.outQuad(f / 0.2) : 1 - ease.inQuad((f - 0.2) / 0.8);
      const r = 9 + 6 * ease.outQuad(f);
      const span = 1.25 * s + 0.2;
      p.arc(1, 0, r + 1, (u) => 3.2 * s * Math.sin(Math.PI * u), -span, span, (u, v) => (v > 0.6 ? C[7] : v > 0.25 ? C[5] : C[3]));
      p.arc(-1, 0, r - 3, (u) => 1.4 * s * Math.sin(Math.PI * u), -span * 0.8, span * 0.8, C[4], s);
      p.circle(4, 0, 3.4 * s, C[6], s);
      p.circle(4, 0, 1.8 * s, C[7]);
      p.glow(4, 0, 26 * s, C[4], 0.5 * s);
      p.glow(4, 0, 9 * s, C[7], 0.35 * s);
    }
  }

  // ---------------- missiles
  function drawMissiles(p) {
    const after = seg(t, IMPACT, IMPACT + 0.14);
    if (after >= 1) return;
    for (const m of missiles) {
      if (t < m.start) continue;
      const u = progress(m, t);
      const tailLen = 0.5 * Math.min(1, (t - m.start) / 0.25);
      const u0 = lerp(Math.max(0, u - tailLen), u, after);
      const N = 30;
      let prev = null;
      for (let i = 0; i <= N; i++) {
        const k = i / N;
        const uu = lerp(u0, u, k);
        const [x, y] = bez(m, uu);
        if (prev) {
          const col = k > 0.85 ? C[6] : k > 0.55 ? C[5] : k > 0.25 ? C[4] : C[3];
          const a = (k < 0.3 ? k / 0.3 : 1) * (1 - after);
          p.line(prev[0], prev[1], x, y, col, a);
          if (k > 0.6) p.line(prev[0], prev[1] + 1, x, y + 1, C[3], a * 0.8);
        }
        prev = [x, y];
      }
      // little hooked curl at the tail end, as in the reference
      if (after <= 0 && tailLen > 0.3) {
        const [tx, ty] = bez(m, Math.max(0, u - tailLen));
        p.arc(tx + 2, ty, 3, 1, Math.PI * 0.6, Math.PI * 1.5, C[3], 0.7);
      }
      if (after <= 0) {
        const [hx, hy] = bez(m, u);
        const [bx, by] = bez(m, Math.max(0, u - 0.01));
        const dx = hx - bx, dy = hy - by, L = Math.hypot(dx, dy) || 1;
        const ux = dx / L, uy = dy / L;
        const pulse = 1 + 0.2 * Math.sin(t * 40 + m.ph);
        // elongated plasma head
        p.beam(hx - ux * 5, hy - uy * 5, hx + ux * 1.5, hy + uy * 1.5, 4 * pulse, (q, v) => (v < 0.45 ? C[7] : C[5]));
        p.line(hx + ux * 2, hy + uy * 2, hx + ux * 4, hy + uy * 4, C[6]);
        p.glow(hx, hy, 9, C[5], 0.45);
      }
    }
  }

  // ---------------- target lock-on reticle
  function drawReticle(p) {
    const a = smooth(0.02, 0.2, t) * (1 - seg(t, IMPACT - 0.04, IMPACT + 0.02));
    if (a <= 0.02) return;
    const lock = smooth(0.4, IMPACT - 0.1, t);
    const r = lerp(16, 11, lock) + Math.sin(t * 18) * 0.6;
    const rot = t * 1.5;
    // dark target body
    p.rect(cx - 3, -4, 6, 8, ROCK, a);
    p.rect(cx - 2, -6, 4, 2, ROCK, a);
    // two bracket arcs left / right
    for (const base of [Math.PI, 0]) {
      p.arc(cx, 0, r + 1, 1.4, base + rot - 0.75, base + rot + 0.75, C[3], a);
      p.arc(cx, 0, r, 1.4, base + rot - 0.7, base + rot + 0.7, C[5], a);
    }
    // X crosshair
    const xr = r * 0.9;
    const xa = rot * 0.3 + Math.PI / 4;
    for (const k of [0, 1]) {
      const ang = xa + k * (Math.PI / 2);
      const dx = Math.cos(ang) * xr, dy = Math.sin(ang) * xr;
      p.line(cx - dx, -dy, cx - dx * 0.4, -dy * 0.4, C[5], a);
      p.line(cx + dx * 0.4, dy * 0.4, cx + dx, dy, C[5], a);
    }
    // inner box
    const b = lerp(5, 3.5, lock);
    p.line(cx - b, -b, cx + b, -b, C[6], a);
    p.line(cx - b, b, cx + b, b, C[6], a);
    p.line(cx - b, -b, cx - b, b, C[6], a);
    p.line(cx + b, -b, cx + b, b, C[6], a);
    p.glow(cx, 0, r * 1.6, C[4], 0.18 * a);
  }

  // ---------------- explosion dome
  function domeState(e) {
    const grow = ease.outExpo(seg(e, 0, 0.32));
    const rD = R * (0.12 + 0.88 * grow) * (1 + 0.04 * seg(e, 0.32, 1.4));
    const fade = 1 - smooth(0.95, 1.5, e);
    const flash = 1 - seg(e, 0, 0.2);
    return { grow, rD, fade, flash };
  }

  function drawDome(p, e, st) {
    const { rD, fade, flash } = st;
    if (rD < 2 || fade <= 0.01) return;
    const x0 = Math.floor(cx - rD), x1 = Math.ceil(cx + rD);
    const y0 = Math.floor(G - rD);
    const inner = mix(C[2], C[3], 0.4);
    for (let y = y0; y <= G; y++) {
      if (y < YMIN) continue;
      for (let x = x0; x <= x1; x++) {
        if (x < XMIN || x > XMAX) continue;
        const dx = x - cx, dy = y - G;
        const d = Math.sqrt(dx * dx + dy * dy) / rD;
        if (d > 1) continue;
        // core glow heat: brightest low and central
        const cd = Math.hypot(dx / (rD * 0.62), (dy + 2) / (rD * 0.34));
        let col, a;
        if (d > 0.965) { col = mix(RIM, C[6], 0.35 * (1 - d)); a = 0.95; }
        else if (d > 0.92) { col = RIM; a = 0.65; }
        else if (d > 0.86) { col = C[3]; a = 0.42; }
        else { const low = clamp(1 + dy / (rD * 0.9)); col = low > 0.55 ? mix(inner, C[4], (low - 0.55) * 1.2) : inner; a = 0.3 + 0.22 * d * d + 0.2 * low; }
        if (cd < 1) {
          const h = 1 - cd;
          col = h > 0.72 ? C[7] : h > 0.48 ? C[6] : h > 0.22 ? C[5] : C[4];
          a = Math.max(a, h > 0.22 ? 0.95 : 0.6);
        }
        a = Math.min(1, a * fade + flash * 0.5 * (1 - d));
        if (flash > 0.3 && d < flash * 0.8) col = C[7];
        p.blend(x, y, col, a);
      }
    }
    const lk = fade * (0.6 + 0.4 * flash);
    p.glow(cx, G - 6, rD * 1.1, C[5], 0.35 * lk);
    p.glow(cx, G - rD * 0.4, rD * 1.4, C[3], 0.18 * lk);
  }

  function drawGlitches(p, e, st) {
    const a = st.grow * st.fade * (1 - seg(e, 0.9, 1.3));
    if (a <= 0.03) return;
    const rD = st.rD;
    for (let i = 0; i < glitches.length; i++) {
      const g = glitches[i];
      if (noise(e * 14 + g.ph, S + i) < -0.35) continue; // flicker
      const x = Math.round(cx + g.x * rD);
      const y = Math.round(G + g.y * rD - e * 6);
      const A = Math.round(g.a * st.grow), B = Math.round(g.b * st.grow);
      const col = g.hot ? C[6] : C[5];
      switch (g.kind) {
        case "h": p.line(x, y, x + A * g.dir, y, col, a); break;
        case "v": p.line(x, y, x, y - B, col, a); break;
        case "L":
          p.line(x, y, x + A * g.dir, y, col, a);
          p.line(x + A * g.dir, y, x + A * g.dir, y - B, col, a);
          break;
        default:
          p.line(x, y, x + B, y, col, a);
          p.line(x, y - B * 0.7, x + B, y - B * 0.7, col, a);
          p.line(x, y, x, y - B * 0.7, col, a);
          p.line(x + B, y, x + B, y - B * 0.7, col, a);
      }
    }
  }

  function drawRays(p, e, st) {
    const a = st.fade * (1 - seg(e, 0.7, 1.2));
    if (a <= 0.03) return;
    for (const r of rays) {
      const k = (r.ph + e * r.speed) % 1;
      const d0 = (r.r0 + k * 0.6) * st.rD;
      const d1 = d0 + r.len * st.rD;
      if (d1 > st.rD * 0.95) continue;
      const ca = Math.cos(r.ang), sa = Math.sin(r.ang);
      p.line(cx + ca * d0, G + sa * d0, cx + ca * d1, G + sa * d1, k < 0.5 ? C[6] : C[4], a * (1 - k));
    }
  }

  function drawBaseRocks(p, e, st) {
    const a = st.fade;
    if (a <= 0.02) return;
    for (const r of baseRocks) {
      const k = ease.outBack(seg(e, r.delay, r.delay + 0.18));
      if (k <= 0) continue;
      const x = cx + r.x * st.rD * 0.8;
      const h = r.h * k;
      p.tri(x - r.w, G + 1, x + r.w, G + 1, x + r.lean * h, G - h, ROCK, a);
      p.line(x + r.lean * h, G - h, x - r.w * 0.6, G, scale(C[4], 0.8), a * 0.7);
    }
  }

  function drawShockGround(p, e, st) {
    const a = st.grow * st.fade;
    if (a <= 0.03) return;
    const half = Math.min(st.rD * 1.15, XMAX - cx);
    p.line(cx - half, G, cx + half, G, (u) => (Math.abs(u - 0.5) < 0.18 ? C[7] : Math.abs(u - 0.5) < 0.34 ? C[5] : C[3]), a);
    p.line(cx - half * 0.7, G + 1, cx + half * 0.7, G + 1, C[3], a * 0.7);
  }

  function drawChunks(p) {
    for (const c of chunks) {
      const k = clamp(c.life / c.max);
      const a = clamp(k * 3);
      const ca = Math.cos(c.rot), sa = Math.sin(c.rot), r = c.r;
      p.poly([
        [c.x + ca * r, c.y + sa * r],
        [c.x - sa * r * 0.7, c.y + ca * r * 0.7],
        [c.x - ca * r * 0.8, c.y - sa * r * 0.8],
        [c.x + sa * r * 0.5, c.y - ca * r * 0.5],
      ], ROCK, a);
      if (k > 0.5) p.dot(c.x, c.y - 1, C[4], a);
    }
    for (const m of motes) {
      const k = clamp(m.life / m.max);
      p.dot(m.x, m.y, k > 0.5 ? C[6] : C[4], clamp(k * 2));
    }
  }

  function drawPuffs(p) {
    for (const q of puffs) {
      const k = 1 - q.life / q.max;
      const r = lerp(q.r0, q.r1, ease.outCubic(k));
      const a = q.a * (1 - smooth(0.4, 1, k)) * smooth(0, 0.1, k);
      if (a <= 0.01) continue;
      p.disc(q.x, q.y, r, q.col, (d) => a * (1 - d * d));
    }
  }

  return {
    update(dt) {
      t += dt;
      if (!launched && t >= LAUNCH) {
        launched = true;
        // soft violet muzzle cloud
        for (let i = 0; i < 5; i++) {
          spawnPuff(rng.range(2, 10), rng.range(-4, 4), rng.range(4, 16), rng.range(-6, 3), 2, rng.range(7, 11), rng.range(0.6, 0.9), 0.32, mix(C[3], SMK, 0.4));
        }
        for (let i = 0; i < 10; i++) {
          const a = rng.range(-1.1, 1.1), v = rng.range(30, 80);
          motes.push({ x: 5, y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rng.range(0.2, 0.4), max: 0.4, g: 0 });
        }
      }
      if (!impacted && t >= IMPACT) {
        impacted = true;
        for (let i = 0; i < Math.round(18 * DEB); i++) {
          const a = -rng.range(0.15, Math.PI - 0.15), v = rng.range(50, 130);
          chunks.push({
            x: cx + rng.range(-R * 0.4, R * 0.4), y: G - 2,
            vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20,
            r: rng.range(1.2, 2.8), rot: rng.range(0, TAU), vr: rng.range(-8, 8),
            life: rng.range(0.6, 1.1), max: 1.1,
          });
        }
        for (let i = 0; i < 30; i++) {
          const a = -rng.range(0.05, Math.PI - 0.05), v = rng.range(40, 140);
          motes.push({ x: cx, y: G - 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rng.range(0.3, 0.8), max: 0.8, g: 30 });
        }
        for (let i = 0; i < 14; i++) {
          const side = i % 2 ? 1 : -1;
          spawnPuff(cx + side * rng.range(R * 0.3, R * 1.0), G - rng.range(1, 4), side * rng.range(12, 40), -rng.range(1, 6), 3, rng.range(8, 12), rng.range(0.9, 1.4), 0.5, SMK);
        }
      }
      for (let i = chunks.length - 1; i >= 0; i--) {
        const c = chunks[i];
        c.life -= dt;
        c.vy += 140 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += c.vr * dt;
        if (c.y > G) { c.y = G; c.vy *= -0.3; c.vx *= 0.6; }
        if (c.life <= 0 || c.x < XMIN + 3 || c.x > XMAX - 3 || c.y < YMIN + 3) chunks.splice(i, 1);
      }
      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i];
        m.life -= dt;
        m.vx *= Math.exp(-2 * dt);
        m.vy = m.vy * Math.exp(-2 * dt) + m.g * dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.life <= 0 || m.x < XMIN || m.x > XMAX || m.y < YMIN || m.y > G) motes.splice(i, 1);
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const q = puffs[i];
        q.life -= dt;
        if (q.life <= 0) { puffs.splice(i, 1); continue; }
        q.vx *= Math.exp(-1.5 * dt);
        q.vy *= Math.exp(-1.5 * dt);
        q.x += q.vx * dt;
        q.y += q.vy * dt;
      }
    },

    drawBack(p) {
      if (t >= meta.duration - 1e-6) return;
      drawPuffs(p);
    },

    draw(p) {
      if (t >= meta.duration - 1e-6) return;
      drawReticle(p);
      drawMissiles(p);
      drawMuzzle(p);
      const e = t - IMPACT;
      if (e >= 0) {
        const st = domeState(e);
        drawDome(p, e, st);
        drawRays(p, e, st);
        drawGlitches(p, e, st);
        drawBaseRocks(p, e, st);
        drawShockGround(p, e, st);
      }
      drawChunks(p);
    },
  };
}

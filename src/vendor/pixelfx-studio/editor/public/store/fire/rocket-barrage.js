import { Rng, fit, clamp, lerp, seg, smooth, ease, noise, noise2, TAU, WHITE, hex, mix, scale } from "pixelfx";

export const meta = {
  name: "多管火箭齐射",
  desc: "发射器接连喷出橙色枪焰，数枚火箭拖着白橙色烟迹划出高抛弧线，依次砸落远处地面，叠加成放射状光刺炸裂的炽白火球，火星四溅、橙色热雾弥漫，最后火球冷却碎散、黑烟升腾消散。",
  tags: ["store", "fire", "rocket", "missile", "launcher", "explosion", "barrage", "one-shot"],
  size: [360, 150],
  origin: [30, 104],
  duration: 2.8,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#3a0d0a", "#8a1c0c", "#d23a10", "#f26a14", "#ff9a26", "#ffc84a", "#ffeb8a", "#fffbe6"],
    trail: "#f4e6d8",
    smoke: "#3c3a44",
    rockets: 5,
    distance: 260,
    arc: 70,
    ground: 16,
    sparks: 1,
    seed: 9,
  },
  schema: {
    trail: { label: "烟迹颜色", group: "颜色" },
    smoke: { label: "黑烟颜色", group: "颜色" },
    rockets: { label: "火箭数量", group: "形态", min: 1, max: 8, step: 1 },
    distance: { label: "落点距离", group: "形态", min: 180, max: 285, step: 5, unit: "px" },
    arc: { label: "弧线高度", group: "形态", min: 30, max: 85, step: 1, unit: "px" },
    ground: { label: "地面高度", group: "形态", min: 8, max: 30, step: 1, unit: "px" },
    sparks: { label: "火星密度", group: "粒子", min: 0, max: 2, step: 0.1, unit: "×" },
  },
};

const FIRST = 0.08; // first launch
const GAP = 0.1; // between launches
const FLIGHT = 0.72; // seconds in the air
const TRAIL_T = 0.34; // seconds of trail behind each rocket
const BLAST_LIFE = 1.35; // each impact's fireball life

export function create(o) {
  const C = fit(o.palette, 8);
  const TR = hex(o.trail ?? "#f4e6d8");
  const SMK = hex(o.smoke ?? "#3c3a44");
  const N = Math.max(1, Math.round(o.rockets ?? 5));
  const DIST = o.distance ?? 260;
  const ARC = o.arc ?? 70;
  const G = o.ground ?? 16;
  const SPK = o.sparks ?? 1;
  const SEED = o.seed ?? 9;
  const S = SEED * 41;
  const rng = new Rng(SEED);
  const [W, H] = meta.size;
  const [OX, OY] = meta.origin;
  const XMIN = -OX + 1, XMAX = W - OX - 2, YMIN = -OY + 1;
  const RF = 30; // single fireball radius

  const rockets = [];
  for (let i = 0; i < N; i++) {
    const v = N === 1 ? 0.5 : i / (N - 1);
    const land = clamp(DIST + lerp(-30, 28, (i * 0.618 + 0.3) % 1), 60, XMAX - RF - 4);
    const launch = FIRST + i * GAP + rng.range(-0.02, 0.02);
    const spikes = [];
    for (let k = 0; k < 16; k++) {
      const side = rng.chance(0.5) ? -1 : 1;
      const elev = Math.pow(rng.next(), 0.8) * 1.5;
      spikes.push({
        ang: side > 0 ? -elev : -(Math.PI - elev),
        len: rng.range(26, 78) * (0.6 + 0.4 * Math.sin(elev + 0.3)),
        w: rng.range(1.5, 3.4),
        life: rng.range(0.32, 0.6),
        delay: rng.range(0, 0.05),
      });
    }
    rockets.push({
      launch,
      land,
      apex: ARC * lerp(0.7, 1.12, (i * 0.37 + 0.2) % 1),
      y0: -1 + rng.range(-1, 1),
      wob: rng.range(0, TAU),
      spikes,
      impact: launch + FLIGHT,
      r: RF * rng.range(0.8, 1.15),
    });
  }
  const LAST_IMPACT = Math.max(...rockets.map((r) => r.impact));

  const pos = (r, u) => {
    const x = lerp(4, r.land, u);
    const y = lerp(r.y0, G, u) - r.apex * 4 * u * (1 - u);
    return [x, y];
  };
  const uAt = (r, tt) => {
    const k = seg(tt, r.launch, r.impact);
    return 0.62 * k + 0.38 * k * k;
  };

  // ---- particles
  const embers = [];
  const puffs = [];
  let t = 0;
  const firedFlags = rockets.map(() => false);
  const hitFlags = rockets.map(() => false);

  function spawnPuff(x, y, vx, vy, r0, r1, life, a, col, delay = 0) {
    puffs.push({ x, y, vx, vy, r0, r1, life, max: life, a, col, delay });
  }

  // ---------------- muzzle flashes
  function drawMuzzle(p) {
    for (const r of rockets) {
      const f = seg(t, r.launch - 0.01, r.launch + 0.12);
      if (f <= 0 || f >= 1) continue;
      const s = f < 0.25 ? f / 0.25 : 1 - ease.inQuad((f - 0.25) / 0.75);
      const dir = -0.55;
      const L = 14 * s;
      const ca = Math.cos(dir), sa = Math.sin(dir);
      const nx = -sa, ny = ca;
      p.tri(2 + nx * 4 * s, ny * 4 * s, 2 - nx * 4 * s, -ny * 4 * s, 2 + ca * L, sa * L, C[3]);
      p.tri(2 + nx * 2.4 * s, ny * 2.4 * s, 2 - nx * 2.4 * s, -ny * 2.4 * s, 2 + ca * L * 0.7, sa * L * 0.7, C[5]);
      p.circle(2, 0, 4 * s, C[6]);
      p.circle(2, 0, 2.2 * s, C[7]);
      p.glow(4, -2, 22 * s, C[3], 0.5 * s);
    }
  }

  /** Truly translucent 1 px line (soft smoke trails, no dither speckle). */
  function softLine(p, x0, y0, x1, y1, c, a) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i < n; i++) {
      const u = i / n;
      p.blend(Math.floor(lerp(x0, x1, u)), Math.floor(lerp(y0, y1, u)), c, a);
    }
  }

  // ---------------- rockets + trails
  function drawRockets(p) {
    for (const r of rockets) {
      if (t < r.launch) continue;
      const after = t - r.impact; // >0 once landed
      const trailFade = after > 0 ? 1 - seg(after, 0, 0.45) : 1;
      if (trailFade <= 0) continue;
      const tHead = Math.min(t, r.impact);
      const tTail = Math.max(r.launch, t - TRAIL_T - Math.max(0, after) * 0.3);
      const M = 26;
      let prev = null;
      for (let i = 0; i <= M; i++) {
        const k = i / M; // 0 tail .. 1 head
        const tt = lerp(tTail, tHead, k);
        let [x, y] = pos(r, uAt(r, tt));
        // smoke trail drifts / wavers slightly as it ages
        const age = t - tt;
        y -= age * 6;
        x += noise(tt * 9 + r.wob, S) * age * 5;
        if (prev && y <= G) {
          const hot = after > 0 ? 0 : k;
          const col = hot > 0.86 ? C[5] : hot > 0.65 ? mix(C[3], TR, 0.35) : TR;
          const a = trailFade * (0.2 + 0.8 * k) * (k > 0.6 ? 1 : 0.85);
          if (a > 0.04) {
            softLine(p, prev[0], prev[1], x, y, col, a);
            if (k > 0.55 && after <= 0) softLine(p, prev[0], prev[1] + 1, x, y + 1, k > 0.8 ? C[3] : TR, a * 0.6);
          }
        }
        prev = [x, y];
      }
      if (after <= 0) {
        const u = uAt(r, t);
        const [hx, hy] = pos(r, u);
        const [bx, by] = pos(r, Math.max(0, u - 0.01));
        const dx = hx - bx, dy = hy - by, L = Math.hypot(dx, dy) || 1;
        const ux = dx / L, uy = dy / L;
        p.beam(hx - ux * 3, hy - uy * 3, hx + ux, hy + uy, 4.2, (q, v) => (v < 0.4 ? C[7] : v < 0.75 ? C[4] : C[2]));
        p.glow(hx, hy, 11, C[3], 0.5);
      }
    }
  }

  // ---------------- explosion
  function blastState(r) {
    const e = t - r.impact;
    if (e < 0 || e > BLAST_LIFE) return null;
    const grow = ease.outExpo(seg(e, 0, 0.22));
    const cool = seg(e, 0.35, 1.1);
    const rad = r.r * (0.2 + 0.8 * grow) * (1 + 0.25 * seg(e, 0.22, 1.2));
    return { e, grow, cool, rad };
  }

  function drawSpikes(p) {
    for (const r of rockets) {
      const e = t - r.impact;
      if (e < 0 || e > 0.7) continue;
      for (const s of r.spikes) {
        const le = e - s.delay;
        if (le <= 0 || le > s.life) continue;
        const k = le / s.life;
        const fly = ease.outExpo(seg(le, 0, 0.18));
        const r0 = 4 + fly * 8;
        const len = s.len * fly * (1 - k * 0.4);
        const ca = Math.cos(s.ang), sa = Math.sin(s.ang);
        const bx = r.land + ca * r0, by = G - 4 + sa * r0;
        const tx = clamp(bx + ca * len, XMIN, XMAX), ty = clamp(by + sa * len, YMIN, G);
        const w = s.w * (1 - k * 0.6);
        const nx = -sa * w, ny = ca * w;
        const a = 1 - smooth(0.55, 1, k);
        p.tri(bx + nx, by + ny, bx - nx, by - ny, tx, ty, k > 0.55 ? C[3] : C[4], a);
        p.tri(bx + nx * 0.45, by + ny * 0.45, bx - nx * 0.45, by - ny * 0.45, lerp(bx, tx, 0.7), lerp(by, ty, 0.7), k > 0.4 ? C[5] : C[7], a);
        if (tx < XMAX - 6) p.glowLine(bx, by, tx, ty, 4, C[4], 0.18 * a);
      }
    }
  }

  function drawFireball(p) {
    const live = [];
    for (const r of rockets) {
      const st = blastState(r);
      if (st) live.push({ r, ...st });
    }
    if (!live.length) return;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity;
    for (const b of live) {
      x0 = Math.min(x0, b.r.land - b.rad * 1.3);
      x1 = Math.max(x1, b.r.land + b.rad * 1.3);
      y0 = Math.min(y0, G - b.rad * 1.5);
    }
    x0 = Math.max(Math.floor(x0), XMIN);
    x1 = Math.min(Math.ceil(x1), XMAX);
    y0 = Math.max(Math.floor(y0), YMIN);
    for (let y = y0; y <= G; y++) {
      for (let x = x0; x <= x1; x++) {
        let heat = -1;
        let diss = 0;
        for (const b of live) {
          // squashed upward-billowing blob: taller than wide near the end
          const dx = (x - b.r.land) / (b.rad * 1.15);
          const dy = (y - (G - b.rad * 0.35)) / (b.rad * (1.0 + 0.3 * b.cool));
          const d = Math.sqrt(dx * dx + dy * dy);
          const flash = 1 - seg(b.e, 0, 0.18);
          const h = (1 - d) * (1.25 + flash * 0.8) - b.cool * 0.75;
          if (h > heat) { heat = h; diss = smooth(0.75, 1.3, b.e); }
        }
        if (heat <= -0.05) continue;
        const n = noise2(x * 0.11, y * 0.11 - t * 3, S + 3) * 0.5;
        heat += n * 0.35;
        if (diss > 0 && noise2(x * 0.17, y * 0.17 + t * 2, S + 7) * 0.5 + 0.5 < diss) continue;
        const bottom = clamp(1 - (G - y) / 10) * 0.18;
        heat += bottom;
        let col;
        if (heat > 0.95) col = C[7];
        else if (heat > 0.72) col = C[6];
        else if (heat > 0.5) col = C[5];
        else if (heat > 0.32) col = C[4];
        else if (heat > 0.16) col = C[3];
        else if (heat > 0.04) col = C[2];
        else { p.blend(x, y, C[1], 0.5); continue; }
        p.px(x, y, col);
      }
    }
    for (const b of live) {
      const k = (1 - b.cool) * (1 - smooth(0.9, 1.3, b.e));
      p.glow(b.r.land, G - b.rad * 0.5, Math.min(b.rad * 3, XMAX - b.r.land + 4, b.r.land - XMIN + 4), C[3], 0.3 * k);
      p.glow(b.r.land, G - 4, b.rad * 1.4, C[6], 0.3 * k);
    }
  }

  function drawGroundGlow(p) {
    let a = 0;
    for (const r of rockets) {
      const e = t - r.impact;
      if (e >= 0) a = Math.max(a, (1 - seg(e, 0.2, 1.2)));
    }
    if (a <= 0.03) return;
    const lo = Math.min(...rockets.map((r) => r.land)) - RF * 1.6;
    const hi = Math.max(...rockets.map((r) => r.land)) + RF * 1.6;
    p.line(Math.max(lo, XMIN), G, Math.min(hi, XMAX), G, (u) => (Math.abs(u - 0.5) < 0.22 ? C[6] : Math.abs(u - 0.5) < 0.38 ? C[4] : C[2]), a);
  }

  function drawEmbers(p) {
    for (const s of embers) {
      const k = clamp(s.life / s.max);
      const a = clamp(k * 2);
      const col = k > 0.6 ? C[6] : k > 0.3 ? C[4] : C[2];
      const m = Math.hypot(s.vx, s.vy) || 1;
      const L = Math.min(5, 1 + m * 0.03);
      p.line(s.x - (s.vx / m) * L, s.y - (s.vy / m) * L, s.x, s.y, col, a);
    }
  }

  function drawPuffs(p) {
    for (const q of puffs) {
      if (q.delay > 0) continue;
      const k = 1 - q.life / q.max;
      const r = lerp(q.r0, q.r1, ease.outCubic(k));
      const a = q.a * (1 - smooth(0.45, 1, k)) * smooth(0, 0.15, k);
      if (a <= 0.01) continue;
      const lit = q.col === SMK ? clamp(1 - k * 2) : 0;
      p.disc(q.x, q.y, r, (d, ang) => (lit > 0 && ang > 0.3 ? mix(SMK, C[3], lit * 0.6) : q.col), (d) => a * (1 - d * d * 0.7));
    }
  }

  return {
    update(dt) {
      t += dt;
      rockets.forEach((r, i) => {
        if (!firedFlags[i] && t >= r.launch) {
          firedFlags[i] = true;
          spawnPuff(rng.range(-4, 6), rng.range(-4, 2), rng.range(-12, 6), -rng.range(4, 12), 2, rng.range(5, 8), rng.range(0.5, 0.8), 0.35, mix(SMK, TR, 0.35));
          for (let k = 0; k < Math.round(4 * SPK); k++) {
            const a = -0.55 + rng.range(-0.5, 0.5), v = rng.range(60, 120);
            embers.push({ x: 4, y: -2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rng.range(0.12, 0.25), max: 0.25 });
          }
        }
        if (!hitFlags[i] && t >= r.impact) {
          hitFlags[i] = true;
          for (let k = 0; k < Math.round(16 * SPK); k++) {
            const a = -rng.range(0.1, Math.PI - 0.1), v = rng.range(70, 190);
            embers.push({ x: r.land, y: G - 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rng.range(0.35, 0.8), max: 0.8 });
          }
          for (let k = 0; k < 4; k++) {
            spawnPuff(r.land + rng.range(-12, 12), G - rng.range(10, 24), rng.range(-8, 8), -rng.range(10, 22), 4, rng.range(10, 15), rng.range(1.0, 1.4), 0.55, SMK, rng.range(0.35, 0.6));
          }
        }
      });
      for (let i = embers.length - 1; i >= 0; i--) {
        const s = embers[i];
        s.life -= dt;
        s.vx *= Math.exp(-1.6 * dt);
        s.vy += 120 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.life <= 0 || s.x < XMIN + 5 || s.x > XMAX - 5 || s.y < YMIN + 5 || s.y > G) embers.splice(i, 1);
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const q = puffs[i];
        if (q.delay > 0) { q.delay -= dt; continue; }
        q.life -= dt;
        if (q.life <= 0) { puffs.splice(i, 1); continue; }
        q.vx *= Math.exp(-1.2 * dt);
        q.vy *= Math.exp(-0.8 * dt);
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        if (q.y - q.r1 < YMIN + 2) q.y = YMIN + 2 + q.r1;
      }
    },

    drawBack(p) {
      if (t >= meta.duration - 1e-6) return;
      drawPuffs(p);
      drawSpikes(p);
    },

    draw(p) {
      if (t >= meta.duration - 1e-6) return;
      drawRockets(p);
      drawFireball(p);
      drawGroundGlow(p);
      drawMuzzle(p);
      drawEmbers(p);
    },
  };
}

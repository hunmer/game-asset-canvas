import { Rng, fit, clamp, lerp, seg, smooth, ease, noise, noise2, TAU, WHITE, hex, mix, scale } from "pixelfx";

export const meta = {
  name: "血焰魔炮",
  desc: "黑烟裹着血红描边在枪手身后翻涌，枪口先迸出金色火花与蓝色电弧，再甩出数道血红爪痕弧光，凝成黑红相间的螺旋钻头弹，最后轰出一道夹带黑色焦块的巨型血焰光柱，末端翻滚成血红云团，灰色烟浪向后席卷，最终碎裂消散。",
  tags: ["store", "fire", "blood", "beam", "gun", "lightning", "smoke", "one-shot"],
  size: [360, 150],
  origin: [40, 92],
  duration: 2.7,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#1a0306", "#4a0a10", "#8c0d14", "#d8141c", "#ff2b2b", "#ff7466", "#ffd8d0"],
    ink: "#0b090b",
    smoke: "#8a8a90",
    electric: "#38b6ff",
    spark: "#ffc23a",
    beam: 20,
    reach: 300,
    ground: 30,
    debris: 1,
    seed: 5,
  },
  schema: {
    ink: { label: "焦黑色", group: "颜色" },
    smoke: { label: "烟浪颜色", group: "颜色" },
    electric: { label: "电弧颜色", group: "颜色" },
    spark: { label: "火花颜色", group: "颜色" },
    beam: { label: "光柱半宽", group: "形态", min: 10, max: 26, step: 1, unit: "px" },
    reach: { label: "光柱长度", group: "形态", min: 160, max: 310, step: 5, unit: "px" },
    ground: { label: "地面高度", group: "形态", min: 16, max: 44, step: 1, unit: "px" },
    debris: { label: "碎块密度", group: "粒子", min: 0, max: 2, step: 0.1, unit: "×" },
  },
};

// timeline
const SPARK0 = 0.08, SPARK1 = 0.32; // golden muzzle sparks
const ZAP0 = 0.26, ZAP1 = 0.52; // blue lightning crackle
const CLAW0 = 0.48, CLAW1 = 0.8; // red claw crescents
const DRILL0 = 0.74, DRILL1 = 1.12; // segmented spiral drill bolt
const BEAM0 = 1.08; // giant crimson beam
const BEAM_FULL = 1.26;
const DISS0 = 1.95, DISS1 = 2.5; // beam breaks apart

export function create(o) {
  const C = fit(o.palette, 7);
  const INK = hex(o.ink ?? "#0b090b");
  const SMK = hex(o.smoke ?? "#8a8a90");
  const SMK_D = scale(SMK, 0.62);
  const SMK_L = mix(SMK, WHITE, 0.2);
  const EL = hex(o.electric ?? "#38b6ff");
  const EL_L = mix(EL, WHITE, 0.65);
  const SP = hex(o.spark ?? "#ffc23a");
  const HB = o.beam ?? 20;
  const REACH = o.reach ?? 300;
  const G = o.ground ?? 30;
  const DEB = o.debris ?? 1;
  const SEED = o.seed ?? 5;
  const S = SEED * 31;
  const rng = new Rng(SEED);
  const [W, H] = meta.size;
  const [OX, OY] = meta.origin;
  const XMIN = -OX + 1, XMAX = W - OX - 2, YMIN = -OY + 1, YMAX = Math.min(H - OY - 2, G);
  const END = Math.min(REACH, XMAX - 4);

  // ---- precomputed
  const darkPuffs = [];
  for (let i = 0; i < 14; i++) {
    darkPuffs.push({
      a: rng.range(1.7, 4.4), // behind / above the shooter
      r: rng.range(12, 26),
      size: rng.range(6, 11),
      spin: rng.range(1.2, 2.4) * (rng.chance(0.5) ? 1 : -1),
      delay: rng.range(0, 0.15),
    });
  }

  const claws = [];
  for (let i = 0; i < 4; i++) {
    claws.push({
      r: 22 + i * 6 + rng.range(-1, 1),
      w: rng.range(5, 8),
      span: rng.range(1.6, 2.4),
      delay: i * 0.035,
      cy: rng.range(-3, 3),
    });
  }

  const clouds = [];
  for (let i = 0; i < 16; i++) {
    const u = rng.next();
    clouds.push({
      x: END - rng.range(0, 70) * (0.4 + u * 0.6),
      y: -rng.range(-HB * 0.5, HB * 3.1) * (0.45 + 0.55 * u),
      r: rng.range(10, 20),
      delay: rng.range(0, 0.25),
      ph: rng.range(0, TAU),
    });
  }

  const tongues = [];
  for (let i = 0; i < 22; i++) {
    const top = i % 4 !== 3;
    tongues.push({
      u: rng.range(0.06, 0.97),
      top,
      len: rng.range(7, top ? 22 : 10),
      w: rng.range(2.5, 5),
      lean: rng.range(0.45, 0.95),
      ph: rng.range(0, TAU),
      fr: rng.range(10, 18),
    });
  }

  const greyWaves = [];
  for (let i = 0; i < 15; i++) {
    greyWaves.push({
      x: rng.range(-26, 46),
      y: G - rng.range(3, 30),
      r: rng.range(8, 16),
      vx: -rng.range(2, 10),
      delay: rng.range(0, 0.3),
      ph: rng.range(0, TAU),
    });
  }

  // ---- particles
  const embers = []; // red / black flecks
  const sparks = []; // golden ticks
  let t = 0;
  let beamBurst = false;
  let sparkBurst = false;

  function spawnFleck(x, y, vx, vy, life, ink) {
    embers.push({ x, y, vx, vy, life, max: life, ink, s: rng.chance(0.4) ? 2 : 1 });
  }

  // ---------------- helpers
  const inBox = (x, y) => x >= XMIN && x <= XMAX && y >= YMIN && y <= YMAX;

  /** Merged cel cloud: all outlines first, then all bodies, then highlights, so puffs fuse into one mass. */
  function blobs(p, list, outline, body, hi, a = 1, shadow = 0) {
    for (const b of list) p.circle(b.x, b.y, b.r + 1.3, outline, a);
    if (shadow) for (const b of list) p.circle(b.x, b.y, b.r, shadow, a);
    for (const b of list) if (b.r > 0.8) p.circle(b.x - (shadow ? b.r * 0.18 : 0), b.y - (shadow ? b.r * 0.22 : 0), b.r * (shadow ? 0.86 : 1), body, a);
    if (hi) for (const b of list) if (b.r > 3.5) p.circle(b.x - b.r * 0.32, b.y - b.r * 0.34, b.r * 0.42, hi, a);
  }

  function blob(p, x, y, r, outline, body, hi, a = 1) {
    if (r < 0.8) return;
    if (a >= 0.999) {
      p.circle(x, y, r + 1.2, outline);
      p.circle(x, y, r, body);
      if (hi && r > 3) p.circle(x - r * 0.3, y - r * 0.3, r * 0.45, hi);
    } else {
      p.circle(x, y, r + 1.2, outline, a);
      p.circle(x, y, r, body, a);
      if (hi && r > 3) p.circle(x - r * 0.3, y - r * 0.3, r * 0.45, hi, a);
    }
  }

  // ---------------- 1. dark smoke with red rim swirling behind the shooter
  function drawDarkSmoke(p) {
    const life = seg(t, 0, 0.18) * (1 - smooth(0.7, 1.15, t));
    if (life <= 0.02) return;
    const list = [];
    for (const d of darkPuffs) {
      const k = seg(t, d.delay, d.delay + 0.3);
      if (k <= 0) continue;
      const a = d.a + d.spin * t * 0.5;
      const r = d.r * (0.6 + 0.4 * k);
      const sz = d.size * ease.outBack(k) * lerp(1, 0.35, smooth(0.7, 1.15, t));
      const x = Math.max(XMIN + sz + 2, Math.cos(a) * r - 8);
      const y = Math.max(YMIN + sz + 2, Math.sin(a) * r * 0.7 - 6);
      if (y + sz > G) continue;
      list.push({ x, y, r: sz });
    }
    // red rim, then charcoal body slightly offset down-right so the rim reads as top-left light
    for (const b of list) p.circle(b.x - 0.8, b.y - 0.8, b.r + 1.6, C[3], life);
    for (const b of list) p.circle(b.x + 0.6, b.y + 0.5, b.r, INK, life);
    for (const b of list) if (b.r > 6) p.circle(b.x - b.r * 0.35, b.y - b.r * 0.1, b.r * 0.22, C[1], life);
  }

  // ---------------- 2. golden sparks at muzzle
  function drawSparks(p) {
    for (const s of sparks) {
      const k = s.life / s.max;
      const L = 2 + 4 * k;
      const m = Math.hypot(s.vx, s.vy) || 1;
      p.line(s.x - (s.vx / m) * L, s.y - (s.vy / m) * L, s.x, s.y, k > 0.5 ? SP : mix(SP, C[3], 0.5), clamp(k * 2));
    }
    const f = seg(t, SPARK0, SPARK1);
    if (f > 0 && f < 1) {
      // little zig-zag bolt of gold like the reference's first panel
      const a = Math.sin(Math.PI * f);
      const z = new Rng(SEED * 7 + Math.floor(t * 20));
      for (let b = 0; b < 2; b++) {
        let x = 3, y = 0;
        const dir = b ? -0.9 : 0.5;
        for (let i = 0; i < 4; i++) {
          const nx = x + Math.cos(dir) * 3.5 + z.range(-1, 1);
          const ny = y + Math.sin(dir) * 3.5 + z.range(-2.5, 2.5);
          p.line(x, y, nx, ny, SP, a);
          x = nx; y = ny;
        }
      }
      p.glow(4, 0, 12, SP, 0.35 * a);
    }
  }

  // ---------------- 3. blue lightning crackle
  function drawZap(p) {
    const f = seg(t, ZAP0, ZAP1);
    if (f <= 0 || f >= 1) return;
    const a = f < 0.15 ? f / 0.15 : 1 - smooth(0.6, 1, f);
    const z = new Rng(SEED * 13 + Math.floor(t * 15));
    const cxz = 16, R = 16 + 16 * ease.outQuad(f);
    // central tangle
    for (let b = 0; b < 6; b++) {
      let x = cxz + z.range(-3, 3), y = z.range(-3, 3);
      let dir = z.range(0, TAU);
      const n = 3 + z.int(0, 3);
      const pts = [[x, y]];
      for (let i = 0; i < n; i++) {
        dir += z.range(-1.3, 1.3);
        const st = R / n * z.range(0.7, 1.3);
        x += Math.cos(dir) * st;
        y += Math.sin(dir) * st;
        y = Math.min(y, G - 2);
        pts.push([x, y]);
      }
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        p.line(x0, y0 + 1, x1, y1 + 1, scale(EL, 0.55), a);
        p.line(x0, y0, x1, y1, EL, a);
        p.line(x0 + 0.5, y0 - 0.5, x1 + 0.5, y1 - 0.5, EL_L, a);
      }
    }
    // straight thin rays flying out
    for (let i = 0; i < 9; i++) {
      const ang = z.range(-Math.PI, Math.PI);
      const r0 = R * z.range(0.9, 1.3), r1 = r0 + z.range(4, 14);
      p.line(cxz + Math.cos(ang) * r0, Math.sin(ang) * r0, cxz + Math.cos(ang) * r1, Math.sin(ang) * r1, EL_L, a * 0.9);
    }
    p.circle(cxz, 0, 3 * a, EL_L, a);
    p.glow(cxz, 0, 30, EL, 0.42 * a);
  }

  // ---------------- 4. red claw crescents
  function drawClaws(p) {
    const f = seg(t, CLAW0, CLAW1);
    if (f <= 0 || f >= 1) return;
    for (const c of claws) {
      const k = seg(t, CLAW0 + c.delay, CLAW1);
      if (k <= 0 || k >= 1) continue;
      const sweep = ease.outCubic(k);
      const a1 = lerp(-2.6, 1.3, sweep);
      const a0 = a1 - c.span * Math.sin(Math.PI * Math.min(1, k * 1.4 + 0.15));
      if (a1 - a0 < 0.1) continue;
      const fadeW = 1 - smooth(0.6, 1, k);
      const ww = (u) => c.w * Math.pow(Math.sin(Math.PI * u), 0.8) * fadeW * (0.4 + 0.6 * u);
      const cxc = 6, cyc = c.cy;
      // black backing slightly larger
      p.arc(cxc - 1, cyc + 1, c.r + 1.5, (u) => ww(u) + 1.6, a0, a1, INK);
      p.arc(cxc, cyc, c.r, ww, a0, a1, (u, v) => (v > 0.72 ? C[6] : v > 0.35 ? C[4] : C[3]));
    }
    p.glow(14, 0, 34, C[4], 0.32 * Math.sin(Math.PI * f));
  }

  // ---------------- 5. segmented spiral drill
  function drillLen(tt) {
    const g = ease.outQuart(seg(tt, DRILL0, DRILL0 + 0.22));
    return 110 * g;
  }

  function drawDrill(p) {
    if (t < DRILL0 || t > DRILL1 + 0.06) return;
    const out = seg(t, DRILL1 - 0.04, DRILL1 + 0.06);
    const L = drillLen(t);
    if (L < 4) return;
    const h0 = 7.5 * (1 - out * 0.6);
    for (let x = 4; x <= 4 + L; x++) {
      const u = (x - 4) / L;
      const h = h0 * (u < 0.12 ? 0.6 + u / 0.12 * 0.4 : u > 0.8 ? Math.max(0.15, (1 - u) / 0.2) : 1);
      const cy = Math.sin(x * 0.12 - t * 30) * 0.8 * u;
      for (let y = Math.floor(cy - h - 1); y <= Math.ceil(cy + h + 1); y++) {
        const q = (y - cy) / h;
        const aq = Math.abs(q);
        if (aq > 1) continue;
        // chevron segments that scroll forward like a spinning drill
        const ph = (((x - aq * h * 1.3 - t * 180) % 11) + 11) % 11;
        let col;
        if (aq > 0.82) col = C[2];
        else if (ph < 4.2) col = INK;
        else if (ph < 5.4) col = C[5];
        else col = C[3];
        if (out > 0) p.dot(x, y, col, 1 - out);
        else p.px(x, y, col);
      }
    }
    // red halo outline above & below
    p.glowLine(4, 0, 4 + L, 0, 14, C[4], 0.32 * (1 - out));
    // thin grey wind streaks swept around the bolt
    for (let i = 0; i < 3; i++) {
      const yy = (i - 1) * 13 - 2;
      const x0 = -30 + i * 8, x1 = Math.min(L * 0.8, 60 + i * 10);
      p.line(x0, yy, x1, yy + (i - 1) * 3, SMK_L, 0.85 * (1 - out));
    }
  }

  // ---------------- 6. crimson beam
  function beamHead(tt) {
    return lerp(6, END, ease.outQuart(seg(tt, BEAM0, BEAM_FULL)));
  }

  function drawBeam(p) {
    if (t < BEAM0 || t >= DISS1) return;
    const head = beamHead(t);
    const diss = seg(t, DISS0, DISS1);
    const thin = lerp(1, 0.45, ease.inQuad(diss));
    const pump = 1 + 0.06 * Math.sin(t * 40) * (1 - diss);
    const intro = ease.outBack(seg(t, BEAM0, BEAM0 + 0.12));
    for (let x = 2; x <= head; x++) {
      const u = (x - 2) / Math.max(1, END - 2);
      const env = (x < 30 ? lerp(0.35, 1, ease.outQuad(x / 30)) : 1) * (1 + 0.25 * smooth(0.65, 1, u));
      const tipK = clamp((head - x) / 14);
      const top = HB * env * thin * pump * intro * (1 + 0.3 * noise(x * 0.07 - t * 5, S + 1) + 0.14 * noise(x * 0.22 - t * 9, S + 7)) * Math.sqrt(tipK);
      const bot = HB * env * thin * pump * intro * (1 + 0.26 * noise(x * 0.06 - t * 4.2, S + 2)) * Math.sqrt(tipK) * 0.85;
      if (top < 0.6) continue;
      for (let y = Math.floor(-top); y <= Math.ceil(bot); y++) {
        if (y < YMIN || y > YMAX) continue;
        const q = y < 0 ? -y / top : y / Math.max(0.6, bot);
        if (q > 1) continue;
        const nz = noise2(x * 0.055 - t * 7, y * 0.13, S + 9);
        // break apart into blobs
        if (diss > 0 && noise2(x * 0.08, y * 0.16 + t, S + 4) * 0.5 + 0.5 < diss * 1.15) continue;
        let col;
        if (q > 0.9) col = C[2];
        else if (nz > 0.42 && q < 0.86) col = INK; // charred chunks inside the flame
        else if (nz > 0.32 && q < 0.86) col = C[1];
        else if (Math.abs(y + 3) < 1.2 && x > 8) col = C[5]; // hot streak
        else if (Math.abs(y - HB * 0.45 * thin) < 0.8 && x > 20) col = INK; // dark rail streak
        else if (q < 0.35 && nz < -0.25) col = C[4];
        else col = C[3];
        p.px(x, y, col);
      }
    }
    // flame tongues licking backward off the edges
    const ta = 1 - smooth(0.0, 0.5, diss);
    if (ta > 0.02) {
      for (const tg of tongues) {
        const x = 2 + tg.u * (END - 2);
        if (x > head - 8) continue;
        const env = (x < 30 ? lerp(0.35, 1, x / 30) : 1) * thin * intro;
        const fl = 0.7 + 0.3 * Math.sin(t * tg.fr + tg.ph);
        const L = tg.len * fl * env * ta;
        if (L < 3) continue;
        const sy = tg.top ? -1 : 1;
        const by = sy * HB * env * (tg.top ? 0.8 : 0.7);
        const tx = x - L * tg.lean, ty = by + sy * L * 0.85;
        if (ty < YMIN || ty > YMAX) continue;
        p.tri(x - tg.w, by, x + tg.w, by, tx, ty, C[2], ta);
        p.tri(x - tg.w * 0.5, by - sy * 2, x + tg.w * 0.6, by - sy * 2, lerp(x, tx, 0.75), lerp(by, ty, 0.75), C[3], ta);
      }
    }

    const lk = (1 - diss) * 0.4;
    p.glowLine(10, 0, head, 0, HB * 2.2, C[3], lk);
    p.glow(head - 10, -4, HB * 2.4, C[4], lk * 0.8);

    // dark barrel rails at the muzzle
    const ra = 1 - smooth(0.2, 0.6, diss);
    if (ra > 0.02) {
      for (const sy of [-1, 1]) {
        const y = sy * (HB * 0.55);
        p.rect(-6, y - 1.5, 34, 3, INK, ra);
        for (let i = 0; i < 4; i++) p.rect(-2 + i * 8, y - 0.5, 4, 1, C[4], ra);
      }
    }
  }

  function drawClouds(p) {
    if (t < BEAM_FULL - 0.06) return;
    const fadeA = 1 - smooth(DISS0 + 0.1, DISS1, t);
    if (fadeA <= 0.01) return;
    const cool = smooth(DISS0 - 0.2, DISS1, t);
    const body = cool > 0.5 ? C[2] : C[3];
    const hi = cool > 0.5 ? C[3] : C[4];
    const list = [];
    for (const c of clouds) {
      const k = ease.outCubic(seg(t, BEAM_FULL - 0.06 + c.delay, BEAM_FULL + 0.3 + c.delay));
      if (k <= 0) continue;
      const r = c.r * k * (1 + 0.08 * Math.sin(t * 6 + c.ph)) * lerp(1, 0.6, cool);
      const x = clamp(c.x + (1 - k) * -10, XMIN + r + 2, XMAX - r - 2);
      const y = clamp(c.y - k * 6, YMIN + r + 2, YMAX - r);
      list.push({ x, y, r });
    }
    blobs(p, list, C[0], body, hi, fadeA, C[1]);
    for (const b of list) if (b.r > 8) p.circle(b.x + b.r * 0.3, b.y + b.r * 0.35, b.r * 0.2, INK, fadeA);
  }

  function drawGreyWaves(p) {
    if (t < DRILL0 - 0.1) return;
    const fadeA = 1 - smooth(DISS0, DISS1 + 0.12, t);
    if (fadeA <= 0.01) return;
    const t0 = DRILL0 - 0.1;
    const list = [];
    for (const g of greyWaves) {
      const e = t - t0 - g.delay;
      if (e <= 0) continue;
      const k = ease.outCubic(seg(e, 0, 0.5));
      const bigger = lerp(1, 1.3, smooth(BEAM0, BEAM0 + 0.3, t));
      const r = g.r * k * bigger * (1 + 0.06 * Math.sin(t * 5 + g.ph)) * lerp(1, 0.7, smooth(DISS0, DISS1, t));
      const x = clamp(g.x + g.vx * e, XMIN + r + 2, XMAX);
      const y = Math.min(g.y, G - r * 0.5);
      if (y - r < YMIN || r < 1) continue;
      list.push({ x, y, r });
    }
    blobs(p, list, SMK_D, SMK, SMK_L, fadeA, scale(SMK, 0.8));
  }

  function drawEmbers(p) {
    for (const s of embers) {
      const k = clamp(s.life / s.max);
      const a = clamp(k * 2.2);
      const col = s.ink ? INK : k > 0.5 ? C[4] : C[2];
      if (s.s > 1) {
        p.dot(s.x, s.y, col, a);
        p.dot(s.x + 1, s.y, col, a);
        p.dot(s.x, s.y - 1, col, a);
      } else p.dot(s.x, s.y, col, a);
    }
  }

  return {
    update(dt) {
      t += dt;
      if (!sparkBurst && t >= SPARK0) {
        sparkBurst = true;
        for (let i = 0; i < 8; i++) {
          const a = rng.range(-1.4, 0.9), v = rng.range(40, 90);
          sparks.push({ x: 4, y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rng.range(0.15, 0.3), max: 0.3 });
        }
      }
      if (t > CLAW0 && t < CLAW1 && rng.chance(dt * 30)) {
        const a = rng.range(-1.6, 1.0), v = rng.range(50, 100);
        sparks.push({ x: 10, y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rng.range(0.15, 0.3), max: 0.3 });
      }
      if (!beamBurst && t >= BEAM0 + 0.06) {
        beamBurst = true;
        for (let i = 0; i < Math.round(30 * DEB); i++) {
          const x = rng.range(10, END * 0.9);
          spawnFleck(x, -rng.range(0, HB), rng.range(-20, 50), -rng.range(30, 90), rng.range(0.5, 1.0), rng.chance(0.45));
        }
      }
      if (t > BEAM_FULL && t < DISS0 + 0.2 && rng.chance(dt * 40 * DEB)) {
        const x = rng.range(20, END);
        spawnFleck(x, -HB * rng.range(0.5, 1), rng.range(-10, 40), -rng.range(25, 70), rng.range(0.4, 0.8), rng.chance(0.4));
      }
      for (let i = embers.length - 1; i >= 0; i--) {
        const s = embers[i];
        s.life -= dt;
        s.vx *= Math.exp(-1.2 * dt);
        s.vy += 40 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.life <= 0 || !inBox(s.x, s.y)) embers.splice(i, 1);
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        s.vy += 60 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.life <= 0 || !inBox(s.x, s.y)) sparks.splice(i, 1);
      }
    },

    drawBack(p) {
      if (t >= meta.duration - 1e-6) return;
      drawDarkSmoke(p);
      drawGreyWaves(p);
    },

    draw(p) {
      if (t >= meta.duration - 1e-6) return;
      drawClouds(p);
      drawBeam(p);
      drawDrill(p);
      drawClaws(p);
      drawZap(p);
      drawSparks(p);
      drawEmbers(p);
    },
  };
}

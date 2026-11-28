import { Rng, fit, clamp, lerp, seg, smooth, ease, noise, noise2, TAU, hex, mix, scale } from "pixelfx";

export const meta = {
  name: "灼烧终极炮",
  desc: "枪口螺旋聚能成炽热光球，四芒星枪焰炸开并扬起尘土，一道拖着火舌的赛璐珞烈焰长枪横穿画面击中目标，随即爆成被火焰旋带缠绕的巨大半球火团，伴随尖刺火焰、飞溅火星与贴地烟尘，最终降温收缩消散。",
  tags: ["store", "fire", "projectile", "gun", "beam", "explosion", "impact", "one-shot"],
  size: [336, 150],
  origin: [30, 94],
  duration: 2.4,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#3a0b2e", "#8e1530", "#d42a26", "#f2541c", "#ff8a1e", "#ffb92e", "#ffe468", "#fff8d6"],
    accent: "#ff5a8c",
    smoke: "#5b6474",
    distance: 216,
    radius: 50,
    ground: 26,
    target: 1,
    sparks: 1,
    seed: 11,
  },
  schema: {
    accent: { label: "星芒描边色", group: "颜色" },
    smoke: { label: "烟尘颜色", group: "颜色" },
    distance: { label: "射击距离", group: "形态", min: 140, max: 220, step: 4, unit: "px" },
    radius: { label: "爆炸半径", group: "形态", min: 30, max: 54, step: 1, unit: "px" },
    ground: { label: "地面高度", group: "形态", min: 12, max: 40, step: 1, unit: "px" },
    target: { label: "显示目标球", group: "形态", min: 0, max: 1, step: 1 },
    sparks: { label: "火星密度", group: "粒子", min: 0, max: 2, step: 0.1, unit: "×" },
  },
};

const CHARGE_END = 0.42; // orb fully charged, muzzle flash
const IMPACT = 0.68; // lance reaches target
const TAIL_GONE = 0.16; // lance tail collapses into the target after impact

export function create(o) {
  const C = fit(o.palette, 8);
  const ACC = hex(o.accent ?? "#ff5a8c");
  const SMK = hex(o.smoke ?? "#5b6474");
  const DIST = o.distance ?? 216;
  const R = o.radius ?? 50;
  const G = o.ground ?? 26;
  const SPK = o.sparks ?? 1;
  const S = (o.seed ?? 11) * 23;
  const rng = new Rng(o.seed ?? 11);
  const [W, H] = meta.size;
  const [OX, OY] = meta.origin;
  const XMIN = -OX + 1, XMAX = W - OX - 2, YMIN = -OY + 1, YMAX = H - OY - 2;
  const cx = DIST; // explosion center x
  const ballCol = scale(SMK, 0.22);

  // ---- precomputed shapes
  const strands = [];
  for (let i = 0; i < 11; i++) {
    const side = i % 2 ? 1 : -1;
    strands.push({
      off: side * rng.range(1.5, 6.5),
      pos: rng.range(0.22, 0.86),
      len: rng.range(0.12, 0.3),
      h: rng.range(1.0, 2.2),
      ph: rng.range(0, TAU),
      fr: rng.range(18, 32),
      dark: side > 0 && rng.chance(0.5),
    });
  }

  const ribbons = [];
  for (let i = 0; i < 5; i++) {
    ribbons.push({
      rx: rng.range(0.95, 1.22),
      ry: rng.range(0.2, 0.38),
      y: lerp(-0.05, -0.7, i / 4) + rng.range(-0.06, 0.06),
      tilt: (i % 2 ? 1 : -1) * rng.range(0.12, 0.36),
      speed: rng.range(2.4, 4.2),
      span: rng.range(3.4, 4.8),
      ph: rng.range(0, TAU),
      w: rng.range(4.5, 8),
    });
  }

  const spikes = [];
  for (let i = 0; i < 24; i++) {
    const u = rng.next();
    // bias toward the sides (near-horizontal) like the reference's flung flame shards
    const side = rng.chance(0.5) ? -1 : 1;
    const elev = Math.pow(u, 2.1) * 1.3; // 0 = horizontal, up to ~83deg
    const ang = side < 0 ? -(Math.PI - elev) : -elev;
    spikes.push({
      ang: ang + rng.range(-0.05, 0.05),
      len: rng.range(12, 30),
      w: rng.range(1.6, 3.6),
      reach: rng.range(0.25, 0.75),
      delay: rng.range(0, 0.08),
      life: rng.range(0.55, 0.95),
    });
  }

  const groundTongues = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      groundTongues.push({
        side,
        y: -1 - i * 2.2 - rng.range(0, 1),
        len: rng.range(0.7, 1.15) * (side < 0 ? 1.15 : 0.8),
        h: rng.range(1.2, 2.4),
        ph: rng.range(0, TAU),
      });
    }
  }

  // ---- particles
  const inward = [];
  const embers = [];
  const puffs = [];
  let t = 0;
  let flashDone = false;
  let impactDone = false;

  function spawnInward() {
    const a = rng.range(0, TAU);
    const r = rng.range(13, 22);
    const sp = rng.range(55, 95);
    inward.push({ a, r, sp, hot: rng.chance(0.5) });
  }

  function spawnEmber(x, y, vx, vy, life, g = 90) {
    embers.push({ x, y, vx, vy, life, max: life, g, big: rng.chance(0.35), hot: rng.chance(0.5) });
  }

  function spawnPuff(x, y, vx, vy, r0, r1, life, a, delay = 0) {
    puffs.push({ x, y, vx, vy, r0, r1, life, max: life, a, delay });
  }

  function lanceHead(tt) {
    const fu = seg(tt, CHARGE_END + 0.02, IMPACT);
    return lerp(6, DIST - 5, ease.inQuad(fu) * 0.3 + fu * 0.7);
  }

  function lanceSpan(tt) {
    if (tt < CHARGE_END + 0.02 || tt > IMPACT + TAIL_GONE) return null;
    const hx = lanceHead(tt);
    const maxLen = Math.min(150, DIST * 0.68);
    if (tt <= IMPACT) {
      const len = Math.min(hx - 1, maxLen);
      return { hx, tail: hx - len, len };
    }
    const len0 = Math.min(hx - 1, maxLen);
    const k = ease.inQuad(seg(tt, IMPACT, IMPACT + TAIL_GONE));
    const tail = lerp(hx - len0, hx - 2, k);
    return { hx, tail, len: hx - tail };
  }

  // ---------------- charge orb
  function drawCharge(p) {
    if (t > CHARGE_END + 0.05) return;
    const u = seg(t, 0.02, CHARGE_END);
    const out = seg(t, CHARGE_END, CHARGE_END + 0.05);
    const a = clamp(u * 4) * (1 - out);
    if (a <= 0.02) return;

    // converging sparks
    for (const s of inward) {
      const x = Math.cos(s.a) * s.r, y = Math.sin(s.a) * s.r;
      const x2 = Math.cos(s.a) * (s.r + 3.5), y2 = Math.sin(s.a) * (s.r + 3.5);
      p.line(x2, y2, x, y, s.hot ? C[5] : C[3], a);
    }

    // spiral arcs closing in
    const pulse = 1 + 0.12 * Math.sin(t * 55);
    for (let k = 0; k < 3; k++) {
      const r = lerp(17, 7, ease.outQuad(u)) + k * 2.2;
      const a0 = t * 17 + (k * TAU) / 3;
      p.arc(0, 0, r, (q) => 1.8 * Math.sin(Math.PI * q), a0, a0 + 2.0, (q, v) => (v > 0.45 ? C[4] : C[2]), a);
    }

    // a hot diagonal flare streak through the orb (as in the reference's first frame)
    const fl = smooth(0.55, 0.95, u) * (1 - out);
    if (fl > 0.05) {
      const L = 13 * fl;
      p.line(-L * 0.55, L * 0.75, L * 0.55, -L * 0.75, C[5], a);
      p.line(-L * 0.3, L * 0.42, L * 0.3, -L * 0.42, C[7], a);
    }

    // orb
    const orbR = lerp(1.2, 5.6, ease.outQuad(u)) * pulse * (1 - out * 0.6);
    p.circle(0, 0, orbR + 1.4, C[2], a);
    p.circle(0, 0, orbR, C[4], a);
    p.circle(0, 0, orbR * 0.66, C[6], a);
    p.circle(0, 0, orbR * 0.32, C[7], a);
    p.glow(0, 0, 10 + orbR * 3, C[4], 0.32 * a);
  }

  // ---------------- muzzle flash star
  function star(p, x, y, rot, L1, L2, rin, col, a = 1) {
    const tips = [L1, L2, L1 * 0.72, L2 * 0.9];
    const pts = [];
    for (let i = 0; i < 4; i++) {
      const ta = rot + (i * Math.PI) / 2;
      pts.push([x + Math.cos(ta) * tips[i], y + Math.sin(ta) * tips[i]]);
      const ia = ta + Math.PI / 4;
      pts.push([x + Math.cos(ia) * rin, y + Math.sin(ia) * rin]);
    }
    p.poly(pts, col, a);
  }

  function drawFlash(p) {
    const f = seg(t, CHARGE_END, CHARGE_END + 0.2);
    if (f <= 0 || f >= 1) return;
    const s = f < 0.18 ? ease.outQuad(f / 0.18) : 1 - ease.inQuad((f - 0.18) / 0.82);
    if (s < 0.05) return;
    const rot = -0.68;
    const L1 = 40 * s, L2 = 13 * s;
    star(p, 0, 0, rot, L1 + 2, L2 + 2, 3.6 * s, ACC);
    star(p, 0, 0, rot, L1, L2, 3 * s, C[3]);
    star(p, 0, 0, rot, L1 * 0.78, L2 * 0.72, 2.4 * s, C[5]);
    star(p, 0, 0, rot, L1 * 0.5, L2 * 0.45, 1.8 * s, C[7]);
    // secondary thinner cross, rotated
    star(p, 0, 0, rot + 0.78, 12 * s, 6 * s, 1.4 * s, C[6], 0.9);
    p.circle(0, 0, 3.4 * s, C[7]);
    // short radial spark ticks
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * TAU + 0.3;
      const r0 = (10 + 18 * f) * (0.8 + 0.3 * ((i * 7) % 3)), r1 = r0 + 3 * s;
      p.line(Math.cos(ang) * r0, Math.sin(ang) * r0, Math.cos(ang) * r1, Math.sin(ang) * r1, i % 2 ? C[5] : C[3], s);
    }
    p.glow(0, 0, 34 * s, C[4], 0.55 * s);
    p.glow(0, 0, 14 * s, C[7], 0.4 * s);
  }

  // ---------------- flame lance
  function drawLance(p) {
    const sp = lanceSpan(t);
    if (!sp || sp.len < 2) return;
    const { hx, tail, len } = sp;
    const after = seg(t, IMPACT, IMPACT + TAIL_GONE);
    const thick = lerp(1, 0.55, after);

    // trailing flame strands (behind the lance body)
    for (const s of strands) {
      const bx = tail + len * s.pos;
      const sl = len * s.len * (0.75 + 0.25 * Math.sin(t * s.fr + s.ph));
      const y = s.off * thick + Math.sin(t * s.fr * 0.7 + s.ph) * 0.8;
      const hh = s.h * thick;
      const tipX = Math.max(tail, bx - sl);
      if (bx - tipX < 3) continue;
      const col = s.dark ? C[0] : C[2];
      p.tri(bx + 2, y - hh, bx + 2, y + hh, tipX, y + s.off * 0.25, col);
      p.tri(bx + 1, y - hh * 0.5, bx + 1, y + hh * 0.5, lerp(bx, tipX, 0.6), y, s.dark ? ACC : C[4]);
    }

    const MAXH = 6.4 * thick;
    const x0 = Math.floor(tail), x1 = Math.ceil(hx);
    for (let x = x0; x <= x1; x++) {
      const u = (x - tail) / Math.max(1, hx - tail);
      if (u < 0 || u > 1) continue;
      const h = MAXH * (u < 0.8 ? 0.22 + 0.78 * Math.pow(u / 0.8, 0.65) : Math.pow((1 - u) / 0.2, 0.85));
      if (h < 0.4) continue;
      const cy = noise(x * 0.06 - t * 26, S + 3) * 1.8 * (1 - u);
      const tailA = clamp(u / 0.22);
      for (let y = Math.floor(cy - h - 1); y <= Math.ceil(cy + h + 1); y++) {
        const q = (y - cy) / h;
        const aq = Math.abs(q);
        if (aq > 1) continue;
        const wave = noise2(x * 0.09 - t * 34, y * 0.45, S + 5);
        const heat = (1 - aq) * 1.05 + u * 0.62 + wave * 0.28 - 0.32 - (q > 0 ? 0.12 : 0);
        let col;
        if (heat > 1.06) col = C[7];
        else if (heat > 0.82) col = C[6];
        else if (heat > 0.62) col = C[5];
        else if (heat > 0.44) col = C[4];
        else if (heat > 0.27) col = C[3];
        else if (heat > 0.1) col = C[2];
        else col = q > 0 ? C[0] : C[1];
        if (tailA >= 1) p.px(x, y, col);
        else p.dot(x, y, col, tailA);
      }
    }
    p.glowLine(tail + len * 0.3, 0, hx, 0, 9, C[3], 0.22 * (1 - after));
    p.glow(hx - 4, 0, 14, C[5], 0.4 * (1 - after));
  }

  // ---------------- target ball
  function drawTarget(p) {
    if (!o.target || t >= IMPACT) return;
    const a = smooth(0, 0.12, t);
    p.circle(cx, 0, 5.2, ballCol, a);
    p.arc(cx, 0, 6.2, 1, -Math.PI, Math.PI, scale(SMK, 0.55), a);
    p.dot(cx - 2, -2, scale(SMK, 0.8), a);
    const sp = lanceSpan(t);
    if (sp && sp.hx > cx - 70) {
      const k = seg(sp.hx, cx - 70, cx - 6);
      p.arc(cx, 0, 5.2, 1.4, Math.PI * 0.7, Math.PI * 1.3, k > 0.6 ? C[4] : C[2], a * k);
    }
  }

  // ---------------- explosion
  function domeState(e) {
    const grow = ease.outExpo(seg(e, 0, 0.3));
    const rD = R * (0.14 + 0.86 * grow) * (1 + 0.07 * seg(e, 0.3, 1.5));
    const cool = seg(e, 0.48, 1.42);
    const fade = 1 - smooth(1.18, 1.62, e);
    const rS = rD * lerp(0.6, 1, fade);
    return { grow, rD: rS, cool, fade, cy: G - rS * 0.12 };
  }

  function drawShell(p, e, st) {
    const life = 1 - seg(e, 0.25, 1.05);
    if (life <= 0.01) return;
    const rs = st.rD * lerp(1.1, 1.34, seg(e, 0, 1.05));
    const a = 0.34 * life;
    const y0 = Math.floor(st.cy - rs), x0 = Math.floor(cx - rs), x1 = Math.ceil(cx + rs);
    for (let y = y0; y <= G; y++) {
      if (y < YMIN) continue;
      for (let x = x0; x <= x1; x++) {
        if (x > XMAX || x < XMIN) continue;
        const dx = x - cx, dy = y - st.cy;
        const d = Math.sqrt(dx * dx + dy * dy) / rs;
        if (d > 1) continue;
        if (d > 0.93) p.blend(x, y, C[3], Math.min(0.85, a * 2.2));
        else p.blend(x, y, C[2], a * (0.25 + 0.75 * d * d));
      }
    }
  }

  function ribbonPoints(rb, e, st) {
    const spread = 1 + 0.18 * seg(e, 0.3, 1.6);
    const rx = st.rD * rb.rx * spread;
    const ry = st.rD * rb.ry * spread;
    const oy = st.cy + st.rD * rb.y;
    const ca = Math.cos(rb.tilt), sa = Math.sin(rb.tilt);
    const s0 = rb.ph + rb.speed * e;
    const span = rb.span * lerp(0.55, 1, st.grow);
    const N = 46;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const s = s0 + span * u;
      const ex = Math.cos(s) * rx, ey = Math.sin(s) * ry;
      const x = cx + ex * ca - ey * sa;
      const y = oy + ex * sa + ey * ca;
      const w = rb.w * Math.pow(Math.sin(Math.PI * u), 0.7) * (0.6 + 0.4 * st.grow) * lerp(1, 0.5, st.cool) * (1 - smooth(0.85, 1.4, e));
      pts.push({ x, y, w, front: Math.sin(s) > 0 });
    }
    return pts;
  }

  function drawRibbons(p, e, st, front) {
    const outline = front ? C[1] : C[0];
    const body = front ? (st.cool > 0.55 ? C[2] : C[3]) : C[1];
    const hi = front ? (st.cool > 0.55 ? C[3] : C[5]) : C[2];
    const quad = (a, b, wa, wb, off, col) => {
      const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L, ny = dx / L;
      // extend a touch along the tangent so consecutive quads overlap (no seams)
      const ex = (dx / L) * 0.6, ey = (dy / L) * 0.6;
      const ax = a.x - ex + nx * off, ay = a.y - ey + ny * off;
      const bx = b.x + ex + nx * off, by = b.y + ey + ny * off;
      p.poly([
        [ax + nx * wa, ay + ny * wa],
        [bx + nx * wb, by + ny * wb],
        [bx - nx * wb, by - ny * wb],
        [ax - nx * wa, ay - ny * wa],
      ], col);
    };
    for (const rb of ribbons) {
      const pts = ribbonPoints(rb, e, st);
      for (const pass of [0, 1, 2]) {
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i];
          if (a.front !== front || b.front !== front) continue;
          if (Math.max(a.w, b.w) < 0.7 || a.y > G || b.y > G) continue;
          if (Math.min(a.x, b.x) < XMIN + 2 || Math.max(a.x, b.x) > XMAX - 2 || Math.min(a.y, b.y) < YMIN + 2) continue;
          if (pass === 0) quad(a, b, a.w * 0.5 + 1, b.w * 0.5 + 1, 0, outline);
          else if (pass === 1) quad(a, b, a.w * 0.5, b.w * 0.5, 0, body);
          else if (a.w > 3) quad(a, b, a.w * 0.14, b.w * 0.14, -a.w * 0.22, hi);
        }
      }
    }
  }

  function drawSpikes(p, e, st) {
    for (const s of spikes) {
      const le = e - s.delay;
      if (le <= 0 || le > s.life) continue;
      const k = le / s.life;
      const fly = ease.outCubic(seg(le, 0, 0.42));
      const r0 = st.rD * (0.82 + s.reach * fly);
      const len = s.len * (1 - Math.pow(k, 2)) * (0.4 + 0.6 * fly);
      if (len < 2) continue;
      const ca = Math.cos(s.ang), sa = Math.sin(s.ang);
      const bx = cx + ca * r0, by = st.cy + sa * r0;
      let tx = bx + ca * len, ty = by + sa * len;
      tx = clamp(tx, XMIN, XMAX);
      ty = clamp(ty, YMIN, G);
      if (by > G) continue;
      const w = s.w * (1 - k * 0.5);
      const nx = -sa * w, ny = ca * w;
      p.tri(bx + nx, by + ny, bx - nx, by - ny, tx, ty, k > 0.6 ? C[1] : C[2]);
      if (k < 0.65) {
        p.tri(bx + nx * 0.45, by + ny * 0.45, bx - nx * 0.45, by - ny * 0.45, lerp(bx, tx, 0.6), lerp(by, ty, 0.6), C[4]);
      }
    }
  }

  function drawGroundTongues(p, e, st) {
    const a = st.grow * st.fade * (1 - st.cool * 0.5);
    if (a <= 0.05) return;
    for (const g of groundTongues) {
      const L = st.rD * g.len * (0.85 + 0.15 * Math.sin(e * 14 + g.ph)) * (1 - st.cool * 0.4);
      const bx = cx + g.side * st.rD * 0.55;
      const tx = clamp(bx + g.side * L, XMIN, XMAX);
      const y = G + g.y;
      p.tri(bx, y - g.h, bx, y + g.h * 0.6, tx, y + 0.5, C[2], a);
      p.tri(bx, y - g.h * 0.5, bx, y + g.h * 0.3, lerp(bx, tx, 0.55), y, st.cool > 0.5 ? C[3] : C[5], a);
    }
  }

  function drawDome(p, e, st) {
    const { rD, cool, fade, cy } = st;
    if (rD < 1 || fade <= 0.01) return;
    const flashB = 1 - seg(e, 0, 0.22);
    const y0 = Math.floor(cy - rD * 1.06);
    const x0 = Math.floor(cx - rD * 1.06), x1 = Math.ceil(cx + rD * 1.06);
    const rimCol = mix(C[1], ACC, 0.3);
    for (let y = y0; y <= G; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx, dy = y - cy;
        const ang = Math.atan2(dy, dx);
        const edge = 1 + noise(ang * 4 + e * 3, S + 61) * 0.045;
        const d = Math.sqrt(dx * dx + dy * dy) / rD;
        if (d > edge) continue;
        const n = noise2(dx * 0.075 + e * 2, dy * 0.075 - e * 4, S + 31);
        const swirl = Math.sin(ang * 2 + d * 5 - e * 7 + n * 2.6);
        const band = smooth(0.5, 0.85, swirl) * smooth(0.3, 0.75, d);
        let heat = 1.5 - d * 1.05 + (dy / rD) * 0.3 + n * 0.26 - band * 0.5 - cool * 0.95 + flashB * 0.7;
        let col;
        if (d > edge - 0.06) col = cool > 0.6 ? C[0] : rimCol;
        else if (d > edge - 0.13 && cool < 0.75) col = C[3];
        else if (heat > 1.02) col = C[7];
        else if (heat > 0.8) col = C[6];
        else if (heat > 0.6) col = C[5];
        else if (heat > 0.42) col = C[4];
        else if (heat > 0.25) col = C[3];
        else if (heat > 0.06) col = C[2];
        else if (heat > -0.14) col = C[1];
        else col = C[0];
        if (fade >= 0.999) p.px(x, y, col);
        else p.dot(x, y, col, fade * (1.15 - d * 0.35));
      }
    }
    const lk = (1 - cool * 0.85) * fade;
    p.glow(cx, cy, Math.min(rD * 1.5, 70), C[4], 0.32 * lk);
    p.glow(cx, G - 4, rD * 0.9, C[6], 0.22 * lk);
  }

  function drawImpactFlash(p, e) {
    if (e < 0 || e > 0.12) return;
    const k = e / 0.12;
    const r = lerp(7, 24, ease.outQuad(k));
    p.circle(cx, 0, r, C[6], 1 - k * 0.5);
    p.circle(cx, 0, r * 0.7, C[7]);
    p.glow(cx, 0, r * 2.4, C[6], 0.7 * (1 - k));
  }

  function drawGroundLine(p, e, st) {
    const a = st.grow * st.fade * (1 - st.cool * 0.7);
    if (a <= 0.05) return;
    const half = Math.min(st.rD * 1.3, XMAX - cx);
    p.line(cx - half, G, cx + half, G, (u) => (Math.abs(u - 0.5) < 0.22 ? C[5] : Math.abs(u - 0.5) < 0.36 ? C[3] : C[1]), a);
  }

  function drawEmbers(p) {
    for (const s of embers) {
      const k = clamp(s.life / s.max);
      const a = clamp(k * 2);
      const col = s.hot && k > 0.5 ? C[5] : k > 0.35 ? C[3] : C[1];
      if (s.big) {
        p.line(s.x - s.vx * 0.02, s.y - s.vy * 0.02, s.x, s.y, C[2], a);
        p.dot(s.x, s.y, col, a);
        p.dot(s.x + 1, s.y, col, a);
      } else p.dot(s.x, s.y, col, a);
    }
  }

  function drawPuffs(p) {
    for (const q of puffs) {
      if (q.delay > 0) continue;
      const k = 1 - q.life / q.max;
      const r = lerp(q.r0, q.r1, ease.outCubic(k));
      const a = q.a * (1 - smooth(0.45, 1, k)) * smooth(0, 0.12, k);
      if (a <= 0.01) continue;
      const lit = clamp(1 - k * 1.6);
      p.disc(q.x, q.y, r, (d, ang) => (ang < -0.4 && d > 0.35 ? mix(scale(SMK, 1.35), C[3], lit * 0.6) : SMK), (d) => a * (1 - d * d * 0.6));
    }
  }

  return {
    update(dt) {
      t += dt;

      if (t < CHARGE_END) {
        if (rng.chance(dt * 46)) spawnInward();
      }
      for (let i = inward.length - 1; i >= 0; i--) {
        const s = inward[i];
        s.r -= s.sp * dt;
        if (s.r < 3) inward.splice(i, 1);
      }

      if (!flashDone && t >= CHARGE_END) {
        flashDone = true;
        inward.length = 0;
        // recoil dust behind the shooter
        for (let i = 0; i < 6; i++) {
          spawnPuff(rng.range(-12, -4), G - rng.range(0, 2), -rng.range(14, 32), -rng.range(2, 8), rng.range(1.5, 3), rng.range(3.5, 5.5), rng.range(0.55, 0.85), 0.45, i * 0.02);
        }
        for (let i = 0; i < Math.round(10 * SPK); i++) {
          const a = rng.range(-1.2, 0.6);
          const v = rng.range(50, 120);
          spawnEmber(2, 0, Math.cos(a) * v, Math.sin(a) * v, rng.range(0.15, 0.35), 60);
        }
      }

      // embers shed from the flying lance head
      if (t > CHARGE_END + 0.03 && t < IMPACT) {
        const hx = lanceHead(t);
        if (rng.chance(dt * 60 * SPK)) {
          spawnEmber(hx - rng.range(4, 20), rng.range(-4, 4), -rng.range(10, 50), rng.range(-30, 25), rng.range(0.18, 0.36), 50);
        }
      }

      if (!impactDone && t >= IMPACT) {
        impactDone = true;
        for (let i = 0; i < Math.round(46 * SPK); i++) {
          const a = -rng.range(0.05, Math.PI - 0.05);
          const v = rng.range(60, 175);
          const r0 = rng.range(4, R * 0.5);
          spawnEmber(cx + Math.cos(a) * r0, G - R * 0.3 + Math.sin(a) * r0 * 0.6, Math.cos(a) * v, Math.sin(a) * v, rng.range(0.5, 1.05), 95);
        }
        for (let i = 0; i < 16; i++) {
          const side = i % 2 ? 1 : -1;
          spawnPuff(
            cx + side * rng.range(R * 0.4, R * 1.0),
            G - rng.range(1, 5),
            side * rng.range(14, 40),
            -rng.range(2, 9),
            rng.range(3, 5),
            rng.range(7, 11),
            rng.range(1.0, 1.45),
            0.4,
            rng.range(0.05, 0.2)
          );
        }
      }

      for (let i = embers.length - 1; i >= 0; i--) {
        const s = embers[i];
        s.life -= dt;
        if (s.life <= 0) { embers.splice(i, 1); continue; }
        s.vx *= Math.exp(-1.8 * dt);
        s.vy += s.g * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.y > G || s.x < XMIN || s.x > XMAX || s.y < YMIN) embers.splice(i, 1);
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const q = puffs[i];
        if (q.delay > 0) { q.delay -= dt; continue; }
        q.life -= dt;
        if (q.life <= 0) { puffs.splice(i, 1); continue; }
        q.vx *= Math.exp(-1.6 * dt);
        q.vy *= Math.exp(-1.2 * dt);
        q.x += q.vx * dt;
        q.y += q.vy * dt;
      }
    },

    drawBack(p) {
      if (t >= meta.duration - 1e-6) return;
      const e = t - IMPACT;
      if (e >= 0) {
        const st = domeState(e);
        drawShell(p, e, st);
      }
    },

    draw(p) {
      if (t >= meta.duration - 1e-6) return;
      drawTarget(p);
      drawCharge(p);
      drawLance(p);
      drawFlash(p);

      const e = t - IMPACT;
      if (e >= 0) {
        const st = domeState(e);
        drawSpikes(p, e, st);
        drawRibbons(p, e, st, false);
        drawGroundTongues(p, e, st);
        drawDome(p, e, st);
        drawRibbons(p, e, st, true);
        drawGroundLine(p, e, st);
        drawImpactFlash(p, e);
      }
      drawEmbers(p);
      drawPuffs(p);
    },
  };
}

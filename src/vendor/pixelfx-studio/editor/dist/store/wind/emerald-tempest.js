import {
  Rng,
  fit,
  clamp,
  lerp,
  seg,
  smooth,
  ease,
  TAU,
  hex,
  mix,
  scale,
  sparkle,
} from "pixelfx";

export const meta = {
  name: "翡翠疾风炮",
  desc: "翠绿风能先在前方聚成烟雾光球，随即膨胀为缠绕白色风刃与青绿光带的旋转风涡并闪耀中心星芒；紧接着纵向压缩成高密度椭圆能量透镜，最终向前轰出夹杂白色疾风刃与青灰气流的宽幅风暴洪流，伴随竖向翠绿冲击环、后坐力风盾、地面裂纹与飞溅碎岩，收束消散。",
  tags: ["store", "wind", "beam", "cannon", "vortex", "emerald", "tempest", "one-shot"],
  size: [320, 152],
  origin: [82, 82],
  duration: 2.6,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: [
      "#1a2b1f",
      "#2f4d28",
      "#4e7a2b",
      "#76b32d",
      "#a3e234",
      "#c9f848",
      "#e8ff8c",
      "#ffffff",
    ],
    mist: "#6a7d72",
    rock: "#343b48",
    length: 220,
    width: 35,
    ground: 38,
    debris: 1,
    sparks: 1,
    seed: 13,
  },
  schema: {
    mist: { label: "风雾气流色", group: "颜色" },
    rock: { label: "裂地碎岩色", group: "颜色" },
    length: { label: "洪流射程", group: "形态", min: 140, max: 226, step: 4, unit: "px" },
    width: { label: "洪流半宽", group: "形态", min: 20, max: 42, step: 1, unit: "px" },
    ground: { label: "地面高度", group: "形态", min: 24, max: 46, step: 1, unit: "px" },
    debris: { label: "碎岩密度", group: "粒子", min: 0, max: 2, step: 0.1, unit: "×" },
    sparks: { label: "星火密度", group: "粒子", min: 0, max: 2, step: 0.1, unit: "×" },
  },
};

// 5-stage choreography matching the 4 reference panels + clean dissipation
const T_ORB_END = 0.40;       // Panel 1 (top-right): small nascent glowing wind orb in mist
const T_VORTEX_END = 1.02;    // Panel 2 (top-left): large swirling vortex sphere + white wind arcs + central star
const T_COMPRESS_END = 1.30;  // Panel 3 (bottom-left): tight vertical elliptical compression lens
const T_BLAST_HOLD = 2.12;    // Panel 4 (bottom-right): massive horizontal wind torrent + lime rings + recoil dome + cracks
const T_BEAM_END = 2.46;      // Wind torrent thins and streaks out cleanly before duration=2.6

/** Tapered curved crescent / wind-slash ribbon around (cx, cy). */
function drawTaperedArc(p, cx, cy, rx, ry, a0, a1, maxW, col, alpha = 1, steps = 14, tilt = 0) {
  if (alpha <= 0.02 || maxW < 0.4 || Math.abs(a1 - a0) < 0.05) return;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const outer = [];
  const inner = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = lerp(a0, a1, u);
    const taper = Math.sin(u * Math.PI);
    const w = maxW * Math.pow(taper, 0.7);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const ox = (rx + w * 0.5) * ca;
    const oy = (ry + w * 0.5) * sa;
    const ix = Math.max(0.5, rx - w * 0.5) * ca;
    const iy = Math.max(0.5, ry - w * 0.5) * sa;
    outer.push([cx + ox * ct - oy * st, cy + ox * st + oy * ct]);
    inner.push([cx + ix * ct - iy * st, cy + ix * st + iy * ct]);
  }
  p.poly(outer.concat(inner.reverse()), col, alpha);
}

/** Crisp 1-2px elliptical ring. */
function drawEllipseRing(p, cx, cy, rx, ry, col, alpha = 1, thick = 1, steps = 30) {
  if (alpha <= 0.02 || rx < 0.8 || ry < 0.8) return;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * TAU;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  p.polyline(pts, col, alpha);
  if (thick > 1.3) {
    const pts2 = [];
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * TAU;
      pts2.push([cx + Math.cos(a) * (rx - 1), cy + Math.sin(a) * (ry - 0.8)]);
    }
    p.polyline(pts2, col, alpha * 0.85);
  }
}

/** Sharp tapered horizontal wind blade / ribbon (4-vertex solid cel-shaded polygon, ultra-fast). */
function drawWindRibbon(p, x0, x1, y0, y1, halfH, col, alpha = 1, peakAt = 0.36) {
  if (alpha <= 0.02 || x1 - x0 < 3 || halfH < 0.4) return;
  const xm = lerp(x0, x1, peakAt);
  const ym = lerp(y0, y1, peakAt);
  p.poly(
    [
      [x0, y0],
      [xm, ym - halfH],
      [x1, y1],
      [xm, ym + halfH],
    ],
    col,
    alpha
  );
}

/** Angular dark rock/earth chunk kicked back by the blast. */
function drawDebrisChunk(p, x, y, r, angle, darkCol, midCol, rimCol, a) {
  if (a <= 0.02 || r < 0.9) return;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const pts = [
    [x + r * 1.15 * ca, y + r * 1.15 * sa],
    [x - r * 0.25 * ca - r * 0.92 * sa, y - r * 0.25 * sa + r * 0.92 * ca],
    [x - r * 1.05 * ca - r * 0.18 * sa, y - r * 1.05 * sa + r * 0.18 * ca],
    [x - r * 0.35 * ca + r * 0.85 * sa, y - r * 0.35 * sa - r * 0.85 * ca],
    [x + r * 0.65 * ca + r * 0.6 * sa, y + r * 0.65 * sa - r * 0.6 * ca],
  ];
  p.poly(pts, darkCol, a);
  const inner = pts.map(([px, py]) => [lerp(x, px, 0.58), lerp(y, py, 0.58)]);
  p.poly(inner, midCol, a);
  if (rimCol) {
    p.px(x + r * 0.7 * ca, y + r * 0.7 * sa, rimCol);
    p.px(x + r * 0.45 * ca - r * 0.3 * sa, y + r * 0.45 * sa + r * 0.3 * ca, rimCol);
  }
}

export function create(o) {
  const C = fit(o.palette, 8);
  const MIST = hex(o.mist ?? "#6a7d72");
  const MIST_DEEP = scale(MIST, 0.44);
  const MIST_DARK = scale(MIST, 0.66);
  const MIST_LIGHT = mix(MIST, C[6], 0.34);
  const MIST_PALE = mix(MIST, C[7], 0.55);
  const ROCK = hex(o.rock ?? "#343b48");
  const ROCK_MID = mix(ROCK, MIST_LIGHT, 0.28);
  const ROCK_DARK = scale(ROCK, 0.55);

  const BLEN = clamp(o.length ?? 220, 120, 226);
  const BHALF = clamp(o.width ?? 35, 18, 42);
  const G = clamp(o.ground ?? 38, 22, 46);
  const DEB = o.debris ?? 1;
  const SPK = o.sparks ?? 1;
  const SEED = o.seed ?? 13;
  const R = new Rng(SEED);

  const [W, H] = meta.size;
  const [OX, OY] = meta.origin;
  const XMIN = -OX + 2;
  const XMAX = W - OX - 3;
  const YMIN = -OY + 2;
  const YMAX = H - OY - 3;

  // Swirling white outer wind arcs for Panel 2 vortex
  const whiteArcs = [
    { rMul: 1.06, ryMul: 0.94, a0: -2.65, span: 1.85, w: 4.4, speed: 5.4, tilt: -0.2 },
    { rMul: 1.02, ryMul: 0.96, a0: 0.3, span: 2.2, w: 4.8, speed: 5.0, tilt: 0.14 },
    { rMul: 0.94, ryMul: 0.86, a0: 1.75, span: 1.45, w: 2.8, speed: 6.2, tilt: -0.32 },
    { rMul: 1.13, ryMul: 1.02, a0: -0.95, span: 1.4, w: 2.4, speed: 4.5, tilt: 0.26 },
  ];

  // Vibrant lime inner swirling ribbons for Panel 2 vortex
  const limeArcs = [
    { rMul: 0.78, ryMul: 0.62, a0: -2.2, span: 2.45, w: 3.4, speed: 6.8, tilt: -0.28 },
    { rMul: 0.72, ryMul: 0.56, a0: 0.9, span: 2.25, w: 2.9, speed: 7.4, tilt: 0.34 },
    { rMul: 0.56, ryMul: 0.48, a0: -0.6, span: 1.9, w: 2.2, speed: -5.8, tilt: -0.15 },
  ];

  // Orbiting motes during Orb & Vortex phases
  const orbitMotes = [];
  for (let i = 0; i < 20; i++) {
    orbitMotes.push({
      ang: R.range(0, TAU),
      rad: R.range(0.55, 1.32),
      spd: R.range(2.2, 5.2) * (R.chance(0.85) ? 1 : -1),
      size: R.chance(0.35) ? 2 : 1,
      ph: R.range(0, TAU),
      bright: R.chance(0.5),
    });
  }

  // Broad cel-shaded sage-green atmospheric wind-stream channels (fast solid polygons!)
  const mistStreams = [];
  for (let i = 0; i < 6; i++) {
    const v = (i / 5) * 2 - 1;
    mistStreams.push({
      y0: v * 0.72,
      y1: v * 1.02 + R.range(-0.06, 0.06),
      h: R.range(6.8, 10.6),
      spd: R.range(260, 420),
      len: R.range(0.55, 0.92),
      ph: R.range(0, 1),
      shade: Math.abs(v) > 0.55 ? 0 : i % 3 === 0 ? 2 : 1,
    });
  }

  // Bold sweeping white & pale-cream wind-stream ribbons (iconic high-contrast streaks of bottom-right panel!)
  const whiteStreams = [];
  for (let i = 0; i < 9; i++) {
    const v = (i / 8) * 2 - 1;
    const isCore = Math.abs(v) < 0.52;
    whiteStreams.push({
      v,
      y0: v * (isCore ? 0.42 : 0.76),
      y1: v * (isCore ? 0.72 : 1.0) + R.range(-0.05, 0.05),
      h: isCore ? R.range(4.0, 6.8) : R.range(2.0, 3.8),
      spd: R.range(380, 600),
      len: R.range(0.42, 0.76),
      ph: R.range(0, 1),
      tier: isCore ? (R.chance(0.7) ? 2 : 1) : R.chance(0.35) ? 0 : 1, // 2=pure white, 1=pale cream, 0=lime accent
    });
  }

  // Jagged ground crack segments radiating along y = G
  const cracks = [];
  const crackSpecs = [
    [-2, 0, -26, 2.5, -52, 1.0],
    [-6, 1, -22, -2.5, -42, -1.5],
    [2, 0, 16, 2.2, 32, 0.8],
    [0, 1, -14, 3.8, -36, 4.5],
    [6, 0.5, 22, -1.8, 38, -0.5],
    [-16, 1, -30, 4.2, -48, 5.2],
  ];
  for (const [x0, y0, x1, y1, x2, y2] of crackSpecs) {
    cracks.push([
      [x0, G + y0],
      [x1 + R.range(-2, 2), G + y1 + R.range(-1, 1)],
      [x2 + R.range(-2, 2), G + y2 + R.range(-1, 1)],
    ]);
  }

  const chunks = [];
  const sparks = [];
  const wisps = [];

  function spawnChunk(burst = false) {
    const maxLife = Math.max(0.12, meta.duration - 0.08 - t);
    if (maxLife <= 0.14) return;
    const life = Math.min(maxLife, R.range(0.4, 0.72));
    chunks.push({
      x: R.range(-26, 10),
      y: G - R.range(0, 4),
      vx: -R.range(burst ? 44 : 24, burst ? 105 : 72),
      vy: -R.range(burst ? 52 : 28, burst ? 110 : 72),
      r: R.range(burst ? 2.6 : 1.9, burst ? 4.8 : 3.8),
      a: R.range(0, TAU),
      va: R.range(-9, 9),
      life,
      max: life,
    });
  }

  function spawnMuzzleSpark(burst = false) {
    const maxLife = Math.max(0.08, meta.duration - 0.06 - t);
    if (maxLife <= 0.1) return;
    const life = Math.min(maxLife, R.range(0.18, 0.42));
    const ang = R.range(-1.45, 1.45);
    const sp = R.range(burst ? 75 : 42, burst ? 185 : 130);
    const back = R.chance(0.35) ? -1 : 1;
    sparks.push({
      x: R.range(-8, 12),
      y: R.range(-20, 20),
      vx: back * Math.cos(ang) * sp * (back < 0 ? 0.55 : 1.15),
      vy: Math.sin(ang) * sp * 0.8,
      life,
      max: life,
      size: R.chance(0.45) ? 2 : 1,
      hot: R.chance(0.55),
    });
  }

  function spawnBeamSpark() {
    const maxLife = Math.max(0.08, meta.duration - 0.06 - t);
    if (maxLife <= 0.1) return;
    const life = Math.min(maxLife, R.range(0.14, 0.32));
    const x = R.range(10, BLEN * 0.72);
    const spread = lerp(BHALF * 0.5, BHALF * 0.95, x / BLEN);
    sparks.push({
      x,
      y: R.range(-spread, spread),
      vx: R.range(160, 290),
      vy: R.range(-24, 24),
      life,
      max: life,
      size: R.chance(0.35) ? 2 : 1,
      hot: R.chance(0.6),
    });
  }

  function spawnDecayWisp() {
    const maxLife = Math.max(0.08, meta.duration - 0.06 - t);
    if (maxLife <= 0.1) return;
    const life = Math.min(maxLife, R.range(0.16, 0.3));
    wisps.push({
      x: R.range(4, BLEN * 0.7),
      y: R.range(-BHALF * 0.6, BHALF * 0.6),
      vx: R.range(130, 230),
      vy: R.range(-8, 8),
      len: R.range(18, 42),
      h: R.range(1.4, 3.2),
      life,
      max: life,
      white: R.chance(0.62),
    });
  }

  let t = 0;
  let blastBurstDone = false;

  /** Panel 1: Small glowing yellow-green orb inside a soft swirling sage-grey wind cloud */
  function drawNascentOrb(p, u) {
    const grow = ease.outBack(clamp(u * 1.45));
    const rMist = lerp(2.5, 13.5, clamp(grow));
    const rCore = lerp(1.5, 4.4, ease.outCubic(u));

    for (let i = 0; i < 3; i++) {
      const a = t * 3.4 + (i * TAU) / 3;
      p.disc(
        Math.cos(a) * rMist * 0.24,
        Math.sin(a) * rMist * 0.22,
        rMist * (0.78 + 0.12 * Math.sin(t * 7 + i)),
        MIST,
        0.38 * clamp(u * 2)
      );
    }

    drawTaperedArc(p, 0, 0, rMist * 0.92, rMist * 0.82, t * 4.5, t * 4.5 + 2.4, 2.0, MIST_LIGHT, 0.8 * clamp(u * 2), 12, -0.2);

    p.circle(0, 0, rCore * 1.15, C[4]);
    p.circle(0, 0, rCore * 0.75, C[6]);
    p.circle(0, 0, Math.max(1, rCore * 0.4), C[7]);
    if (u > 0.15) {
      const tickLen = rCore + 2.8;
      for (let i = 0; i < 6; i++) {
        const a = t * 2.2 + (i * TAU) / 6;
        p.line(Math.cos(a) * (rCore * 0.8), Math.sin(a) * (rCore * 0.8), Math.cos(a) * tickLen, Math.sin(a) * tickLen, C[5], 0.85);
      }
    }

    p.glow(0, 0, rMist * 1.4, C[4], 0.26 * clamp(u * 1.5));
  }

  /** Panel 2: Large swirling emerald wind vortex with white wind arcs, lime ribbons & central star cross */
  function drawVortexSphere(p, u) {
    const swell = ease.outCubic(clamp(u * 1.65));
    const R0 = lerp(13.5, 34, swell);
    const rad = R0 * (1 + 0.035 * Math.sin(t * 22));

    p.disc(0, 0, rad * 0.78, MIST, 0.44);
    p.disc(Math.cos(t * 4) * 3, Math.sin(t * 4) * 2.5, rad * 0.54, MIST_LIGHT, 0.22);

    for (const arc of limeArcs) {
      const a0 = arc.a0 + t * arc.speed;
      drawTaperedArc(p, 0, 0, rad * arc.rMul, rad * arc.ryMul, a0, a0 + arc.span, arc.w * (0.65 + 0.35 * swell), C[4], 0.94, 14, arc.tilt);
      drawTaperedArc(p, 0, 0, rad * arc.rMul, rad * arc.ryMul, a0 + 0.25, a0 + arc.span - 0.25, arc.w * 0.44 * (0.65 + 0.35 * swell), C[5], 0.88, 10, arc.tilt);
    }

    for (const arc of whiteArcs) {
      const a0 = arc.a0 + t * arc.speed;
      drawTaperedArc(p, 0, 0, rad * arc.rMul, rad * arc.ryMul, a0, a0 + arc.span, arc.w * (0.6 + 0.4 * swell), C[7], 0.98, 16, arc.tilt);
    }

    const slashAng = -0.68 + Math.sin(t * 7) * 0.06;
    const slashLen = rad * 0.78 * swell;
    const cs = Math.cos(slashAng);
    const ss = Math.sin(slashAng);
    p.line(-cs * slashLen, -ss * slashLen, cs * slashLen, ss * slashLen, C[5], 0.95);
    p.line(-ss * slashLen * 0.72, cs * slashLen * 0.72, ss * slashLen * 0.72, -cs * slashLen * 0.72, C[5], 0.9);

    const starArm = lerp(7, 16, swell) * (0.9 + 0.14 * Math.sin(t * 28));
    sparkle(p, 0, 0, starArm, C[6], C[4], 0.34);
    p.circle(0, 0, lerp(2.5, 4.4, swell), C[5]);
    p.circle(0, 0, lerp(1.5, 2.3, swell), C[7]);

    for (const m of orbitMotes) {
      const a = m.ang + t * m.spd;
      const rr = rad * m.rad;
      const mx = Math.cos(a) * rr;
      const my = Math.sin(a) * rr * 0.92;
      const tw = 0.55 + 0.45 * Math.sin(t * 14 + m.ph);
      if (tw < 0.25) continue;
      p.px(mx, my, m.bright ? C[6] : C[4]);
      if (m.size > 1) p.px(mx + 1, my, C[4]);
    }

    p.glow(0, 0, rad * 1.1, C[4], 0.28);
  }

  /** Panel 3: Smooth implosion from vortex sphere into tight vertical elliptical compression lens */
  function drawCompressionLens(p, u) {
    const snap = ease.outQuart(u);
    const rx = lerp(33, 6.8, snap);
    const ry = lerp(32, 22, snap);
    const vib = Math.sin(t * 75) * 0.8 * u;

    // Collapsing translucent mist core (smoothly bridges Panel 2 -> Panel 3 without popping!)
    const mistA = lerp(0.42, 0.15, snap);
    p.disc(0, 0, Math.max(4, rx * 0.78), MIST, mistA);

    // Collapsing swirling vortex arcs during early compression (u < 0.55)
    if (u < 0.55) {
      const collapseFade = 1 - smooth(0.15, 0.55, u);
      for (const arc of whiteArcs) {
        const a0 = arc.a0 + t * (arc.speed * 1.6);
        drawTaperedArc(p, 0, 0, rx * arc.rMul, ry * arc.ryMul, a0, a0 + arc.span, arc.w * collapseFade, C[7], collapseFade, 14, arc.tilt * (1 - snap));
      }
      for (const arc of limeArcs) {
        const a0 = arc.a0 + t * (arc.speed * 1.6);
        drawTaperedArc(p, 0, 0, rx * arc.rMul, ry * arc.ryMul, a0, a0 + arc.span, arc.w * collapseFade, C[4], collapseFade, 12, arc.tilt * (1 - snap));
      }
    }

    // Crisp concentric white & lime vertical elliptical rings (appear smoothly as it compresses)
    const ringIn = smooth(0.08, 0.4, u);
    drawEllipseRing(p, vib, 0, rx * 1.05, ry * 1.04, C[7], 0.98 * ringIn, 1.6, 28);
    drawEllipseRing(p, -vib * 0.5, 0, rx * 0.72, ry * 0.82, C[5], 0.95 * ringIn, 1.2, 24);
    drawEllipseRing(p, 0, 0, rx * 1.32, ry * 1.18, MIST_LIGHT, 0.55 * ringIn * (1 - u * 0.35), 1, 26);

    drawTaperedArc(p, 0, 0, rx * 1.02, ry * 1.0, -1.15, 1.15, 2.5 * ringIn, C[7], 0.95 * ringIn, 12, 0);
    drawTaperedArc(p, 0, 0, rx * 1.02, ry * 1.0, Math.PI - 1.15, Math.PI + 1.15, 2.5 * ringIn, C[7], 0.95 * ringIn, 12, 0);

    // Dense blazing lime-yellow core
    const coreRx = lerp(4.6, 4.0, snap);
    const coreRy = lerp(4.6, 9.0, snap);
    p.ellipse(0, 0, coreRx * 1.35, coreRy * 1.15, C[4]);
    p.ellipse(0, 0, coreRx * 0.95, coreRy * 0.82, C[6]);
    p.ellipse(0, 0, coreRx * 0.52, coreRy * 0.48, C[7]);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + t * 3.2;
      const dist = lerp(28, 8, (u * 1.8 + i * 0.17) % 1);
      const sx = Math.cos(a) * dist;
      const sy = Math.sin(a) * dist * 0.75;
      p.line(sx, sy, sx * 0.62, sy * 0.62, C[5], 0.85 * u);
    }

    p.glow(0, 0, lerp(28, 22, snap), C[5], 0.36 + 0.14 * u);
  }

  /** Panel 4: Truly translucent curved green recoil wind-shield behind the muzzle (fast, zero checkerboard!) */
  function drawRecoilDome(p, power, fade) {
    if (power <= 0.02 || fade <= 0.02) return;
    const alpha = power * fade;
    const domeR = lerp(24, 36, power);
    const domeRy = lerp(30, 46, power);

    const yLim = Math.ceil(domeRy);
    for (let y = -yLim; y <= yLim; y += 2) {
      const v = y / domeRy;
      const v2 = v * v;
      if (v2 >= 0.98) continue;
      const curve = Math.sqrt(1 - v2);
      const xOuter = -4 - domeR * curve;
      const thick = (9 + 8 * curve) * power;
      const xInner = Math.min(-2, xOuter + thick);
      const ix0 = Math.max(XMIN, Math.floor(xOuter));
      const ix1 = Math.ceil(xInner);
      for (let x = ix0; x <= ix1; x += 2) {
        const q = (x - xOuter) / Math.max(1, xInner - xOuter);
        const a = 0.36 * alpha * (1 - q * 0.82) * (0.4 + 0.6 * curve);
        if (a <= 0.02) continue;
        const col = q < 0.24 ? C[4] : C[3];
        p.blend(x, y, col, a);
        if (x + 1 <= ix1) p.blend(x + 1, y, col, a);
        if (y + 1 <= yLim) {
          p.blend(x, y + 1, col, a);
          if (x + 1 <= ix1) p.blend(x + 1, y + 1, col, a);
        }
      }
    }

    drawTaperedArc(p, -4, 0, domeR, domeRy, Math.PI * 0.58, Math.PI * 1.42, 2.4 * power, C[4], 0.85 * alpha, 14, 0);
    drawTaperedArc(p, -10, 0, domeR * 1.15, domeRy * 1.05, Math.PI * 0.66, Math.PI * 1.34, 1.4 * power, MIST_LIGHT, 0.55 * alpha, 12, 0);
  }

  /**
   * Panel 4: Massive cel-shaded horizontal wind torrent.
   * Layered dark/mid sage-green wind channels + bold sweeping white wind-blades (zero checkerboard, fast!).
   */
  function drawWindTorrent(p, reach, widthScale, fade) {
    const len = BLEN * reach;
    if (len < 8 || widthScale <= 0.05 || fade <= 0.04) return;
    const halfH0 = BHALF * 0.44 * widthScale;
    const halfH1 = BHALF * 1.08 * widthScale;
    const xEnd = Math.min(XMAX, len);
    // Keep solid cel-shaded polygons crisp (no Bayer checkerboard on decay — taper thickness & drop outer bands instead!)
    const w1 = Math.sin(t * 26) * 0.06;
    const w2 = Math.cos(t * 31) * 0.06;

    // 1. Deep sage-green atmospheric outer wind envelope (dynamic multi-tip right silhouette)
    if (fade > 0.32) {
      const xMid = xEnd * 0.74;
      p.poly(
        [
          [2, -halfH0 * 0.9],
          [xMid, -halfH1 * 0.94],
          [xEnd * (0.94 + w1), -halfH1 * 0.56],
          [xEnd * (0.84 - w2), -halfH1 * 0.22],
          [xEnd, 0],
          [xEnd * (0.86 + w2), halfH1 * 0.26],
          [xEnd * (0.94 - w1), halfH1 * 0.58],
          [xMid, halfH1 * 0.94],
          [2, halfH0 * 0.9],
        ],
        MIST_DEEP,
        1
      );
    }

    // 2. Fast-scrolling cel-shaded sage-green wind-current lanes (creates the iconic streaky air channels!)
    for (let i = 0; i < mistStreams.length; i++) {
      if (fade < 0.55 && i % 2 === 1) continue;
      const b = mistStreams[i];
      const cyclePos = (t * (b.spd / BLEN) + b.ph) % 1.35;
      const x0 = clamp((cyclePos - b.len) * len, 2, xEnd - 6);
      const x1 = clamp(cyclePos * len, 10, xEnd);
      if (x1 - x0 < 14) continue;
      const u0 = x0 / Math.max(1, len);
      const u1 = x1 / Math.max(1, len);
      const y0 = b.y0 * lerp(halfH0, halfH1, Math.pow(u0, 0.7));
      const y1 = b.y1 * lerp(halfH0, halfH1, Math.pow(u1, 0.7));
      const col = b.shade === 0 ? MIST_DARK : b.shade === 1 ? MIST : MIST_LIGHT;
      drawWindRibbon(p, x0, x1, y0, y1, b.h * widthScale * 0.58 * clamp(fade * 1.4), col, 1, 0.35);
    }

    // 3. Persistent bright white-to-pale-cream muzzle blast fan shooting out of (0, 0) (SOLID, zero checkerboard!)
    const coneLen = Math.min(xEnd * 0.76, 148) * (0.4 + 0.6 * fade);
    if (coneLen > 12 && fade > 0.16) {
      const cH = halfH0 * 1.15 * clamp(fade * 1.3);
      if (fade > 0.35) {
        p.poly(
          [
            [0, -cH * 0.52],
            [coneLen * 0.45, -cH * 1.02],
            [coneLen, -cH * 0.32],
            [coneLen * 0.76, 0],
            [coneLen, cH * 0.32],
            [coneLen * 0.45, cH * 1.02],
            [0, cH * 0.52],
          ],
          MIST_PALE,
          1
        );
      }
      p.poly(
        [
          [0, -cH * 0.34],
          [coneLen * 0.36, -cH * 0.62],
          [coneLen * 0.85, -cH * 0.14],
          [coneLen * 0.65, 0],
          [coneLen * 0.85, cH * 0.14],
          [coneLen * 0.36, cH * 0.62],
          [0, cH * 0.34],
        ],
        C[7],
        1
      );
    }

    // 4. Bold, sweeping high-contrast crisp white & pale-cream wind-slash ribbons (signature bottom-right look!)
    for (let i = 0; i < whiteStreams.length; i++) {
      if (fade < 0.45 && i % 2 === 0) continue;
      const w = whiteStreams[i];
      const cyclePos = (t * (w.spd / BLEN) + w.ph) % 1.25;
      const x0 = clamp((cyclePos - w.len) * len, 0, xEnd - 6);
      const x1 = clamp(cyclePos * len, 12, xEnd);
      if (x1 - x0 < 12) continue;
      const u0 = x0 / Math.max(1, len);
      const u1 = x1 / Math.max(1, len);
      const y0 = lerp(w.y0, w.y1, u0) * lerp(halfH0, halfH1, Math.pow(u0, 0.7));
      const y1 = lerp(w.y0, w.y1, u1) * lerp(halfH0, halfH1, Math.pow(u1, 0.7));
      const hh = w.h * widthScale * clamp(fade * 1.35) * (0.78 + 0.22 * Math.sin(t * 32 + w.ph * 12));
      const col = w.tier === 2 ? C[7] : w.tier === 1 ? C[6] : C[4];
      drawWindRibbon(p, x0, x1, y0, y1, hh, col, 1, 0.32);
    }

    // 5. Crisp neon-lime top & bottom energy edge streaks hugging the muzzle
    const rimLen = Math.min(xEnd * 0.48, 88) * fade;
    if (rimLen > 12 && fade > 0.25) {
      drawWindRibbon(p, 4, rimLen, -halfH0 * 0.88, -lerp(halfH0, halfH1, 0.45) * 0.96, 1.5 * widthScale, C[4], 1);
      drawWindRibbon(p, 4, rimLen, halfH0 * 0.88, lerp(halfH0, halfH1, 0.45) * 0.96, 1.5 * widthScale, C[4], 1);
    }

    // 6. Controlled soft glow near muzzle
    p.glow(24, 0, 24 * widthScale, C[5], 0.22 * fade);
  }

  /** Panel 4: Tall vertical neon-lime muzzle shockwave rings */
  function drawMuzzleRings(p, uBlast, fade) {
    if (fade <= 0.02) return;
    const pop = ease.outQuart(clamp(uBlast * 5.5));
    const pulse = 1 + 0.04 * Math.sin(t * 30);

    const ry1 = lerp(18, 45, pop) * pulse;
    const rx1 = lerp(4, 10.5, pop) * pulse;
    drawEllipseRing(p, -2, 0, rx1, ry1, C[4], 0.96 * fade, 1.6, 32);
    drawEllipseRing(p, -2, 0, rx1 - 0.8, ry1 - 1.5, C[5], 0.78 * fade, 1.0, 28);

    const ry2 = lerp(14, 34, pop) * (1 + 0.05 * Math.sin(t * 26 + 1.4));
    const rx2 = lerp(3.5, 7.2, pop);
    drawEllipseRing(p, 11, 0, rx2, ry2, C[5], 0.94 * fade, 1.4, 28);

    const ry3 = lerp(8, 15, pop);
    const rx3 = lerp(3, 5.2, pop);
    drawEllipseRing(p, 0, 0, rx3, ry3, C[6], 0.96 * fade, 1.2, 22);

    const coreR = lerp(11, 7.5, pop) * (0.92 + 0.12 * Math.sin(t * 42));
    p.circle(0, 0, coreR * 1.15, C[5], fade);
    p.circle(0, 0, coreR * 0.72, C[6], fade);
    p.circle(0, 0, coreR * 0.42, C[7], fade);

    p.glow(0, 0, 24, C[5], 0.32 * fade);
  }

  /** Panel 4: Jagged ground cracks along y = G */
  function drawGroundCracks(p, alpha) {
    if (alpha <= 0.02) return;
    p.ellipse(-8, G + 1, 26, 3.2, ROCK_DARK, alpha * 0.5);
    for (const pts of cracks) {
      p.polyline(pts, ROCK_DARK, alpha);
      const rim = pts.map(([x, y]) => [x, y - 1]);
      p.polyline(rim, mix(ROCK_MID, C[3], 0.3), alpha * 0.75);
    }
  }

  return {
    update(dt) {
      t += dt;

      if (!blastBurstDone && t >= T_COMPRESS_END) {
        blastBurstDone = true;
        const nChunks = Math.round(16 * DEB);
        for (let i = 0; i < nChunks; i++) spawnChunk(true);
        const nSparks = Math.round(24 * SPK);
        for (let i = 0; i < nSparks; i++) spawnMuzzleSpark(true);
      }

      if (t >= T_COMPRESS_END && t < T_BLAST_HOLD) {
        if (R.chance(dt * 18 * DEB)) spawnChunk(false);
        if (R.chance(dt * 42 * SPK)) spawnMuzzleSpark(false);
        if (R.chance(dt * 44 * SPK)) spawnBeamSpark();
      }

      if (t >= T_BLAST_HOLD && t < T_BEAM_END - 0.08) {
        if (R.chance(dt * 36)) spawnDecayWisp();
        if (R.chance(dt * 16 * SPK)) spawnBeamSpark();
      }

      for (let i = chunks.length - 1; i >= 0; i--) {
        const c = chunks[i];
        c.life -= dt;
        if (c.life <= 0) {
          chunks.splice(i, 1);
          continue;
        }
        c.vx *= Math.exp(-1.6 * dt);
        c.vy += 240 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.a += c.va * dt;
        if (c.y > G + 2) {
          c.y = G + 2;
          c.vy = -Math.abs(c.vy) * 0.28;
          c.vx *= 0.62;
          c.va *= 0.5;
        }
        if (c.x < XMIN + 4 || c.x > XMAX - 4 || c.y < YMIN + 4 || c.y > YMAX - 4) {
          chunks.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        s.vx *= Math.exp(-1.8 * dt);
        s.vy *= Math.exp(-1.8 * dt);
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.x < XMIN + 4 || s.x > XMAX - 4 || s.y < YMIN + 4 || s.y > YMAX - 4) {
          sparks.splice(i, 1);
        }
      }

      for (let i = wisps.length - 1; i >= 0; i--) {
        const w = wisps[i];
        w.life -= dt;
        if (w.life <= 0) {
          wisps.splice(i, 1);
          continue;
        }
        w.x += w.vx * dt;
        w.y += w.vy * dt;
        if (w.x + w.len > XMAX - 2) {
          wisps.splice(i, 1);
        }
      }
    },

    drawBack(p) {
      if (t >= meta.duration - 1e-4) return;

      if (t >= T_COMPRESS_END) {
        const crackIn = smooth(T_COMPRESS_END, T_COMPRESS_END + 0.08, t);
        const crackOut = 1 - smooth(T_BLAST_HOLD + 0.12, meta.duration - 0.08, t);
        const crackA = clamp(crackIn * crackOut);
        if (crackA > 0.02) drawGroundCracks(p, crackA);
      }

      if (t >= T_COMPRESS_END && t < T_BEAM_END) {
        const pwr = ease.outCubic(seg(t, T_COMPRESS_END, T_COMPRESS_END + 0.1));
        const fade = 1 - smooth(T_BLAST_HOLD, T_BEAM_END - 0.04, t);
        drawRecoilDome(p, pwr, fade);
      }
    },

    draw(p) {
      if (t >= meta.duration - 1e-4) return;

      if (t < T_ORB_END) {
        drawNascentOrb(p, seg(t, 0, T_ORB_END));
      } else if (t < T_VORTEX_END) {
        drawVortexSphere(p, seg(t, T_ORB_END, T_VORTEX_END));
      } else if (t < T_COMPRESS_END) {
        drawCompressionLens(p, seg(t, T_VORTEX_END, T_COMPRESS_END));
      } else if (t < T_BEAM_END) {
        const uBlast = seg(t, T_COMPRESS_END, T_BLAST_HOLD);
        const reach = ease.outExpo(seg(t, T_COMPRESS_END, T_COMPRESS_END + 0.1));
        const decay = seg(t, T_BLAST_HOLD, T_BEAM_END);
        const widthScale = 1 - ease.inQuad(decay) * 0.85;
        const fade = 1 - ease.inCubic(decay);

        drawWindTorrent(p, reach, widthScale, fade);
        drawMuzzleRings(p, uBlast, fade);

        if (t < T_COMPRESS_END + 0.07) {
          const fu = 1 - seg(t, T_COMPRESS_END, T_COMPRESS_END + 0.07);
          sparkle(p, 0, 0, 26 * fu, C[7], C[5], 0.5 * fu);
          p.glow(0, 0, 32, C[6], 0.36 * fu);
        }
      }

      for (const w of wisps) {
        const k = clamp(w.life / w.max);
        const x1 = Math.min(XMAX - 1, w.x + w.len * k);
        if (x1 - w.x > 3) {
          drawWindRibbon(p, w.x, x1, w.y, w.y, w.h * k, w.white ? C[7] : MIST_LIGHT, k * 0.9);
        }
      }

      for (const c of chunks) {
        const k = clamp(c.life / c.max);
        const a = clamp(k * 2.8);
        const rim = t < T_BLAST_HOLD ? C[4] : 0;
        drawDebrisChunk(p, c.x, c.y, c.r * (0.65 + 0.35 * k), c.a, ROCK_DARK, ROCK_MID, rim, a);
      }

      for (const s of sparks) {
        const k = clamp(s.life / s.max);
        const a = clamp(k * 1.6);
        const mag = Math.hypot(s.vx, s.vy) || 1;
        const spLen = Math.min(7, 1.8 + mag * 0.025);
        const ux = s.vx / mag;
        const uy = s.vy / mag;
        const x0 = clamp(s.x - ux * spLen, XMIN, XMAX);
        const y0 = clamp(s.y - uy * spLen, YMIN, YMAX);
        p.line(x0, y0, s.x, s.y, C[4], a);
        p.px(s.x, s.y, s.size > 1 ? (s.hot ? C[7] : C[6]) : C[5]);
      }
    },
  };
}

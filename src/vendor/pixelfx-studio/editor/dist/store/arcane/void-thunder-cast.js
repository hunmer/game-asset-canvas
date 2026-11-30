import {
  Rng,
  rng,
  fit,
  clamp,
  lerp,
  seg,
  smooth,
  ease,
  noise,
  bolt,
  forks,
  sparkle,
  TAU,
  WHITE,
  hex,
  mix,
  scale,
} from "pixelfx";

export const meta = {
  name: "暗雷破空咒",
  desc: "高清四阶段暗紫雷光施法：多层暗影漩涡携分叉金雷聚能于掌心，展开立体虚空魔环射出紫金雷球与蛇形暗雷锁链，随即爆发双螺旋暗影金雷贯穿巨束，终结于紫光穹顶、翼形黑环与赛璐珞炽焰雷爆。",
  tags: ["store", "arcane", "shadow", "lightning", "beam", "spell", "explosion", "one-shot"],
  size: [448, 240],
  origin: [104, 126],
  duration: 2.6,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#100726", "#251162", "#4720a8", "#8336ef", "#c968ff", "#f6c8ff"],
    lightning: "#ffbe24",
    range: 236,
    scale: 1,
    sparks: 1,
    seed: 17,
  },
  schema: {
    lightning: { label: "雷光主色", group: "颜色" },
    range: { label: "施法射程", group: "形态", min: 140, max: 252, step: 8, unit: "px" },
    scale: { label: "法阵与爆裂缩放", group: "形态", min: 0.65, max: 1.12, step: 0.05, unit: "×" },
    sparks: { label: "电弧火花密度", group: "粒子", min: 0, max: 2.5, step: 0.1, unit: "×" },
  },
};

const CHARGE_END = 0.58;
const LAUNCH_END = 0.98;
const BEAM_END = 1.44;
const BLAST_START = 1.40;

function makeLightningRamp(baseHex) {
  const mid = hex(baseHex);
  return {
    deep: mix(scale(mid, 0.5), hex("#cc1e00"), 0.48),
    orange: mix(mid, hex("#ff5a0c"), 0.52),
    gold: mid,
    bright: mix(mid, WHITE, 0.55),
    hot: mix(mid, WHITE, 0.88),
  };
}

/** Fast seam-free quad-strip rasterizer: tiny 4-vertex quads + seam seal (zero hairline gaps!). */
function fillStrip(p, sideA, sideB, col, alpha = 1) {
  for (let i = 1; i < sideA.length; i++) {
    p.poly([sideA[i - 1], sideA[i], sideB[i], sideB[i - 1]], col, alpha);
    if (i < sideA.length - 1) {
      p.line(sideA[i][0], sideA[i][1], sideB[i][0], sideB[i][1], col, alpha);
    }
  }
}

/** Multi-layer anime cel lightning bolt: glowing halo, orange casing, blazing gold-white jagged core. */
function drawCelBolt(p, pts, L, V, power = 1, thick = 1.5, glowK = 0.22) {
  if (power <= 0.05 || pts.length < 2) return;
  const colOuter = power > 0.45 ? L.orange : L.deep;
  const colMid = power > 0.5 ? L.gold : L.orange;
  const colCore = power > 0.6 ? L.hot : L.bright;

  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if (thick >= 1.5) {
      p.beam(x0, y0, x1, y1, thick * 1.85, colOuter);
      p.beam(x0, y0, x1, y1, thick * 1.05, colMid);
      p.line(x0, y0, x1, y1, colCore);
    } else {
      p.line(x0, y0 + 1, x1, y1 + 1, colOuter);
      p.line(x0, y0 - 1, x1, y1 - 1, colMid);
      p.line(x0, y0, x1, y1, colCore);
    }
    if (glowK > 0 && i % 3 === 0) {
      p.glow(x1, y1, 6 + thick * 3, i % 6 === 0 ? V[4] : L.orange, glowK * power);
    }
  }
}

/** Calligraphic curved dark-indigo shadow ribbon with translucent shadow wake & luminous inner rim. */
function drawCalligraphySpiral(p, cx, cy, startAng, rOuter, rInner, sweep, maxW, V) {
  if (maxW < 1) return;
  const segs = 18;
  const outer = [];
  const inner = [];
  const wakeOuter = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const r = lerp(rOuter, rInner, ease.inQuad(u));
    const a = startAng + sweep * u;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    const env = Math.pow(Math.sin(u * Math.PI), 0.78) * (0.35 + 0.65 * (1 - u * 0.75));
    const w = maxW * env;
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    wakeOuter.push([px + nx * w * 1.4, py + ny * w * 1.4]);
    outer.push([px + nx * w, py + ny * w]);
    inner.push([px - nx * w * 0.36, py - ny * w * 0.36]);
  }

  fillStrip(p, wakeOuter, inner, V[0], 0.52);
  fillStrip(p, outer, inner, V[1], 1);
  for (let i = 2; i < inner.length - 2; i++) {
    const [x0, y0] = inner[i - 1];
    const [x1, y1] = inner[i];
    p.line(x0 + 1, y0, x1 + 1, y1, V[2]);
    p.line(x0, y0, x1, y1, i > 4 && i < inner.length - 3 ? V[4] : V[2]);
  }
}

/** High-res sculpted 3D vertical dark-indigo & neon-violet casting ring (Panels 2 & 3). */
function drawSculptedVerticalRing(p, cx, cy, rx, ry, thick, V, L, k, hot = false) {
  if (k <= 0.05 || ry < 6) return;
  const steps = 28;
  const outerPts = [];
  const innerPts = [];
  const bevelPts = [];

  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const th = thick * k * (0.75 + 0.55 * Math.abs(sa) + 0.25 * Math.max(0, ca));
    outerPts.push([cx + ca * (rx + th * 0.65), cy + sa * (ry + th * 0.75)]);
    innerPts.push([cx + ca * (rx - th * 0.55), cy + sa * (ry - th * 0.55)]);
    bevelPts.push([cx + ca * (rx + th * 0.1), cy + sa * (ry + th * 0.12)]);
  }

  for (let i = 0; i < steps; i++) {
    const a = ((i + 0.5) / steps) * TAU;
    const front = Math.cos(a) > -0.15;
    const cOuter = front ? V[1] : V[0];
    const cBevel = front ? V[2] : V[1];
    p.poly([outerPts[i], outerPts[i + 1], innerPts[i + 1], innerPts[i]], cOuter);
    p.line(outerPts[i + 1][0], outerPts[i + 1][1], innerPts[i + 1][0], innerPts[i + 1][1], cOuter);
    p.poly([bevelPts[i], bevelPts[i + 1], innerPts[i + 1], innerPts[i]], cBevel);
    if (front) {
      p.line(innerPts[i][0], innerPts[i][1], innerPts[i + 1][0], innerPts[i + 1][1], hot ? L.bright : V[4]);
      if (Math.cos(a) > 0.45) {
        p.line(bevelPts[i][0], bevelPts[i][1], bevelPts[i + 1][0], bevelPts[i + 1][1], hot ? WHITE : V[5]);
      }
    }
  }
  p.glow(cx + rx * 0.35, cy, ry * 0.85, V[3], 0.32 * k);
}

/** Fast calligraphic 3D helical quad-strip ribbon wrapping horizontally along x0..x1 (Panel 3!). */
function drawCalligraphyHelix(p, x0, x1, y0, amp, waves, phase, maxW, colDark, colMid, colRim, wantFront, jagAmp = 0, seed = 0) {
  if (maxW < 0.8 || x1 <= x0 + 6) return;
  const steps = 52;
  const len = x1 - x0;
  let segTop = [];
  let segBot = [];
  let segRim = [];

  const flush = () => {
    if (segTop.length >= 2) {
      fillStrip(p, segTop, segBot, colDark, 1);
      const midTop = segTop.map((pt, idx) => [lerp(pt[0], segBot[idx][0], 0.25), lerp(pt[1], segBot[idx][1], 0.25)]);
      const midBot = segBot.map((pt, idx) => [lerp(pt[0], segTop[idx][0], 0.28), lerp(pt[1], segTop[idx][1], 0.28)]);
      fillStrip(p, midTop, midBot, colMid, 1);
      if (colRim) {
        for (let j = 1; j < segRim.length; j++) {
          p.line(segRim[j - 1][0], segRim[j - 1][1], segRim[j][0], segRim[j][1], colRim);
        }
      }
    }
    segTop = [];
    segBot = [];
    segRim = [];
  };

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const ang = u * waves * TAU - phase;
    const z = Math.cos(ang);
    // Slight overlap past z = 0 (-0.14) eliminates turnaround notches at top/bottom helix crests!
    const inHalf = wantFront ? z >= -0.14 : z <= 0.14;
    if (!inHalf) {
      flush();
      continue;
    }
    const env = Math.sin(clamp(u * 4.2) * Math.PI * 0.5) * lerp(0.55, 1.22, u);
    const px = x0 + u * len;
    const jag = jagAmp > 0 ? noise(i * 1.35 - phase * 0.85, seed) * jagAmp : 0;
    const py = y0 + Math.sin(ang) * amp * env + jag;

    const w = maxW * (0.35 + 0.65 * Math.pow(clamp(Math.abs(z)), 0.55)) * lerp(0.82, 1.22, u);
    const dyDx = Math.cos(ang) * (waves * TAU / len) * amp * env;
    const inv = 1 / Math.hypot(1, dyDx);
    const nx = -dyDx * inv;
    const ny = inv;

    segTop.push([px + nx * w, py + ny * w]);
    segBot.push([px - nx * w, py - ny * w]);
    segRim.push([px + nx * w * 0.75, py + ny * w * 0.75]);
  }
  flush();
}

/** Fast sculpted horizontal equatorial dark-indigo crescent-winged shockwave ring (Panel 4!). */
function drawWingedShockRing(p, cx, cy, rx, ry, maxThick, V, isBack, k) {
  if (k <= 0.05 || rx < 8) return;
  const steps = 32;
  const aStart = isBack ? Math.PI : 0;
  const aEnd = isBack ? TAU : Math.PI;
  const outer = [];
  const inner = [];
  const midOut = [];
  const rim = [];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = lerp(aStart, aEnd, u);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const wing = Math.pow(Math.abs(ca), 1.4);
    const th = maxThick * k * (0.38 + 0.95 * wing);
    const xBase = cx + ca * rx;
    const yBase = cy + sa * ry;
    const ox = xBase + ca * th * 0.9;
    const oy = yBase + sa * th * 0.55 + th * 0.35;
    const ix = xBase - ca * th * 0.45;
    const iy = yBase - sa * th * 0.45 - th * 0.45;
    outer.push([ox, oy]);
    inner.push([ix, iy]);
    midOut.push([lerp(ox, ix, 0.35), lerp(oy, iy, 0.35)]);
    rim.push([xBase - ca * th * 0.25, yBase - sa * th * 0.35 - th * 0.32]);
  }

  fillStrip(p, outer, inner, V[0], 1);
  fillStrip(p, midOut, inner, V[1], 1);
  for (let i = 2; i < rim.length - 2; i++) {
    p.line(rim[i - 1][0], rim[i - 1][1], rim[i][0], rim[i][1], isBack ? V[2] : V[3]);
  }
}

export function create(o) {
  const V = fit(o.palette, 6);
  const L = makeLightningRamp(o.lightning ?? "#ffbe24");
  const RANGE = o.range ?? 236;
  const SC = o.scale ?? 1;
  const SPK = o.sparks ?? 1;
  const S = (o.seed ?? 17) * 29;
  const R = new Rng(o.seed ?? 17);

  // Panel 4: 14-lobe high-res sculpted anime mushroom explosion cloud
  const fireLobes = [
    { dx: 3, dy: -46, r: 18, tier: 0 },
    { dx: -12, dy: -38, r: 16, tier: 0 },
    { dx: 18, dy: -34, r: 15, tier: 0 },
    { dx: 0, dy: -26, r: 23, tier: 1 },
    { dx: -20, dy: -16, r: 19, tier: 1 },
    { dx: 21, dy: -14, r: 20, tier: 1 },
    { dx: -30, dy: -2, r: 14, tier: 0 },
    { dx: 31, dy: -1, r: 15, tier: 0 },
    { dx: -14, dy: 4, r: 19, tier: 2 },
    { dx: 14, dy: 5, r: 20, tier: 2 },
    { dx: 0, dy: -6, r: 21, tier: 2 },
    { dx: 2, dy: 10, r: 18, tier: 3 },
    { dx: -9, dy: 12, r: 14, tier: 3 },
    { dx: 11, dy: 12, r: 13, tier: 3 },
  ];

  // Signature dark charred blast-holes / silhouetted rocks carved inside the bright white heart
  const coreHoles = [
    { dx: -5, dy: 12, r: 4.5 },
    { dx: 7, dy: 15, r: 3.6 },
    { dx: -14, dy: 16, r: 3.2 },
    { dx: 16, dy: 9, r: 3.0 },
    { dx: 2, dy: -4, r: 3.4 },
  ];

  const darkBasePuffs = [];
  for (let i = 0; i < 12; i++) {
    const u = (i / 11) * 2 - 1;
    darkBasePuffs.push({
      dx: u * 64 + R.range(-5, 5),
      dy: 22 + Math.abs(u) * 6 + R.range(-3, 4),
      r: R.range(11, 20) * (1 - Math.abs(u) * 0.22),
      vx: u * R.range(16, 36),
    });
  }

  const sparks = [];
  const shards = [];

  function spawnSpark(x, y, vx, vy, life, gold = true) {
    sparks.push({ x, y, vx, vy, life, max: life, gold, size: R.chance(0.45) ? 2 : 1 });
  }
  function spawnShard(bx, by) {
    const a = R.range(-Math.PI * 0.96, -Math.PI * 0.04);
    const sp = R.range(72, 185) * SC;
    const life = R.range(0.5, 1.05);
    shards.push({
      x: bx + R.range(-16, 16),
      y: by + R.range(-14, 10),
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 24,
      r: R.range(3.2, 6.2) * SC,
      a: R.range(0, TAU),
      va: R.range(-10, 10),
      life,
      max: life,
    });
  }

  let t = 0;
  let launchBurst = false;
  let beamBurst = false;
  let blastBurst = false;

  /** Panel 1: Lush Multi-Layered Dark-Violet Vortex Cyclone + Branching Gold Lightning at (0, 0) */
  function drawCharge(p) {
    if (t > CHARGE_END + 0.04) return;
    const u = seg(t, 0, CHARGE_END);
    const shrinkOut = 1 - smooth(CHARGE_END - 0.05, CHARGE_END + 0.04, t);
    const pull = ease.inQuad(u);
    const rOut = lerp(88, 38, pull) * SC;
    const rot = t * 5.0 + pull * 2.2;

    p.disc(0, 0, rOut * 0.65, V[0], 0.34 * smooth(0, 0.16, u) * shrinkOut);
    p.disc(0, 0, rOut * 0.44, V[1], 0.38 * smooth(0, 0.18, u) * shrinkOut);
    p.glow(0, 0, rOut * 0.95, V[3], 0.44 * (0.35 + 0.65 * u) * shrinkOut);

    const armW = lerp(11, 20, smooth(0, 0.3, u)) * shrinkOut * SC;
    for (let i = 0; i < 3; i++) {
      const a0 = rot + (i * TAU) / 3;
      drawCalligraphySpiral(p, 0, 0, a0, rOut * (0.94 + 0.1 * Math.sin(i * 2.1)), 5, 2.05, armW, V);
      drawCalligraphySpiral(p, 0, 0, a0 + 0.48, rOut * 1.06, 12, 1.55, armW * 0.44, V);
    }

    const step = Math.floor(t * 18);
    for (let i = 0; i < 3; i++) {
      const a0 = rot + (i * TAU) / 3 + 0.26;
      const armR = rOut * 0.92;
      const sx = Math.cos(a0) * armR;
      const sy = Math.sin(a0) * armR;
      const lr = rng(S + 100, step, i);
      const pts = bolt(lr, sx, sy, 0, 0, { jag: 0.28, depth: 3 });
      drawCelBolt(p, pts, L, V, shrinkOut * smooth(0.04, 0.2, u), 1.7, 0.22);
      if (u > 0.18) {
        for (const fk of forks(lr, pts, { count: 2, len: 22 * SC, jag: 0.34 })) {
          drawCelBolt(p, fk, L, V, shrinkOut * 0.85, 1.0, 0.12);
        }
      }
    }

    const coreR = lerp(4.5, 12.0, ease.inQuad(u)) * SC * shrinkOut;
    if (coreR > 1) {
      p.circle(0, 0, coreR * 1.55, V[4]);
      p.circle(0, 0, coreR, L.bright);
      p.circle(0, 0, coreR * 0.56, WHITE);
      sparkle(p, 0, 0, lerp(16, 38, u) * SC * shrinkOut, WHITE, L.gold, 0.46 * shrinkOut);
      const flLen = 46 * u * SC * shrinkOut;
      p.beam(-flLen, 0, flLen, 0, 1.6, V[5]);
      p.line(-flLen * 1.15, 0, flLen * 1.15, 0, WHITE);
    }
  }

  /** Panel 2: Sculpted Vertical Casting Ring & High-Res Seeking Violet-Gold Orb + Whipping Shadow Stream */
  function drawLaunch(p) {
    if (t < CHARGE_END - 0.02 || t > LAUNCH_END + 0.06) return;
    const u = seg(t, CHARGE_END, LAUNCH_END);
    const fade = 1 - smooth(LAUNCH_END - 0.02, LAUNCH_END + 0.06, t);
    const mx = 14;

    const ringPop = ease.outBack(clamp(u * 3.8));
    drawSculptedVerticalRing(p, mx, 0, 12 * SC * ringPop, 60 * SC * ringPop, 5.2, V, L, fade, u < 0.18);

    const orbX = lerp(mx + 14, RANGE, ease.outCubic(u));
    const orbY = Math.sin(u * Math.PI * 2.1) * 6.5;

    const segs = 24;
    const topPts = [];
    const botPts = [];
    const midTop = [];
    const midBot = [];
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const px = lerp(mx, orbX, f);
      const wave =
        Math.sin(f * Math.PI * 2.5 - t * 22) * (10.5 * Math.sin(f * Math.PI)) +
        noise(f * 5.5 - t * 14, S + 31) * 5.5 * Math.sin(f * Math.PI);
      const py = lerp(0, orbY, f) + wave;
      const flare = lerp(4.5, 16.5, Math.pow(f, 1.6)) * (0.42 + 0.58 * Math.sin(f * Math.PI * 0.92));
      const w = flare * SC * fade;
      topPts.push([px, py - w]);
      botPts.push([px, py + w]);
      midTop.push([px, py - w * 0.52]);
      midBot.push([px, py + w * 0.52]);
    }
    fillStrip(p, topPts, botPts, V[1], 1);
    fillStrip(p, midTop, midBot, V[2], 1);
    for (let i = 1; i < topPts.length; i++) {
      p.line(topPts[i - 1][0], topPts[i - 1][1], topPts[i][0], topPts[i][1], V[4]);
    }

    const step = Math.floor(t * 24);
    const lr = rng(S + 200, step);
    const path1 = bolt(lr, mx + 3, 0, orbX, orbY, { jag: 0.15, depth: 4 });
    drawCelBolt(p, path1, L, V, fade, 2.0, 0.24);
    const path2 = bolt(rng(S + 215, step), mx + 6, 4, orbX - 6, orbY - 4, { jag: 0.19, depth: 3 });
    drawCelBolt(p, path2, L, V, fade * 0.9, 1.1, 0.14);
    for (const fk of forks(lr, path1, { count: 4, len: 24 * SC, jag: 0.32 })) {
      drawCelBolt(p, fk, L, V, fade * 0.85, 1.0, 0.1);
    }

    for (let i = 0; i < 5; i++) {
      const ang = -1.2 + i * 0.6 + noise(t * 16 + i, S + 7) * 0.25;
      const len = (32 + (i % 2) * 14) * SC;
      const pts = bolt(rng(S + 220, step, i), mx, 0, mx + Math.cos(ang) * len, Math.sin(ang) * len, { jag: 0.26, depth: 3 });
      drawCelBolt(p, pts, L, V, fade, 1.2, 0.16);
    }

    const orbR = (15.5 + 3.2 * Math.sin(t * 32)) * SC * fade;
    if (orbR > 2) {
      p.disc(orbX, orbY, orbR * 1.48, V[2], 0.55 * fade);
      p.circle(orbX, orbY, orbR * 1.15, V[3]);
      p.circle(orbX, orbY, orbR * 0.88, V[4]);
      p.circle(orbX, orbY, orbR * 0.64, L.orange);
      p.circle(orbX, orbY, orbR * 0.48, L.gold);
      p.circle(orbX, orbY, orbR * 0.3, WHITE);
      for (let i = 0; i < 3; i++) {
        const a0 = t * 14 + (i * TAU) / 3;
        const a1 = a0 + 1.5;
        const x0 = orbX + Math.cos(a0) * orbR * 1.22;
        const y0 = orbY + Math.sin(a0) * orbR * 1.22;
        const x1 = orbX + Math.cos(a1) * orbR * 1.22;
        const y1 = orbY + Math.sin(a1) * orbR * 1.22;
        drawCelBolt(p, bolt(rng(S + 260, step, i), x0, y0, x1, y1, { jag: 0.22, depth: 2 }), L, V, fade, 1.0, 0.14);
      }
      p.glow(orbX, orbY, orbR * 2.5, V[4], 0.42 * fade);
      p.glow(orbX, orbY, orbR * 1.6, L.gold, 0.46 * fade);
    }
  }

  /** Panel 3: Massive Full-Power Golden-White Beam wrapped in Calligraphic Shadow & Flame-Lightning Helices! */
  function drawBeam(p, isBack) {
    if (t < LAUNCH_END - 0.04 || t > BEAM_END + 0.05) return;
    const u = seg(t, LAUNCH_END, BEAM_END);
    const inK = ease.outExpo(seg(t, LAUNCH_END - 0.04, LAUNCH_END + 0.05));
    const outK = 1 - smooth(BEAM_END - 0.05, BEAM_END + 0.05, t);
    const k = inK * outK;
    if (k <= 0.05) return;

    const mx = 14;
    const beamEndX = RANGE + 8;
    const phase = t * 23;

    if (isBack) {
      drawCalligraphySpiral(p, mx - 4, 0, Math.PI - 0.42, 96 * SC * k, 5, 0.92, 16 * SC * k, V);
      drawCalligraphySpiral(p, mx - 4, 0, Math.PI + 0.42, 92 * SC * k, 5, -0.92, 15 * SC * k, V);
      drawCalligraphySpiral(p, mx - 4, 0, Math.PI - 0.85, 72 * SC * k, 7, 0.75, 10 * SC * k, V);
      drawCalligraphySpiral(p, mx - 4, 0, Math.PI + 0.85, 68 * SC * k, 7, -0.75, 9 * SC * k, V);

      const windHi = hex("#eef2fc");
      const windMid = hex("#b8c2db");
      const windLo = hex("#6c7694");
      const wy = 40 * SC;
      const wx0 = -10;
      const wx1 = -lerp(48, 92, ease.outCubic(u)) * SC;
      if (k > 0.14) {
        p.poly([[wx0, wy - 7 * k], [wx0 - 22 * k, wy + 5 * k], [wx1, wy - 24 * k], [wx0 - 12 * k, wy - 12 * k]], windLo);
        p.poly([[wx0 - 2, wy - 5 * k], [wx0 - 16 * k, wy + 2 * k], [wx1 * 0.9, wy - 18 * k], [wx0 - 9 * k, wy - 8 * k]], windMid);
        p.poly([[wx0 - 4, wy - 3 * k], [wx0 - 11 * k, wy], [wx1 * 0.76, wy - 13 * k]], windHi);
        p.tri(wx0 - 10, wy + 2 * k, wx0 - 30 * k, wy + 8 * k, wx1 * 0.84, wy - 4 * k, windMid);
      }

      drawCalligraphyHelix(p, mx, beamEndX, 0, 26 * SC * k, 2.0, phase, 13.5 * SC * k, V[0], V[1], V[3], false, 0, S);
      drawCalligraphyHelix(p, mx, beamEndX, 0, 22 * SC * k, 2.0, phase + Math.PI, 6.2 * SC * k, L.orange, L.gold, WHITE, false, 3.6 * k, S + 71);
      return;
    }

    drawSculptedVerticalRing(p, mx, 0, 15 * SC * k, 68 * SC * k, 6.4, V, L, k, u < 0.2);

    const coreH = (7.5 + 2.2 * Math.sin(t * 48)) * SC * k;
    p.glowLine(mx, 0, beamEndX, 0, 16 * SC * k, V[4], 0.36 * k);
    p.glowLine(mx, 0, beamEndX, 0, 11 * SC * k, L.orange, 0.44 * k);
    p.beam(mx, 0, beamEndX, 0, coreH * 2.4, V[3]);
    p.beam(mx, 0, beamEndX, 0, coreH * 1.75, L.orange);
    p.beam(mx, 0, beamEndX, 0, coreH * 1.2, L.gold);
    p.beam(mx, 0, beamEndX, 0, coreH * 0.65, WHITE);

    const step = Math.floor(t * 28);
    for (let i = 0; i < 4; i++) {
      const r0 = rng(S + 340, step, i);
      const sx = lerp(mx + 12, beamEndX - 36, r0.next());
      const sy = (r0.next() * 2 - 1) * coreH * 1.1;
      const sl = r0.range(24, 56);
      p.line(sx, sy, Math.min(beamEndX, sx + sl), sy, i % 2 === 0 ? WHITE : L.bright);
    }

    drawCalligraphyHelix(p, mx, beamEndX, 0, 26 * SC * k, 2.0, phase, 14.5 * SC * k, V[0], V[1], V[4], true, 0, S);
    drawCalligraphyHelix(p, mx, beamEndX, 0, 22 * SC * k, 2.0, phase + Math.PI, 6.8 * SC * k, L.orange, L.gold, WHITE, true, 4.0 * k, S + 71);

    for (let i = 0; i < 6; i++) {
      const ang = -1.38 + i * 0.55 + noise(t * 20 + i, S + 44) * 0.22;
      const len = (36 + (i % 2) * 18) * SC * k;
      const lr = rng(S + 300, step, i);
      const pts = bolt(lr, mx, 0, mx + Math.cos(ang) * len, Math.sin(ang) * len, { jag: 0.26, depth: 3 });
      drawCelBolt(p, pts, L, V, k, 1.4, 0.18);
      if (i % 2 === 0) {
        for (const fk of forks(lr, pts, { count: 1, len: 16 * SC, jag: 0.32 })) {
          drawCelBolt(p, fk, L, V, k * 0.9, 1.0, 0.1);
        }
      }
    }

    p.circle(mx, 0, 16 * SC * k, V[4]);
    p.circle(mx, 0, 10.5 * SC * k, L.bright);
    p.circle(mx, 0, 6.2 * SC * k, WHITE);
    p.glow(mx, 0, 40 * SC * k, V[4], 0.48 * k);
  }

  /** Panel 4: High-Res 14-Lobe Sculpted Cel Explosion + Violet Dome + Winged Dark Equatorial Ring! */
  function drawBlast(p, isBack) {
    if (t < BLAST_START) return;
    const u = seg(t, BLAST_START, meta.duration);
    if (u >= 1) return;

    const bx = RANGE;
    const by = 8;
    const expand = ease.outQuart(clamp(u * 2.8));
    const domeR = lerp(22, 76, expand) * SC;
    const domeFade = 1 - smooth(0.42, 0.94, u);
    const ringScale = 1 - smooth(0.32, 0.76, u);
    const ringRx = lerp(30, 94, ease.outCubic(clamp(u * 2.3))) * SC;
    const ringRy = ringRx * 0.17;

    if (isBack) {
      if (domeFade > 0.02) {
        p.disc(bx, by - 8, domeR, V[2], domeFade * 0.24);
        p.disc(bx, by - 10, domeR * 0.93, V[1], domeFade * 0.15);
        p.glowRing(bx, by - 8, domeR, 5, V[3], 0.44 * domeFade);
        p.glow(bx, by - 14, domeR * 1.12, V[3], 0.28 * domeFade);
        // Sleek curved specular sheen arcs hugging upper-left & upper-right dome rim (NO polka-dots!)
        if (u < 0.7) {
          const fk = 1 - smooth(0.32, 0.7, u);
          for (const [a0, a1] of [[-2.42, -1.92], [-1.22, -0.76]]) {
            const sN = 8;
            for (let i = 1; i <= sN; i++) {
              const aa0 = lerp(a0, a1, (i - 1) / sN);
              const aa1 = lerp(a0, a1, i / sN);
              p.line(
                bx + Math.cos(aa0) * domeR * 0.97,
                by - 8 + Math.sin(aa0) * domeR * 0.97,
                bx + Math.cos(aa1) * domeR * 0.97,
                by - 8 + Math.sin(aa1) * domeR * 0.97,
                V[4],
                fk * 0.85
              );
            }
          }
        }
      }
      drawWingedShockRing(p, bx, by - 4, ringRx, ringRy, 11.5 * SC, V, true, ringScale);
      return;
    }

    const riseY = -ease.outQuad(u) * 18 * SC;

    // 1. Translucent billowing violet-indigo aftermath smoke smoothly replacing cooling fire
    const smokeFade = smooth(0.26, 0.54, u) * (1 - smooth(0.56, 0.96, u));
    if (smokeFade > 0.02) {
      for (let i = 0; i < fireLobes.length; i += 2) {
        const lb = fireLobes[i];
        const r = lb.r * SC * (0.95 + 0.5 * u);
        p.disc(bx + lb.dx * SC * expand, by + lb.dy * SC * expand + riseY - 6, r * 1.25, V[1], smokeFade * 0.48);
        p.disc(bx + lb.dx * SC * expand, by + lb.dy * SC * expand + riseY - 9, r * 0.85, V[2], smokeFade * 0.34);
      }
    }

    // 2. Sculpted 14-lobe cauliflower cel-shaded anime fire cloud
    if (u < 0.68) {
      const fu = u / 0.68;
      const fireScale = fu < 0.2 ? ease.outCubic(fu / 0.2) : 1 - ease.inQuad((fu - 0.2) / 0.8);
      if (fireScale > 0.06) {
        const coolOuter = fu > 0.62 ? V[2] : L.deep;
        const coolMid = fu > 0.68 ? L.deep : L.orange;
        const coolGold = fu > 0.58 ? L.orange : L.gold;

        for (const lb of fireLobes) {
          const r = lb.r * SC * (0.38 + 0.72 * fireScale);
          if (r < 1.5) continue;
          p.circle(bx + lb.dx * SC * expand, by + lb.dy * SC * expand + riseY - 3, r * 1.15, V[2]);
        }
        for (const lb of fireLobes) {
          const r = lb.r * SC * (0.36 + 0.72 * fireScale);
          if (r < 1.5) continue;
          p.circle(bx + lb.dx * SC * expand, by + lb.dy * SC * expand + riseY, r, coolOuter);
        }
        for (const lb of fireLobes) {
          const r = lb.r * SC * (0.32 + 0.64 * fireScale);
          if (r < 1.5) continue;
          p.circle(bx + lb.dx * SC * expand * 0.92, by + lb.dy * SC * expand * 0.92 + riseY + 2, r * 0.85, coolMid);
        }
        if (fu < 0.78) {
          for (const lb of fireLobes) {
            if (lb.tier < 1) continue;
            const r = lb.r * SC * (0.28 + 0.56 * fireScale);
            if (r < 1.5) continue;
            p.circle(bx + lb.dx * SC * expand * 0.86, by + lb.dy * SC * expand * 0.86 + riseY + 3, r * 0.72, coolGold);
          }
        }
        if (fu < 0.52) {
          for (const lb of fireLobes) {
            if (lb.tier < 2) continue;
            const r = lb.r * SC * (0.24 + 0.48 * fireScale);
            if (r < 1.5) continue;
            p.circle(
              bx + lb.dx * SC * expand * 0.8,
              by + lb.dy * SC * expand * 0.8 + riseY + 4,
              r * (lb.tier === 3 ? 0.62 : 0.44),
              lb.tier === 3 ? WHITE : L.hot
            );
          }
        }
        if (fu < 0.55) {
          for (const h of coreHoles) {
            const hr = h.r * SC * fireScale;
            if (hr > 1) {
              p.circle(bx + h.dx * SC * expand, by + h.dy * SC * expand + riseY * 0.4, hr, V[0]);
            }
          }
        }
        p.glow(bx, by - 10, domeR * 1.0, L.orange, 0.36 * fireScale);
      }
    }

    // 3. Ragged billowing dark void-purple crater smoke clouds hugging the base
    const baseFade = 1 - smooth(0.44, 0.96, u);
    if (baseFade > 0.02) {
      for (const bp of darkBasePuffs) {
        const px = bx + bp.dx * SC * (0.55 + 0.55 * expand) + bp.vx * u * 0.36;
        const py = by + bp.dy * SC;
        const r = bp.r * SC * (0.72 + 0.44 * expand) * (1 - 0.25 * u);
        p.disc(px, py, r, V[0], baseFade * 0.92);
        p.disc(px, py - 3, r * 0.72, V[1], baseFade * 0.76);
      }
    }

    // 4. Near half of the BOLD dark-indigo crescent-winged equatorial ring
    drawWingedShockRing(p, bx, by - 4, ringRx, ringRy, 12.5 * SC, V, false, ringScale);

    // 5. High-res branching golden-orange lightning snapping across the dome & floor
    if (u < 0.72) {
      const lk = 1 - smooth(0.35, 0.72, u);
      const step = Math.floor(t * 20);
      for (let i = 0; i < 6; i++) {
        const ang = lerp(-Math.PI * 0.95, -Math.PI * 0.05, i / 5) + noise(t * 10 + i, S + 61) * 0.22;
        const r0 = domeR * 0.36;
        const r1 = domeR * 0.97;
        const lr = rng(S + 400, step, i);
        const pts = bolt(
          lr,
          bx + Math.cos(ang) * r0,
          by - 8 + Math.sin(ang) * r0,
          bx + Math.cos(ang) * r1,
          by - 8 + Math.sin(ang) * r1,
          { jag: 0.27, depth: 3 }
        );
        drawCelBolt(p, pts, L, V, lk, 1.3, 0.16);
        if (i % 2 === 0) {
          for (const fk of forks(lr, pts, { count: 1, len: 16 * SC, jag: 0.32 })) {
            drawCelBolt(p, fk, L, V, lk * 0.85, 1.0, 0.08);
          }
        }
      }
      for (const side of [-1, 1]) {
        for (let j = 0; j < 2; j++) {
          const gx0 = bx + side * (8 + j * 10) * SC;
          const gy0 = by + (26 + j * 3) * SC;
          const gx1 = bx + side * lerp(42, 78 - j * 16, expand) * SC;
          const gy1 = by + (36 + j * 7) * SC;
          const lr = rng(S + 450, step, (side > 0 ? 2 : 0) + j);
          const gPts = bolt(lr, gx0, gy0, gx1, gy1, { jag: 0.22, depth: 3 });
          drawCelBolt(p, gPts, L, V, lk, 1.3, 0.14);
        }
      }
    }

    // 6. Blinding white impact hero flash on first 3 frames of detonation
    if (u < 0.07) {
      const f = 1 - u / 0.07;
      p.circle(bx, by - 8, 36 * SC * f, L.bright);
      p.circle(bx, by - 8, 22 * SC * f, WHITE);
      sparkle(p, bx, by - 8, 56 * SC * f, WHITE, L.gold, 0.62 * f);
    }
  }

  return {
    update(dt) {
      t += dt;

      if (t < CHARGE_END && R.chance(dt * 38 * SPK)) {
        const a = R.range(0, TAU);
        const r = R.range(36, 78) * SC;
        spawnSpark(Math.cos(a) * r, Math.sin(a) * r, -Math.cos(a) * 105, -Math.sin(a) * 105, R.range(0.2, 0.38), R.chance(0.65));
      }

      if (!launchBurst && t >= CHARGE_END) {
        launchBurst = true;
        for (let i = 0; i < Math.round(18 * SPK); i++) {
          const a = R.range(-1.35, 1.35);
          const sp = R.range(55, 175);
          spawnSpark(14, 0, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.22, 0.48), R.chance(0.62));
        }
      }

      if (!beamBurst && t >= LAUNCH_END) {
        beamBurst = true;
        for (let i = 0; i < Math.round(22 * SPK); i++) {
          const a = R.range(-1.45, 1.45);
          const sp = R.range(65, 195);
          spawnSpark(14, 0, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.24, 0.5), R.chance(0.7));
        }
      }
      if (t >= LAUNCH_END && t <= BEAM_END && R.chance(dt * 54 * SPK)) {
        const x = R.range(16, RANGE);
        spawnSpark(x, R.range(-18, 18), R.range(32, 130), R.range(-72, 72), R.range(0.18, 0.38), R.chance(0.65));
      }

      if (!blastBurst && t >= BLAST_START) {
        blastBurst = true;
        for (let i = 0; i < Math.round(32 * SPK); i++) {
          const a = R.range(0, TAU);
          const sp = R.range(55, 195) * SC;
          spawnSpark(RANGE, 0, Math.cos(a) * sp, Math.sin(a) * sp - 24, R.range(0.32, 0.78), R.chance(0.68));
        }
        for (let i = 0; i < 11; i++) spawnShard(RANGE, 0);
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        s.vx *= Math.exp(-2.6 * dt);
        s.vy *= Math.exp(-2.6 * dt);
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }

      for (let i = shards.length - 1; i >= 0; i--) {
        const sh = shards[i];
        sh.life -= dt;
        if (sh.life <= 0) {
          shards.splice(i, 1);
          continue;
        }
        sh.vx *= Math.exp(-1.4 * dt);
        sh.vy += 175 * dt;
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        sh.a += sh.va * dt;
      }
    },

    drawBack(p) {
      if (t >= meta.duration) return;
      drawBeam(p, true);
      drawBlast(p, true);
    },

    draw(p) {
      if (t >= meta.duration) return;

      drawCharge(p);
      drawLaunch(p);
      drawBeam(p, false);
      drawBlast(p, false);

      for (const sh of shards) {
        const k = clamp(sh.life / sh.max);
        const r = sh.r * (0.45 + 0.55 * k);
        if (r < 1) continue;
        const ca = Math.cos(sh.a);
        const sa = Math.sin(sh.a);
        const pts = [
          [sh.x + ca * r, sh.y + sa * r],
          [sh.x - sa * r * 0.78, sh.y + ca * r * 0.78],
          [sh.x - ca * r * 0.92, sh.y - sa * r * 0.92],
          [sh.x + sa * r * 0.62, sh.y - ca * r * 0.62],
        ];
        p.poly(pts, V[0]);
        p.line(pts[0][0], pts[0][1], pts[1][0], pts[1][1], V[3]);
      }

      for (const s of sparks) {
        const k = clamp(s.life / s.max);
        const mag = Math.hypot(s.vx, s.vy) || 1;
        const len = Math.min(9, 2.0 + mag * 0.036) * clamp(k * 1.6);
        const ux = s.vx / mag;
        const uy = s.vy / mag;
        const col = s.gold ? (k > 0.45 ? L.hot : L.orange) : k > 0.45 ? V[5] : V[3];
        p.line(s.x - ux * len, s.y - uy * len, s.x, s.y, col);
        if (s.size > 1 && k > 0.3) {
          p.px(s.x, s.y, WHITE);
          p.px(s.x - ux, s.y - uy, L.gold);
        }
        p.glow(s.x, s.y, 5, s.gold ? L.orange : V[4], 0.25 * k);
      }
    },
  };
}

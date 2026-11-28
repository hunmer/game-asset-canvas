import {
  Rng,
  fit,
  clamp,
  lerp,
  seg,
  smooth,
  ease,
  noise,
  noise2,
  TAU,
  WHITE,
  hex,
  mix,
  scale,
} from "pixelfx";

export const meta = {
  name: "烈焰火柱",
  desc: "地面裂开锯齿状焦岩，小火苗先从裂口燃起并舒展拉高为细长火尖，随后骤然膨胀为宽大炽烈的赛璐珞烈焰火柱，伴随底部焰刺、焦黑碎岩与飞溅火星，最终收束化作余烬消散。",
  tags: ["store", "fire", "pillar", "inferno", "eruption", "ground", "one-shot"],
  size: [152, 184],
  origin: [76, 166],
  duration: 3.0,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: [
      "#8c1808",
      "#d42c0a",
      "#f24d0c",
      "#ff7410",
      "#ffa416",
      "#ffd41e",
      "#fff032",
      "#fffbc2",
    ],
    rock: "#4a2514",
    height: 112,
    width: 23,
    debris: 1,
    sparks: 1,
    seed: 7,
  },
  schema: {
    rock: { label: "焦岩基色", group: "颜色" },
    height: { label: "火柱高度", group: "形态", min: 64, max: 136, step: 4, unit: "px" },
    width: { label: "火柱半径", group: "形态", min: 12, max: 28, step: 1, unit: "px" },
    debris: { label: "碎岩密度", group: "粒子", min: 0, max: 2, step: 0.1, unit: "×" },
    sparks: { label: "火星密度", group: "粒子", min: 0, max: 2.5, step: 0.1, unit: "×" },
  },
};

// Symmetrical timeline (opening is the reverse of the ending extinguish)
const IGNITE_START = 0.16;  // small amber flame begins rising from cracked crater
const SPIRE_RISE = 0.50;    // small flame hands off into slender rising spire
const SWELL_START = 0.74;   // slender spire reaches height and swells wide
const PEAK_START = 1.00;    // full roaring cylindrical inferno pillar
const PINCH_START = 1.88;   // full pillar begins pinching into slender spire
const SPIRE_DROP = 2.18;    // slender spire drops down toward small flame
const DYING_START = 2.38;   // hands off into translucent dying amber flame
const DYING_END = 2.68;     // flame extinguishes, crater remains
const CRATER_HOLD = 2.82;   // crater fades cleanly to empty before t = 3.0

function makeRockPal(baseHex) {
  const body = hex(baseHex);
  return {
    outline: scale(body, 0.34),
    dark: scale(body, 0.56),
    mid: body,
    lit: mix(scale(body, 1.5), WHITE, 0.08),
  };
}

/** Tall faceted dark rock shard (sharp vertical diamond/wedge silhouette like the reference). */
function drawRockShard(p, x, y, r, angle, rp, hotRim, a) {
  if (a <= 0.02 || r < 0.8) return;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const rx = r * 0.62;
  const ry = r * 1.48;
  const pts = [
    [x + ry * sa, y - ry * ca],
    [x + rx * ca + ry * 0.15 * sa, y + rx * sa - ry * 0.15 * ca],
    [x + rx * 0.65 * ca - ry * 0.85 * sa, y + rx * 0.65 * sa + ry * 0.85 * ca],
    [x - rx * 0.5 * ca - ry * 0.95 * sa, y - rx * 0.5 * sa + ry * 0.95 * ca],
    [x - rx * 0.92 * ca - ry * 0.05 * sa, y - rx * 0.92 * sa + ry * 0.05 * ca],
  ];
  p.poly(pts, rp.outline, a);
  const inner = pts.map(([px, py]) => [lerp(x, px, 0.6), lerp(y, py, 0.6)]);
  p.poly(inner, rp.dark, a);
  if (hotRim) {
    p.px(x - ca * rx * 0.35, y - sa * rx * 0.35, mix(rp.lit, hotRim, 0.38));
  }
}

/** Bold angular fiery base splash wedge shooting up-and-out from the foot. */
function drawBaseFlameWedge(p, x0, y0, angle, len, halfW, C, alpha = 1) {
  if (len < 3 || alpha <= 0.02) return;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const nx = -dy;
  const ny = dx;
  const tipX = x0 + dx * len;
  const tipY = y0 + dy * len;
  p.tri(x0 + nx * halfW, y0 + ny * halfW, x0 - nx * halfW, y0 - ny * halfW, tipX, tipY, C[2], alpha);
  const mX = x0 + dx * len * 0.88;
  const mY = y0 + dy * len * 0.88;
  p.tri(
    x0 + nx * halfW * 0.72,
    y0 + ny * halfW * 0.72,
    x0 - nx * halfW * 0.72,
    y0 - ny * halfW * 0.72,
    mX,
    mY,
    C[6],
    alpha
  );
  const cX = x0 + dx * len * 0.55;
  const cY = y0 + dy * len * 0.55;
  p.tri(
    x0 + nx * halfW * 0.4,
    y0 + ny * halfW * 0.4,
    x0 - nx * halfW * 0.4,
    y0 - ny * halfW * 0.4,
    cX,
    cY,
    C[7],
    alpha
  );
}

export function create(o) {
  const C = fit(o.palette, 8);
  const rp = makeRockPal(o.rock ?? "#4a2514");
  const HMAX = o.height ?? 112;
  const WMAX = o.width ?? 23;
  const DEB = o.debris ?? 1;
  const SPK = o.sparks ?? 1;
  const S = (o.seed ?? 7) * 19;
  const R = new Rng(o.seed ?? 7);

  // Compact chunky sawtooth dark-brown rock rim hugging y = 0
  const rimWidth = WMAX * 1.48;
  const frontTeeth = [];
  const backTeeth = [];
  const toothCount = 13;
  for (let i = 0; i < toothCount; i++) {
    const u = i / (toothCount - 1);
    const x = lerp(-rimWidth, rimWidth, u) + R.range(-1.4, 1.4);
    const edgeFactor = Math.abs(u * 2 - 1);
    const lean = (u * 2 - 1) * (0.28 + edgeFactor * 0.35) + R.range(-0.15, 0.15);
    const h = lerp(2.8, 6.2, edgeFactor * 0.75 + R.next() * 0.35);
    const w = R.range(4.2, 7.2);
    frontTeeth.push({ x, h, w, lean, shade: R.chance(0.45) ? rp.mid : rp.dark });
    if (i % 2 === 1) {
      backTeeth.push({ x: x + R.range(-1.5, 1.5), h: h * 0.85, w: w * 0.9, lean });
    }
  }

  // Bold upward-outward base splash flame blades (36°–74° off horizontal)
  const baseSpikes = [];
  for (const side of [-1, 1]) {
    const angles = [0.64, 0.88, 1.1, 1.3];
    for (let i = 0; i < angles.length; i++) {
      const a = side > 0 ? -angles[i] : -(Math.PI - angles[i]);
      baseSpikes.push({
        side,
        xOff: side * lerp(WMAX * 0.94, WMAX * 0.4, i / (angles.length - 1)),
        angle: a + R.range(-0.06, 0.06),
        len: lerp(13, 22, (i === 1 || i === 2 ? 0.82 : 0.42) + R.next() * 0.25),
        w: lerp(3.2, 4.8, R.next()),
        phase: R.range(0, TAU),
        freq: R.range(11, 18),
      });
    }
  }

  const chunks = [];
  const sparks = [];
  const wisps = [];

  function spawnChunk(burst = false) {
    const x = R.range(-WMAX * 0.84, WMAX * 0.84);
    const life = R.range(0.36, 0.72);
    chunks.push({
      x,
      y: R.range(-6, -1),
      vx: x * R.range(0.28, 1.05) + R.range(-12, 12),
      vy: -R.range(burst ? 88 : 60, burst ? 158 : 122),
      r: R.range(2.2, 4.3),
      a: R.range(-0.35, 0.35),
      va: R.range(-5, 5),
      life,
      max: life,
    });
  }

  function spawnSpark(yMin, yMax, widthScale = 1) {
    const side = R.sign();
    const x = side * R.range(WMAX * 0.74, WMAX * 1.14) * widthScale;
    const y = -R.range(yMin, yMax);
    const life = R.range(0.2, 0.5);
    sparks.push({
      x,
      y,
      vx: side * R.range(24, 78) * (0.6 + 0.4 * widthScale),
      vy: -R.range(36, 118),
      life,
      max: life,
      size: R.chance(0.48) ? 2 : 1,
      hot: R.chance(0.55),
    });
  }

  function spawnWisp(topY, halfW) {
    const life = R.range(0.22, 0.44);
    wisps.push({
      x: R.range(-halfW * 0.82, halfW * 0.82),
      y: topY + R.range(-4, 6),
      vx: R.range(-10, 10),
      vy: -R.range(32, 65),
      r: R.range(1.6, 3.3),
      life,
      max: life,
    });
  }

  let t = 0;
  let swellBurstDone = false;

  /**
   * Symmetrical column profile:
   * - Opening [SPIRE_RISE..PEAK_START]: slender spire climbs from 40 px -> HMAX, then swells wide (pinch 1 -> 0)
   * - Peak    [PEAK_START..PINCH_START]: full wide roaring inferno cylinder (pinch = 0)
   * - Ending  [PINCH_START..DYING_START]: pinches inward (pinch 0 -> 1), then shrinks from HMAX -> 40 px
   */
  function pillarProfile(tt) {
    if (tt < SPIRE_RISE || tt >= DYING_START) return { h: 0, w: 0, pinch: 1, power: 0 };

    const handoffH = Math.min(44, HMAX * 0.4);
    let h, pinch, power;

    if (tt < SWELL_START) {
      // Rising slender flame spire (mirror of SPIRE_DROP..DYING_START)
      const u = ease.outCubic(seg(tt, SPIRE_RISE, SWELL_START));
      h = lerp(handoffH, HMAX * 0.92, u);
      pinch = lerp(1, 0.9, u);
      power = lerp(0.35, 0.72, u);
    } else if (tt < PEAK_START) {
      // Swelling outward from slender spire into full cylindrical inferno (mirror of PINCH_START..SPIRE_DROP)
      const u = ease.inOutCubic(seg(tt, SWELL_START, PEAK_START));
      h = lerp(HMAX * 0.92, HMAX, u);
      pinch = lerp(0.9, 0, u);
      power = lerp(0.72, 1, u);
    } else if (tt < PINCH_START) {
      // Peak roaring cylinder
      h = HMAX + noise(tt * 9, S + 2) * 3.0;
      pinch = 0;
      power = 1;
    } else if (tt < SPIRE_DROP) {
      // Pinches inward into tall slender spire (Frame 4)
      const u = ease.inOutCubic(seg(tt, PINCH_START, SPIRE_DROP));
      h = lerp(HMAX, HMAX * 0.92, u) + noise(tt * 9, S + 2) * 2.5 * (1 - u);
      pinch = lerp(0, 0.92, u);
      power = lerp(1, 0.7, u);
    } else {
      // Slender spire collapses downward to meet the dying small amber flame
      const u = ease.inQuad(seg(tt, SPIRE_DROP, DYING_START));
      h = lerp(HMAX * 0.92, handoffH, u);
      pinch = lerp(0.92, 1, u);
      power = lerp(0.7, 0.35, u);
    }

    const w = WMAX * lerp(1, 0.42, pinch);
    return { h, w, pinch, power };
  }

  /** Heat intensity 0..1 on the crater rim & floor (smooth rise -> peak -> smooth cool). */
  function groundHeat(tt) {
    const rise = smooth(0.06, PEAK_START - 0.05, tt);
    const cool = 1 - smooth(PINCH_START, DYING_END + 0.08, tt);
    return clamp(rise * cool);
  }

  /** Crater visibility 0..1 (grows out of floor at start, lingers at end, fades cleanly to 0). */
  function craterAlphaAt(tt) {
    const fadeIn = smooth(0, 0.14, tt);
    const fadeOut = 1 - smooth(CRATER_HOLD, meta.duration - 0.04, tt);
    return clamp(fadeIn * fadeOut);
  }

  function drawCrater(p, teeth, heat, alpha, isFront) {
    if (alpha <= 0.02) return;
    const grow = lerp(0.25, 1, ease.outCubic(seg(t, 0, 0.24)));
    if (isFront) {
      const rw = rimWidth * lerp(0.7, 1, grow);
      p.rect(-rw, -1.5, rw * 2, 3.5, rp.outline, alpha);
      p.line(-rw * 0.94, 0.5, rw * 0.94, 0.5, rp.dark, alpha);
      if (heat > 0.04) {
        const gCol = heat > 0.45 ? C[3] : C[1];
        p.line(-rw * 0.84, -1, rw * 0.84, -1, gCol, alpha * clamp(heat * 1.15));
      }
    }
    for (const d of teeth) {
      const h = d.h * grow;
      if (h < 1) continue;
      const tipX = d.x + d.lean * h * 1.05;
      const tipY = -h;
      const xL = d.x - d.w * 0.55;
      const xR = d.x + d.w * 0.55;
      p.tri(xL, 2, xR, 2, tipX, tipY, rp.outline, alpha);
      p.tri(
        lerp(d.x, xL, 0.68),
        1,
        lerp(d.x, xR, 0.68),
        1,
        lerp(d.x, tipX, 0.76),
        tipY * 0.74,
        isFront ? d.shade : rp.dark,
        alpha
      );
      if (isFront && heat > 0.06) {
        const innerX = d.x < 0 ? xR : xL;
        const rimCol = heat > 0.55 ? C[4] : heat > 0.2 ? C[2] : C[1];
        p.line(innerX, 0, tipX, tipY, rimCol, alpha * clamp(heat * 0.95));
      }
    }
  }

  /**
   * Small translucent amber-to-orange flame tongue:
   * - Opening (reverse of Frame 5): grows smoothly up from crater (u: 0 -> 1) and intensifies
   * - Ending  (Frame 5): shrinks smoothly down into crater (u: 1 -> 0) and fades
   */
  function drawSmallFlame(p, intensity) {
    if (intensity <= 0.02) return;
    const h = lerp(4, Math.min(46, HMAX * 0.42), ease.outQuad(intensity));
    const wBase = lerp(5, 17, intensity);
    const alpha = clamp(intensity * 1.2) * lerp(0.58, 0.95, intensity);
    if (h < 2 || alpha <= 0.02) return;

    // Transitions smoothly from muted warm amber (when tiny) to bright golden-orange (right before spire handoff)
    const bright = smooth(0.55, 1, intensity);
    const coreCol = mix(mix(C[4], C[5], 0.3), C[6], bright);
    const midCol = mix(mix(C[3], C[4], 0.35), C[4], bright);
    const rimCol = C[2];

    for (let y = 0; y >= -Math.ceil(h); y--) {
      const ay = -y;
      const v = ay / h;
      const sway = noise(ay * 0.11 - t * 6.5, S + 111) * 3.8 * v;
      const bell = 1 + 0.38 * Math.pow(clamp(1 - v * 2.4), 2);
      const halfW =
        wBase * bell * Math.pow(1 - v, 0.82) * (0.88 + 0.15 * Math.sin(v * Math.PI * 2 + t * 8));
      for (let x = Math.floor(sway - halfW - 1); x <= Math.ceil(sway + halfW + 1); x++) {
        const q = Math.abs(x - sway) / Math.max(0.8, halfW);
        if (q > 1) continue;
        const col = q > 0.74 ? rimCol : q > 0.34 ? midCol : coreCol;
        const pxAlpha = alpha * (q > 0.74 ? 0.88 : 0.78);
        if (pxAlpha >= 0.92) p.px(x, y, col);
        else p.blend(x, y, col, pxAlpha);
      }
    }
    p.glow(0, -h * 0.35, 22 * (0.45 + 0.55 * intensity), C[2], 0.18 * intensity);
  }

  function drawColumn(p) {
    const { h, w, pinch, power } = pillarProfile(t);
    if (h < 4 || w < 2) return;

    const scroll = t * 5.8;
    const crownMax = lerp(28, 18, pinch) * clamp(h / HMAX);
    const yTopMax = Math.ceil(h + crownMax);

    // Organic multi-peaked fiery crown skyline (tallest in center/mid, gracefully tapering at edges)
    const nPeaks = pinch > 0.55 ? 3 : 7;
    const peaks = [];
    for (let i = 0; i < nPeaks; i++) {
      const u = nPeaks === 1 ? 0 : (i / (nPeaks - 1)) * 2 - 1;
      const dome = 1 - u * u * (pinch > 0.4 ? 0.78 : 0.48);
      const wave = 0.5 + 0.5 * noise(t * (7.5 + (i % 3) * 2.1) + i * 2.9, S + 40 + i);
      peaks.push({
        u: u * lerp(0.76, 0.45, pinch) + noise(t * 5.2 + i, S + 80) * 0.1,
        h: (11 + 19 * wave) * dome * clamp(h / (HMAX * 0.85)),
        spread: lerp(0.24, 0.48, pinch) * (0.82 + 0.28 * ((i + 1) % 2)),
      });
    }

    const turb2 = (x, y) => noise2(x, y, S + 21) * 0.66 + noise2(x * 2.1, y * 2.1, S + 73) * 0.34;

    for (let y = 0; y >= -yTopMax; y--) {
      const ay = -y;
      const v = ay / Math.max(1, h);

      let halfW;
      if (pinch < 0.02) {
        const baseFlare = 1 + 0.14 * Math.pow(clamp(1 - ay / 14), 2);
        const sideRipple = 1 + 0.042 * noise(ay * 0.14 - t * 14, S + 11);
        halfW = w * baseFlare * sideRipple;
      } else {
        const bell = 1 + 0.98 * pinch * Math.pow(clamp(1 - ay / (30 + 6 * pinch)), 1.9);
        const spireTaper = lerp(1, 0.22, Math.pow(clamp(v * 0.98), 1.12));
        const swayW = 1 + 0.09 * noise(ay * 0.11 - t * 11, S + 11);
        halfW = w * lerp(1, spireTaper, pinch) * bell * swayW;
      }

      if (halfW < 0.8) continue;

      const cx = noise(ay * 0.042 - t * 4.8, S + 5) * lerp(1.1, 4.4, pinch) * clamp(v);
      const x0 = Math.floor(cx - halfW);
      const x1 = Math.ceil(cx + halfW);

      const spineOff = noise(ay * 0.055 - t * 6.8, S + 17) * halfW * 0.26;
      const crownMargin = Math.min(16, h * 0.35);
      const inCrownZone = ay > h - crownMargin;

      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const q = Math.abs(dx) / halfW;
        if (q > 1) continue;

        let crownDist = 999;
        if (inCrownZone) {
          const u = dx / Math.max(1, halfW);
          const uSway =
            u - noise(ay * 0.16 - t * 10, S + 99) * 0.18 * clamp((ay - (h - crownMargin)) / 24);
          let peakH = -12;
          for (let i = 0; i < nPeaks; i++) {
            const pk = peaks[i];
            const d = Math.abs(uSway - pk.u) / pk.spread;
            if (d < 1.25) {
              const ph = pk.h * Math.pow(clamp(1 - d * 0.82), 1.35);
              if (ph > peakH) peakH = ph;
            }
          }
          const edgeDrop = Math.pow(q, 2.5) * 18 * clamp(h / (HMAX * 0.75));
          const localTop = h - crownMargin * 0.45 + peakH - edgeDrop;
          crownDist = localTop - ay;
          if (crownDist < 0) continue;
        }

        const tb = turb2(dx * 0.078, ay * 0.05 - scroll);
        const lickRipple = Math.sin(dx * 0.42 + tb * 3.2) * 0.11;

        const bridgeWave = Math.sin(ay * 0.115 - t * 14.5 + tb * 2.8);
        const bridgeBoost = smooth(0.28, 0.88, bridgeWave) * 0.56 * (1 - pinch * 0.65);

        const upperHot =
          smooth(0.54, 0.9, v) * (1 - smooth(0.94, 1.15, v)) * 0.42 * (1 - pinch * 0.7);
        const baseHot = clamp(1 - ay / 24) * 0.34;

        let col;
        if (crownDist < 4.0) {
          col = crownDist < 1.4 ? C[1] : crownDist < 2.6 ? C[2] : C[4];
        } else if (q > 0.91) {
          col = q > 0.96 ? C[1] : C[2];
        } else if (q > 0.82 && pinch < 0.55 && crownDist > 8) {
          col = tb > -0.35 ? C[6] : C[4];
        } else {
          const spineDist = Math.abs(dx - spineOff) / halfW;
          const spineHeat = (1 - smooth(0.24, 0.66, spineDist)) * 0.78;
          const chamberCarve =
            smooth(0.28, 0.66, q) * (1 - smooth(0.76, 0.85, q)) * (0.58 - tb * 0.25);
          const heatVal =
            spineHeat +
            upperHot +
            baseHot +
            bridgeBoost +
            tb * 0.36 +
            lickRipple -
            chamberCarve -
            pinch * 0.18;

          if (heatVal > 0.98) col = C[7];
          else if (heatVal > 0.45) col = C[6];
          else if (heatVal > 0.31) col = C[5];
          else if (heatVal > 0.17) col = C[3];
          else if (heatVal > 0.04) col = C[2];
          else col = C[1];
        }

        p.px(x, y, col);
      }
    }

    const glowK = lerp(0.12, 0.23, power);
    p.glow(0, -h * 0.45, WMAX * (1.5 + 0.7 * power), C[3], glowK);
    p.glow(0, -14, WMAX * 1.8, C[4], glowK * 1.15);
    p.glow(0, -h * 0.9, WMAX * 1.5, C[2], glowK * 0.85);
  }

  return {
    update(dt) {
      t += dt;

      const { h, w, pinch } = pillarProfile(t);

      // Rock & spark burst when the rising slender spire swells into the full roaring pillar!
      if (!swellBurstDone && t >= SWELL_START + 0.08) {
        swellBurstDone = true;
        const nChunks = Math.round(12 * DEB);
        for (let i = 0; i < nChunks; i++) spawnChunk(true);
        const nSparks = Math.round(20 * SPK);
        for (let i = 0; i < nSparks; i++) spawnSpark(4, HMAX * 0.5, 1);
      }

      // Gentle embers & crown licks rising while the initial spire climbs
      if (t >= SPIRE_RISE - 0.06 && t < SWELL_START + 0.08 && h > 10) {
        if (R.chance(dt * 24 * SPK)) spawnSpark(4, h * 0.78, 0.58);
        if (R.chance(dt * 22)) spawnWisp(-h - 2, w * 0.7);
      }

      // Full continuous debris, flanking sparks, and crown flame drops during roaring pillar + collapse
      if (t >= SWELL_START + 0.08 && t < DYING_START - 0.05 && h > 16) {
        const roarAmt = 1 - pinch;
        if (roarAmt > 0.35 && R.chance(dt * 28 * DEB * roarAmt)) {
          spawnChunk(false);
        }
        if (R.chance(dt * 52 * SPK * (0.28 + 0.72 * roarAmt))) {
          spawnSpark(4, h * 0.76, lerp(0.55, 1, roarAmt));
        }
        if (R.chance(dt * 28 * (0.45 + 0.55 * roarAmt))) {
          spawnWisp(-h - 8, w);
        }
      }

      for (let i = chunks.length - 1; i >= 0; i--) {
        const c = chunks[i];
        c.life -= dt;
        if (c.life <= 0) {
          chunks.splice(i, 1);
          continue;
        }
        c.vx *= Math.exp(-1.5 * dt);
        c.vy += 105 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.a += c.va * dt;
        if (c.y > 0) {
          c.y = 0;
          c.vy = -Math.abs(c.vy) * 0.22;
          c.vx *= 0.55;
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        s.vx *= Math.exp(-2.1 * dt);
        s.vy += 115 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.y > 2) sparks.splice(i, 1);
      }

      for (let i = wisps.length - 1; i >= 0; i--) {
        const q = wisps[i];
        q.life -= dt;
        if (q.life <= 0) {
          wisps.splice(i, 1);
          continue;
        }
        q.vx *= Math.exp(-2.4 * dt);
        q.vy -= 22 * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
      }
    },

    drawBack(p) {
      if (t >= meta.duration) return;
      const craterAlpha = craterAlphaAt(t);
      const heat = groundHeat(t);
      if (craterAlpha > 0.01) {
        drawCrater(p, backTeeth, heat, craterAlpha, false);
      }
      if (heat > 0.04) {
        p.glow(0, 0, rimWidth * 1.3, C[2], 0.2 * heat);
      }
    },

    draw(p) {
      if (t >= meta.duration) return;

      const { h, pinch, power } = pillarProfile(t);
      const heat = groundHeat(t);
      const craterAlpha = craterAlphaAt(t);

      // 1. Opening growing small flame (reverse of Frame 5) OR main column/spire OR ending dying flame (Frame 5)
      if (t >= IGNITE_START && t < SPIRE_RISE) {
        drawSmallFlame(p, seg(t, IGNITE_START, SPIRE_RISE));
      } else if (t >= SPIRE_RISE && t < DYING_START) {
        drawColumn(p);
      } else if (t >= DYING_START && t < DYING_END) {
        drawSmallFlame(p, 1 - seg(t, DYING_START, DYING_END));
      }

      // 2. Detached crown flame drops rising above the crown
      for (const q of wisps) {
        const k = q.life / q.max;
        const r = q.r * (0.35 + 0.65 * k);
        p.ellipse(q.x, q.y, r * 0.68, r * 1.35, k > 0.55 ? C[3] : C[1]);
        if (k > 0.5 && r > 1.2) {
          p.ellipse(q.x, q.y + 0.4, r * 0.36, r * 0.68, C[5]);
        }
      }

      // 3. Bold upward-outward fiery base splash wedges (growing smoothly as spire rises & swells, shrinking on collapse)
      if (t >= SPIRE_RISE && t < DYING_START && h > 10) {
        const spikeScale = lerp(0.32, 1, power) * lerp(1, 0.58, pinch);
        for (const sp of baseSpikes) {
          const fl = 0.72 + 0.34 * Math.sin(t * sp.freq + sp.phase);
          const x0 = sp.xOff * lerp(0.65, 1, 1 - pinch * 0.45);
          drawBaseFlameWedge(p, x0, -1, sp.angle, sp.len * spikeScale * fl, sp.w * spikeScale, C, 1);
        }
      }

      // 4. Flying dark charred rock shards IN FRONT of bright fire core
      for (const c of chunks) {
        const k = clamp(c.life / c.max);
        const a = clamp(k * 3);
        const rim = heat > 0.25 ? C[3] : 0;
        drawRockShard(p, c.x, c.y, c.r * (0.68 + 0.32 * k), c.a, rp, rim, a);
      }

      // 5. Bold flanking diagonal streaking orange-red sparks
      for (const s of sparks) {
        const k = clamp(s.life / s.max);
        const a = clamp(k * 1.5);
        const mag = Math.hypot(s.vx, s.vy) || 1;
        const spLen = Math.min(7, 2.0 + mag * 0.036);
        const ux = s.vx / mag;
        const uy = s.vy / mag;
        const headCol = s.hot && k > 0.4 ? C[5] : k > 0.3 ? C[3] : C[2];
        p.line(s.x - ux * spLen, s.y - uy * spLen, s.x, s.y, C[1], a);
        p.line(s.x - ux * spLen * 0.55, s.y - uy * spLen * 0.55, s.x, s.y, headCol, a);
        if (s.size > 1) {
          p.px(s.x, s.y, C[6]);
          p.px(s.x - ux, s.y - uy + 1, C[3]);
        }
        p.glow(s.x, s.y, 4.5, C[3], 0.28 * k);
      }

      // 6. Front chunky jagged shattered-earth crater rim along y = 0
      if (craterAlpha > 0.01) {
        drawCrater(p, frontTeeth, heat, craterAlpha, true);
      }
    },
  };
}

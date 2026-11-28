import {
  Rng,
  fit,
  clamp,
  lerp,
  seg,
  smooth,
  ease,
  noise,
  band,
  TAU,
  WHITE,
  hex,
  mix,
  scale,
} from "pixelfx";

export const meta = {
  name: "裂地炎爆",
  desc: "炽烈重击震裂地面，熔岩裂纹呈透视放射状蔓延并窜起参差尖锐的火舌，两侧扫出锐利白色气浪弧线与卷曲烟丝，背光深灰浓烟与双层炽环轰然翻涌后冷却消散。",
  tags: ["store", "fire", "magma", "slam", "explosion", "anime", "ground", "one-shot"],
  size: [224, 152],
  origin: [112, 122],
  duration: 2.3,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: [
      "#5c0d2e",
      "#a81a44",
      "#e6353b",
      "#ff5e1a",
      "#ff9b1c",
      "#ffd932",
      "#fff58c",
      "#ffffff",
    ],
    smoke: "#2d2a38",
    dust: "#dfe4f0",
    radius: 86,
    intensity: 1,
    sparks: 1,
    seed: 13,
  },
  schema: {
    smoke: { label: "浓烟基色", group: "颜色" },
    dust: { label: "气浪烟丝色", group: "颜色" },
    radius: { label: "裂地半径", group: "形态", min: 48, max: 100, step: 4, unit: "px" },
    intensity: { label: "爆裂强度", group: "形态", min: 0.4, max: 1.8, step: 0.1, unit: "×" },
    sparks: { label: "火星密度", group: "粒子", min: 0, max: 2.5, step: 0.1, unit: "×" },
  },
};

const ROAR_END = 0.88;
const COOL_END = 1.98;

/** Stylized sharp curved anime magma flame spire erupting from a crack seam. */
function drawFlameSpire(p, x, y, h, halfW, lean, C, t, seed) {
  if (h < 2.5 || halfW < 0.7) return;
  const wob1 = noise(t * 15 + seed, seed + 5) * 1.8;
  const wob2 = noise(t * 19 + seed * 1.3, seed + 19) * 1.1;
  const tipX = x + lean + wob1;
  const tipY = y - h;
  const midY = y - h * 0.52;
  const midX = x + lean * 0.35 + wob2;

  p.poly(
    [
      [x - halfW, y],
      [midX - halfW * 0.62, midY],
      [tipX, tipY],
      [midX + halfW * 0.62, midY],
      [x + halfW, y],
    ],
    C[2]
  );

  p.poly(
    [
      [x - halfW * 0.72, y],
      [midX - halfW * 0.42, midY + 1],
      [lerp(x, tipX, 0.86), lerp(y, tipY, 0.86)],
      [midX + halfW * 0.42, midY + 1],
      [x + halfW * 0.72, y],
    ],
    C[3]
  );

  if (h > 6) {
    p.tri(
      x - halfW * 0.42,
      y,
      x + halfW * 0.42,
      y,
      lerp(x, tipX, 0.72),
      lerp(y, tipY, 0.72),
      C[5]
    );
  }
  if (h > 11) {
    p.tri(
      x - halfW * 0.24,
      y,
      x + halfW * 0.24,
      y,
      lerp(x, tipX, 0.36),
      lerp(y, tipY, 0.36),
      C[6]
    );
  }
}

/** Fast, crisp layered translucent smoke puff with soft outer feather & warm backlit inner rim. */
function drawBacklitCloud(p, q, k, smkDark, smkRim, litCol, bloom) {
  const age = 1 - k;
  const r = q.r * (0.62 + 0.56 * ease.outCubic(clamp(age * 2.4)) + 0.22 * age);
  const a = clamp(age * 11) * clamp(k * 2.1) * q.a;
  if (r < 2 || a <= 0.015) return;

  // Two-step constant-alpha discs (4x faster than per-pixel closure, zero harsh edge!)
  p.disc(q.x, q.y, r, smkRim, a * 0.34);
  p.disc(q.x, q.y + r * 0.05, r * 0.8, smkDark, a * 0.62);

  // Warm rose-orange backlit rim on the face turned toward the central fire plume
  if (bloom > 0.06) {
    const dx = -q.x;
    const dy = -26 - q.y;
    const dist = Math.hypot(dx, dy) || 1;
    const prox = clamp(1 - dist / 90);
    if (prox > 0.12) {
      const ux = dx / dist;
      const uy = dy / dist;
      p.disc(q.x + ux * r * 0.36, q.y + uy * r * 0.36, r * 0.5, litCol, a * bloom * prox * 0.36);
    }
  }
}

export function create(o) {
  const C = fit(o.palette, 8);
  const smkBase = hex(o.smoke ?? "#2d2a38");
  const smkDark = scale(smkBase, 0.76);
  const smkRim = mix(smkBase, WHITE, 0.14);
  const smkLit = mix(C[2], C[4], 0.52);
  const dustCol = hex(o.dust ?? "#dfe4f0");
  const dustDim = scale(dustCol, 0.72);
  const scorch = scale(smkBase, 0.42);

  const RAD = o.radius ?? 86;
  const INT = o.intensity ?? 1;
  const SPK = o.sparks ?? 1;
  const S = (o.seed ?? 13) * 23;
  const R = new Rng(o.seed ?? 13);

  // 1. Perspective angular magma floor crack network
  const cracks = [];
  const nMain = 10;
  const ringNodes = [];
  for (let i = 0; i < nMain; i++) {
    const baseA = (i / nMain) * TAU + R.range(-0.16, 0.16);
    const len = RAD * R.range(0.6, 0.96);
    const segs = 4;
    const pts = [[0, 0]];
    let a = baseA;
    for (let s = 1; s <= segs; s++) {
      a += R.range(-0.26, 0.26);
      const d = (s / segs) * len;
      const px = Math.cos(a) * d;
      const py = Math.sin(a) * d * 0.2 + 1.5;
      pts.push([px, py]);
      if (s === 2) ringNodes.push([px, py, a]);
    }
    cracks.push({ pts, t0: R.range(0, 0.05), grow: R.range(0.07, 0.14), major: true });
  }
  for (let i = 0; i < ringNodes.length; i++) {
    const a = ringNodes[i];
    const b = ringNodes[(i + 1) % ringNodes.length];
    if (R.chance(0.78)) {
      const mx = lerp(a[0], b[0], 0.5) + R.range(-4, 4);
      const my = lerp(a[1], b[1], 0.5) + R.range(-1.4, 1.4);
      cracks.push({
        pts: [
          [a[0], a[1]],
          [mx, my],
          [b[0], b[1]],
        ],
        t0: R.range(0.04, 0.11),
        grow: R.range(0.07, 0.14),
        major: false,
      });
    }
  }

  // 2. Dynamically clustered, uneven vertical magma flame spires
  const spires = [];
  const spireSpecs = [
    [-0.68, 0, 27, 4.2, -3.0, 0.05, false],
    [-0.60, 2, 16, 2.8, -1.8, 0.08, true],
    [-0.42, -3, 12, 2.4, -1.2, 0.09, false],
    [-0.14, 5, 25, 4.2, -1.5, 0.03, true],
    [-0.08, 6, 13, 2.4, -0.5, 0.07, true],
    [0.32, 8, 44, 5.2, 1.5, 0.02, true],
    [0.39, 7, 26, 3.6, 3.2, 0.05, true],
    [0.24, 6, 15, 2.6, 0.5, 0.08, true],
    [0.64, 1, 20, 3.4, 2.5, 0.06, false],
    [0.74, 2, 13, 2.5, 3.8, 0.10, true],
    [0.83, -1, 22, 3.4, 4.2, 0.07, false],
  ];
  for (let i = 0; i < spireSpecs.length; i++) {
    const [xf, yf, h, hw, lean, delay, front] = spireSpecs[i];
    spires.push({
      x: xf * RAD * 0.9 + R.range(-2.5, 2.5),
      y: yf,
      h: h * INT * R.range(0.9, 1.12),
      hw: hw * R.range(0.9, 1.1),
      lean,
      delay,
      life: R.range(0.68, 1.12),
      front,
      seed: S + i * 17,
    });
  }

  const clouds = [];
  const sparks = [];
  const ash = [];

  function spawnCloud(side, back) {
    const x0 = side * R.range(22, RAD * 0.58);
    const y0 = -R.range(back ? 16 : 8, back ? 44 : 26);
    const life = R.range(1.1, 1.82);
    clouds.push({
      x: x0,
      y: y0,
      vx: side * R.range(24, 58) + R.range(-6, 6),
      vy: -R.range(14, 36),
      r: R.range(back ? 15 : 10, back ? 24 : 17) * INT,
      a: back ? R.range(0.84, 0.98) : R.range(0.76, 0.92),
      side,
      back,
      life,
      max: life,
    });
  }

  function spawnSpark(burst = false) {
    const a = -Math.PI * R.range(0.08, 0.92);
    const sp = R.range(burst ? 42 : 24, burst ? 116 : 68);
    const life = R.range(0.45, 1.2);
    sparks.push({
      x: R.range(-RAD * 0.6, RAD * 0.6),
      y: -R.range(4, 32),
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - R.range(12, 28),
      life,
      max: life,
      bright: R.chance(0.6),
      size: R.chance(0.38) ? 2 : 1,
      ph: R.range(0, TAU),
    });
  }

  function spawnAsh() {
    const life = R.range(0.55, 1.1);
    ash.push({
      x: R.range(-RAD * 0.28, RAD * 0.28),
      y: -R.range(8, 36),
      vx: R.range(-24, 24),
      vy: -R.range(28, 66),
      r: R.range(1.2, 2.6),
      life,
      max: life,
    });
  }

  const edgeWisps = [
    { side: -1, x0: -RAD * 0.9, h: 68 * INT, amp: 8.5, phase: 0.4, delay: 0.04, life: 0.78 },
    { side: 1, x0: RAD * 0.9, h: 62 * INT, amp: 9.0, phase: 2.1, delay: 0.05, life: 0.74 },
    { side: -1, x0: -RAD * 0.72, h: 38 * INT, amp: 5.5, phase: 1.4, delay: 0.1, life: 0.62 },
    { side: 1, x0: RAD * 0.74, h: 40 * INT, amp: 5.5, phase: 3.3, delay: 0.11, life: 0.64 },
  ];

  let t = 0;
  let burstDone = false;

  /** Crisp sweeping white anime ground-shockwave ribbons & rising unraveling wisps. */
  function drawGroundWindArcs(p, isBack) {
    if (t <= 0.64) {
      const u = seg(t, 0, 0.64);
      const expand = ease.outQuart(seg(t, 0, 0.36));
      const rx = lerp(20, RAD * 1.06, expand);
      const ry = rx * 0.19;
      const cy = 2;

      const minCos = isBack ? lerp(0.5, 0.96, u) : lerp(0.18, 0.95, ease.inQuad(u));
      const steps = 32;
      const aStart = isBack ? Math.PI : 0;
      const aEnd = isBack ? TAU : Math.PI;
      let prev = null;
      for (let i = 0; i <= steps; i++) {
        const ang = lerp(aStart, aEnd, i / steps);
        const edgeW = Math.abs(Math.cos(ang));
        if (edgeW < minCos) {
          prev = null;
          continue;
        }
        const px = Math.cos(ang) * rx;
        const py = cy + Math.sin(ang) * ry;
        if (prev) {
          p.line(prev[0], prev[1], px, py, isBack ? dustDim : dustCol);
          if (!isBack && u < 0.55 && edgeW > 0.7) {
            p.line(prev[0], prev[1] + 1, px, py + 1, dustDim);
          }
        }
        prev = [px, py];
      }

      if (!isBack && u < 0.78) {
        const tipK = 1 - ease.inQuad(u / 0.78);
        for (const side of [-1, 1]) {
          const tx = side * rx * 0.96;
          const ty = cy - 1;
          const splashH = lerp(6, 15, expand) * tipK * INT;
          const flareOut = side * lerp(5, 13, expand) * (0.4 + 0.6 * tipK);
          if (splashH > 2) {
            p.tri(
              tx - side * 5 * tipK,
              ty + 1,
              tx + side * 2 * tipK,
              ty + 2,
              tx + flareOut,
              ty - splashH,
              dustCol
            );
            p.tri(
              tx - side * 8 * tipK,
              ty + 1,
              tx - side * 2 * tipK,
              ty + 1,
              tx - side * 4 + flareOut * 0.45,
              ty - splashH * 0.62,
              dustDim
            );
          }
        }
      }
    }

    if (!isBack) {
      for (const w of edgeWisps) {
        const u = (t - w.delay) / w.life;
        if (u <= 0 || u >= 1) continue;
        const headF = ease.outCubic(clamp(u * 1.45));
        const tailF = ease.inQuad(clamp((u - 0.25) / 0.75));
        if (headF <= tailF + 0.04) continue;

        const segs = 14;
        const xBase = w.x0 * lerp(0.84, 1.05, ease.outCubic(u));
        let prev = null;
        for (let i = 0; i <= segs; i++) {
          const f = lerp(tailF, headF, i / segs);
          const y = -3 - w.h * f;
          const x =
            xBase +
            Math.sin(f * Math.PI * 1.9 + w.phase - t * 4.5) * w.amp * f +
            w.side * f * f * 9;
          if (prev) {
            p.line(prev[0], prev[1], x, y, f < 0.55 ? dustCol : dustDim);
          }
          prev = [x, y];
        }
      }
    }
  }

  /** Draw glowing angular magma floor cracks cooling from yellow -> orange -> magenta -> scorch. */
  function drawCracks(p) {
    const cool = smooth(ROAR_END, COOL_END, t);
    const fadeOut = 1 - smooth(COOL_END - 0.14, meta.duration - 0.05, t);
    if (fadeOut <= 0.02) return;

    const heat = clamp(smooth(0, 0.06, t) * (1 - cool));

    for (const c of cracks) {
      const grow = clamp((t - c.t0) / c.grow);
      if (grow <= 0) continue;
      const totalSegs = c.pts.length - 1;
      const prog = grow * totalSegs;

      for (let i = 0; i < totalSegs; i++) {
        const segP = clamp(prog - i);
        if (segP <= 0) break;
        const [x0, y0] = c.pts[i];
        const [x1, y1] = c.pts[i + 1];
        const ex = lerp(x0, x1, segP);
        const ey = lerp(y0, y1, segP);
        const distU = i / totalSegs;
        const segHeat = clamp(heat * (1.15 - distU * 0.55));

        if (c.major) {
          p.line(x0, y0 + 1, ex, ey + 1, scorch, fadeOut * 0.85);
          p.line(x0, y0 - 1, ex, ey - 1, scorch, fadeOut * 0.7);
        }

        if (segHeat > 0.04) {
          const col =
            segHeat > 0.8
              ? C[6]
              : segHeat > 0.58
                ? C[5]
                : segHeat > 0.36
                  ? C[4]
                  : segHeat > 0.18
                    ? C[3]
                    : C[1];
          p.line(x0, y0, ex, ey, col, fadeOut);
          if (c.major && segHeat > 0.55 && i < 2) {
            p.line(x0, y0 + 0.5, ex, ey + 0.5, C[3], fadeOut * 0.85);
          }
          if (i % 2 === 0 && segHeat > 0.25) {
            p.glow(ex, ey, 6 + 6 * segHeat, C[3], 0.18 * segHeat * fadeOut);
          }
        } else {
          p.line(x0, y0, ex, ey, scorch, fadeOut * 0.6);
        }
      }
    }
  }

  /** Fast single-pass painterly radial backlit fire plume behind the epicenter (ZERO bullseye seams!). */
  function drawBacklitBloom(p) {
    if (t > 1.48) return;
    const rise = ease.outExpo(seg(t, 0, 0.14));
    const fade = 1 - smooth(0.38, 1.45, t);
    const k = rise * fade;
    if (k <= 0.02) return;

    const rPlume = 42 * INT * (0.7 + 0.36 * ease.outCubic(seg(t, 0, 0.6)));
    // Soft additive backlit fire cloud (single fast glow stack, never leaks below canvas!)
    p.glow(-5, -44 * INT, rPlume * 1.05, C[1], 0.32 * k);
    p.glow(4, -30 * INT, rPlume * 1.25, C[2], 0.42 * k);
    p.glow(0, -22 * INT, rPlume * 0.92, C[3], 0.52 * k);
    p.glow(0, -12 * INT, rPlume * 0.52, C[5], 0.55 * k);
    p.glow(0, -8, Math.min(62, RAD * 0.72), C[2], 0.18 * k);

    // Subtle soft opaque-tinted rose-orange core body so the plume reads brightly even over mid/light tones
    p.disc(0, -24 * INT, rPlume * 0.62, C[2], k * 0.24);
    p.disc(0, -14 * INT, rPlume * 0.42, C[3], k * 0.32);
    p.disc(0, -9 * INT, rPlume * 0.24, C[5], k * 0.38);
  }

  /** Dual tilted glowing shock rings (crimson outer + golden-yellow upper, crisp anime strokes). */
  function drawShockRings(p, isBack) {
    if (t < 0.02 || t > 0.56) return;
    const keep = isBack ? (g) => Math.sin(g) < 0 : (g) => Math.sin(g) >= 0;

    const u1 = seg(t, 0.02, 0.48);
    if (u1 > 0 && u1 < 1) {
      const k1 = 1 - u1;
      const r1 = lerp(16, RAD * 0.8, ease.outCubic(u1));
      const y1 = -lerp(6, 28 * INT, ease.outQuad(u1));
      band(p, 0, y1, r1, 0.2, Math.max(1.2, 3.0 * k1), clamp(k1 * 1.5), [C[0], C[1], C[2], C[3]], keep, u1 < 0.14);
    }

    const u2 = seg(t, 0.05, 0.54);
    if (u2 > 0 && u2 < 1) {
      const k2 = 1 - u2;
      const r2 = lerp(10, RAD * 0.48, ease.outCubic(u2));
      const y2 = -lerp(14, 58 * INT, ease.outCubic(u2));
      band(p, 0, y2, r2, 0.18, Math.max(1, 2.2 * k2), clamp(k2 * 1.5), [C[3], C[4], C[5], C[6]], keep, u2 < 0.16);
    }
  }

  return {
    update(dt) {
      t += dt;

      if (!burstDone && t >= 0.001) {
        burstDone = true;
        for (let i = 0; i < 12; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          spawnCloud(side, i < 8);
        }
        const nSpk = Math.round(32 * SPK);
        for (let i = 0; i < nSpk; i++) spawnSpark(true);
        for (let i = 0; i < 10; i++) spawnAsh();
      }

      if (t > 0.08 && t < 0.5 && R.chance(dt * 14)) {
        spawnCloud(R.sign(), R.chance(0.7));
      }
      if (t > 0.08 && t < 0.98 && R.chance(dt * 24 * SPK)) {
        spawnSpark(false);
      }

      for (let i = clouds.length - 1; i >= 0; i--) {
        const q = clouds[i];
        q.life -= dt;
        if (q.life <= 0) {
          clouds.splice(i, 1);
          continue;
        }
        q.vx *= Math.exp(-2.4 * dt);
        q.vy = q.vy * Math.exp(-2.2 * dt) - 8 * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        s.vx *= Math.exp(-1.9 * dt);
        s.vy = s.vy * Math.exp(-1.5 * dt) - 18 * dt;
        s.x += s.vx * dt + Math.sin(t * 7 + s.ph) * 8 * dt;
        s.y += s.vy * dt;
      }

      for (let i = ash.length - 1; i >= 0; i--) {
        const a = ash[i];
        a.life -= dt;
        if (a.life <= 0) {
          ash.splice(i, 1);
          continue;
        }
        a.vx *= Math.exp(-2.2 * dt);
        a.vy *= Math.exp(-1.8 * dt);
        a.x += a.vx * dt;
        a.y += a.vy * dt;
      }
    },

    drawBack(p) {
      if (t >= meta.duration) return;
      const bloom = smooth(0, 0.14, t) * (1 - smooth(0.4, 1.45, t));

      drawGroundWindArcs(p, true);
      drawCracks(p);

      for (const q of clouds) {
        if (q.back) drawBacklitCloud(p, q, q.life / q.max, smkDark, smkRim, smkLit, bloom);
      }

      drawBacklitBloom(p);
      drawShockRings(p, true);

      for (const sp of spires) {
        if (sp.front) continue;
        const u = (t - sp.delay) / sp.life;
        if (u <= 0 || u >= 1) continue;
        const env = u < 0.16 ? ease.outExpo(u / 0.16) : 1 - ease.inQuad((u - 0.16) / 0.84);
        const hNow = sp.h * env * (0.88 + 0.16 * Math.sin(t * 22 + sp.seed));
        drawFlameSpire(p, sp.x, sp.y, hNow, sp.hw * (0.4 + 0.6 * env), sp.lean, C, t, sp.seed);
      }
    },

    draw(p) {
      if (t >= meta.duration) return;
      const bloom = smooth(0, 0.14, t) * (1 - smooth(0.4, 1.45, t));

      // 1. Crisp anime ground-slam impact burst on first 3 frames (stays cleanly above floor!)
      if (t < 0.09) {
        const f = 1 - t / 0.09;
        // Horizontal shockwave flare along y = 0 + upward blazing eruption spikes
        p.tri(-32 * f - 6, 0, 32 * f + 6, 0, 0, -4 * f - 1, WHITE);
        p.tri(-24 * f - 4, 0, 24 * f + 4, 0, 0, 3 * f + 1, C[5]);
        drawFlameSpire(p, 0, 1, 34 * f + 8, 9 * f + 2, 0, C, t, S + 3);
        drawFlameSpire(p, -10 * f, 1, 18 * f + 4, 5 * f + 1, -6 * f, C, t, S + 7);
        drawFlameSpire(p, 10 * f, 1, 18 * f + 4, 5 * f + 1, 6 * f, C, t, S + 11);
        p.glow(0, -10, 40 * f, C[5], 0.55 * f);
      }

      // 2. Foreground stylized dark smoke puffs framing left & right flanks
      for (const q of clouds) {
        if (!q.back) drawBacklitCloud(p, q, q.life / q.max, smkDark, smkRim, smkLit, bloom);
      }

      // 3. Dark charred ash flecks swirling inside the bright backlit center
      for (const a of ash) {
        const k = clamp(a.life / a.max);
        p.ellipse(a.x, a.y, a.r * k, a.r * 1.4 * k, smkDark, clamp(k * 2));
      }

      // 4. Near half of dual tilted glowing shock rings
      drawShockRings(p, false);

      // 5. Front-row clustered sharp vertical magma flame spires
      for (const sp of spires) {
        if (!sp.front) continue;
        const u = (t - sp.delay) / sp.life;
        if (u <= 0 || u >= 1) continue;
        const env = u < 0.15 ? ease.outExpo(u / 0.15) : 1 - ease.inQuad((u - 0.15) / 0.85);
        const hNow = sp.h * env * (0.88 + 0.16 * Math.sin(t * 24 + sp.seed));
        drawFlameSpire(p, sp.x, sp.y, hNow, sp.hw * (0.4 + 0.6 * env), sp.lean, C, t, sp.seed);
      }

      // 6. Crisp sweeping white anime ground shockwave arcs, pointed tips & unraveling edge wisps
      drawGroundWindArcs(p, false);

      // 7. Crisp bright white-yellow sparks floating across the dark smoke clouds
      for (const s of sparks) {
        const k = clamp(s.life / s.max);
        const a = clamp(k * 1.8);
        const col = s.bright ? (k > 0.35 ? WHITE : C[6]) : k > 0.4 ? C[5] : C[3];
        if (s.size > 1 && k > 0.25) {
          p.dot(s.x, s.y, col, a);
          p.dot(s.x, s.y - 1, col, a * 0.85);
          p.dot(s.x + 1, s.y, C[4], a * 0.65);
        } else {
          p.dot(s.x, s.y, col, a);
        }
        if (s.bright && k > 0.3) {
          p.glow(s.x, s.y, 4, C[5], 0.28 * k);
        }
      }
    },
  };
}

import { fit, clamp, TAU, WHITE, mix, at } from "pixelfx";

const D = 2.4;
const DEFAULT_PALETTE = ["#140c1b", "#1e0c3c", "#7c24e8", "#8457ff", "#b57aff", "#ec3af2", "#ffd4ff", "#ffffff"];

let cacheKey = "";
let rockCache = [];
let starCache = [];
let dustCache = [];

function hash2i(x, y, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
const hash01 = (x, s) => hash2i(x, 1013, s) / 4294967296;

function vnoise2(x, y, s) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2i(ix, iy, s), b = hash2i(ix + 1, iy, s), c = hash2i(ix, iy + 1, s), d = hash2i(ix + 1, iy + 1, s);
  return ((a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy) / 4294967296) * 2 - 1;
}

function buildCache(seed) {
  const key = String(seed >>> 0);
  if (key === cacheKey) return;
  cacheKey = key;
  rockCache = [];
  for (let i = 0; i < 24; i++) {
    const n = 5 + Math.floor(hash01(i * 7 + 1, seed + 31) * 2.99);
    const verts = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + (hash01(i * 31 + k, seed + 33) - 0.5) * 0.55;
      const r = 0.74 + hash01(i * 13 + k, seed + 37) * 0.34;
      verts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const facet = verts.map(([vx, vy]) => [vx * 0.56 - 0.14, vy * 0.56 - 0.16]);
    rockCache.push({
      a0: hash01(i, seed + 41) * TAU,
      rFrac: 1.8 + hash01(i * 3 + 2, seed + 43) * 0.54,
      size: 1.5 + Math.pow(hash01(i * 5 + 4, seed + 47), 1.6) * 3.0,
      dir: hash01(i * 9, seed + 53) > 0.3 ? 1 : -1,
      ph: hash01(i * 11, seed + 59) * TAU,
      bobF: 2 + (i % 2),
      verts,
      facet,
      pts: verts.map(() => [0, 0]),
      fpts: facet.map(() => [0, 0]),
    });
  }
  starCache = [];
  for (let i = 0; i < 22; i++) {
    starCache.push({
      rFrac: Math.sqrt(hash01(i * 3, seed + 61)) * 0.82,
      a0: hash01(i * 5, seed + 67) * TAU,
      twF: 2 + (i % 4),
      ph: hash01(i * 7, seed + 71) * TAU,
      bright: hash01(i * 11, seed + 73),
    });
  }
  dustCache = [];
  for (let i = 0; i < 56; i++) {
    dustCache.push({
      a0: hash01(i * 3, seed + 79) * TAU,
      rFrac: 1.52 + hash01(i * 7, seed + 83) * 0.82,
      twF: 2 + (i % 3),
      ph: hash01(i * 5, seed + 89) * TAU,
      hue: hash01(i * 11, seed + 97),
    });
  }
}

export const meta = {
  name: "虚空召唤门",
  desc: "紫晶与品红交织的黑洞召唤门：中心暗紫星云与双雷环、白炽三角锯齿内缘、撕裂感能量环与两条外甩旋臂，珍珠点串、细轨道弧与漂浮碎石环绕旋转。",
  tags: ["store", "arcane", "portal", "void", "summoning", "loop"],
  size: [152, 152],
  origin: [76, 76],
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  author: "PixelFX Lab",
  options: {
    palette: DEFAULT_PALETTE,
    coreRadius: 26,
    arms: 2,
    turns: 1,
    debris: 1,
    glow: 1,
    seed: 42,
  },
  schema: {
    coreRadius: { label: "黑洞核心半径", group: "形态", min: 16, max: 28, step: 1, unit: "px" },
    arms: { label: "旋臂数量", group: "形态", type: "integer", min: 1, max: 4, step: 1 },
    turns: { label: "每循环旋转圈数", group: "运动", type: "integer", min: 1, max: 3, step: 1, unit: "圈" },
    debris: { label: "漂浮碎石密度", group: "粒子", min: 0, max: 2, step: 0.1, unit: "×" },
    glow: { label: "辉光强度", group: "颜色", min: 0, max: 2, step: 0.05, unit: "×" },
  },
};

const AL = 512;
const AL_MASK = AL - 1;
let lutBuf = null;
function getLutBuf() {
  if (!lutBuf) {
    lutBuf = {
      re: new Float32Array(AL), rout: new Float32Array(AL), hot: new Float32Array(AL),
      sector: new Float32Array(AL), taper: new Float32Array(65),
    };
  }
  return lutBuf;
}

export function draw(p, t, o) {
  const C = fit(o.palette && o.palette.length ? o.palette : DEFAULT_PALETTE, 8);
  const S = (o.seed ?? 42) >>> 0;
  buildCache(S);
  const R = o.coreRadius ?? 26;
  const nArms = Math.max(1, Math.min(4, Math.round(o.arms ?? 2)));
  const turns = Math.max(1, Math.round(o.turns ?? 1));
  const den = Math.max(0, o.debris ?? 1);
  const glowK = Math.max(0, o.glow ?? 1);
  const DUR = meta.duration;
  const ph = (((t % DUR) + DUR) % DUR) / DUR;
  const rot = ph * TAU * turns;
  const cosR = Math.cos(rot), sinR = Math.sin(rot);

  const cVoidCloud = mix(C[0], C[1], 0.85);
  const cVoidWisp = mix(C[1], C[2], 0.26);
  const cVoidRingDim = mix(C[1], C[2], 0.55);
  const cVoidLip = mix(C[2], C[3], 0.5);
  const cPinkLight = mix(C[5], C[4], 0.45);
  const rockBody = mix(C[0], C[2], 0.2);
  const rockFacet = mix(C[1], C[3], 0.42);
  const hairline = mix(C[1], C[3], 0.45);
  const palV = [C[2], C[3], C[3], C[3], C[4], C[4]];
  const palM = [C[2], C[5], C[5], C[5], mix(C[5], C[6], 0.35), C[6]];
  const palArmMag = [C[3], C[5], C[5], C[5], C[5], cPinkLight, C[6]];
  const palArmVio = [C[2], C[2], C[3], C[3], mix(C[3], C[4], 0.5), C[4], C[6]];

  const sweep = 1.96;
  const armOff0 = 0.55;
  const invR = 1 / R;
  const maxBound = R * 2.24;
  const maxBound2 = maxBound * maxBound;
  const bandBase = 1.9 + R * 0.06;
  const teethSpan = bandBase + 6.4 + R * 0.04;

  const bufs = getLutBuf();
  const taperLUT = bufs.taper;
  for (let k = 0; k <= 64; k++) {
    const u = k / 64;
    const pinch = u < 0.84 ? 1 : Math.max(0.4, (1 - u) / 0.16);
    taperLUT[k] = Math.max(1.2, (0.75 + R * 0.28 * Math.pow(1 - u * 0.85, 0.9)) * pinch);
  }

  const lutREdge = bufs.re;
  const lutRout = bufs.rout;
  const lutHot = bufs.hot;
  const lutSector = bufs.sector;

  for (let k = 0; k < AL; k++) {
    const th = (k / AL) * TAU;
    const a = th - rot;
    lutREdge[k] = R + R * (0.022 * Math.sin(5 * a + 1.2) + 0.016 * Math.sin(11 * a - 0.7));
    lutRout[k] = R * (1.6 + 0.075 * Math.sin(a + 0.7) + 0.05 * Math.sin(3 * a - 1.2) + 0.026 * Math.sin(7 * a - 1.9))
      + (hash01(k >> 4, S + 5) - 0.5) * R * 0.08;
    const t1 = Math.max(0, Math.cos(2 * (a - 0.7)));
    const t2 = Math.max(0, Math.cos(a + 1.9));
    lutHot[k] = 0.45 * t1 * t1 * t1 + 0.55 * t2 * t2 * t2 * t2;
    lutSector[k] = 0.5 + 0.5 * Math.sin(2 * a + 1.1 * Math.sin(a + 0.5));
  }

  drawOrbitArc(p, R * 1.96, 0.82, -rot + 0.55, -rot + 1.45, 0.32, hairline, 0.34);
  drawOrbitArc(p, R * 2.06, 0.86, -rot + 3.65, -rot + 4.2, -0.25, hairline, 0.28);

  const zigK = Math.max(20, Math.round(R * 0.96)) / TAU;
  const nTeeth = Math.round(zigK * TAU);
  const toothH = new Float32Array(nTeeth);
  for (let k = 0; k < nTeeth; k++) toothH[k] = 0.58 + 0.62 * hash01(k, S + 211);

  p.shade(-maxBound, -maxBound, maxBound, maxBound, (x, y, out) => {
    const r2 = x * x + y * y;
    if (r2 > maxBound2) return;
    const th = Math.atan2(y, x);
    const ti = ((th < 0 ? th + TAU : th) * (AL / TAU)) & AL_MASK;
    const rEdge = lutREdge[ti];
    const r = Math.sqrt(r2);

    if (r < rEdge - 1.2) {
      const rx = (x * cosR + y * sinR) * invR;
      const ry = (-x * sinR + y * cosR) * invR;
      const n1 = vnoise2(rx * 2.4, ry * 2.4, S + 3);
      out.c = n1 > 0.16 ? cVoidCloud : C[0];
      const a = th - rot;
      const rl1 = R * 0.76 + R * 0.022 * Math.sin(9 * a + 0.4) + R * 0.014 * Math.sin(19 * a - 1.3);
      if (Math.abs(r - rl1) < 0.6) out.c = mix(C[2], C[3], 0.25);
      else {
        const rl2 = R * 0.5 + R * 0.025 * Math.sin(6 * a - 1.8);
        if (Math.abs(r - rl2) < 0.52 && Math.sin(3 * a + 0.7) > 0.2) out.c = cVoidRingDim;
      }
      out.a = 1;
      return;
    }

    const a = th - rot;
    const rx = (x * cosR + y * sinR) * invR;
    const ry = (-x * sinR + y * cosR) * invR;
    const n1 = vnoise2(rx * 2.5, ry * 2.5, S + 3);

    // Spiral brush ribbons (strong pitch: 1.32R -> 2.10R over sweep)
    let rCross = 3, rU = 0, rMag = 0;
    for (let j = 0; j < nArms; j++) {
      const off = armOff0 + (j * TAU) / nArms;
      let rel = a - off;
      rel -= TAU * Math.round(rel / TAU);
      if (rel < -0.16 || rel > sweep) continue;
      const u = rel < 0 ? 0 : rel / sweep;
      const ra = R * (1.32 + 0.78 * u) + R * 0.03 * n1;
      const tiT = Math.min(64, Math.max(0, Math.round(u * 64)));
      const halfW = taperLUT[tiT];
      const cross = (r - ra) / halfW + n1 * 0.3;
      const ac = cross < 0 ? -cross : cross;
      if (ac < (rCross < 0 ? -rCross : rCross)) {
        rCross = cross;
        rU = u;
        rMag = j % 2 === 0 ? 1 : 0;
      }
    }
    const onRibbon = rCross > -1 && rCross < 1;
    const lutR = lutRout[ti];
    if (!onRibbon && r > lutR + R * 0.08) return;
    const Rout = r < lutR - R * 0.08 ? lutR + R * 0.06 * n1 : lutR + R * 0.07 * n1 + (Math.abs(r - lutR) < 3 ? R * 0.035 * vnoise2(rx * 8.5, ry * 8.5, S + 19) : 0);
    const inRing = r < Rout;
    if (!inRing && !onRibbon) return;

    const dIn = r - rEdge;
    const hot = lutHot[ti];
    const bandW = bandBase + 0.7 * hot + R * 0.018 * n1;

    if (dIn < 0.85) {
      out.c = dIn < 0.45 ? cVoidLip : C[3];
      out.a = 1;
      return;
    }
    if (dIn < bandW) {
      out.c = hot > 0.32 && dIn < bandW * (0.35 + 0.45 * hot) ? WHITE : hot > 0.45 ? C[6] : cPinkLight;
      out.a = 1;
      out.l = C[6];
      out.k = (0.16 + 0.2 * hot) * glowK;
      return;
    }

    const collarW = bandW + 0.6 + 0.6 * hot;
    if (inRing && dIn < teethSpan) {
      const uT = (a + Math.PI) * zigK;
      const fracT = uT - Math.floor(uT);
      const toothIdx = ((Math.floor(uT) % nTeeth) + nTeeth) % nTeeth;
      const tri = fracT < 0.5 ? fracT * 2 : (1 - fracT) * 2;
      const chevR = bandW - 0.6 + (5.0 + 1.4 * hot) * toothH[toothIdx] * tri;
      if (Math.abs(dIn - chevR) < 0.82) {
        out.c = tri > 0.42 ? WHITE : C[6];
        out.a = 1;
        out.l = C[6];
        out.k = 0.18 * glowK;
        return;
      }
    }
    if (inRing && dIn < collarW) {
      out.c = hot > 0.32 ? C[5] : mix(C[4], C[3], 0.45);
      out.a = 1;
      out.l = C[5];
      out.k = 0.06 * glowK;
      return;
    }

    // Ribbon painted on top of ring body; inner collar & white rim stay on top of ribbon roots
    if (onRibbon) {
      const filC = 0.5 + 0.5 * Math.cos(7 * a + 9 * (r * invR) + (rMag ? 0.6 : 2.2));
      const fc3 = filC * filC * filC;
      const fil = fc3 * fc3;
      // Dark outer edge of the brush stroke for crisp separation
      if (rCross > 0.86) {
        out.c = rMag ? mix(C[3], C[5], 0.4) : C[2];
        out.a = 1;
        return;
      }
      const f16 = fil * fil * fil;
      const bRib = 0.84 - 0.56 * (rCross + 1) * 0.5 + 0.24 * n1 + 0.45 * fil + 0.35 * f16;
      out.c = at(rMag ? palArmMag : palArmVio, bRib);
      out.a = 1;
      out.l = rMag ? C[5] : C[3];
      out.k = 0.09 * glowK;
      return;
    }

    // Base ring body, with a thin drop shadow cast by overlapping ribbon's outer flank
    if (rCross > 1 && rCross < 1.18 && rU > 0.12 && rU < 0.88) {
      out.c = C[2];
      out.a = 1;
      return;
    }
    const v = clamp(dIn / Math.max(2, Rout - rEdge));
    const cf = 0.5 + 0.5 * Math.cos(11 * a + 13 * (r * invR) + 3 * Math.sin(a * 2));
    const cf2 = cf * cf;
    const baseB = 0.5 - 0.22 * v + 0.3 * n1 + 0.4 * cf2 * cf2 + (Rout - r < 1.5 ? 0.24 : 0);
    const isMagSector = lutSector[ti] + n1 * 0.2 > 0.62;
    out.c = at(isMagSector ? palM : palV, baseB);
    if (out.c === C[5] || out.c === C[4]) { out.l = C[4]; out.k = 0.05 * glowK; }
    out.a = 1;
  });

  // Dotted pearl strings sitting inside the ring body (clean regular chains)
  // Two long main pearl arcs opposite each other along clean violet tracks, plus one short accent arc
  const arcSegs = [
    [0.2, 2.05, 1.4, 0.05, 0], [3.35, 5.15, 1.4, 0.05, 0],
    [2.25, 3.05, 1.66, 0.04, 1],
  ];
  for (let sIdx = 0; sIdx < arcSegs.length; sIdx++) {
    const [u0, u1, rF, drift] = arcSegs[sIdx];
    const span = u1 - u0;
    const arcLen = span * rF * R;
    const N = Math.max(4, Math.round(arcLen / 2.55));
    for (let i = 0; i <= N; i++) {
      if (hash01(i * 7 + sIdx * 131, S + 100) < 0.1) continue;
      const f = i / N;
      const aP = u0 + span * f + sIdx * 0.07;
      const ang = aP + rot;
      const rr = R * (rF + drift * f) + R * 0.016 * Math.sin(f * 9);
      p.circle(Math.cos(ang) * rr, Math.sin(ang) * rr, 1.04, WHITE);
    }
  }

  // Bead spray and jagged droplet chips trailing off the tapered ribbon tips along the spiral tangent
  for (let j = 0; j < nArms; j++) {
    const off = armOff0 + (j * TAU) / nArms;
    for (let i = 0; i < 48; i++) {
      const u = 0.9 + (i / 48) * 0.28;
      const aP = off + u * sweep;
      const rrTip = R * (1.32 + 0.78 * Math.min(u, 1.0));
      const spread = (u - 0.96) * R * 1.6;
      const rj = rrTip + (hash01(i + j * 60, S + 131) - 0.45) * (2.0 + spread);
      const ang = aP + rot + (hash01(i + j * 60, S + 139) - 0.5) * (u - 0.95) * 0.22;
      const x = Math.cos(ang) * rj, y = Math.sin(ang) * rj;
      if (hash01(i + j * 60, S + 137) < (u - 0.98) * 1.8) continue;
      const fade = clamp(1.32 - u) * 1.8;
      const col = j % 2 === 0 ? (i % 4 === 0 ? C[6] : C[5]) : (i % 4 === 0 ? C[6] : C[4]);
      if (i % 6 === 0 && u < 1.14) p.px(x + 1, y, col);
      p.dot(x, y, col, fade);
    }
    for (let k = 0; k < 3; k++) {
      const u = 0.97 + k * 0.05;
      const aP = off + u * sweep;
      const rr = R * (2.06 + k * 0.025) + k * 1.3;
      const ang = aP + rot;
      const dx = Math.cos(ang) * rr, dy = Math.sin(ang) * rr;
      const sz = R * (0.075 - k * 0.016);
      const pts = [];
      for (let m = 0; m < 6; m++) {
        const aa = (m / 6) * TAU + k;
        const rad = sz * (0.7 + 0.5 * hash01(m + k * 9, S + 301 + j * 7));
        pts.push([dx + Math.cos(aa) * rad, dy + Math.sin(aa) * rad]);
      }
      p.poly(pts, j % 2 === 0 ? C[5] : C[4]);
      p.px(dx - sz * 0.3, dy - sz * 0.3, j % 2 === 0 ? cPinkLight : C[6]);
    }
  }

  // Short flying swirl streaks around the outer perimeter
  for (let i = 0; i < 10; i++) {
    const baseA = hash01(i * 13, S + 401) * TAU + rot;
    const rr = R * (1.78 + hash01(i * 7, S + 403) * 0.52);
    const len = 0.16 + hash01(i * 3, S + 405) * 0.2;
    const col = i % 3 === 0 ? C[5] : i % 3 === 1 ? C[4] : C[3];
    for (let k = 0; k < 9; k++) {
      const u = k / 9;
      const ang = baseA + u * len;
      const rad = rr + u * R * 0.09;
      p.dot(Math.cos(ang) * rad, Math.sin(ang) * rad, col, Math.sin(u * Math.PI) * 0.85);
    }
  }

  // Tiny stars inside the dark void
  for (const s of starCache) {
    const ang = s.a0 + rot;
    const rr = s.rFrac * R;
    const tw = 0.5 + 0.5 * Math.sin(ph * TAU * s.twF + s.ph);
    if (tw < 0.35) continue;
    const col = s.bright > 0.78 ? C[3] : s.bright > 0.4 ? C[2] : C[1];
    p.dot(Math.cos(ang) * rr, Math.sin(ang) * rr, col, tw * 0.85);
  }

  // Floating dark rock debris with lit facets, tumbling on orbit
  const nRocks = Math.min(rockCache.length, Math.round(18 * den));
  for (let i = 0; i < nRocks; i++) {
    const rk = rockCache[i];
    const ang = rk.a0 + rot;
    const rr = (rk.rFrac + 0.04 * Math.sin(ph * TAU * rk.bobF + rk.ph)) * R;
    const cx = Math.cos(ang) * rr, cy = Math.sin(ang) * rr;
    const ta = rk.ph + rk.dir * rot * 2;
    const ct = Math.cos(ta), st = Math.sin(ta), sz = rk.size;
    const pts = rk.pts;
    for (let m = 0; m < rk.verts.length; m++) {
      const vx = rk.verts[m][0], vy = rk.verts[m][1];
      pts[m][0] = cx + (vx * ct - vy * st) * sz;
      pts[m][1] = cy + (vx * st + vy * ct) * sz;
    }
    p.poly(pts, rockBody);
    if (sz > 2.1) {
      const fpts = rk.fpts;
      for (let m = 0; m < rk.facet.length; m++) {
        const vx = rk.facet[m][0], vy = rk.facet[m][1];
        fpts[m][0] = cx + (vx * ct - vy * st) * sz;
        fpts[m][1] = cy + (vx * st + vy * ct) * sz;
      }
      p.poly(fpts, rockFacet);
    }
  }

  // Outer drifting motes
  for (const d of dustCache) {
    const ang = d.a0 + rot;
    const rr = d.rFrac * R;
    const tw = 0.5 + 0.5 * Math.sin(ph * TAU * d.twF + d.ph);
    if (tw < 0.45) continue;
    const col = d.hue > 0.7 ? C[5] : d.hue > 0.38 ? C[4] : C[3];
    p.dot(Math.cos(ang) * rr, Math.sin(ang) * rr, col, (tw - 0.35) * 1.1);
  }

  // Additive halo light, kept out of the black core
  p.glowRing(0, 0, R * 1.2, R * 0.52, C[3], 0.26 * glowK);
  p.glowRing(0, 0, R * 1.12, R * 0.25, C[5], 0.28 * glowK);
  for (let j = 0; j < nArms; j++) {
    const ang = armOff0 + (j * TAU) / nArms + sweep * 0.42 + rot;
    const rr = R * 1.65;
    const isMag = lutSector[(((Math.round((ang % TAU) * AL / TAU)) % AL) + AL) & AL_MASK] > 0.5;
    p.glow(Math.cos(ang) * rr, Math.sin(ang) * rr, R * 0.85, isMag ? C[5] : C[3], 0.16 * glowK);
  }
}

function drawOrbitArc(p, rx, sy, a0, a1, tilt, col, alpha) {
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  const n = Math.ceil((a1 - a0) * 28);
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const a = a0 + (a1 - a0) * u;
    const x0 = Math.cos(a) * rx, y0 = Math.sin(a) * rx * sy;
    const x = x0 * ct - y0 * st, y = x0 * st + y0 * ct;
    p.dot(x, y, col, alpha * Math.min(1, u * 5, (1 - u) * 5));
  }
}

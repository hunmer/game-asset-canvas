import { Particles, P, Rng, READY, fit, clamp, lerp, seg, smooth, ease, noise, flare, sparkle, TAU, WHITE, hex, mix } from "pixelfx";

export const meta = {
  name: "炽焰飞弹",
  desc: "掌心橙红火种迅速聚亮，短促枪焰喷出白热火球；火球直线飞行，拖出翻卷断焰，命中后炸成金白火团与放射火星，余焰转红并散成薄烟。",
  tags: ["store", "fire", "fireball", "projectile", "spell", "explosion", "one-shot"],
  size: [400, 176],
  origin: [64, 140],
  duration: 1.95,
  loop: false,
  fps: 30,
  bg: "dark",
  actor: 2,
  options: {
    palette: ["#26070a", "#641015", "#a91c16", "#df3517", "#ff641e", "#ffa332", "#ffdb70", "#fff4c2"],
    smoke: "#393039",
    reach: 248,
    power: 1,
    sparks: 1,
    seed: 12,
  },
  schema: {
    smoke: { label: "余烟颜色", group: "颜色" },
    reach: { label: "飞行距离", group: "运动", min: 150, max: 274, step: 2, unit: "px" },
    power: { label: "火球与爆炸大小", group: "形态", min: 0.75, max: 1.25, step: 0.05, unit: "×" },
    sparks: { label: "火星密度", group: "粒子", min: 0, max: 2, step: 0.1, unit: "×" },
  },
};

const RELEASE = 0.68;
const FLIGHT = 0.48;
const HIT = RELEASE + FLIGHT;
const HX = 16, HY = -25;

const GATHER = { ...READY, x: -2, crouch: 3, lean: -3, turn: 0.5, fx: 7, fy: -27, bx: -8, by: -20, ffx: 8, fbx: -7 };
const CAST = { ...READY, x: 2, crouch: 3, lean: 5, fx: HX, fy: HY, bx: -6, by: -21, ffx: 11, fbx: -8, toeB: true };
const RECOVER = { ...CAST, x: 1, crouch: 2, lean: 2, fx: 12, fy: -23 };

export const act = {
  target: { x: 248 },
  poses: [
    [-0.2, READY],
    [0.16, GATHER],
    [0.56, { ...GATHER, crouch: 4, lean: -4 }],
    [RELEASE, CAST, "snap"],
    [HIT + 0.18, RECOVER],
    [1.7, { ...READY, x: 1 }],
    [1.95, READY],
  ],
  hits: [
    { t: HIT, stop: 0.07, shake: 0.18, amp: 2, push: 2.4, straw: 16, flash: 0.035, skin: "char", y: HY },
    { t: 1.85, push: 0, straw: 0, flash: 0, skin: null },
  ],
  dust: [{ t: RELEASE, x: 6, n: 4, dir: -1 }],
};

export function create(o) {
  const C = fit(o.palette, 8), R = new Rng(o.seed);
  const TX = o.reach ?? 248, POWER = o.power ?? 1, DENSITY = o.sparks ?? 1;
  const SMOKE = hex(o.smoke ?? "#393039");
  const ps = new Particles({ rng: R, ground: () => 0, sparks: [WHITE, C[7], C[6], C[5], C[4]] });
  const flames = [], blast = [];
  const moteSeeds = Array.from({ length: 18 }, (_, i) => ({
    a: (i / 18) * TAU + R.range(-0.15, 0.15),
    r: R.range(9, 22),
    delay: R.range(0, 0.34),
    turn: R.range(-0.7, 0.7),
  }));
  const residual = Array.from({ length: 13 }, (_, i) => {
    const central = i < 2, a = ((i - 2) / 11) * TAU + R.range(-0.2, 0.2);
    return {
      a,
      d: central ? R.range(0, 3) : R.range(5, 21),
      r: central ? R.range(7, 9) : R.range(3.5, 6.5),
      delay: central ? 0.025 + i * 0.025 : R.range(0.035, 0.15),
      phase: R.range(0, TAU),
      hot: central || R.chance(0.45),
    };
  });
  const rays = Array.from({ length: 18 }, (_, i) => ({
    a: (i / 18) * TAU + R.range(-0.14, 0.14),
    len: R.range(22, 52) * POWER,
    delay: R.range(0, 0.045),
    wide: R.chance(0.25),
  }));
  let t = 0, emit = 0, launched = false, impacted = false;

  function headAt(tt) {
    const u = seg(tt, RELEASE, HIT);
    return { x: HX + (TX - HX) * (u * 0.78 + ease.outQuad(u) * 0.22), y: HY - Math.sin(u * Math.PI) * 2.2 };
  }

  function spawnFlame(x, y, residualFire = false) {
    const life = residualFire ? R.range(0.24, 0.46) : R.range(0.18, 0.34);
    flames.push({
      x, y,
      vx: residualFire ? R.range(-8, 26) : R.range(-48, -12),
      vy: R.range(-25, 5),
      r: R.range(1.8, 3.7) * POWER,
      life, max: life,
      hot: R.chance(0.45),
      phase: R.range(0, TAU),
    });
  }

  function spawnImpact() {
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * TAU + R.range(-0.16, 0.16), d = R.range(5, 25) * POWER;
      const life = R.range(0.38, 0.62);
      blast.push({
        x: TX + Math.cos(a) * 2, y: HY + Math.sin(a) * 2,
        vx: Math.cos(a) * d * R.range(2.8, 4.8),
        vy: Math.sin(a) * d * R.range(2.2, 3.8) - 10,
        r: R.range(4.2, 9.2) * POWER,
        a,
        life, max: life,
        delay: R.range(0, 0.07),
        hot: i % 3 !== 0,
        phase: R.range(0, TAU),
      });
    }
    for (let i = 0; i < Math.round(42 * DENSITY); i++) {
      const a = R.range(0, TAU), sp = R.range(85, 255) * (0.8 + POWER * 0.2);
      ps.spawn(P.SPARK, TX, HY, Math.cos(a) * sp, Math.sin(a) * sp - 30, R.range(0.24, 0.68));
    }
    for (let i = 0; i < Math.round(13 * DENSITY); i++) {
      ps.spawn(P.EMBER, TX + R.range(-8, 8), HY + R.range(-5, 7), R.range(-35, 45), R.range(-65, -18), R.range(0.48, 0.95), R.pick([C[4], C[5], C[6]]), R.range(0.7, 1.3));
    }
    for (let i = 0; i < 6; i++) {
      ps.spawn(P.SMOKE, TX + R.range(-12, 12), HY + R.range(-7, 8), R.range(-12, 14), R.range(-24, -8), R.range(0.6, 0.95), mix(SMOKE, C[1], 0.18), R.range(3.5, 6) * POWER, R.range(0.12, 0.34));
    }
  }

  function flameShape(p, x, y, r, age, phase, fade, hot, angle = 0, stretch = 1.5) {
    const ca = Math.cos(angle), sa = Math.sin(angle), rx = r * stretch, ry = r / Math.sqrt(stretch);
    p.shade(x - rx * 1.25, y - ry * 1.5, x + rx * 1.25, y + ry * 1.5, (sx, sy, out) => {
      const dx = sx - x, dy = sy - y;
      const ax = (dx * ca + dy * sa) / rx, ay = (-dx * sa + dy * ca) / ry;
      const d = Math.hypot(ax, ay), a = Math.atan2(ay, ax);
      const edge = 1 + Math.sin(a * 3 + phase + age * 4) * 0.15 + Math.sin(a * 5 - phase) * 0.07;
      if (d > edge) return;
      const n = noise(ax * 2.7 + phase, ay * 3.1 - age * 2);
      const heat = (1 - d) * 0.72 + (hot ? 0.24 : 0.02) + n * 0.17 - age * 0.76 - ay * 0.05;
      let col;
      if (d > edge - 0.13) col = age > 0.5 ? C[1] : C[2];
      else if (age > 0.17 && n > 0.28 && d > 0.24) col = age > 0.55 ? C[1] : C[2];
      else if (hot && age < 0.13 && d < 0.36) col = C[7];
      else if (heat > 0.67) col = C[6];
      else if (heat > 0.48) col = C[5];
      else if (heat > 0.3) col = C[4];
      else if (heat > 0.12) col = C[3];
      else col = age > 0.58 ? C[1] : C[2];
      out.c = col;
      out.a = fade;
    });
  }

  function puff(p, q, explosive = false) {
    if (q.delay > 0) return;
    const age = 1 - q.life / q.max;
    if (age <= 0 || age >= 1) return;
    const fade = 1 - smooth(0.8, 1, age);
    const grow = explosive ? 0.55 + 0.85 * ease.outCubic(clamp(age * 2.6)) : 0.8 + age * 0.65;
    const r = q.r * grow * (1 - smooth(0.54, 1, age) * 0.7);
    if (r < 0.7 || fade <= 0.02) return;
    const x = q.x + Math.sin(age * 9 + q.phase) * 0.7, y = q.y - age * 4;
    flameShape(p, x, y, r, age, q.phase, fade, q.hot, q.a ?? 0, explosive ? 1.3 : 1.7);
  }

  function drawCharge(p) {
    if (t >= RELEASE + 0.035) return;
    const u = seg(t, 0.04, RELEASE), out = seg(t, RELEASE - 0.015, RELEASE + 0.035);
    const a = smooth(0.02, 0.16, t) * (1 - out);
    if (a <= 0) return;
    const follow = ease.outQuad(seg(t, 0.16, RELEASE));
    const cx = lerp(7, HX, follow), cy = lerp(-27, HY, follow);
    for (const m of moteSeeds) {
      const k = seg(t, m.delay, RELEASE);
      if (k <= 0 || k >= 1) continue;
      const ang = m.a + m.turn * k, r = lerp(m.r, 2.5, ease.inQuad(k));
      const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r * 0.75;
      p.line(x + Math.cos(ang) * 2.5, y + Math.sin(ang) * 2, x, y, k > 0.7 ? C[6] : C[4], a * (1 - k * 0.3));
    }
    const r = (0.8 + 2.5 * ease.outQuad(u)) * (1 + Math.sin(t * 34) * 0.07);
    p.circle(cx, cy, r + 1.2, C[2], a);
    p.circle(cx, cy, r, C[4], a);
    p.circle(cx - 0.3, cy - 0.4, Math.max(0.8, r * 0.52), u > 0.72 ? WHITE : C[6], a);
    if (u > 0.58) sparkle(p, cx, cy, 2 + 5 * u, C[7], C[4], 0.4 * a);
    p.glow(cx, cy, 10 + r * 2, C[3], 0.45 * a);
  }

  function drawMuzzle(p) {
    const u = seg(t, RELEASE, RELEASE + 0.2);
    if (u <= 0 || u >= 1) return;
    const k = u < 0.2 ? ease.outQuad(u / 0.2) : 1 - ease.inQuad((u - 0.2) / 0.8);
    const len = 62 * k, width = 11 * k;
    const x0 = HX - 3, x1 = HX + len;
    for (let x = Math.floor(x0); x <= x1; x++) {
      const q = clamp((x - x0) / Math.max(1, len));
      const w = width * (0.45 + 0.55 * (1 - q)) * Math.sqrt(Math.max(0, 1 - q)) * (1 + noise(x * 0.55 - t * 28, 41) * 0.2);
      const cy = HY - q * 3 + noise(x * 0.4 - t * 35, 17) * (1 - q);
      for (let y = Math.floor(cy - w - 1); y <= Math.ceil(cy + w + 1); y++) {
        const v = Math.abs(y - cy) / Math.max(0.5, w);
        if (v > 1) continue;
        const heat = (1 - v) * 0.8 + (1 - q) * 0.45;
        const c = heat > 0.95 ? WHITE : heat > 0.7 ? C[7] : heat > 0.46 ? C[6] : heat > 0.25 ? C[5] : v > 0.78 ? C[2] : C[4];
        p.px(x, y, c);
      }
    }
    p.glow(HX + 10, HY - 1, 29 * k, C[4], 0.48 * k);
    p.glow(HX, HY, 10 * k, C[7], 0.32 * k);
  }

  function drawResidual(p) {
    const e = t - RELEASE - 0.035;
    if (e < 0 || e > 0.72) return;
    const coreGrow = ease.outCubic(clamp(e / 0.12)), coreFade = 1 - smooth(0.28, 0.5, e);
    if (coreFade > 0) {
      const coreR = 12 * POWER * coreGrow * (1 - smooth(0.28, 0.55, e) * 0.5);
      flameShape(p, HX + 8 + e * 4, HY - e * 5, coreR, e * 0.65, 1.3, coreFade, true, 0, 1.15);
    }
    for (const q of residual) {
      const le = e - q.delay;
      if (le <= 0) continue;
      const grow = ease.outCubic(clamp(le / 0.15));
      const fade = 1 - smooth(0.34, 0.67, le);
      if (fade <= 0) continue;
      const d = q.d * grow;
      const x = HX + 7 + Math.cos(q.a) * d + le * 7;
      const y = HY + Math.sin(q.a) * d * 0.72 - le * 8;
      const age = clamp(le / 0.68);
      const r = q.r * grow * (0.85 + Math.sin(le * 24 + q.phase) * 0.1) * (1 - smooth(0.4, 0.7, le) * 0.65);
      flameShape(p, x, y, r, age, q.phase, fade, q.hot, q.a * 0.25, 1.25);
    }
    p.glow(HX + 8, HY - 2, 28, C[3], 0.32 * (1 - smooth(0.18, 0.7, e)));
  }

  function drawTrail(p) {
    for (const q of flames) puff(p, q);
    if (t < RELEASE || t >= HIT) return;
    const { x: hx, y: hy } = headAt(t), r = 4.4 * POWER;
    const tail = 24 * POWER;
    p.shade(hx - tail, hy - r * 1.8, hx + r * 1.4, hy + r * 1.8, (x, y) => {
      const u = clamp((x - (hx - tail)) / (tail + r * 1.4));
      const head = clamp((hx + r * 1.4 - x) / (r * 1.4));
      const w = (0.5 + r * 0.9 * Math.pow(u, 0.75)) * Math.sqrt(head);
      const cy = hy + Math.sin(u * 7 - t * 32) * (1 - u) * 1.5;
      const v = Math.abs(y - cy) / Math.max(0.5, w);
      if (v > 1) return;
      const n = noise(x * 0.42 - t * 45, 83) * 0.16;
      const heat = (1 - v) * 0.65 + u * 0.5 + n;
      return heat > 1.02 ? WHITE : heat > 0.82 ? C[7] : heat > 0.61 ? C[6] : heat > 0.4 ? C[5] : heat > 0.23 ? C[4] : v > 0.75 ? C[2] : C[3];
    });
    p.circle(hx, hy, r + 1.5, C[2]);
    p.circle(hx, hy, r, C[5]);
    p.circle(hx + 0.4, hy, r - 1.2, C[7]);
    p.circle(hx - 0.9, hy + 0.3, Math.max(1, r - 2.8), C[3]);
    p.circle(hx + r * 0.45, hy - 0.5, Math.max(1, r * 0.36), WHITE);
    for (let i = 0; i < 3; i++) {
      const a = t * 24 + (i * TAU) / 3;
      p.line(hx + Math.cos(a) * (r + 1), hy + Math.sin(a) * (r + 1), hx + Math.cos(a + 0.65) * (r + 2), hy + Math.sin(a + 0.65) * (r + 2), i === 0 ? C[7] : C[4]);
    }
    p.glow(hx, hy, 23 * POWER, C[4], 0.5);
    p.glow(hx + 2, hy, 8 * POWER, C[7], 0.32);
  }

  function drawBlast(p) {
    const e = t - HIT;
    if (e < 0) return;
    if (e < 0.4) {
      const grow = ease.outQuart(clamp(e / 0.12));
      const fade = 1 - smooth(0.2, 0.4, e);
      const r = (12 + 14 * grow) * POWER * grow * (1 - smooth(0.24, 0.4, e) * 0.5);
      flameShape(p, TX, HY - grow * 2, r, e * 0.75, 0.7, fade, true, 0, 1.15);
    }
    for (const q of blast) puff(p, q, true);
    if (e < 0.34) {
      for (const q of rays) {
        const le = e - q.delay;
        if (le <= 0 || le > 0.28) continue;
        const u = le / 0.28, grow = ease.outQuart(clamp(le / 0.1));
        const r0 = 5 + q.len * 0.36 * grow, r1 = 5 + q.len * grow;
        const c = u < 0.25 ? C[7] : u < 0.6 ? C[4] : C[2];
        p.line(TX + Math.cos(q.a) * r0, HY + Math.sin(q.a) * r0, TX + Math.cos(q.a) * r1, HY + Math.sin(q.a) * r1, c, 1 - u);
        if (q.wide && u < 0.5) p.line(TX + Math.cos(q.a) * r0 + 1, HY + Math.sin(q.a) * r0, TX + Math.cos(q.a) * r1 + 1, HY + Math.sin(q.a) * r1, C[4], 1 - u);
      }
    }
    if (e < 0.3) {
      const u = e / 0.3;
      p.ring(TX, HY, 5 + 35 * ease.outCubic(u), Math.max(0.7, 2 * (1 - u)), u < 0.35 ? C[6] : C[3], 1 - u);
    }
    if (e < 0.16) flare(p, TX, HY, 45 * POWER * (1 - e / 0.16), 1 - e / 0.16, C);
    if (e < 0.065) {
      const k = 1 - e / 0.065;
      p.circle(TX, HY, (7 + 10 * k) * POWER, C[6]);
      p.circle(TX, HY, (4 + 7 * k) * POWER, WHITE);
    }
    p.glow(TX, HY, 55 * POWER, C[4], 0.65 * Math.exp(-e * 5));
    p.glow(TX, HY, 19 * POWER, C[7], 0.45 * Math.exp(-e * 12));
  }

  return {
    update(dt) {
      t += dt;
      if (!launched && t >= RELEASE) {
        launched = true;
        for (let i = 0; i < Math.round(12 * DENSITY); i++) {
          const a = R.range(-1.1, 1.1), sp = R.range(45, 125);
          ps.spawn(P.SPARK, HX, HY, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.12, 0.32));
        }
      }
      if (t >= RELEASE && t < HIT) {
        const h = headAt(t);
        emit += dt;
        while (emit >= 1 / 120) {
          emit -= 1 / 120;
          spawnFlame(h.x - R.range(2, 7), h.y + R.range(-2.5, 2.5));
          if (R.chance(0.36 * DENSITY)) ps.spawn(P.MOTE, h.x - 3, h.y, R.range(-65, -18), R.range(-22, 22), R.range(0.15, 0.3), R.pick([C[5], C[6]]), 0.6);
        }
        if (t < RELEASE + 0.22 && R.chance(0.8)) spawnFlame(HX + R.range(3, 22), HY + R.range(-6, 5), true);
      }
      if (!impacted && t >= HIT) {
        impacted = true;
        spawnImpact();
      }
      for (let i = flames.length - 1; i >= 0; i--) {
        const q = flames[i];
        q.life -= dt;
        if (q.life <= 0) { flames.splice(i, 1); continue; }
        q.vx *= Math.exp(-3 * dt);
        q.vy -= 12 * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
      }
      for (let i = blast.length - 1; i >= 0; i--) {
        const q = blast[i];
        if (q.delay > 0) { q.delay -= dt; continue; }
        q.life -= dt;
        if (q.life <= 0) { blast.splice(i, 1); continue; }
        q.vx *= Math.exp(-2.8 * dt);
        q.vy *= Math.exp(-2.5 * dt);
        q.vy -= 13 * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
      }
      ps.update(dt);
    },
    drawBack(p) {
      if (t >= meta.duration) return;
      if (t >= HIT) {
        const e = t - HIT;
        p.glow(TX, -1, 40 * POWER, C[4], 0.38 * Math.exp(-e * 4));
      }
      ps.draw(p, "back");
    },
    draw(p) {
      if (t >= meta.duration) return;
      drawCharge(p);
      drawResidual(p);
      drawTrail(p);
      drawMuzzle(p);
      drawBlast(p);
      ps.draw(p, "front");
    },
  };
}

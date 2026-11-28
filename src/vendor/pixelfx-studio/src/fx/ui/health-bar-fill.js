// A HUD health bar refills. It opens already partly full (`health`, 0..1), a white-hot edge
// sweeps the rest of the track to full trailing green sparks, the heart pulses as it tops
// off, a shine runs the bar, then the plate folds away.
import { Particles, Lights, P, Rng, fit, clamp, seg, ease, WHITE, hex } from "../../core/index.js";
import { panel, shake, HEART, heartPal } from "./_lib.js";

export const meta = {
  name: "Health bar fill",
  desc: "A health bar opens at `health` (0..1) and a bright edge sweeps it to full, trailing green sparks. The heart pulses as it tops off, then the plate folds away.",
  tags: ["ui", "health", "hud", "heal", "bar", "one-shot"],
  size: [160, 64],
  origin: [80, 30],
  duration: 1.9,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#1a0508", "#4a0b12", "#8c1420", "#d42a2e", "#ff5a4a", "#ff9a86", "#ffd8cc", "#ffffff"],
    heal: ["#08301c", "#1c8a3c", "#5ee06a", "#d8ffc8", "#ffffff"],
    health: 0.28,
    seed: 4,
  },
};

const OPEN = 0.16, SWEEP0 = 0.26, SWEEP1 = 0.96, FOLD = 1.5;
const BX = -48, BW = 104, BY = -4, BH = 8, CELLS = 10;
const INK = { outline: hex("#0d0a14"), rim: hex("#4a4060"), top: hex("#2a2338"), body: hex("#1e1929"), low: hex("#141019") };
const TRACK = hex("#191424");
const TRACK_RIM = hex("#2a2338");

export function create(o) {
  const C = fit(o.palette, 8), H = fit(o.heal, 5), R = new Rng(o.seed);
  const from = clamp(o.health);
  const ps = new Particles({ rng: R, sparks: [H[4], H[3], H[2], C[5]] }), lights = new Lights();
  const pal = heartPal(C);
  let t = 0, topped = false;
  const end = meta.duration - 0.06;
  const fillAt = (t) => (t < SWEEP0 ? from : from + (1 - from) * ease.inOutQuad(seg(t, SWEEP0, SWEEP1)));
  const edgeX = (t) => BX + BW * fillAt(t);

  return {
    update(dt) {
      t += dt;
      // green sparks ride the leading edge while the missing health comes back
      if (t > SWEEP0 && t < SWEEP1 && from < 0.995 && R.chance(0.65)) {
        const x = edgeX(t), life = Math.min(R.range(0.18, 0.32), end - t);
        ps.spawn(P.STAR, x + R.range(-1, 3), BY - 1, R.range(-6, 10), -R.range(8, 20), life, R.pick([H[4], H[3], WHITE]), R.chance(0.25) ? 1.2 : 0.55);
      }
      if (!topped && t >= SWEEP1) {
        topped = true;
        lights.add(BX + BW * 0.55, BY + 4, 56, H[3], 0.55, 0.4);
        lights.add(BX + BW * 0.8, BY + 4, 28, WHITE, 0.6, 0.1);
        lights.add(BX - 10, BY, 16, C[5], 0.5, 0.25);
        for (let i = 0; i < 6; i++) {
          const x = BX + (i + 0.5) * (BW / 6);
          ps.spawn(P.STAR, x, BY - 2, R.range(-8, 8), -R.range(6, 16), Math.min(R.range(0.22, 0.36), end - t), i % 2 ? H[3] : WHITE, i % 3 ? 0.55 : 1.2);
        }
      }
      ps.update(dt);
      lights.update(dt);
    },

    draw(p) {
      const open = ease.outBack(seg(t, 0, OPEN), 1.6) * (1 - ease.inQuad(seg(t, FOLD, FOLD + 0.22)));
      if (open <= 0.04 && t > FOLD) return;
      const [jx, jy] = shake(t, 2, SWEEP1, 0.18, o.seed);
      const ox = jx, oy = jy;
      const h = 18 * Math.max(open, 0);
      const y0 = -9 + (18 - h) / 2;
      const fill = fillAt(t);
      const sweeping = t >= SWEEP0 && t < SWEEP1 + 0.04 && from < 0.995;
      const flash = t >= SWEEP1 && t < SWEEP1 + 0.08 ? 1 - (t - SWEEP1) / 0.08 : 0;
      const hot = flash > 0.45;

      panel(p, BX - 22 + ox, y0 + oy, BW + 26, h, hot ? { ...INK, outline: H[2], rim: H[3] } : INK, { r: Math.min(5, h / 2) });
      if (open > 0.72) {
        p.rect(BX + ox, BY + oy, BW, BH, hex("#0d0a14"));
        p.shade(BX + ox, BY + oy, BX + BW + ox, BY + BH + oy, (x, y) => {
          const u = (x - BX - ox) / BW, v = y - BY - oy;
          if (u > fill) return v < 1 ? TRACK_RIM : TRACK;
          const behind = (fill - u) * BW;
          if (hot || (sweeping && behind < 2.5)) return v < BH - 1 ? WHITE : H[3];
          if (sweeping && behind < 6) return v < 2 ? WHITE : v < 5 ? H[3] : C[6];
          return v < 1 ? C[6] : v < 2 ? C[5] : v < 5 ? C[4] : v < 7 ? C[3] : C[2];
        });
        for (let i = 1; i < CELLS; i++) p.rect(BX + ox + Math.round((BW * i) / CELLS), BY + oy, 1, BH, hex("#0d0a14"));
        // the leading edge: a bright cap, green while it is still running
        const ex = BX + ox + Math.round(BW * fill);
        if (fill > 0.02 && fill < 0.995) p.rect(ex - 1, BY + oy - 1, 2, BH + 2, sweeping ? WHITE : C[7]);
        if (sweeping) p.glow(ex, BY + oy + 4, 12, H[2], 0.45);
        p.glow(BX + ox + BW * fill * 0.5, BY + oy + 4, 18 + 28 * fill, C[3], 0.1 + 0.08 * fill);

        // a shine crosses the full bar once it has topped off
        const sh = seg(t, SWEEP1 + 0.05, SWEEP1 + 0.38);
        if (sh > 0 && sh < 1) {
          const sx = BX + ox - 8 + (BW + 16) * ease.inOutSine(sh);
          p.shade(BX + ox, BY + oy, BX + BW + ox, BY + BH + oy, (x, y) => {
            const d = Math.abs(x - (y - BY - oy) * 0.5 - sx);
            if (d < 1.1) return WHITE;
            if (d < 2.2) return C[6];
          });
        }

        const hop = t >= SWEEP1 ? Math.round(-3 * Math.exp(-(t - SWEEP1) * 11) * Math.abs(Math.cos((t - SWEEP1) * 20))) : 0;
        const hx = BX - 17 + ox, hy = oy - 6 + hop;
        p.sprite(HEART, pal, hx, hy);
        if (hot) p.sprite(HEART, { ...pal, k: 0, w: WHITE, h: WHITE, o: WHITE, m: WHITE, d: H[3] }, hx, hy);
        p.glow(BX - 11 + ox, oy, 10, hot ? H[2] : C[4], 0.22 + 0.35 * flash + 0.12 * fill);
      }
      ps.draw(p);
      lights.draw(p);
    },
  };
}

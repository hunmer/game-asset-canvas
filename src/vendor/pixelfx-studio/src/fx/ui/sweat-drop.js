// A big comic sweat drop for speechless moments: it pops out beside the head, hangs there
// trembling worse and worse (tip pinned, belly swinging), then lets go, stretches as it
// drifts down and dissolves into nothing mid-air — no floor, it just gives up and fades.
import { Particles, Lights, P, Rng, fit, clamp, seg, smooth, ease, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Sweat drop",
  desc: "A big comic sweat drop pops out beside the head, hangs trembling worse and worse, then lets go and fades away mid-air.",
  tags: ["ui", "sweat", "emote", "speechless", "character", "one-shot"],
  size: [56, 64],
  origin: [28, 54],
  duration: 1.5,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#0c2438", "#1d4a6a", "#2f6f9a", "#4b9bd0", "#7cc4ec", "#aadcf5", "#d8f1fd", "#ffffff"],
    seed: 5,
  },
};

const APPEAR = 0.04, FALL = 0.95, G = 320, FADE = FALL + 0.1;
const HX = 9, HANGY = -47; // where the drop hangs by its tip, beside the head
const R = 6, T = 7, SP = (R + T) / (2 * R + T); // the drop: widest at SP down its height

// the drop's outline in local px, tip at (0,0), y down: one smooth teardrop, no waist.
// the profile swells from the tip and rounds off at the bottom, quantised into pixel steps.
function inside(u, v) {
  if (v <= -T || v >= 2 * R) return false;
  const s = (v + T) / (2 * R + T);
  const sp = s < SP ? (s / SP) * 0.5 : 0.5 + ((s - SP) / (1 - SP)) * 0.5;
  const pow = sp < 0.5 ? 0.85 : 0.42; // a lean spike above, a round belly below
  return Math.abs(u) <= R * Math.pow(Math.sin(Math.PI * sp), pow);
}

// lean: px of sideways swing per px of height, so the tip stays pinned while the belly swings
function drop(p, C, x, y, sx, sy, lean, white, a = 1) {
  p.shade(x - R - 3, y - T - 2, x + R + 3 + Math.abs(lean) * 2 * R, y + 2 * R + 2, (px, py) => {
    const v0 = (py - y) / sy;
    const u = (px - x - lean * (Math.max(0, v0) + 0.3 * Math.max(0, -v0))) / sx, v = v0, ex = 1 / sx, ey = 1 / sy;
    if (!inside(u, v)) return inside(u - ex, v) || inside(u + ex, v) || inside(u, v - ey) || inside(u, v + ey) ? C[0] : undefined;
    if (white) return WHITE;
    if (Math.hypot(u + 2, v - R + 2.2) < 1.8) return WHITE; // the glint
    const q = (u + R) / (2 * R);
    if (v > R * 1.6 && q > 0.25 && q < 0.8) return C[3]; // the shaded underside
    if (q < 0.32) return C[6];
    if (q > 0.72) return C[4];
    return C[5];
  }, a);
}

export function create(o) {
  const C = fit(o.palette, 8), Rn = new Rng(o.seed);
  const lights = new Lights();
  let t = 0, vy = 0, appeared = false;
  const TAIL = meta.duration - 0.06; // everything is gone by here
  return {
    update(dt) {
      t += dt;
      if (!appeared && t >= APPEAR) (appeared = true), lights.add(HX, HANGY + R, 12, C[5], 0.3, 0.15);
      if (t >= FALL) vy += G * dt;
      lights.update(dt);
    },

    draw(p) {
      const k = t;
      const y = k < FALL ? HANGY + T : HANGY + T + 0.5 * G * (k - FALL) ** 2; // y = drop centre; tip pinned at HANGY while hanging
      // fade: the drop thins out and dissolves mid-air (power tail reaches 0 before the last frame)
      const fade = k < FADE ? 1 : Math.pow(1 - smooth(FADE, FADE + 0.33, k), 1.4);
      if (fade <= 0 || k >= TAIL) return;

      // hanging: the tip stays near-pinned while the belly swings wider and worse
      const grow = ease.outBack(clamp((k - APPEAR) / 0.3), 2.2);
      const prog = k < FALL ? seg(k, 0.3, FALL - 0.04) : 1; // 0..1, worse and worse
      const beat = Math.sin(k * 17);
      const lean = (0.045 + 0.05 * prog) * beat;
      const sp = Math.min(1, vy / 240);
      const sx = (1 - 0.34 * sp - 0.3 * (1 - fade)) * Math.min(1.15, grow * 1.25) * (1 - 0.06 * prog * beat);
      const sy = grow * (1 + 0.55 * sp + 0.35 * (1 - fade)) * (1 + 0.1 * prog * Math.sin(k * 17 + 1.2));
      if (sx > 0.1 && sy > 0.1) drop(p, C, HX, y, sx, sy, lean, k < APPEAR + 0.04, fade);

      // the glint slides along the swing
      if (k > APPEAR + 0.15 && k < FALL) {
        const gx = HX - 2 + lean * R * 1.5, gy = y + R - 3.5;
        p.dot(gx, gy, WHITE, 0.9);
        p.dot(gx - 1, gy + 1, C[7], 0.45);
      }
      // the thread from the pin down to the drop's tip, drawn out thin until it snaps.
      // it lives in the empty gap ABOVE the tip, so it is always visible.
      if (k >= FALL) {
        const tipY = y - T * Math.max(0.6, sy * 0.75);
        const gap = tipY - HANGY;
        if (gap < 6) {
          const a = (0.95 - 0.07 * gap) * fade;
          for (let j = 1; j < gap; j++) p.dot(HX, HANGY + j, j > gap - 2 ? C[7] : C[6], a);
        } else if (k < FALL + 0.25) {
          // snapped: a stub left at the pin, easing out over a few frames
          const a = 0.9 * (1 - (k - FALL - 0.08) / 0.17);
          if (a > 0) for (let j = 0; j < 2; j++) p.dot(HX, HANGY + 1 + j, C[7], a);
        }
      }
      lights.draw(p);
    },
  };
}

// A buff stamp. Each kind is an icon, a color, and a label: red sword (atk), gold shield
// (def), violet crystal (mag), blue footsteps (speed), green heart (hp). It pops in white
// under an up-chevron, rises off the head, then thins away while embers drift up past it.
import { fit, clamp, smooth, ease, rand, scale, WHITE } from "../../core/index.js";
import { spell, drawWord } from "./_lib.js";

const RED = ["#16060c", "#5c101c", "#a01828", "#e02830", "#ff4040", "#ff6a55", "#ffc0b4", "#ffffff"];
const GOLD = ["#1a1006", "#4a3008", "#8a5810", "#c48818", "#f0b428", "#ffe06a", "#fff3c0", "#ffffff"];
const VIOLET = ["#140820", "#3a1468", "#5c22a0", "#8a3ad4", "#b46aff", "#d8a6ff", "#f0d8ff", "#ffffff"];
const BLUE = ["#061018", "#0c3058", "#145898", "#1c80d0", "#3cb0f0", "#80d4ff", "#d4f2ff", "#ffffff"];
const GREEN = ["#04140c", "#0c3a18", "#147028", "#1ea83c", "#3ad058", "#8aee78", "#d8ffc8", "#ffffff"];

// Chevron sits on cx. Drawn at scale 2 above every icon.
const chevron = (cx) => [
  [cx, -4, 7],
  [cx - 1, -3, 5], [cx + 1, -3, 5],
  [cx - 2, -2, 3], [cx + 2, -2, 3],
];

// 5x7 sword, tip on the top row. Lit from the upper left.
const BLADE = [
  [2, 0, 7],
  [1, 1, 6], [2, 1, 7], [3, 1, 4],
  [1, 2, 5], [2, 2, 7], [3, 2, 3],
  [1, 3, 5], [2, 3, 6], [3, 3, 3],
  [0, 4, 6], [1, 4, 7], [2, 4, 7], [3, 4, 4], [4, 4, 3],
  [2, 5, 2],
  [1, 6, 4], [2, 6, 6], [3, 6, 2],
];

// One footprint: three toes, a lit arch, an oval pad darker on the lower right.
function foot(ox, oy) {
  const px = [
    [0, 0, 7], [2, 0, 6], [4, 0, 5],
    [1, 1, 6], [2, 1, 7], [3, 1, 5],
  ];
  for (let x = 0; x < 5; x++) {
    const lit = [5, 6, 7, 5, 3][x];
    px.push([x, 2, lit], [x, 3, x >= 3 ? lit - 1 : lit]);
  }
  px.push([1, 4, 5], [2, 4, 6], [3, 4, 4]);
  return px.map(([x, y, i]) => [ox + x, oy + y, i]);
}

// Two prints stepping forward and down, a gap between them so they stay two feet.
const STEPS = [...foot(0, 0), ...foot(6, 5)];

// Kite shield, 5x7. Bright upper-left face, dark right edge, a point at the bottom.
const SHIELD = [
  [0, 0, 6], [1, 0, 7], [2, 0, 7], [3, 0, 6], [4, 0, 4],
  [0, 1, 5], [1, 1, 6], [2, 1, 7], [3, 1, 5], [4, 1, 3],
  [0, 2, 5], [1, 2, 6], [2, 2, 7], [3, 2, 4], [4, 2, 3],
  [0, 3, 4], [1, 3, 5], [2, 3, 6], [3, 3, 4], [4, 3, 2],
  [1, 4, 5], [2, 4, 6], [3, 4, 3],
  [1, 5, 4], [2, 5, 5], [3, 5, 3],
  [2, 6, 4],
];

// Faceted crystal, 5x7. A white tip, a lit left facet, a dark right edge.
const GEM = [
  [2, 0, 7],
  [1, 1, 6], [2, 1, 7], [3, 1, 5],
  [0, 2, 5], [1, 2, 7], [2, 2, 7], [3, 2, 6], [4, 2, 4],
  [0, 3, 4], [1, 3, 6], [2, 3, 7], [3, 3, 5], [4, 3, 3],
  [1, 4, 5], [2, 4, 6], [3, 4, 4],
  [1, 5, 4], [2, 5, 5], [3, 5, 3],
  [2, 6, 4],
];

// Heart, 7x6. Two lobes, a lit top-left, a darker right side.
const HEART = [
  [1, 0, 6], [2, 0, 7], [4, 0, 6], [5, 0, 5],
  [0, 1, 5], [1, 1, 7], [2, 1, 7], [3, 1, 6], [4, 1, 6], [5, 1, 5], [6, 1, 3],
  [0, 2, 5], [1, 2, 6], [2, 2, 7], [3, 2, 6], [4, 2, 5], [5, 2, 4], [6, 2, 3],
  [1, 3, 5], [2, 3, 6], [3, 3, 6], [4, 3, 5], [5, 3, 3],
  [2, 4, 5], [3, 4, 6], [4, 4, 4],
  [3, 5, 4],
];

const KINDS = {
  atk: { text: "ATK UP", palette: RED, w: 5, scale: 2, body: BLADE },
  def: { text: "DEF UP", palette: GOLD, w: 5, scale: 2, body: SHIELD },
  mag: { text: "MAG UP", palette: VIOLET, w: 5, scale: 2, body: GEM },
  speed: { text: "SPD UP", palette: BLUE, w: 11, scale: 1, body: STEPS },
  hp: { text: "HP UP", palette: GREEN, w: 7, scale: 2, body: HEART },
};

export const meta = {
  name: "Buff up",
  desc: "A buff mark pops in above the head, rises, and fades out. kind: atk red sword, def gold shield, mag violet crystal, speed blue footsteps, hp green heart.",
  tags: ["ui", "buff", "attack", "defense", "magic", "speed", "heal", "status", "text", "rise", "one-shot"],
  size: [128, 140],
  origin: [64, 128],
  duration: 1.2,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: RED,
    text: "ATK UP",
    kind: "atk",
    seed: 2,
  },
};

const SC = 2;
const Y0 = -52;
const LIFT = 42;
const GONE = 1.16;

function yAt(t) {
  return Y0 - LIFT * ease.outSine(clamp(t / 1));
}

function paint(p, x, y, pixels, scale, C, a, hot) {
  for (const [dx, dy, i] of pixels) {
    const c = hot && i >= 5 ? WHITE : C[i];
    for (let iy = 0; iy < scale; iy++) for (let ix = 0; ix < scale; ix++) p.dot(x + dx * scale + ix, y + dy * scale + iy, c, a);
  }
}

// A caller who only sets kind should get that kind's colors and label. An explicit
// palette or text still wins, so the stamp can be recolored without losing its icon.
function sameRamp(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((c, i) => String(c).toLowerCase() === String(b[i]).toLowerCase());
}

function letters(word, x, y, a, flash) {
  const items = [];
  for (const L of word.letters) if (L.g) items.push({ g: L.g, x: x + L.x * SC, y, sx: SC, sy: SC, a, flash });
  return items;
}

// short streaks shot upward off the top of the stamp, each a different length and lean.
function sparks(p, C, t, seed, top, half) {
  if (t <= 0 || t > 0.28) return;
  for (let i = 0; i < 6; i++) {
    const life = 0.12 + rand(i, seed, 1) * 0.14;
    const u = t / life;
    if (u >= 1) continue;
    const lean = rand(i, seed, 2) < 0.5 ? -1 : 1;
    const x = (rand(i, seed, 3) - 0.5) * half * 1.35;
    const len = 2 + Math.round(rand(i, seed, 4) * 5);
    const y = top - (4 + rand(i, seed, 5) * 12) * ease.outQuad(u);
    const k = (1 - u) * (1 - u);
    p.px(Math.round(x), Math.round(y), u < 0.4 ? WHITE : C[6]);
    p.line(x, y, x + lean, y + len, C[5], k);
    p.glow(x, y, 3, C[4], 0.16 * k);
  }
}

// embers that peel off either side and keep rising after the stamp has started to fade
function embers(p, C, t, seed, half) {
  for (let i = 0; i < 6; i++) {
    const t0 = 0.08 + rand(i, seed, 5) * 0.48;
    const life = Math.min(0.28 + rand(i, seed, 6) * 0.2, GONE - 0.05 - t0);
    if (life < 0.12) continue;
    const u = (t - t0) / life;
    if (u <= 0 || u >= 1) continue;
    const side = i % 2 ? 1 : -1;
    const x = side * Math.min(56, half + 3 + rand(i, seed, 7) * 4);
    const y = yAt(t0) - 4 - u * (8 + rand(i, seed, 8) * 14);
    const k = Math.sin(Math.PI * u);
    p.dot(x, y, u < 0.3 ? WHITE : u < 0.6 ? C[5] : C[3], k);
    if (k > 0.4) p.dot(x, y + 1, C[4], k * 0.6);
    p.glow(x, y, 3, C[4], 0.2 * k);
  }
}

export function draw(p, t, o) {
  if (t >= GONE) return;
  const kind = KINDS[o.kind] || KINDS.atk;
  const palette = sameRamp(o.palette, RED) ? kind.palette : o.palette;
  const label = o.text === "ATK UP" || !o.text ? kind.text : o.text;
  const C = fit(palette, 8);
  const a = 1 - smooth(0.7, GONE, t);
  if (a <= 0.012) return;
  const word = spell(String(label), "big");
  const seed = o.seed ?? 1;
  const textW = word.w * SC;
  const textH = word.h * SC;
  const cy = Math.round(yAt(t));
  const top = cy - Math.round(textH / 2);
  const gap = 4;
  const iconW = kind.w * kind.scale;
  const left = -Math.round((iconW + gap + textW) / 2);
  const textX = left + iconW + gap;
  const flash = t < 0.06 ? 1 : t < 0.11 ? (0.11 - t) / 0.05 : 0;
  const hot = flash > 0.6;
  const half = iconW + gap + textW / 2;

  p.glow(textX + textW * 0.45, cy, 24, C[4], 0.14 * a);
  p.glow(left + iconW / 2, top + 4, 14, C[5], 0.32 * a);
  if (hot) p.glow(0, cy - 2, 20, WHITE, 0.42);

  const chevX = left + Math.round((iconW - 5 * SC) / 2);
  sparks(p, C, t, seed, top - 4 * SC, half);
  paint(p, chevX, top, chevron(2), SC, C, a, hot);
  paint(p, left, top, kind.body, kind.scale, C, a, hot);
  drawWord(p, letters(word, textX, top, a, flash), {
    fill: [C[3], C[4], C[5], C[6]],
    edge: WHITE,
    under: C[2],
    outline: C[0],
    ow: 1,
    shadow: scale(C[0], 0.55),
  });
  embers(p, C, t, seed, half);

  const g = (t - 0.1) / 0.18;
  if (g > 0 && g < 1) p.glow(chevX + 2 * SC, top - 4 * SC, 6, WHITE, 0.35 * Math.sin(g * Math.PI));
}

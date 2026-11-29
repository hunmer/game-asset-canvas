// synth-head45.mjs — 专为 4.5 头身（head45）模型设计的 8 套日系 JRPG / 动漫比例重点动作（× 8 方向 = 64 份骨架数据）
// 特点：针对 4.5 头身「修长双腿、中等头身比、灵动轻盈」的特点调优——步幅舒展、肩臂自然下垂、挥击与跳跃更具动感。
// 产物：data-head45/*.json + motions-meta-head45.json（与标准人偶 data/ 及二头身 data-chibi/ 完全隔离，不共用）。
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(ROOT, "data-head45");
fs.mkdirSync(OUT_DIR, { recursive: true });

const base = JSON.parse(fs.readFileSync(path.join(ROOT, "data/walking.json"), "utf8"));
const rest = base.rest.map(j => ({ ...j }));
const IDX = Object.fromEntries(rest.map((j, i) => [j.label, i]));

// ---------- 向量工具 ----------
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const mul = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const len = a => Math.hypot(a.x, a.y, a.z);
const norm = a => { const l = len(a) || 1; return mul(a, 1 / l); };
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
function rotAxis(v, k, rad) {
  const u = norm(k);
  const c = Math.cos(rad), s = Math.sin(rad);
  const kxv = cross(u, v), kdv = mul(u, dot(u, v) * (1 - c));
  return { x: v.x * c + kxv.x * s + kdv.x, y: v.y * c + kxv.y * s + kdv.y, z: v.z * c + kxv.z * s + kdv.z };
}
const deg = d => d * Math.PI / 180;
const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const lerp = (a, b, t) => a + (b - a) * t;

const HEAD = ["NOSE", "RIGHT EYE", "LEFT EYE", "RIGHT EAR", "LEFT EAR"];
const UPPER = ["NECK", "RIGHT SHOULDER", "LEFT SHOULDER", "RIGHT ELBOW", "LEFT ELBOW", "RIGHT ARM", "LEFT ARM", ...HEAD];

const L_UARM_L = len(sub(rest[IDX["LEFT ELBOW"]], rest[IDX["LEFT SHOULDER"]]));
const L_FARM_L = len(sub(rest[IDX["LEFT ARM"]], rest[IDX["LEFT ELBOW"]]));
const L_UARM_R = len(sub(rest[IDX["RIGHT ELBOW"]], rest[IDX["RIGHT SHOULDER"]]));
const L_FARM_R = len(sub(rest[IDX["RIGHT ARM"]], rest[IDX["RIGHT ELBOW"]]));
const L_THIGH_L = len(sub(rest[IDX["LEFT KNEE"]], rest[IDX["LEFT HIP"]]));
const L_SHIN_L = len(sub(rest[IDX["LEFT LEG"]], rest[IDX["LEFT KNEE"]]));
const L_THIGH_R = len(sub(rest[IDX["RIGHT KNEE"]], rest[IDX["RIGHT HIP"]]));
const L_SHIN_R = len(sub(rest[IDX["RIGHT LEG"]], rest[IDX["RIGHT KNEE"]]));

const setJ = (fr, label, p) => { fr[IDX[label]] = { x: p.x, y: p.y, z: p.z, label }; };
const getJ = (fr, label) => fr[IDX[label]];

function rotateGroup(fr, labels, pivot, axis, rad) {
  if (Math.abs(rad) < 1e-6) return;
  for (const l of labels) {
    setJ(fr, l, add(pivot, rotAxis(sub(getJ(fr, l), pivot), axis, rad)));
  }
}

function shiftAll(fr, dx, dy, dz) {
  for (let i = 0; i < fr.length; i++) {
    fr[i] = { x: fr[i].x + dx, y: fr[i].y + dy, z: fr[i].z + dz, label: fr[i].label };
  }
}

function poseArm(fr, side, { abduct = 14, swing = 0, bend = 12, twist = 0 } = {}) {
  const s = side === "LEFT" ? 1 : -1;
  const sh = getJ(fr, side + " SHOULDER");
  const lU = side === "LEFT" ? L_UARM_L : L_UARM_R;
  const lF = side === "LEFT" ? L_FARM_L : L_FARM_R;
  let uDir = { x: 0, y: -1, z: 0 };
  uDir = rotAxis(uDir, { x: 0, y: 0, z: 1 }, s * deg(abduct));
  uDir = rotAxis(uDir, { x: 1, y: 0, z: 0 }, deg(-swing));
  uDir = norm(uDir);
  const elbow = add(sh, mul(uDir, lU));
  const bendAxis = rotAxis({ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, s * deg(twist));
  const fDir = norm(rotAxis(uDir, bendAxis, deg(-bend)));
  const hand = add(elbow, mul(fDir, lF));
  setJ(fr, side + " ELBOW", elbow);
  setJ(fr, side + " ARM", hand);
}

function poseLeg(fr, side, { swing = 0, abduct = 3, kneeBend = 6 } = {}) {
  const s = side === "LEFT" ? 1 : -1;
  const hip = getJ(fr, side + " HIP");
  const lT = side === "LEFT" ? L_THIGH_L : L_THIGH_R;
  const lS = side === "LEFT" ? L_SHIN_L : L_SHIN_R;
  let tDir = { x: 0, y: -1, z: 0 };
  tDir = rotAxis(tDir, { x: 0, y: 0, z: 1 }, s * deg(abduct));
  tDir = rotAxis(tDir, { x: 1, y: 0, z: 0 }, deg(-swing));
  tDir = norm(tDir);
  const knee = add(hip, mul(tDir, lT));
  const sDir = norm(rotAxis(tDir, { x: 1, y: 0, z: 0 }, deg(kneeBend)));
  const foot = add(knee, mul(sDir, lS));
  setJ(fr, side + " KNEE", knee);
  setJ(fr, side + " LEG", foot);
}

function mk(N, fn) {
  const frames = [];
  for (let f = 0; f < N; f++) {
    const fr = rest.map(j => ({ ...j }));
    fn(fr, f, N);
    frames.push(fr);
  }
  return frames;
}

// ---------- 1) head45-idle 4.5头身待机（14 帧）----------
const head45Idle = mk(14, (fr, f, N) => {
  const ph = (f / N) * Math.PI * 2;
  const bob = Math.sin(ph) * 0.008;
  shiftAll(fr, Math.sin(ph * 0.5) * 0.004, bob, 0);
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 1, z: 0 }, deg(5)); // 轻微 S 站姿
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 0, y: 1, z: 0 }, deg(-4));
  rotateGroup(fr, HEAD, neck, { x: 1, y: 0, z: 0 }, deg(Math.sin(ph) * 2.5));
  poseArm(fr, "LEFT", { abduct: 12 + Math.sin(ph) * 2, swing: 3, bend: 16 });
  poseArm(fr, "RIGHT", { abduct: 12 + Math.sin(ph) * 2, swing: -2, bend: 14 });
  poseLeg(fr, "LEFT", { swing: 4, abduct: 4, kneeBend: 6 });
  poseLeg(fr, "RIGHT", { swing: -4, abduct: 4, kneeBend: 6 });
});

// ---------- 2) head45-walk 4.5头身轻快行走（12 帧）----------
const head45Walk = mk(12, (fr, f, N) => {
  const ph = (f / N) * Math.PI * 2;
  const s = Math.sin(ph), c = Math.cos(ph);
  const bounce = Math.abs(Math.sin(ph)) * 0.018 - 0.006;
  shiftAll(fr, s * 0.006, bounce, 0);
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 1, z: 0 }, deg(s * 10));
  rotateGroup(fr, UPPER, hipC, { x: 1, y: 0, z: 0 }, deg(5));
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 0, y: 1, z: 0 }, deg(-s * 6));
  // 修长腿自然舒展步幅
  poseLeg(fr, "LEFT", { swing: s * 34, abduct: 3, kneeBend: Math.max(4, -c * 38 + 10) });
  poseLeg(fr, "RIGHT", { swing: -s * 34, abduct: 3, kneeBend: Math.max(4, c * 38 + 10) });
  poseArm(fr, "LEFT", { abduct: 13, swing: -s * 28, bend: 14 + Math.max(0, -s) * 18 });
  poseArm(fr, "RIGHT", { abduct: 13, swing: s * 28, bend: 14 + Math.max(0, s) * 18 });
});

// ---------- 3) head45-run 4.5头身疾跑（10 帧）----------
const head45Run = mk(10, (fr, f, N) => {
  const ph = (f / N) * Math.PI * 2;
  const s = Math.sin(ph), c = Math.cos(ph);
  const bounce = Math.abs(Math.sin(ph)) * 0.032 - 0.01;
  shiftAll(fr, 0, bounce, 0);
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  rotateGroup(fr, UPPER, hipC, { x: 1, y: 0, z: 0 }, deg(16));
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 1, z: 0 }, deg(s * 14));
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 1, y: 0, z: 0 }, deg(-12));
  poseLeg(fr, "LEFT", { swing: s * 50, abduct: 4, kneeBend: Math.max(6, -c * 62 + 24) });
  poseLeg(fr, "RIGHT", { swing: -s * 50, abduct: 4, kneeBend: Math.max(6, c * 62 + 24) });
  poseArm(fr, "LEFT", { abduct: 18, swing: -s * 48, bend: 68 });
  poseArm(fr, "RIGHT", { abduct: 18, swing: s * 48, bend: 68 });
});

// ---------- 4) head45-jump 4.5头身跃起（16 帧）----------
const head45Jump = mk(16, (fr, f, N) => {
  let y = 0, crouch = 0, air = 0;
  if (f <= 3) { crouch = easeInOut(f / 3); y = -0.05 * crouch; }
  else if (f <= 11) { const u = (f - 3) / 8; air = Math.sin(u * Math.PI); y = 0.13 * air; }
  else { const u = (f - 11) / 4; crouch = Math.sin(u * Math.PI) * 0.65; y = -0.035 * crouch; }
  shiftAll(fr, 0, y, 0);
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  rotateGroup(fr, UPPER, hipC, { x: 1, y: 0, z: 0 }, deg(crouch * 16 - air * 6));
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 1, y: 0, z: 0 }, deg(-air * 8 + crouch * 8));
  // 动漫感错步收腿跳
  poseLeg(fr, "LEFT", { swing: crouch * 24 + air * 38, abduct: 5, kneeBend: crouch * 54 + air * 62 });
  poseLeg(fr, "RIGHT", { swing: crouch * 24 - air * 12, abduct: 5, kneeBend: crouch * 54 + air * 32 });
  poseArm(fr, "LEFT", { abduct: 16 + air * 52, swing: -crouch * 36 + air * 45, bend: 20 + air * 22 });
  poseArm(fr, "RIGHT", { abduct: 16 + air * 52, swing: -crouch * 36 + air * 20, bend: 20 + air * 28 });
});

// ---------- 5) head45-attack 4.5头身斩击（14 帧）----------
const head45Attack = mk(14, (fr, f, N) => {
  let w = 0, hit = 0;
  if (f <= 4) w = easeInOut(f / 4);
  else if (f <= 7) { const u = (f - 4) / 3; w = 1 - u; hit = easeInOut(u); }
  else { const u = (f - 7) / 6; hit = 1 - easeInOut(u); }
  shiftAll(fr, 0, -0.025 * w - 0.015 * hit, 0.04 * hit - 0.02 * w);
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  const yaw = -w * 42 + hit * 48;
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 1, z: 0 }, deg(yaw));
  rotateGroup(fr, UPPER, hipC, { x: 1, y: 0, z: 0 }, deg(-w * 6 + hit * 18));
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 0, y: 1, z: 0 }, deg(-yaw * 0.55));
  // 右手高举过肩斜劈 → 向前下方干脆挥斩
  poseArm(fr, "RIGHT", {
    abduct: lerp(18, 72, w) + hit * 32,
    swing: lerp(0, -35, w) + hit * 92,
    bend: 48 * w + 12 * hit
  });
  poseArm(fr, "LEFT", {
    abduct: 22 + hit * 24,
    swing: w * 28 - hit * 38,
    bend: 38
  });
  poseLeg(fr, "LEFT", { swing: 26 * hit - 8 * w, abduct: 8, kneeBend: 12 + 28 * hit });
  poseLeg(fr, "RIGHT", { swing: -24 * hit + 10 * w, abduct: 8, kneeBend: 16 + 14 * w });
});

// ---------- 6) head45-hurt 4.5头身受击（12 帧）----------
const head45Hurt = mk(12, (fr, f, N) => {
  const k = f <= 3 ? easeInOut(f / 3) : 1 - easeInOut((f - 3) / 8);
  shiftAll(fr, 0, -0.015 * k, -0.055 * k);
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  rotateGroup(fr, UPPER, hipC, { x: 1, y: 0, z: 0 }, deg(-k * 24));
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 1, z: 0 }, deg(k * 16));
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 1, y: 0, z: 0 }, deg(-k * 16));
  poseArm(fr, "LEFT", { abduct: 18 + k * 48, swing: k * 28, bend: 18 + k * 34 });
  poseArm(fr, "RIGHT", { abduct: 18 + k * 42, swing: -k * 12, bend: 18 + k * 26 });
  poseLeg(fr, "LEFT", { swing: k * 20, abduct: 6, kneeBend: 8 + k * 24 });
  poseLeg(fr, "RIGHT", { swing: -k * 18, abduct: 6, kneeBend: 8 + k * 20 });
});

// ---------- 7) head45-wave 4.5头身挥手（20 帧）----------
const head45Wave = mk(20, (fr, f, N) => {
  let lift = 0, wave = 0;
  if (f <= 4) lift = easeInOut(f / 4);
  else if (f <= 15) { lift = 1; wave = Math.sin(((f - 4) / 11) * Math.PI * 5); }
  else lift = 1 - easeInOut((f - 15) / 4);
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 0, z: 1 }, deg(lift * 4 + wave * 2));
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 0, y: 0, z: 1 }, deg(lift * 8 + wave * 2.5));
  poseArm(fr, "RIGHT", {
    abduct: lerp(14, 132, lift) + wave * 16,
    swing: 10 * lift,
    bend: 26 * lift + Math.max(0, wave) * 16
  });
  poseArm(fr, "LEFT", { abduct: 14, swing: 4, bend: 16 });
  poseLeg(fr, "LEFT", { swing: 4, abduct: 4, kneeBend: 6 });
  poseLeg(fr, "RIGHT", { swing: -4, abduct: 4, kneeBend: 6 });
});

// ---------- 8) head45-cheer 4.5头身胜利欢呼（20 帧）----------
const head45Cheer = mk(20, (fr, f, N) => {
  const local = (f % 10) / 10;
  let y = 0, air = 0, sq = 0;
  if (local < 0.25) { sq = easeInOut(local / 0.25); y = -0.038 * sq; }
  else if (local < 0.75) { air = Math.sin(((local - 0.25) / 0.5) * Math.PI); y = 0.105 * air; }
  else { sq = Math.sin(((local - 0.75) / 0.25) * Math.PI) * 0.55; y = -0.025 * sq; }
  shiftAll(fr, 0, y, 0);
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  const sway = (f < 10 ? 1 : -1) * air * 5;
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 0, z: 1 }, deg(sway));
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 1, y: 0, z: 0 }, deg(-air * 8 + sq * 4));
  const ab = 132 + air * 14 - sq * 12;
  poseArm(fr, "LEFT", { abduct: ab, swing: 12, bend: 16 + sq * 14 });
  poseArm(fr, "RIGHT", { abduct: ab, swing: 12, bend: 16 + sq * 14 });
  poseLeg(fr, "LEFT", { swing: sq * 18 + air * 22, abduct: 6 + air * 6, kneeBend: sq * 36 + air * 38 });
  poseLeg(fr, "RIGHT", { swing: sq * 18 - air * 8, abduct: 6 + air * 6, kneeBend: sq * 36 + air * 22 });
});

// ---------- 写入 8 方向数据与 4.5 头身专属元数据 ----------
const DIRS = [
  ["south", 0], ["south-east", 45], ["east", 90], ["north-east", 135],
  ["north", 180], ["north-west", 225], ["west", 270], ["south-west", 315]
];
function rotYJoints(arr, degAng) {
  if (!degAng) return arr;
  const r = deg(degAng), c = Math.cos(r), s = Math.sin(r);
  return arr.map(j => ({
    x: j.x * c + j.z * s,
    y: j.y,
    z: -j.x * s + j.z * c,
    label: j.label
  }));
}

const HEAD45_MOTIONS = [
  {
    value: "head45-idle", label: "4.5H Idle", category: "Movement", group: "Idle",
    description: "4.5头身专属待机：轻盈自然呼吸与微侧站姿，比例修长舒展",
    frames: head45Idle
  },
  {
    value: "head45-walk", label: "4.5H Walk", category: "Movement", group: "Walking",
    description: "4.5头身专属行走：长腿舒展步幅配合自然摆臂与重心起伏",
    frames: head45Walk
  },
  {
    value: "head45-run", label: "4.5H Run", category: "Movement", group: "Running",
    description: "4.5头身专属疾跑：身体前倾、屈肘快频摆臂、大步幅敏捷冲刺",
    frames: head45Run
  },
  {
    value: "head45-jump", label: "4.5H Jump", category: "Movement", group: "Jumping",
    description: "4.5头身专属跃起：下蹲蓄力后错步收腿腾空跃起，动作轻盈动感",
    frames: head45Jump
  },
  {
    value: "head45-attack", label: "4.5H Slash", category: "Combat", group: "Punching",
    description: "4.5头身专属斩击：扭腰蓄力后高举右臂向前下方斜劈，弓步收招干脆",
    frames: head45Attack
  },
  {
    value: "head45-hurt", label: "4.5H Hurt", category: "Combat", group: "Reactions",
    description: "4.5头身专属受击：受击瞬间后仰侧扭并抬臂护身，随后稳住脚步",
    frames: head45Hurt
  },
  {
    value: "head45-wave", label: "4.5H Wave", category: "Interactions", group: "Emotes",
    description: "4.5头身专属挥手：高举右臂轻快摆手问候，头部自然微倾互动",
    frames: head45Wave
  },
  {
    value: "head45-cheer", label: "4.5H Cheer", category: "Interactions", group: "Celebration",
    description: "4.5头身专属欢呼：两连轻盈跃起并高举双臂 V 字庆祝胜利",
    frames: head45Cheer
  }
];

let written = 0;
for (const m of HEAD45_MOTIONS) {
  for (const [dir, ang] of DIRS) {
    const out = {
      camera_tilt: base.camera_tilt ?? 20,
      rest: rotYJoints(rest, ang),
      frame_count: m.frames.length,
      frames: m.frames.map((fr, idx) => ({ frame_index: idx, joints: rotYJoints(fr, ang) }))
    };
    const file = dir === "south" ? `${m.value}.json` : `${m.value}.${dir}.json`;
    fs.writeFileSync(path.join(OUT_DIR, file), JSON.stringify(out), "utf8");
    written++;
  }
}

const metaOut = HEAD45_MOTIONS.map(({ frames, ...meta }) => meta);
fs.writeFileSync(path.join(ROOT, "motions-meta-head45.json"), JSON.stringify(metaOut, null, 2) + "\n", "utf8");
console.log("Generated", HEAD45_MOTIONS.length, "head45 motions (" + written + " direction files) + motions-meta-head45.json");

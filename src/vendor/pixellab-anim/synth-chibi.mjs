// synth-chibi.mjs — 专为二头身（Chibi）模型设计的 8 套 Q 版重点动作（× 8 方向 = 64 份骨架数据）
// 特点：针对二头身「头大、臂短、腿短」的比例单独调优——手臂外展防穿头/穿胸、放大头部摇摆与弹性起伏、短腿高抬迈步。
// 产物：data-chibi/*.json + motions-meta-chibi.json（与标准人偶 data/ 完全隔离，不共用）。
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(ROOT, "data-chibi");
fs.mkdirSync(OUT_DIR, { recursive: true });

// 借用 walking.json 的 18 关节标准 rest 骨架结构作为坐标系基准（y 向上，south 面向 +z）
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
const HIP_C = mul(add(rest[IDX["RIGHT HIP"]], rest[IDX["LEFT HIP"]]), 0.5);

// 骨长常量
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

// 绕某枢轴旋转一组关节
function rotateGroup(fr, labels, pivot, axis, rad) {
  if (Math.abs(rad) < 1e-6) return;
  for (const l of labels) {
    setJ(fr, l, add(pivot, rotAxis(sub(getJ(fr, l), pivot), axis, rad)));
  }
}

// 整体平移
function shiftAll(fr, dx, dy, dz) {
  for (let i = 0; i < fr.length; i++) {
    fr[i] = { x: fr[i].x + dx, y: fr[i].y + dy, z: fr[i].z + dz, label: fr[i].label };
  }
}

// 设置单臂姿态（相对于当前肩关节，按欧拉角：abduct 外展角、swing 前后摆角、bend 屈肘角）
// side: "LEFT" (+x) | "RIGHT" (-x)
function poseArm(fr, side, { abduct = 22, swing = 0, bend = 12, twist = 0 } = {}) {
  const s = side === "LEFT" ? 1 : -1;
  const sh = getJ(fr, side + " SHOULDER");
  const lU = side === "LEFT" ? L_UARM_L : L_UARM_R;
  const lF = side === "LEFT" ? L_FARM_L : L_FARM_R;
  // 上臂初始向下 (0, -1, 0)，先绕 z 外展（左臂 +z 抬起，右臂 -z 抬起），再绕 x 前摆（-x 向前/+z）
  let uDir = { x: 0, y: -1, z: 0 };
  uDir = rotAxis(uDir, { x: 0, y: 0, z: 1 }, s * deg(abduct));
  uDir = rotAxis(uDir, { x: 1, y: 0, z: 0 }, deg(-swing));
  uDir = norm(uDir);
  const elbow = add(sh, mul(uDir, lU));

  // 前臂相对上臂向前/内弯（绕局部右轴）
  const bendAxis = rotAxis({ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, s * deg(twist));
  const fDir = norm(rotAxis(uDir, bendAxis, deg(-bend)));
  const hand = add(elbow, mul(fDir, lF));
  setJ(fr, side + " ELBOW", elbow);
  setJ(fr, side + " ARM", hand);
}

// 设置单腿姿态（相对于当前髋关节：swing 前摆正/后摆负、abduct 外展、kneeBend 屈膝）
function poseLeg(fr, side, { swing = 0, abduct = 4, kneeBend = 6 } = {}) {
  const s = side === "LEFT" ? 1 : -1;
  const hip = getJ(fr, side + " HIP");
  const lT = side === "LEFT" ? L_THIGH_L : L_THIGH_R;
  const lS = side === "LEFT" ? L_SHIN_L : L_SHIN_R;
  let tDir = { x: 0, y: -1, z: 0 };
  tDir = rotAxis(tDir, { x: 0, y: 0, z: 1 }, s * deg(abduct));
  tDir = rotAxis(tDir, { x: 1, y: 0, z: 0 }, deg(-swing));
  tDir = norm(tDir);
  const knee = add(hip, mul(tDir, lT));
  // 膝盖向后弯（+x 轴旋转）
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

// ---------- 1) chibi-idle Q版待机（12 帧）----------
const chibiIdle = mk(12, (fr, f, N) => {
  const ph = (f / N) * Math.PI * 2;
  const bob = Math.sin(ph) * 0.014;
  const sway = Math.sin(ph * 0.5) * 0.008;
  // 轻快弹性呼吸 + 脑袋微微左右歪头
  shiftAll(fr, sway, bob, 0);
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 0, y: 0, z: 1 }, deg(Math.sin(ph) * 5.5));
  rotateGroup(fr, HEAD, neck, { x: 1, y: 0, z: 0 }, deg(Math.sin(ph) * 3));
  const ab = 24 + Math.sin(ph) * 4;
  poseArm(fr, "LEFT", { abduct: ab, swing: 4, bend: 14 });
  poseArm(fr, "RIGHT", { abduct: ab, swing: 4, bend: 14 });
  const kb = 6 - Math.sin(ph) * 4;
  poseLeg(fr, "LEFT", { swing: -kb * 0.4, abduct: 6, kneeBend: kb });
  poseLeg(fr, "RIGHT", { swing: -kb * 0.4, abduct: 6, kneeBend: kb });
});

// ---------- 2) chibi-walk Q版摇摆行走（12 帧）----------
const chibiWalk = mk(12, (fr, f, N) => {
  const ph = (f / N) * Math.PI * 2;
  const s = Math.sin(ph);
  const c = Math.cos(ph);
  const bounce = Math.abs(Math.sin(ph)) * 0.026 - 0.01;
  // Q版招牌左右摇摆（企鹅/娃娃感）
  shiftAll(fr, s * 0.014, bounce, 0);
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 0, z: 1 }, deg(-s * 7));
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 1, z: 0 }, deg(s * 9));
  rotateGroup(fr, UPPER, hipC, { x: 1, y: 0, z: 0 }, deg(5));
  // 脑袋可爱反相小幅晃动
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 0, y: 0, z: 1 }, deg(s * 6));
  rotateGroup(fr, HEAD, neck, { x: 1, y: 0, z: 0 }, deg(Math.abs(c) * 4));
  // 短腿轻快迈步
  poseLeg(fr, "LEFT", { swing: s * 32, abduct: 6, kneeBend: Math.max(4, -c * 34 + 12) });
  poseLeg(fr, "RIGHT", { swing: -s * 32, abduct: 6, kneeBend: Math.max(4, c * 34 + 12) });
  // 手臂外展 28° 防穿胸/穿头，反相活泼摆臂
  poseArm(fr, "LEFT", { abduct: 28, swing: -s * 34, bend: 18 + Math.max(0, -s) * 14 });
  poseArm(fr, "RIGHT", { abduct: 28, swing: s * 34, bend: 18 + Math.max(0, s) * 14 });
});

// ---------- 3) chibi-run Q版冲刺奔跑（10 帧）----------
const chibiRun = mk(10, (fr, f, N) => {
  const ph = (f / N) * Math.PI * 2;
  const s = Math.sin(ph);
  const c = Math.cos(ph);
  const bounce = Math.abs(Math.sin(ph)) * 0.042 - 0.015;
  shiftAll(fr, s * 0.01, bounce, 0);
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  // Q版前倾冲刺
  rotateGroup(fr, UPPER, hipC, { x: 1, y: 0, z: 0 }, deg(18));
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 0, z: 1 }, deg(-s * 8));
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 1, z: 0 }, deg(s * 12));
  // 抬头看前方
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 1, y: 0, z: 0 }, deg(-12 + Math.abs(s) * 5));
  // 快速大步幅迈腿
  poseLeg(fr, "LEFT", { swing: s * 46, abduct: 7, kneeBend: Math.max(8, -c * 52 + 22) });
  poseLeg(fr, "RIGHT", { swing: -s * 46, abduct: 7, kneeBend: Math.max(8, c * 52 + 22) });
  // 双臂外展大力摆臂（小翅膀感）
  poseArm(fr, "LEFT", { abduct: 38, swing: -s * 46 - 8, bend: 35 });
  poseArm(fr, "RIGHT", { abduct: 38, swing: s * 46 - 8, bend: 35 });
});

// ---------- 4) chibi-jump Q版弹跳（16 帧）----------
const chibiJump = mk(16, (fr, f, N) => {
  // 0..3 下蹲蓄力, 4..11 抛物线腾空, 12..15 落地弹性缓冲
  let y = 0, crouch = 0, air = 0;
  if (f <= 3) {
    crouch = easeInOut(f / 3);
    y = -0.055 * crouch;
  } else if (f <= 11) {
    const u = (f - 3) / 8;
    air = Math.sin(u * Math.PI);
    y = 0.14 * air;
  } else {
    const u = (f - 11) / 4;
    crouch = Math.sin(u * Math.PI) * 0.7;
    y = -0.04 * crouch;
  }
  shiftAll(fr, 0, y, 0);
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  rotateGroup(fr, UPPER, hipC, { x: 1, y: 0, z: 0 }, deg(crouch * 14 - air * 8));
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 1, y: 0, z: 0 }, deg(-air * 10 + crouch * 6));
  // 蓄力屈膝 / 腾空收腿
  const legSw = crouch * 26 + air * 22;
  const legKb = crouch * 52 + air * 44;
  poseLeg(fr, "LEFT", { swing: legSw, abduct: 8 + air * 8, kneeBend: legKb });
  poseLeg(fr, "RIGHT", { swing: legSw, abduct: 8 + air * 8, kneeBend: legKb });
  // 蓄力后摆 → 腾空双臂大 V 字高举外展
  const ab = 26 + air * 108; // 26° → 134°（完全避开大头）
  const sw = -crouch * 35 + air * 18;
  poseArm(fr, "LEFT", { abduct: ab, swing: sw, bend: 14 + crouch * 18 });
  poseArm(fr, "RIGHT", { abduct: ab, swing: sw, bend: 14 + crouch * 18 });
});

// ---------- 5) chibi-attack Q版普攻挥击（14 帧）----------
const chibiAttack = mk(14, (fr, f, N) => {
  // 0..4 蓄力扭身, 5..7 爆发横挥, 8..13 收招回位
  let w = 0, hit = 0;
  if (f <= 4) { w = easeInOut(f / 4); }
  else if (f <= 7) { const u = (f - 4) / 3; w = 1 - u; hit = easeInOut(u); }
  else { const u = (f - 7) / 6; hit = 1 - easeInOut(u); }
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  shiftAll(fr, 0, -0.025 * w + 0.015 * hit, 0.03 * hit - 0.02 * w);
  // 蓄力向右扭，挥击猛向左扭 + 前倾
  const yaw = -w * 34 + hit * 42;
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 1, z: 0 }, deg(yaw));
  rotateGroup(fr, UPPER, hipC, { x: 1, y: 0, z: 0 }, deg(-w * 6 + hit * 16));
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 0, y: 1, z: 0 }, deg(-yaw * 0.45));
  // 右手高外展蓄力 → 大幅度外展前挥（abduct 保持 >=55° 绝不穿大头）
  poseArm(fr, "RIGHT", {
    abduct: lerp(28, 86, Math.max(w, hit)),
    swing: -w * 48 + hit * 72,
    bend: 26 * w + 10 * hit
  });
  // 左手反相平衡
  poseArm(fr, "LEFT", {
    abduct: 34 + hit * 22,
    swing: w * 22 - hit * 32,
    bend: 24
  });
  // 弓步站稳
  poseLeg(fr, "LEFT", { swing: 18 * hit - 6 * w, abduct: 10, kneeBend: 16 + 14 * hit });
  poseLeg(fr, "RIGHT", { swing: -16 * hit + 8 * w, abduct: 10, kneeBend: 18 + 10 * w });
});

// ---------- 6) chibi-hurt Q版受击（12 帧）----------
const chibiHurt = mk(12, (fr, f, N) => {
  // 0..3 瞬间后仰受击, 4..11 踉跄恢复
  let k = f <= 3 ? easeInOut(f / 3) : 1 - easeInOut((f - 3) / 8);
  shiftAll(fr, 0, -0.02 * k, -0.05 * k);
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  rotateGroup(fr, UPPER, hipC, { x: 1, y: 0, z: 0 }, deg(-k * 28));
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 0, z: 1 }, deg(k * 9));
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 1, y: 0, z: 0 }, deg(-k * 18));
  // 双臂惊慌大张
  poseArm(fr, "LEFT", { abduct: 26 + k * 72, swing: k * 25, bend: 14 + k * 16 });
  poseArm(fr, "RIGHT", { abduct: 26 + k * 72, swing: k * 25, bend: 14 + k * 16 });
  poseLeg(fr, "LEFT", { swing: k * 16, abduct: 10, kneeBend: 8 + k * 26 });
  poseLeg(fr, "RIGHT", { swing: -k * 14, abduct: 10, kneeBend: 8 + k * 22 });
});

// ---------- 7) chibi-wave Q版挥手（20 帧）----------
const chibiWave = mk(20, (fr, f, N) => {
  // 0..4 抬手, 5..15 开心摆手 2.5 次, 16..19 放下
  let lift = 0, wave = 0;
  if (f <= 4) lift = easeInOut(f / 4);
  else if (f <= 15) { lift = 1; wave = Math.sin(((f - 4) / 11) * Math.PI * 5); }
  else lift = 1 - easeInOut((f - 15) / 4);

  shiftAll(fr, 0, Math.abs(wave) * 0.01 * lift, 0);
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  // 身体微向左倾让出挥手空间
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 0, z: 1 }, deg(lift * 6 + wave * 3));
  // 大脑袋可爱向左歪头
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 0, y: 0, z: 1 }, deg(lift * 12 + wave * 4));
  // 右臂高举并外展至 128° ± 18°（完全在大脑袋外侧，绝不穿模！）
  poseArm(fr, "RIGHT", {
    abduct: lerp(24, 128, lift) + wave * 18,
    swing: 12 * lift,
    bend: 16 * lift + Math.max(0, wave) * 14
  });
  poseArm(fr, "LEFT", { abduct: 26, swing: 4, bend: 16 });
  poseLeg(fr, "LEFT", { swing: 2, abduct: 7, kneeBend: 6 });
  poseLeg(fr, "RIGHT", { swing: -2, abduct: 7, kneeBend: 6 });
});

// ---------- 8) chibi-cheer Q版欢呼（20 帧）----------
const chibiCheer = mk(20, (fr, f, N) => {
  // 两连跳欢呼（每跳 10 帧）
  const local = (f % 10) / 10;
  let y = 0, air = 0, sq = 0;
  if (local < 0.25) { sq = easeInOut(local / 0.25); y = -0.04 * sq; }
  else if (local < 0.75) { air = Math.sin(((local - 0.25) / 0.5) * Math.PI); y = 0.11 * air; }
  else { sq = Math.sin(((local - 0.75) / 0.25) * Math.PI) * 0.6; y = -0.03 * sq; }

  shiftAll(fr, 0, y, 0);
  const hipC = mul(add(getJ(fr, "LEFT HIP"), getJ(fr, "RIGHT HIP")), 0.5);
  const sway = (f < 10 ? 1 : -1) * air * 6;
  rotateGroup(fr, UPPER, hipC, { x: 0, y: 0, z: 1 }, deg(sway));
  const neck = getJ(fr, "NECK");
  rotateGroup(fr, HEAD, neck, { x: 1, y: 0, z: 0 }, deg(-air * 10 + sq * 5));
  rotateGroup(fr, HEAD, neck, { x: 0, y: 0, z: 1 }, deg(-sway * 0.6));
  // 双臂全程高举外展 V 字，跳起时更张开
  const ab = 122 + air * 18 - sq * 14;
  poseArm(fr, "LEFT", { abduct: ab, swing: 14, bend: 12 + sq * 12 });
  poseArm(fr, "RIGHT", { abduct: ab, swing: 14, bend: 12 + sq * 12 });
  poseLeg(fr, "LEFT", { swing: sq * 18 + air * 16, abduct: 8 + air * 10, kneeBend: sq * 36 + air * 32 });
  poseLeg(fr, "RIGHT", { swing: sq * 18 + air * 16, abduct: 8 + air * 10, kneeBend: sq * 36 + air * 32 });
});

// ---------- 写入 8 方向数据与二头身专属元数据 ----------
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

const CHIBI_MOTIONS = [
  {
    value: "chibi-idle", label: "Chibi Idle", category: "Movement", group: "Idle",
    description: "二头身专属待机：轻快弹性呼吸起伏，脑袋微微左右歪头，双臂自然外展不穿模",
    frames: chibiIdle
  },
  {
    value: "chibi-walk", label: "Chibi Walk", category: "Movement", group: "Walking",
    description: "二头身专属摇摆走：短腿轻快迈步，身体与大脑袋可爱左右摇摆，双臂外展摆动",
    frames: chibiWalk
  },
  {
    value: "chibi-run", label: "Chibi Run", category: "Movement", group: "Running",
    description: "二头身专属冲刺跑：前倾疾跑，双臂展翼式大力摆动，节奏明快富有弹性",
    frames: chibiRun
  },
  {
    value: "chibi-jump", label: "Chibi Jump", category: "Movement", group: "Jumping",
    description: "二头身专属弹跳：下蹲蓄力后轻快跃起，空中双臂 V 字张开收腿，落地弹性缓冲",
    frames: chibiJump
  },
  {
    value: "chibi-attack", label: "Chibi Attack", category: "Combat", group: "Punching",
    description: "二头身专属普攻挥击：扭腰蓄力后大幅度外展横挥，避开大头不穿模，打击感干脆",
    frames: chibiAttack
  },
  {
    value: "chibi-hurt", label: "Chibi Hurt", category: "Combat", group: "Reactions",
    description: "二头身专属受击：受击瞬间后仰抬头、双臂惊慌外张，随后踉跄稳住重心",
    frames: chibiHurt
  },
  {
    value: "chibi-wave", label: "Chibi Wave", category: "Interactions", group: "Emotes",
    description: "二头身专属挥手：右臂高举外展避开大头轻快招手，大脑袋同步向左侧歪头互动",
    frames: chibiWave
  },
  {
    value: "chibi-cheer", label: "Chibi Cheer", category: "Interactions", group: "Celebration",
    description: "二头身专属欢呼：连续两次弹性小跳，双臂高举 V 字欢呼庆祝",
    frames: chibiCheer
  }
];

let written = 0;
for (const m of CHIBI_MOTIONS) {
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

const metaOut = CHIBI_MOTIONS.map(({ frames, ...meta }) => meta);
fs.writeFileSync(path.join(ROOT, "motions-meta-chibi.json"), JSON.stringify(metaOut, null, 2) + "\n", "utf8");
console.log("Generated", CHIBI_MOTIONS.length, "chibi motions (" + written + " direction files) + motions-meta-chibi.json");

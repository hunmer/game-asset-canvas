// import-bvh.mjs — 通用 BVH 动捕转换器（支持万代南梦宫 / CMU / Mixamo 等标准 BVH）
// 用法：
//   node import-bvh.mjs <input.bvh> --id=<motion-id> [--label="Active Bow"] [--category=Interactions] [--group=Emotes] [--desc="..."] [--fps=8] [--max-frames=36]
// 产物：data/<id>[.<dir>].json（8 方向）+ 更新 motions-meta.json
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

// ---------- 解析命令行参数 ----------
const rawArgs = process.argv.slice(2);
const bvhPath = rawArgs.find(a => !a.startsWith("--"));
if (!bvhPath) {
  console.error("Usage: node import-bvh.mjs <input.bvh> --id=<id> [--label=...] [--category=Interactions] [--group=Emotes] [--desc=...] [--fps=8]");
  process.exit(1);
}
const flags = Object.fromEntries(
  rawArgs.filter(a => a.startsWith("--")).map(a => {
    const eq = a.indexOf("=");
    return eq > 0 ? [a.slice(2, eq), a.slice(eq + 1)] : [a.slice(2), "true"];
  })
);
const MOTION_ID = flags.id || path.basename(bvhPath, ".bvh").toLowerCase().replace(/[^a-z0-9]+/g, "-");
const LABEL = flags.label || MOTION_ID;
const CATEGORY = flags.category || "Interactions";
const GROUP = flags.group || "Emotes";
const DESC = flags.desc || `BVH 动捕导入：${path.basename(bvhPath)}`;
const TARGET_FPS = parseFloat(flags.fps || "8");
const MAX_FRAMES = parseInt(flags["max-frames"] || "48", 10);

// ---------- 3x3 旋转矩阵 & 向量工具 ----------
const deg = d => d * Math.PI / 180;
const m3Id = () => [1, 0, 0, 0, 1, 0, 0, 0, 1];
function m3Mul(a, b) {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    }
  }
  return o;
}
function m3Rx(rad) { const c = Math.cos(rad), s = Math.sin(rad); return [1, 0, 0, 0, c, -s, 0, s, c]; }
function m3Ry(rad) { const c = Math.cos(rad), s = Math.sin(rad); return [c, 0, s, 0, 1, 0, -s, 0, c]; }
function m3Rz(rad) { const c = Math.cos(rad), s = Math.sin(rad); return [c, -s, 0, s, c, 0, 0, 0, 1]; }
function m3Vec(m, v) {
  return {
    x: m[0] * v.x + m[1] * v.y + m[2] * v.z,
    y: m[3] * v.x + m[4] * v.y + m[5] * v.z,
    z: m[6] * v.x + m[7] * v.y + m[8] * v.z
  };
}
function m3T(m) { return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]; }
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const mul = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const mid = (a, b) => mul(add(a, b), 0.5);
const len = v => Math.hypot(v.x, v.y, v.z);
const norm = v => { const l = len(v) || 1; return mul(v, 1 / l); };
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

// ---------- BVH 解析器 ----------
function parseBVH(text) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let idx = 0;
  const nodes = [];
  const stack = [];
  let channelOffset = 0;

  while (idx < lines.length && lines[idx] !== "MOTION") {
    const line = lines[idx++];
    if (/^(ROOT|JOINT)\s+/.test(line)) {
      const name = line.split(/\s+/)[1];
      const node = {
        name,
        parent: stack.length ? stack[stack.length - 1] : null,
        offset: { x: 0, y: 0, z: 0 },
        channels: [],
        chStart: channelOffset,
        isEnd: false
      };
      nodes.push(node);
      stack.push(node);
    } else if (line.startsWith("End Site")) {
      const node = {
        name: (stack.length ? stack[stack.length - 1].name : "root") + "_End",
        parent: stack.length ? stack[stack.length - 1] : null,
        offset: { x: 0, y: 0, z: 0 },
        channels: [],
        chStart: channelOffset,
        isEnd: true
      };
      nodes.push(node);
      stack.push(node);
    } else if (line.startsWith("OFFSET")) {
      const p = line.split(/\s+/).slice(1).map(Number);
      stack[stack.length - 1].offset = { x: p[0], y: p[1], z: p[2] };
    } else if (line.startsWith("CHANNELS")) {
      const parts = line.split(/\s+/);
      const n = parseInt(parts[1], 10);
      const chs = parts.slice(2, 2 + n);
      stack[stack.length - 1].channels = chs;
      stack[stack.length - 1].chStart = channelOffset;
      channelOffset += n;
    } else if (line === "}") {
      stack.pop();
    }
  }
  idx++; // skip MOTION
  let frameCount = 0, frameTime = 1 / 30;
  while (idx < lines.length && (/^Frames:/i.test(lines[idx]) || /^Frame Time:/i.test(lines[idx]))) {
    if (/^Frames:/i.test(lines[idx])) frameCount = parseInt(lines[idx].split(/:\s*/)[1], 10);
    if (/^Frame Time:/i.test(lines[idx])) frameTime = parseFloat(lines[idx].split(/:\s*/)[1]);
    idx++;
  }
  const frames = [];
  for (; idx < lines.length; idx++) {
    const vals = lines[idx].split(/\s+/).map(Number);
    if (vals.length >= channelOffset) frames.push(vals);
  }
  return { nodes, frameCount: frames.length, frameTime, frames };
}

// ---------- 前向运动学（FK） ----------
function evalFrame(nodes, vals) {
  const worldPos = new Map();
  const worldRot = new Map();
  for (const n of nodes) {
    let lx = n.offset.x, ly = n.offset.y, lz = n.offset.z;
    let r = m3Id();
    for (let i = 0; i < n.channels.length; i++) {
      const ch = n.channels[i];
      const v = vals[n.chStart + i];
      if (ch === "Xposition") lx = v;
      else if (ch === "Yposition") ly = v;
      else if (ch === "Zposition") lz = v;
      else if (ch === "Xrotation") r = m3Mul(r, m3Rx(deg(v)));
      else if (ch === "Yrotation") r = m3Mul(r, m3Ry(deg(v)));
      else if (ch === "Zrotation") r = m3Mul(r, m3Rz(deg(v)));
    }
    if (!n.parent) {
      worldPos.set(n.name, { x: lx, y: ly, z: lz });
      worldRot.set(n.name, r);
    } else {
      const pPos = worldPos.get(n.parent.name);
      const pRot = worldRot.get(n.parent.name);
      worldPos.set(n.name, add(pPos, m3Vec(pRot, { x: lx, y: ly, z: lz })));
      worldRot.set(n.name, m3Mul(pRot, r));
    }
  }
  return { worldPos, worldRot };
}

// ---------- 关节名称模糊映射 ----------
function findJoint(nodes, patterns) {
  for (const re of patterns) {
    const hit = nodes.find(n => !n.isEnd && re.test(n.name));
    if (hit) return hit.name;
  }
  return null;
}

const bvh = parseBVH(fs.readFileSync(bvhPath, "utf8"));
const J = {
  hips: findJoint(bvh.nodes, [/^Hips$/i, /Hips$/i, /Pelvis/i]),
  neck: findJoint(bvh.nodes, [/^Neck$/i, /Neck$/i]),
  head: findJoint(bvh.nodes, [/^Head$/i, /Head$/i]),
  lShoulder: findJoint(bvh.nodes, [/^UpperArm_L$/i, /LeftArm$/i, /^LeftUpperArm$/i, /Arm_L$/i]),
  lElbow: findJoint(bvh.nodes, [/^LowerArm_L$/i, /LeftForeArm$/i, /^LeftLowerArm$/i, /ForeArm_L$/i]),
  lHand: findJoint(bvh.nodes, [/^Hand_L$/i, /LeftHand$/i]),
  rShoulder: findJoint(bvh.nodes, [/^UpperArm_R$/i, /RightArm$/i, /^RightUpperArm$/i, /Arm_R$/i]),
  rElbow: findJoint(bvh.nodes, [/^LowerArm_R$/i, /RightForeArm$/i, /^RightLowerArm$/i, /ForeArm_R$/i]),
  rHand: findJoint(bvh.nodes, [/^Hand_R$/i, /RightHand$/i]),
  lHip: findJoint(bvh.nodes, [/^UpperLeg_L$/i, /LeftUpLeg$/i, /^LeftUpperLeg$/i, /Thigh_L$/i]),
  lKnee: findJoint(bvh.nodes, [/^LowerLeg_L$/i, /LeftLeg$/i, /^LeftLowerLeg$/i, /Shin_L$/i]),
  lFoot: findJoint(bvh.nodes, [/^Foot_L$/i, /LeftFoot$/i]),
  rHip: findJoint(bvh.nodes, [/^UpperLeg_R$/i, /RightUpLeg$/i, /^RightUpperLeg$/i, /Thigh_R$/i]),
  rKnee: findJoint(bvh.nodes, [/^LowerLeg_R$/i, /RightLeg$/i, /^RightLowerLeg$/i, /Shin_R$/i]),
  rFoot: findJoint(bvh.nodes, [/^Foot_R$/i, /RightFoot$/i])
};
for (const [k, v] of Object.entries(J)) {
  if (!v) throw new Error(`Cannot map BVH joint for slot "${k}". Available: ${bvh.nodes.map(n => n.name).join(", ")}`);
}
console.log("Mapped BVH joints:", J);
console.log(`Source: ${bvh.frameCount} frames @ ${(1 / bvh.frameTime).toFixed(1)} fps (${(bvh.frameCount * bvh.frameTime).toFixed(2)}s)`);

// ---------- 基准 rest 骨架（与 pixellab-anim 坐标系完全一致）----------
const baseJson = JSON.parse(fs.readFileSync(path.join(ROOT, "data/walking.json"), "utf8"));
const rest = baseJson.rest.map(j => ({ ...j }));
const restMap = Object.fromEntries(rest.map(j => [j.label, j]));

// 头部 5 个特征点相对 NECK 的基准偏移
const HEAD_LABELS = ["NOSE", "RIGHT EYE", "LEFT EYE", "RIGHT EAR", "LEFT EAR"];
const headOffsets = Object.fromEntries(HEAD_LABELS.map(l => [l, sub(restMap[l], restMap.NECK)]));

// ---------- 骨骼级 retarget（与 app/10a-bvh-store.js bConvertBVH 保持一致） ----------
// 不做整身等比缩放：源人形与 mannequin 比例不同（mannequin 躯干/腿≈1.25，真人≈0.63），
// 腿长缩放会把躯干压矮（头低垂、相机取景过近占满舞台）。每根骨骼沿对齐后的源方向
// 取目标骨长重建关节，身体比例与官方动作完全一致。
const boneLen = (a, b) => len(sub(a, b));
const targetHipC = mid(restMap["LEFT HIP"], restMap["RIGHT HIP"]);
const T_HIPHALF = boneLen(restMap["LEFT HIP"], restMap["RIGHT HIP"]) / 2;
const T_TORSO = boneLen(restMap.NECK, targetHipC);
const T_THIGH = { L: boneLen(restMap["LEFT KNEE"], restMap["LEFT HIP"]), R: boneLen(restMap["RIGHT KNEE"], restMap["RIGHT HIP"]) };
const T_SHIN = { L: boneLen(restMap["LEFT LEG"], restMap["LEFT KNEE"]), R: boneLen(restMap["RIGHT LEG"], restMap["RIGHT KNEE"]) };
const T_SHO = { L: boneLen(restMap["LEFT SHOULDER"], restMap.NECK), R: boneLen(restMap["RIGHT SHOULDER"], restMap.NECK) };
const T_UARM = { L: boneLen(restMap["LEFT ELBOW"], restMap["LEFT SHOULDER"]), R: boneLen(restMap["RIGHT ELBOW"], restMap["RIGHT SHOULDER"]) };
const T_FARM = { L: boneLen(restMap["LEFT ARM"], restMap["LEFT ELBOW"]), R: boneLen(restMap["RIGHT ARM"], restMap["RIGHT ELBOW"]) };
const targetLeg = (T_THIGH.L + T_SHIN.L + T_THIGH.R + T_SHIN.R) / 2; // 仅供退化校验

// 用第 0 帧确定初始水平朝向（对齐到 south=+z）、初始中心位置、身高比（竖直运动量缩放）
const f0 = evalFrame(bvh.nodes, bvh.frames[0]);
const p0 = k => f0.worldPos.get(J[k]);
const srcLeg = (
  len(sub(p0("lHip"), p0("lKnee"))) + len(sub(p0("lKnee"), p0("lFoot"))) +
  len(sub(p0("rHip"), p0("rKnee"))) + len(sub(p0("rKnee"), p0("rFoot")))
) / 2;
if (!srcLeg || !isFinite(srcLeg)) throw new Error("degenerate source skeleton");
const hip0 = mid(p0("lHip"), p0("rHip"));
// 身高比：跳/蹲等竖直位移按 目标身高/源身高 缩放
const srcBodyH = Math.abs(p0("neck").y - (p0("lFoot").y + p0("rFoot").y) / 2);
const tgtBodyH = Math.abs(restMap.NECK.y - (restMap["LEFT LEG"].y + restMap["RIGHT LEG"].y) / 2);
const SCALE_H = srcBodyH > 1e-9 && isFinite(srcBodyH) ? tgtBodyH / srcBodyH : 1;

// 计算第 0 帧角色水平朝向：leftHip - rightHip 指向角色左侧（在 south 视图中是 +x），
// 与 +y 叉乘得到角色正面朝向（forward = (0,1,0) × leftVec = (leftVec.z, 0, -leftVec.x)）
// 等价：south 视图 leftVec 应对齐 (+1, 0, 0)，所以旋转角 yaw = atan2(leftVec.z, leftVec.x)
const leftVec0 = sub(p0("lHip"), p0("rHip"));
const yawAlign = Math.atan2(leftVec0.z, leftVec0.x); // 绕 Y 旋转此角度使 leftVec0 → (+1, 0, 0)
const R_ALIGN = m3Ry(yawAlign);

// 验证朝向是否面向 +z（用脚尖或左肩右肩，若背对则翻转 180°）
const toesL = findJoint(bvh.nodes, [/^Toes_L$/i, /LeftToeBase$/i]);
let R_WORLD = R_ALIGN;
if (toesL) {
  const footFwd = m3Vec(R_ALIGN, sub(f0.worldPos.get(toesL), p0("lFoot")));
  if (footFwd.z < 0) R_WORLD = m3Mul(m3Ry(Math.PI), R_ALIGN);
}

// 记录第 0 帧头部在世界对齐后的初始旋转矩阵，用于计算每帧头部相对旋转
const headRot0Aligned = m3Mul(R_WORLD, f0.worldRot.get(J.head));
const headRot0Inv = m3T(headRot0Aligned);

// 均匀重采样到目标 fps（默认 8 fps）
const srcFps = 1 / bvh.frameTime;
const step = Math.max(1, Math.round(srcFps / TARGET_FPS));
let sampleIndices = [];
for (let i = 0; i < bvh.frameCount; i += step) sampleIndices.push(i);
if (sampleIndices.length > MAX_FRAMES) {
  const stride = (bvh.frameCount - 1) / (MAX_FRAMES - 1);
  sampleIndices = Array.from({ length: MAX_FRAMES }, (_, k) => Math.round(k * stride));
}
console.log(`Resampled to ${sampleIndices.length} frames (~${TARGET_FPS} fps), heightScale=${SCALE_H.toFixed(5)}`);

// 骨骼级 retarget：父→子方向旋转对齐后归一化，取目标骨长放置子关节。
// 水平根位移天然被「每帧从 targetHipC 重建」吸收（原地动作），竖直运动量走 bob。
function retargetDir(child, parent) {
  const w = m3Vec(R_WORLD, sub(child, parent));
  const L = len(w);
  if (!(L > 1e-9) || !isFinite(L)) return null; // 退化方向 → 调用方以 rest 位兜底
  return { x: w.x / L, y: w.y / L, z: w.z / L };
}
function limb(srcChild, srcParent, tParent, tLen, fb) {
  const d = retargetDir(srcChild, srcParent);
  return d ? add(tParent, mul(d, tLen)) : fb;
}

const outFrames = sampleIndices.map(fi => {
  const ev = evalFrame(bvh.nodes, bvh.frames[fi]);
  const sHipL = ev.worldPos.get(J.lHip), sHipR = ev.worldPos.get(J.rHip);
  const sNeck = ev.worldPos.get(J.neck);
  const hipF = mid(sHipL, sHipR);
  const bob = (hipF.y - hip0.y) * SCALE_H; // 跳/蹲的竖直行程

  const dHipL = retargetDir(sHipL, hipF), dHipR = retargetDir(sHipR, hipF);
  const tHipL = dHipL ? add(targetHipC, mul(dHipL, T_HIPHALF)) : restMap["LEFT HIP"];
  const tHipR = dHipR ? add(targetHipC, mul(dHipR, T_HIPHALF)) : restMap["RIGHT HIP"];
  const dNeck = retargetDir(sNeck, hipF);
  const neckP = dNeck ? add(targetHipC, mul(dNeck, T_TORSO)) : restMap.NECK;

  const tKneeL = limb(ev.worldPos.get(J.lKnee), sHipL, tHipL, T_THIGH.L, restMap["LEFT KNEE"]);
  const tKneeR = limb(ev.worldPos.get(J.rKnee), sHipR, tHipR, T_THIGH.R, restMap["RIGHT KNEE"]);
  const tFootL = limb(ev.worldPos.get(J.lFoot), ev.worldPos.get(J.lKnee), tKneeL, T_SHIN.L, restMap["LEFT LEG"]);
  const tFootR = limb(ev.worldPos.get(J.rFoot), ev.worldPos.get(J.rKnee), tKneeR, T_SHIN.R, restMap["RIGHT LEG"]);
  const tShoL = limb(ev.worldPos.get(J.lShoulder), sNeck, neckP, T_SHO.L, restMap["LEFT SHOULDER"]);
  const tShoR = limb(ev.worldPos.get(J.rShoulder), sNeck, neckP, T_SHO.R, restMap["RIGHT SHOULDER"]);
  const tElbL = limb(ev.worldPos.get(J.lElbow), ev.worldPos.get(J.lShoulder), tShoL, T_UARM.L, restMap["LEFT ELBOW"]);
  const tElbR = limb(ev.worldPos.get(J.rElbow), ev.worldPos.get(J.rShoulder), tShoR, T_UARM.R, restMap["RIGHT ELBOW"]);
  const tHandL = limb(ev.worldPos.get(J.lHand), ev.worldPos.get(J.lElbow), tElbL, T_FARM.L, restMap["LEFT ARM"]);
  const tHandR = limb(ev.worldPos.get(J.rHand), ev.worldPos.get(J.rElbow), tElbR, T_FARM.R, restMap["RIGHT ARM"]);

  const headRotAligned = m3Mul(R_WORLD, ev.worldRot.get(J.head));
  const headDelta = m3Mul(headRotAligned, headRot0Inv);

  const byLabel = {
    "NECK": neckP,
    "LEFT SHOULDER": tShoL,
    "LEFT ELBOW": tElbL,
    "LEFT ARM": tHandL,
    "RIGHT SHOULDER": tShoR,
    "RIGHT ELBOW": tElbR,
    "RIGHT ARM": tHandR,
    "LEFT HIP": tHipL,
    "LEFT KNEE": tKneeL,
    "LEFT LEG": tFootL,
    "RIGHT HIP": tHipR,
    "RIGHT KNEE": tKneeR,
    "RIGHT LEG": tFootR
  };
  for (const hl of HEAD_LABELS) {
    byLabel[hl] = add(neckP, m3Vec(headDelta, headOffsets[hl]));
  }
  return rest.map(r => ({ ...byLabel[r.label], label: r.label, y: byLabel[r.label].y + bob }));
});

// ---------- 写入 8 方向 JSON ----------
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

const dataDir = path.join(ROOT, "data");
for (const [dir, ang] of DIRS) {
  const out = {
    camera_tilt: baseJson.camera_tilt ?? 20,
    rest: rotYJoints(rest, ang),
    frame_count: outFrames.length,
    frames: outFrames.map((fr, i) => ({ frame_index: i, joints: rotYJoints(fr, ang) }))
  };
  const file = dir === "south" ? `${MOTION_ID}.json` : `${MOTION_ID}.${dir}.json`;
  fs.writeFileSync(path.join(dataDir, file), JSON.stringify(out), "utf8");
}

// 更新 motions-meta.json（存在则覆盖，不存在则追加）
const metaPath = path.join(ROOT, "motions-meta.json");
const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
const entry = { value: MOTION_ID, label: LABEL, category: CATEGORY, group: GROUP, description: DESC };
const existIdx = meta.findIndex(m => m.value === MOTION_ID);
if (existIdx >= 0) meta[existIdx] = entry;
else meta.push(entry);
fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + "\n", "utf8");
console.log(`Written 8 direction files for "${MOTION_ID}" (${outFrames.length} frames) and updated motions-meta.json`);

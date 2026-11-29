// build.js: 拼装单文件 HTML（数据 reshape + fbx base64 + vendor 库内嵌）
const fs = require("fs");
const path = require("path");
const ROOT = __dirname;

// 1. 收集数据
const meta = JSON.parse(fs.readFileSync(path.join(ROOT, "motions-meta.json"), "utf8"));
const dataDir = path.join(ROOT, "data");
const files = fs.readdirSync(dataDir).filter(f => f.endsWith(".json"));

let labels = null;
function flatJoints(arr) { // [{x,y,z,label}...] → [x,y,z,...]（按 labels 顺序）
  const byLabel = Object.fromEntries(arr.map(j => [j.label, j]));
  const out = [];
  for (const l of labels) {
    const j = byLabel[l];
    if (!j) throw new Error("missing joint " + l);
    out.push(Math.round(j.x * 1e4) / 1e4, Math.round(j.y * 1e4) / 1e4, Math.round(j.z * 1e4) / 1e4);
  }
  return out;
}

function loadAnimsFromDir(dir) {
  const out = {};
  if (!fs.existsSync(dir)) return out;
  const dirFiles = fs.readdirSync(dir).filter(f => f.endsWith(".json"));
  for (const f of dirFiles) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    if (j.__error) continue;
    if (!labels) labels = j.rest.map(r => r.label);
    // 校验 label 顺序一致性
    const lab = j.rest.map(r => r.label).join(",");
    if (lab !== labels.join(",")) throw new Error("label mismatch in " + f);
    const m = f.replace(/\.json$/, "").match(/^(.+)\.(south|south-east|east|north-east|north|north-west|west|south-west)$/);
    const id = m ? m[1] : f.replace(/\.json$/, "");
    const d = m ? m[2] : "south";
    out[`${id}|${d}`] = {
      t: j.camera_tilt,
      r: flatJoints(j.rest),
      f: j.frames.map(fr => flatJoints(fr.joints))
    };
  }
  return out;
}

function loadThumbsFromDir(dir) {
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).sort()) {
    if (!f.endsWith(".png")) continue;
    out[f.replace(/\.png$/, "")] = "data:image/png;base64," +
      fs.readFileSync(path.join(dir, f)).toString("base64");
  }
  return out;
}

const anims = loadAnimsFromDir(dataDir);
const thumbs = loadThumbsFromDir(path.join(ROOT, "thumbs"));

// 模型独立动作库（不共用）：每个模型有自己的 meta / anims / thumbs
const models = {
  mannequin: { meta, anims, thumbs }
};
const EXTRA_MODELS = ["chibi", "head45", "normal"];
for (const modelId of EXTRA_MODELS) {
  const mDataDir = path.join(ROOT, `data-${modelId}`);
  const mMetaPath = path.join(ROOT, `motions-meta-${modelId}.json`);
  if (!fs.existsSync(mDataDir)) continue;
  const mMeta = fs.existsSync(mMetaPath) ? JSON.parse(fs.readFileSync(mMetaPath, "utf8")) : [];
  const mAnims = loadAnimsFromDir(mDataDir);
  const mThumbs = loadThumbsFromDir(path.join(ROOT, `thumbs-${modelId}`));
  models[modelId] = { meta: mMeta, anims: mAnims, thumbs: mThumbs };
}
console.log(
  Object.entries(models)
    .map(([k, v]) => `${k}(meta:${v.meta.length}, anims:${Object.keys(v.anims).length}, thumbs:${Object.keys(v.thumbs).length})`)
    .join(" | "),
  "| labels:", labels.length
);

// 2. 读取组件
const tpl = fs.readFileSync(path.join(ROOT, "template.html"), "utf8");
const three = fs.readFileSync(path.join(ROOT, "vendor/three.min.js"), "utf8");
const fflate = fs.readFileSync(path.join(ROOT, "vendor/fflate.js"), "utf8");
const fbxLoader = fs.readFileSync(path.join(ROOT, "vendor/FBXLoader.js"), "utf8");
// app/ 目录：原 app.js 按功能拆分的拼接片段（00-context … 14-boot），
// 按文件名顺序拼回单一 IIFE；片段不可独立运行，见各文件头部 banner。
const appDir = path.join(ROOT, "app");
const app = fs.readdirSync(appDir)
  .filter(f => f.endsWith(".js"))
  .sort()
  .map(f => fs.readFileSync(path.join(appDir, f), "utf8"))
  .join("");
const fbxB64 = fs.readFileSync(path.join(ROOT, "mannequin.fbx")).toString("base64");
const fbxModels = { mannequin: fbxB64 };
for (const modelId of EXTRA_MODELS) {
  const fbxPath = path.join(ROOT, `${modelId}.fbx`);
  if (fs.existsSync(fbxPath)) {
    fbxModels[modelId] = fs.readFileSync(fbxPath).toString("base64");
  }
}
console.log("models:", Object.keys(fbxModels).join(", "));

// 3. 拼装（mannequin 数据仅存一份在 models.mannequin，避免重复序列化膨胀 ~5MB）
const dataScript = "window.__ANIM_DATA=" + JSON.stringify({ labels, models }) + ";";
const fbxScript = "window.__FBX_B64=" + JSON.stringify(fbxB64) + ";window.__FBX_MODELS=" + JSON.stringify(fbxModels) + ";";

// BVH 商店索引（gen-store-index.mjs 生成，只有路径+大小+描述，不含动作数据）；
// 缺失时注入 null，商店入口按钮隐藏（优雅降级），构建不失败
const storeIdxPath = path.join(ROOT, "store-index.json");
let storeScript = "window.__BVH_STORE=null;";
if (fs.existsSync(storeIdxPath)) {
  const idx = fs.readFileSync(storeIdxPath, "utf8").trim();
  if (idx && idx.startsWith("{")) storeScript = "window.__BVH_STORE=" + idx + ";";
  else console.warn("store-index.json unreadable — store disabled");
}

let html = tpl
  .replace("/*__DATA__*/", () => dataScript)
  .replace("/*__STORE__*/", () => storeScript)
  .replace("/*__FBX__*/", () => fbxScript)
  .replace("/*__THREE__*/", () => three)
  .replace("/*__FFLATE__*/", () => fflate)
  .replace("/*__FBXLOADER__*/", () => fbxLoader)
  .replace("/*__APP__*/", () => app);

const out = path.join(ROOT, "pixellab-anim-preview.html");
fs.writeFileSync(out, html, "utf8");
console.log("written", out, Math.round(html.length / 1024) + " KB");

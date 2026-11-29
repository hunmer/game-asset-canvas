// gen-store-index.mjs — 生成 BVH 商店索引 store-index.json（gen-store-index → build.cjs 注入 window.__BVH_STORE）
// 索引只记录 GitHub 仓库里的动作「路径 + 大小 + 描述」，不含任何动作数据（按需 fetch raw.githubusercontent.com）。
// 两个商店源：
//   1. BandaiNamcoResearchInc/Bandai-Namco-Research-Motiondataset（CC BY-NC 4.0，3077 个 BVH）
//   2. una-dinosauria/cmu-mocap（CMU 官方 cgspeed 转换版，2548 个 BVH，附官方 trial 描述索引）
// 中文索引：模块根 store-zh.json（en→zh 映射表，由翻译批次生成，键须与英文原文逐字符一致）。
//   CMU 描述与 subject 名进索引（f:[[stem,size,desc,zh]] + 组 nz）；万代的 content/style 是有限枚举，
//   中文映射内置于 app/10a-bvh-store.js 的 B_CONTENTS_ZH/B_STYLES_ZH 字典，索引不含重复数据。
// 用法：node gen-store-index.mjs [--reuse]  （--reuse 复用 ROOT/.store-cache/ 里上次下载的 tree/index 文本，离线重跑）
// 生成时会全量断言：每个 BVH 路径都能从索引字段精确重构，做到零漂移。
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, "store-index.json");
const CACHE = path.join(ROOT, ".store-cache");
const ZH_FILE = path.join(ROOT, "store-zh.json");

// 中文翻译表（en→zh）。不存在时生成纯英文索引（商店英文回退仍可用）。
const ZH = fs.existsSync(ZH_FILE)
  ? JSON.parse(fs.readFileSync(ZH_FILE, "utf8"))
  : {};
const zhMiss = []; // 记录缺翻译的键，便于核对覆盖率（仅日志，不阻断）
function zhOf(en) {
  if (!en) return "";
  const v = ZH[en];
  if (v === undefined) { zhMiss.push(en); return ""; }
  return v;
}

const UA = { headers: { "User-Agent": "pixellab-anim-store-index-generator" } };
async function jget(url) {
  const res = await fetch(url, UA);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText} — ${url}`);
  return res.json();
}
async function tget(url) {
  const res = await fetch(url, UA);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText} — ${url}`);
  return res.text();
}
function cached(name, fetcher) {
  const file = path.join(CACHE, name);
  if (process.argv.includes("--reuse") && fs.existsSync(file)) {
    return Promise.resolve(JSON.parse(fs.readFileSync(file, "utf8")));
  }
  return fetcher().then(v => {
    try {
      fs.mkdirSync(CACHE, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(v));
    } catch (e) { /* 缓存失败不影响生成 */ }
    return v;
  });
}

// ---------- Bandai Namco Research Motiondataset ----------
async function buildBandai() {
  const REPO = "BandaiNamcoResearchInc/Bandai-Namco-Research-Motiondataset";
  const tree = await cached("bandai-tree.json", () =>
    jget(`https://api.github.com/repos/${REPO}/git/trees/master?recursive=1`));
  if (tree.truncated) throw new Error("bandai tree truncated — needs pagination");
  const RE = /^dataset\/Bandai-Namco-Research-Motiondataset-(\d+)\/data\/dataset-(\d+)_(.+?)_([a-z-]+)_(\d+)\.bvh$/;
  const groups = new Map(); // `${ds}|${c}|${s}` → {ds,c,s,f:[[variant,size]]}
  let bvhCount = 0, totalBytes = 0;
  for (const t of tree.tree) {
    if (!t.path.endsWith(".bvh")) continue;
    bvhCount++;
    const m = RE.exec(t.path);
    if (!m) throw new Error(`bandai path not parseable: ${t.path}`);
    const [, dirDs, ds, c, s, v] = m;
    if (dirDs !== ds) throw new Error(`bandai ds mismatch: ${t.path}`);
    const key = `${ds}|${c}|${s}`;
    let g = groups.get(key);
    if (!g) { g = { ds: +ds, c, s, f: [] }; groups.set(key, g); }
    g.f.push([v, t.size || 0]);
    totalBytes += t.size || 0;
  }
  const groupList = [...groups.values()].sort((a, b) =>
    a.ds - b.ds || a.c.localeCompare(b.c) || a.s.localeCompare(b.s));
  for (const g of groupList) g.f.sort((a, b) => a[0].localeCompare(b[0]));
  // 全量断言：路径可从索引字段精确重构
  const paths = new Set(tree.tree.filter(t => t.path.endsWith(".bvh")).map(t => t.path));
  let assertN = 0;
  for (const g of groupList) for (const [v] of g.f) {
    const p = `dataset/Bandai-Namco-Research-Motiondataset-${g.ds}/data/dataset-${g.ds}_${g.c}_${g.s}_${v}.bvh`;
    if (!paths.has(p)) throw new Error(`bandai reconstruct mismatch: ${p}`);
    assertN++;
  }
  if (assertN !== bvhCount) throw new Error(`bandai assert count ${assertN} != ${bvhCount}`);
  return {
    id: "bandai",
    label: "Bandai Namco Motiondataset",
    repo: REPO, branch: "master",
    license: "CC BY-NC 4.0",
    url: `https://github.com/${REPO}`,
    note: "22-joint skeleton · 30 fps · dataset-{ds}_{content}_{style}_{variant}.bvh",
    motionCount: bvhCount, totalBytes,
    groups: groupList
  };
}

// ---------- CMU Graphics Lab Motion Capture (cgspeed BVH release) ----------
async function buildCmu() {
  const REPO = "una-dinosauria/cmu-mocap";
  const tree = await cached("cmu-tree.json", () =>
    jget(`https://api.github.com/repos/${REPO}/git/trees/master?recursive=1`));
  const indexText = await cached("cmu-index.json", async () => {
    const text = await tget(`https://raw.githubusercontent.com/${REPO}/master/cmu-mocap-index-text.txt`);
    return { text };
  }).then(v => v.text);
  if (tree.truncated) throw new Error("cmu tree truncated — needs pagination");

  // 官方索引：`Subject #N (类目描述)` 头 + `NN_TT<tab>trial 描述` 行
  const subjMap = new Map(); // "002" → name
  const trialMap = new Map(); // "02_01"(file stem) → 描述
  let cur = null;
  for (const rawLine of indexText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const sm = /^Subject #(\d+)\s*\((.*)\)\s*$/.exec(line);
    if (sm) { cur = String(+sm[1]).padStart(3, "0"); subjMap.set(cur, sm[2].trim()); continue; }
    if (cur === null) continue;
    const tm = /^(\d+)_(\d+)\s+(.*)$/.exec(line);
    if (tm) trialMap.set(`${String(+tm[1]).padStart(2, "0")}_${tm[2]}`, tm[3].trim());
  }

  const RE = /^data\/(\d{3})\/(\d+)_(\d+)\.bvh$/;
  const groups = new Map(); // sub → {sub,name,f:[[stem,size,desc]]}
  let bvhCount = 0, totalBytes = 0;
  for (const t of tree.tree) {
    if (!t.path.endsWith(".bvh")) continue;
    bvhCount++;
    const m = RE.exec(t.path);
    if (!m) throw new Error(`cmu path not parseable: ${t.path}`);
    const [, sub, prefix, trial] = m;
    const stem = `${prefix}_${trial}`;
    if (String(+sub).padStart(3, "0") !== sub) throw new Error(`cmu folder padding mismatch: ${t.path}`);
    const subNum = String(+sub);
    if (String(+prefix).padStart(2, "0") !== prefix || +prefix !== +sub) {
      throw new Error(`cmu file prefix mismatch: ${t.path}`);
    }
    let g = groups.get(sub);
    if (!g) {
      const name = subjMap.get(sub) || "Additional motions (added after the 2008 index)";
      g = { sub, name, nz: zhOf(name), f: [] };
      groups.set(sub, g);
    }
    const desc = trialMap.get(stem) || "";
    g.f.push([stem, t.size || 0, desc, zhOf(desc)]);
    totalBytes += t.size || 0;
  }
  const groupList = [...groups.values()].sort((a, b) => a.sub.localeCompare(b.sub));
  for (const g of groupList) g.f.sort((a, b) => a[0].localeCompare(b[0]));
  // 全量断言：路径可从索引字段精确重构
  const paths = new Set(tree.tree.filter(t => t.path.endsWith(".bvh")).map(t => t.path));
  let assertN = 0;
  for (const g of groupList) for (const [stem] of g.f) {
    const p = `data/${g.sub}/${stem}.bvh`;
    if (!paths.has(p)) throw new Error(`cmu reconstruct mismatch: ${p}`);
    assertN++;
  }
  if (assertN !== bvhCount) throw new Error(`cmu assert count ${assertN} != ${bvhCount}`);
  const noDesc = groupList.reduce((n, g) => n + g.f.filter(x => !x[2]).length, 0);
  const zhDescN = groupList.reduce((n, g) => n + g.f.filter(x => x[3]).length, 0);
  const zhNameN = groupList.filter(g => g.nz).length;
  return {
    id: "cmu",
    label: "CMU Motion Capture (cgspeed)",
    repo: REPO, branch: "master",
    license: "Free for use (CMU Graphics Lab)",
    url: `https://github.com/${REPO}`,
    note: `cgspeed skeleton · 120 fps · data/{subject}/{trial}.bvh · ${noDesc} trials lack index descriptions · zh: ${zhDescN} descs / ${zhNameN} subject names`,
    motionCount: bvhCount, totalBytes,
    groups: groupList
  };
}

// ---------- 生成 ----------
const [bandai, cmu] = await Promise.all([buildBandai(), buildCmu()]);
const out = {
  v: 1,
  generated: new Date().toISOString().slice(0, 10),
  sources: [bandai, cmu]
};
// 紧凑单行 JSON，且转义 "<" 防止内嵌 <script> 时意外闭合（JSON 字符串里 \u003c 合法）
const json = JSON.stringify(out).replace(/</g, "\\u003c");
fs.writeFileSync(OUT, json + "\n", "utf8");
console.log(`bandai: ${bandai.motionCount} BVH / ${bandai.groups.length} groups / ${(bandai.totalBytes / 1048576).toFixed(1)} MB`);
console.log(`cmu:    ${cmu.motionCount} BVH / ${cmu.groups.length} groups / ${(cmu.totalBytes / 1048576).toFixed(1)} MB`);
console.log(`written ${OUT} ${Math.round(json.length / 1024)} KB`);
// 中文覆盖统计（缺翻译不影响功能：条目回退英文，只是无中文文案）
const zhTotal = Object.keys(ZH).length;
console.log(`zh map: ${zhTotal} entries loaded${fs.existsSync(ZH_FILE) ? "" : " (store-zh.json MISSING — English only)"}; missing translations: ${new Set(zhMiss).size} distinct keys`);
if (new Set(zhMiss).size > 0 && zhTotal > 0) {
  const sample = [...new Set(zhMiss)].slice(0, 5);
  console.log(`  e.g. missing: ${JSON.stringify(sample)}`);
}

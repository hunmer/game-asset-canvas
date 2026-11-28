#!/usr/bin/env node
// Scan editor/public/store/<category>/*.js and generate editor/public/store/categories.json.
//
//   node tools/store-index.mjs [storeDir]

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_STORE_DIR = join(ROOT, "editor", "public", "store");
const CORE_URL = pathToFileURL(join(ROOT, "src", "core", "index.js")).href;

const CORE_SPECIFIER_RE =
  /(\bfrom\s*|import\s*\(\s*)(["'])(pixelfx(?:\/core(?:\/index\.js)?)?|@fx\/core(?:\/index\.js)?|(?:\.\.\/)+core\/index\.js)\2/g;

const DEFAULT_MANIFEST_NAME = "PixelFX 官方商店";
const DEFAULT_MANIFEST_DESC = "内置商店特效库（由 tools/store-index.mjs 自动扫描生成）";
const DEFAULT_AUTHOR = "PixelFX Lab";

const CATEGORY_DEFAULTS = {
  fire: { label: "烈焰炎爆", blurb: "烈焰火柱、裂地炎爆与灼烧火焰特效" },
  arcane: { label: "奥术魔法", blurb: "奥术风暴、能量光柱、彩虹光束与虚空雷咒" },
  wind: { label: "疾风风暴", blurb: "风涡聚能、疾风魔炮与翠绿风暴洪流" },
  energy: { label: "高能射线", blurb: "双螺旋等离子与集束能量炮" },
  cyber: { label: "赛博脉冲", blurb: "全息脉冲环与霓虹棱镜" },
  cosmic: { label: "星际幻彩", blurb: "螺旋星云与闪烁星尘" },
  blossom: { label: "花瓣绽放", blurb: "像素花瓣爆发与柔光闪耀" },
  moves: { label: "完整招式", blurb: "起手蓄力到收招的完整攻击动作" },
  explosions: { label: "爆炸", blurb: "爆破、烟尘、烟花与蘑菇云" },
  water: { label: "水流", blurb: "水花、瀑布、喷泉与浪潮" },
  ice: { label: "寒冰", blurb: "冰刺、寒霜新星、冻结与碎冰" },
  lightning: { label: "雷电", blurb: "雷击、电弧、线圈与雷暴" },
  scifi: { label: "科幻", blurb: "全息、护盾、扫描与跃迁" },
  melee: { label: "近战斩击", blurb: "斩击、刀光、劈砍与连招" },
  impacts: { label: "受击反馈", blurb: "受击火花、冲击波与落地尘" },
  projectiles: { label: "弹道投射", blurb: "子弹、火箭、激光与箭矢" },
  spawn: { label: "生成与消散", blurb: "出现烟雾、传送门、灵魂与碎散" },
  holy: { label: "圣光", blurb: "治疗、光环与圣光柱" },
  shadow: { label: "暗影", blurb: "诅咒、虚空、触须与暗影魂火" },
  status: { label: "状态 Buff", blurb: "灼烧、冰冻、中毒与沉睡" },
  nature: { label: "自然剧毒", blurb: "剧毒、藤蔓、荆棘与地裂" },
  weather: { label: "天气环境", blurb: "雨雪、迷雾与极光" },
  ui: { label: "界面提示", blurb: "升级、伤害数字与提示徽章" },
  pickups: { label: "拾取道具", blurb: "金币、宝石、宝箱与药水" },
  transitions: { label: "转场过渡", blurb: "擦除、虹膜与溶解转场" },
  critters: { label: "小生物", blurb: "史莱姆、蝙蝠、幽灵与青蛙" },
};

const PREFERRED_CAT_ORDER = Object.keys(CATEGORY_DEFAULTS);

async function loadStoreModule(filePath) {
  const rawCode = readFileSync(filePath, "utf8");
  const rewritten = rawCode.replace(CORE_SPECIFIER_RE, `$1"${CORE_URL}"`);
  const dataUrl = `data:text/javascript;base64,${Buffer.from(rewritten, "utf8").toString("base64")}`;
  const mod = await import(dataUrl);
  if (!mod || (!mod.draw && !mod.create)) {
    throw new Error("module exports neither draw nor create");
  }
  return mod;
}

function readExistingManifest(outFile) {
  if (!existsSync(outFile)) return null;
  try {
    return JSON.parse(readFileSync(outFile, "utf8"));
  } catch (err) {
    console.warn(`warning: failed to parse existing ${outFile}, regenerating from scratch: ${err.message}`);
    return null;
  }
}

export async function generateStoreManifest(storeDir = DEFAULT_STORE_DIR) {
  const absStoreDir = resolve(storeDir);
  if (!existsSync(absStoreDir) || !statSync(absStoreDir).isDirectory()) {
    throw new Error(`store directory does not exist: ${absStoreDir}`);
  }

  const outFile = join(absStoreDir, "categories.json");
  const existing = readExistingManifest(outFile);
  const existingCatMap = new Map(
    (Array.isArray(existing?.categories) ? existing.categories : [])
      .filter((c) => c && typeof c.id === "string")
      .map((c, idx) => [c.id, { ...c, _order: idx }])
  );
  const existingEffectMap = new Map(
    (Array.isArray(existing?.effects) ? existing.effects : [])
      .filter((e) => e && typeof e.id === "string")
      .map((e) => [e.id, e])
  );

  // Discover category directories: store/<category_name>/*.js
  const catDirs = readdirSync(absStoreDir)
    .filter((entry) => {
      if (entry.startsWith(".") || entry.startsWith("_")) return false;
      return statSync(join(absStoreDir, entry)).isDirectory();
    })
    .sort((a, b) => {
      const ea = existingCatMap.get(a)?._order;
      const eb = existingCatMap.get(b)?._order;
      if (ea !== undefined && eb !== undefined) return ea - eb;
      if (ea !== undefined) return -1;
      if (eb !== undefined) return 1;
      const pa = PREFERRED_CAT_ORDER.indexOf(a);
      const pb = PREFERRED_CAT_ORDER.indexOf(b);
      if (pa !== -1 && pb !== -1) return pa - pb;
      if (pa !== -1) return -1;
      if (pb !== -1) return 1;
      return a.localeCompare(b);
    });

  const categories = [];
  const effects = [];
  const errors = [];

  for (const catId of catDirs) {
    const catPath = join(absStoreDir, catId);
    const jsFiles = readdirSync(catPath)
      .filter((f) => f.endsWith(".js") && !f.startsWith("_") && statSync(join(catPath, f)).isFile())
      .sort((a, b) => a.localeCompare(b));

    if (jsFiles.length === 0) continue;

    const catEffects = [];
    for (const file of jsFiles) {
      const slug = file.slice(0, -3);
      const id = `${catId}/${slug}`;
      const fullPath = join(catPath, file);
      try {
        const mod = await loadStoreModule(fullPath);
        const meta = mod.meta ?? {};
        const prev = existingEffectMap.get(id);
        const item = {
          id,
          cat: catId,
          name: typeof meta.name === "string" && meta.name.trim() ? meta.name.trim() : prev?.name ?? slug,
          url: `./${catId}/${file}`,
          author: typeof meta.author === "string" && meta.author.trim()
            ? meta.author.trim()
            : prev?.author ?? DEFAULT_AUTHOR,
        };
        if (Array.isArray(prev?.tags) && prev.tags.length > 0) {
          item.tags = prev.tags;
        }
        catEffects.push(item);
      } catch (err) {
        const msg = `${catId}/${file}: ${String(err?.message ?? err).split("\n")[0]}`;
        errors.push(msg);
        console.error(`skipping ${msg}`);
      }
    }

    if (catEffects.length === 0) continue;

    const prevCat = existingCatMap.get(catId);
    const fallback = CATEGORY_DEFAULTS[catId];
    const catDef = {
      id: catId,
      name: prevCat?.name ?? catId,
      label: prevCat?.label ?? fallback?.label ?? catId,
    };
    const blurb = prevCat?.blurb ?? fallback?.blurb;
    if (blurb) catDef.blurb = blurb;

    categories.push(catDef);
    effects.push(...catEffects);
  }

  const manifest = {
    version: typeof existing?.version === "number" ? existing.version : 1,
    name: typeof existing?.name === "string" && existing.name.trim() ? existing.name : DEFAULT_MANIFEST_NAME,
    desc: typeof existing?.desc === "string" && existing.desc.trim() ? existing.desc : DEFAULT_MANIFEST_DESC,
    categories,
    effects,
  };

  writeFileSync(outFile, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  return { outFile, manifest, errors };
}

const isDirectRun =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const targetDir = process.argv[2] ? resolve(process.argv[2]) : DEFAULT_STORE_DIR;
  const { outFile, manifest, errors } = await generateStoreManifest(targetDir);
  const rel = relative(ROOT, outFile).replace(/\\/g, "/");
  console.log(
    `${manifest.effects.length} effects in ${manifest.categories.length} categories -> ${rel}`
  );
  if (errors.length > 0) {
    process.exitCode = 1;
  }
}

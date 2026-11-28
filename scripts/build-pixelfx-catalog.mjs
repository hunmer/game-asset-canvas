#!/usr/bin/env node
/**
 * 生成 src/utils/pixelfx-catalog.js —— vendor/pixelfx-studio 特效静态清单。
 *
 * pixelfx 的 fx 模块是纯 ESM（import core 相对路径，无任何外部依赖），
 * Node 可直接 import。本脚本扫描 src/fx/<category>/<name>.js（跳过 _ 前缀辅助文件），
 * 读取每个模块的 meta（name/desc/tags/size/origin/duration/loop/fps/bg/actor/options），
 * 序列化为浏览器节点可直接 import 的静态清单（免运行时目录扫描）。
 *
 * 运行：node scripts/build-pixelfx-catalog.mjs
 * （vendor/pixelfx-studio 升级后重跑一次即可。）
 */
import { readdirSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FX_DIR = join(ROOT, 'src', 'vendor', 'pixelfx-studio', 'src', 'fx');
const OUT = join(ROOT, 'src', 'utils', 'pixelfx-catalog.js');

// fxlib.mjs loadEffect 的默认值（保持一致）
const META_DEFAULTS = { fps: 30, bg: 'dark', loop: false, duration: 1, tags: [], options: {} };

const categories = [];
const effects = [];
let failed = 0;

for (const cat of readdirSync(FX_DIR).sort()) {
  const catDir = join(FX_DIR, cat);
  if (cat.startsWith('_') || !statSync(catDir).isDirectory()) continue;
  const items = [];
  for (const file of readdirSync(catDir).sort()) {
    if (!file.endsWith('.js') || file.startsWith('_')) continue;
    const id = `${cat}/${file.slice(0, -3)}`;
    let mod;
    try {
      mod = await import(`./../src/vendor/pixelfx-studio/src/fx/${cat}/${file}`);
    } catch (err) {
      failed++;
      console.error(`[pixelfx-catalog] import 失败 ${id}: ${err?.message || err}`);
      continue;
    }
    if (!mod.meta) {
      failed++;
      console.error(`[pixelfx-catalog] 无 meta 导出 ${id}`);
      continue;
    }
    const meta = { ...META_DEFAULTS, ...mod.meta };
    if (!mod.draw && !mod.create) {
      failed++;
      console.error(`[pixelfx-catalog] 无 draw/create 导出 ${id}`);
      continue;
    }
    const [w, h] = Array.isArray(meta.size) ? meta.size : [0, 0];
    const [ox, oy] = Array.isArray(meta.origin) ? meta.origin : [0, 0];
    // palette 默认 ramp（换色起点）；数值选项仅保留键名（供 agent/UI 提示）
    const opts = meta.options || {};
    const palette = Array.isArray(opts.palette) ? opts.palette : null;
    const optionKeys = Object.keys(opts).filter((k) => k !== 'palette' && !Array.isArray(opts[k]));
    items.push({
      id,
      cat,
      name: String(meta.name || id),
      desc: String(meta.desc || ''),
      tags: meta.tags || [],
      w,
      h,
      ox,
      oy,
      fps: meta.fps,
      duration: meta.duration,
      loop: !!meta.loop,
      bg: meta.bg,
      actor: meta.actor ? (meta.actor === 2 ? 2 : 1) : 0,
      ...(palette ? { palette } : {}),
      ...(optionKeys.length ? { optionKeys } : {}),
    });
  }
  if (items.length) {
    categories.push({ id: cat, count: items.length });
    effects.push(...items);
  }
}

const body = `/**
 * pixelfx-studio 特效静态清单 —— 由 scripts/build-pixelfx-catalog.mjs 生成，请勿手改。
 * 数据源：src/vendor/pixelfx-studio/src/fx/<category>/<name>.js 的 meta 导出。
 * vendor 升级后重跑：node scripts/build-pixelfx-catalog.mjs
 * 生成时间：${new Date().toISOString()}
 */
// 分类（画廊顺序）：id + 特效数量
export const PIXELFX_CATEGORIES = ${JSON.stringify(categories)};

// 全部特效（279 项按分类字母序）：id 形如 "ice/frost-nova"
export const PIXELFX_EFFECTS = ${JSON.stringify(effects)};

// id -> 特效对象（O(1) 查询）
export const PIXELFX_BY_ID = new Map(PIXELFX_EFFECTS.map((e) => [e.id, e]));

// 分类中文名（对应 pixelfx README 目录）
export const PIXELFX_CATEGORY_LABELS = {
  moves: '招式（整套攻击）',
  fire: '火焰',
  explosions: '爆炸',
  water: '水',
  ice: '冰',
  lightning: '闪电',
  scifi: '科幻',
  melee: '近战',
  impacts: '打击',
  projectiles: '弹道',
  spawn: '出现与消亡',
  arcane: '奥术',
  holy: '神圣',
  shadow: '暗影',
  status: '状态',
  nature: '自然',
  weather: '天气',
  ui: '界面',
  pickups: '拾取',
  transitions: '转场',
  critters: '小生物',
};
`;

writeFileSync(OUT, body, 'utf8');
console.log(`[pixelfx-catalog] ${effects.length} effects / ${categories.length} categories -> ${OUT}`);
console.log(`[pixelfx-catalog] 文件大小 ${(statSync(OUT).size / 1024).toFixed(1)} KB`);
if (failed) {
  console.error(`[pixelfx-catalog] ${failed} 个模块解析失败`);
  process.exit(1);
}

#!/usr/bin/env node
/**
 * scan-files.mjs —— 生成素材清单（供工坊「📦 素材库」下载对话框使用）。
 *
 * 扫描 spritesheets 目录树（默认优先 data/lpc-spritesheets，回退本目录 spritesheets/，
 * 可用 --src <dir> 显式指定），产出：
 *   assets/file-counts.js      极小汇总：各分类文件数 + 探测文件 + 上游 commit sha
 *   assets/file-list-<cat>.js  每分类完整相对路径清单（路径相对 spritesheets 根）
 *
 * file-list 模块由工坊按需 dynamic import（下载某分类时才加载），file-counts 供
 * 下载对话框初始化渲染与本地存在性探测（HEAD PROBE_FILES[cat]）。
 *
 * Usage: node tools/scan-files.mjs [--src <spritesheets-dir>]
 */
import { readdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const VENDOR_ROOT = fileURLToPath(new URL('../', import.meta.url));
// 上游 commit（与 BUILD-NOTES 下载记录一致；GitHub raw 回退/下载源 pin 此 sha，
// 保证与本地已迁移字节一致）
const SHA = '86a3719ee4a7e2e9fb27c7c152e29a741d3e930a';

const argSrc = process.argv.includes('--src')
  ? process.argv[process.argv.indexOf('--src') + 1]
  : null;
const candidates = [
  argSrc,
  join(VENDOR_ROOT, '../../../data/lpc-spritesheets'),
  join(VENDOR_ROOT, 'spritesheets'),
].filter(Boolean);

const srcDir = candidates.find((d) => existsSync(d) && statSync(d).isDirectory());
if (!srcDir) {
  console.error(`[scan-files] 找不到 spritesheets 目录，尝试过：\n  ${candidates.join('\n  ')}`);
  console.error('[scan-files] 用法：node tools/scan-files.mjs --src <spritesheets-dir>');
  process.exit(1);
}

// 递归收集所有文件，按顶层分类分组
const filesByCat = {};
function walk(dir) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, ent.name);
    if (ent.isDirectory()) walk(full);
    else if (ent.isFile() && ent.name.toLowerCase().endsWith('.png')) {
      const rel = relative(srcDir, full).split('\\').join('/');
      const cat = rel.split('/')[0];
      (filesByCat[cat] = filesByCat[cat] || []).push(rel);
    }
  }
}
walk(srcDir);

const cats = Object.keys(filesByCat).sort();
for (const c of cats) filesByCat[c].sort();
const total = cats.reduce((s, c) => s + filesByCat[c].length, 0);

const counts = {};
const probes = {};
for (const c of cats) {
  counts[c] = filesByCat[c].length;
  probes[c] = filesByCat[c][0]; // 每分类首个文件作存在性探测
}

const outDir = join(VENDOR_ROOT, 'assets');
writeFileSync(
  join(outDir, 'file-counts.js'),
  `// 自动生成：node tools/scan-files.mjs —— 勿手改\n` +
  `// 源目录：${srcDir}\n` +
  `export const SPRITESHEETS_SHA = ${JSON.stringify(SHA)};\n` +
  `export const FILE_COUNTS = ${JSON.stringify(counts, null, 2)};\n` +
  `export const PROBE_FILES = ${JSON.stringify(probes, null, 2)};\n`,
  'utf-8',
);
for (const c of cats) {
  writeFileSync(
    join(outDir, `file-list-${c}.js`),
    `// 自动生成：node tools/scan-files.mjs —— 勿手改（${c}，${counts[c]} 张）\n` +
    `export const FILES = ${JSON.stringify(filesByCat[c])};\n`,
    'utf-8',
  );
}

console.log(`[scan-files] 源：${srcDir}`);
console.log(`[scan-files] ${cats.length} 分类 / ${total} 文件 → assets/file-counts.js + ${cats.length} 个 file-list-*.js`);
for (const c of cats) console.log(`  ${String(counts[c]).padStart(6)}  ${c}`);

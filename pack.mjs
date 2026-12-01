#!/usr/bin/env node
/**
 * game-asset-canvas — 生成 files.json 安装清单（Flow Spaces「从 GitHub 安装」产物）。
 *
 * 约定：manifest.json 提供应用元数据，files.json 提供文件级 md5 清单。
 * Flow Spaces 前端「从 GitHub 安装」拉取 <repo>/raw/refs/heads/main/manifest.json，
 * server 按清单对比本地文件 md5 增量下载（清单 path 相对仓库根 raw 地址）。
 *
 * Usage: node pack.mjs
 */
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const repoDir = fileURLToPath(new URL('.', import.meta.url));

function md5Of(buf) {
  return createHash('md5').update(buf).digest('hex');
}

// 顶层元数据白名单：剔除内部字段（agents 种子等不进 files.json 元数据）
const KEEP_FIELDS = [
  'name', 'description', 'version', 'type', 'tags', 'mainFile',
  'enabledPlugins', 'enableAgents', 'icon', 'avatarUrl', 'backgroundUrl',
];

// ---- Folder walk（跳过运行时数据和本地依赖） ----
// examples：上游 demo 图（gpt-anime-denoise 16MB，运行时不需要）；__pycache__/venv/outputs：Python 运行产物
// data：运行时数据目录（根 data 205M）不进安装包；src/data 顶层目录放行遍历——其中
// prompt-defaults.json（默认提示词库）随仓库预置需进清单，但仅收录 git 跟踪的文件
// （publishedSrc 守门），其余本地材料自动排除。vendor 应用的 dist/data 是随构建产物
// 发布的静态资产（如 spine-editor 的角色库 mainData.json），必须保留。
const SKIP_NAMES = new Set(['node_modules', '.git', '.DS_Store', 'spritesheets', 'data', 'configs', 'tmp', 'app.zip', 'app.json', 'files.json', 'examples', '__pycache__', 'venv', 'outputs']);
// 按相对路径精确跳过的运行时目录（walk 从 src/ 起，不带 src/ 前缀；不误伤 director-desk-web/models 等静态资产）
const SKIP_DIR_PATHS = new Set(['vendor/gpt-anime-denoise/models']);
function walkFiles(root) {
  const out = [];
  (function walk(dir, prefix) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const isPublishedVendorData = entry.isDirectory() && entry.name === 'data' && /^vendor\/[^/]+\/dist\//.test(`${prefix}/`);
      // src/data 顶层目录放行遍历（walk 从 src/ 起步，prefix === '' 即 src/data）：
      // 默认提示词库 data/prompt-defaults.json 随仓库预置，需进安装清单。
      const isSrcDefaultsData = entry.isDirectory() && entry.name === 'data' && prefix === '';
      if (SKIP_NAMES.has(entry.name) && !isPublishedVendorData && !isSrcDefaultsData) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory() && SKIP_DIR_PATHS.has(rel)) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full, rel);
      else out.push({ rel, full });
    }
  })(root, '');
  return out;
}

// ---- Main ----
const diskManifest = JSON.parse(readFileSync(join(repoDir, 'manifest.json'), 'utf-8'));

// 安装文件清单：manifest.json（磁盘原版——GitHub raw 上即此文件，本地运行需要）
// + 根目录 dist + 已纳入 Git 的 src 文件 + README.md + manifest 引用的资产
const entries = [
  { name: 'manifest.json', data: readFileSync(join(repoDir, 'manifest.json')) },
];
for (const asset of ['index.cjs', 'index.css']) {
  const name = `dist/${asset}`;
  const path = join(repoDir, name);
  if (existsSync(path)) entries.push({ name, data: readFileSync(path) });
}
// GitHub raw 只能获取本仓库文件。忽略缓存和子模块内的文件，避免安装时请求到 404。
const publishedSrc = new Set(execFileSync('git', ['ls-files', '-z', '--', 'src'], {
  cwd: repoDir, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
}).split('\0'));
for (const { rel, full } of walkFiles(join(repoDir, 'src'))) {
  const name = `src/${rel}`;
  if (publishedSrc.has(name)) entries.push({ name, data: readFileSync(full) });
}
for (const extra of ['README.md']) {
  const p = join(repoDir, extra);
  if (existsSync(p) && statSync(p).isFile()) entries.push({ name: extra, data: readFileSync(p) });
}
for (const field of ['icon', 'avatarUrl', 'backgroundUrl']) {
  const val = diskManifest[field];
  if (typeof val !== 'string' || !val || val.includes('/') || val.includes('\\')) continue;
  const assetPath = join(repoDir, val);
  if (existsSync(assetPath) && statSync(assetPath).isFile()) {
    entries.push({ name: val, data: readFileSync(assetPath) });
  }
}

// 独立 Vite 项目：dist 是运行产物，其余文件仅供开发版下载。
const vendorDir = join(repoDir, 'src/vendor');
const developmentRoots = existsSync(vendorDir)
  ? readdirSync(vendorDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && ['vite.config.ts', 'vite.config.js', 'vite.config.mjs', 'vite.config.mts']
      .some(config => existsSync(join(vendorDir, entry.name, config))))
    .map(entry => `src/vendor/${entry.name}/`)
  : [];
const files = [];
const development = [];
for (const { name, data } of entries) {
  const root = developmentRoots.find(prefix => name.startsWith(prefix));
  const list = root && !name.startsWith(`${root}dist/`) ? development : files;
  list.push({ path: name, md5: md5Of(data) });
}
// 路径、内容或开发源码变化都更新整体 MD5。
const md5 = md5Of(Buffer.from(JSON.stringify([...files, ...development].sort((a, b) => a.path.localeCompare(b.path)))));

const app = { id: 'game-asset-canvas' };
for (const key of KEEP_FIELDS) if (diskManifest[key] !== undefined) app[key] = diskManifest[key];
app.iconUrl = ['icon.png', 'avatar.png', 'icon.svg'].find(path => files.some(file => file.path === path));
app.hasIntro = files.some(file => file.path === 'README.md');
app.hasDevelopment = development.length > 0;
app.md5 = md5;

writeFileSync(join(repoDir, 'files.json'), JSON.stringify({ ...app, files, ...(development.length ? { development } : {}) }, null, 2), 'utf-8');
writeFileSync(join(repoDir, 'checksums.json'), JSON.stringify({ [app.id]: md5 }, null, 2) + '\n', 'utf-8');
console.log(`[pack] files.json (${files.length} runtime files, ${development.length} development files, ${JSON.stringify(app).length} bytes manifest)`);

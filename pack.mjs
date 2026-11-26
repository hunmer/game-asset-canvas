#!/usr/bin/env node
/**
 * game-asset-canvas — 打包为 app.zip（Flow Spaces「从 GitHub 安装」产物）。
 *
 * 约定：仓库根放构建产物 app.zip（manifest.json + src/** + 图标资产）。
 * Flow Spaces 前端「从 GitHub 安装」会拉取 <repo>/raw/refs/heads/main/app.zip。
 *
 * Usage: node pack.mjs
 */
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const repoDir = fileURLToPath(new URL('.', import.meta.url));

// ---- CRC32 ----
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// ---- Zero-dependency ZIP writer (deflate) ----
function buildZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const isDir = entry.name.endsWith('/');
    const data = isDir ? Buffer.alloc(0) : entry.data;
    const compressed = isDir || data.length === 0 ? data : deflateRawSync(data, { level: 9 });
    const crc = isDir ? 0 : crc32(data);
    const method = isDir || data.length === 0 ? 0 : 8;

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6); // UTF-8 filename
    lh.writeUInt16LE(method, 8);
    lh.writeUInt16LE(0, 10);
    lh.writeUInt16LE(0x21, 12); // fixed mtime (1980-01-01)
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(compressed.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    localParts.push(lh, nameBuf, compressed);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0x21, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(compressed.length, 20);
    cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    centralParts.push(cd, nameBuf);

    offset += lh.length + nameBuf.length + compressed.length;
  }

  const localBuf = Buffer.concat(localParts);
  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(localBuf.length, 16);
  return Buffer.concat([localBuf, centralBuf, eocd]);
}

// ---- Manifest: 保留公开字段，剔除内部字段（agents 种子可能带 API key） ----
const KEEP_FIELDS = [
  'name', 'description', 'version', 'type', 'tags', 'mainFile',
  'enabledPlugins', 'enableAgents', 'icon', 'avatarUrl', 'backgroundUrl',
];
function buildManifest(diskManifest, meta) {
  const merged = { ...(diskManifest || {}), ...(meta || {}) };
  const out = { id: 'game-asset-canvas' };
  for (const key of KEEP_FIELDS) if (merged[key] !== undefined) out[key] = merged[key];
  return out;
}

// ---- Folder walk（跳过运行时数据/依赖/构建产物） ----
const SKIP_NAMES = new Set(['node_modules', '.git', '.DS_Store', 'spritesheets', 'data', 'configs', 'tmp', 'app.zip']);
function walkFiles(root) {
  const out = [];
  (function walk(dir, prefix) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_NAMES.has(entry.name)) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full, rel);
      else out.push({ rel, full });
    }
  })(root, '');
  return out;
}

// ---- Main ----
const diskManifest = JSON.parse(readFileSync(join(repoDir, 'manifest.json'), 'utf-8'));
const manifest = buildManifest(diskManifest);

const entries = [{ name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2), 'utf-8') }];

// src/** — app source
const srcDir = join(repoDir, 'src');
for (const { rel, full } of walkFiles(srcDir)) {
  entries.push({ name: `src/${rel}`, data: readFileSync(full) });
}

// Loose asset files referenced by the manifest (icon / avatar / background)
for (const field of ['icon', 'avatarUrl', 'backgroundUrl']) {
  const val = manifest[field];
  if (typeof val !== 'string' || !val || val.includes('/') || val.includes('\\')) continue;
  const assetPath = join(repoDir, val);
  if (existsSync(assetPath) && statSync(assetPath).isFile()) {
    entries.push({ name: val, data: readFileSync(assetPath) });
  }
}

const zipPath = join(repoDir, 'app.zip');
writeFileSync(zipPath, buildZip(entries));
console.log(`[pack] app.zip (${entries.length} files, ${readFileSync(zipPath).length} bytes)`);

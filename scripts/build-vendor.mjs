#!/usr/bin/env node
/**
 * 依次构建 src/vendor 下的所有 npm 项目。
 *
 * 用法：
 *   npm run build:vendor                          构建全部 vendor 项目
 *   npm run build:vendor -- --filter litecanvas    只构建目录名匹配的项目（逗号分隔，子串匹配）
 *   npm run build:vendor -- --install             构建前先安装依赖（按 lockfile 自动选 npm/pnpm，
 *                                                  含一层嵌套子包，如 pixelfx-studio/editor）
 *   npm run build:vendor -- --dry-run             只列出将要执行的动作，不实际运行
 *   npm run build:vendor -- --verbose             实时透传每个项目的完整输出（默认静默，失败时打印尾部日志）
 *
 * 规则：
 *   - 只处理 src/vendor 下含 package.json 的目录，其余目录报告为跳过。
 *   - 构建脚本候选依次为 scripts.build、scripts.editor:build（pixelfx-studio 顶层没有 build，用后者）。
 *   - 某个项目失败不会中断后续项目，结束时汇总并以非零码退出。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR_DIR = join(ROOT, 'src', 'vendor');
const BUILD_SCRIPT_CANDIDATES = ['build', 'editor:build'];
const TAIL_LINES = 60; // 失败时打印日志的尾部行数

// ---------- 参数解析 ----------
const args = process.argv.slice(2);
const install = args.includes('--install');
const dryRun = args.includes('--dry-run');
const verbose = args.includes('--verbose') || args.includes('-v');

let filter = null;
const fi = args.indexOf('--filter');
if (fi !== -1 && args[fi + 1]) filter = args[fi + 1];
const fe = args.find((a) => a.startsWith('--filter='));
if (fe) filter = fe.slice('--filter='.length);
const patterns = filter
  ? filter.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
  : null;

// ---------- 工具函数 ----------
const log = (msg) => console.log(msg);

function readJson(p) {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

/** 从 scripts 里选出实际使用的构建脚本名（候选顺序：build → editor:build） */
function pickBuildScript(scripts = {}) {
  return (
    BUILD_SCRIPT_CANDIDATES.find(
      (s) => typeof scripts[s] === 'string' && scripts[s].trim() !== '',
    ) ?? null
  );
}

/** 项目自身 + 一层嵌套子包（跳过 node_modules 与隐藏目录） */
function packagesToInstall(projectDir) {
  const dirs = [projectDir];
  for (const e of readdirSync(projectDir, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const sub = join(projectDir, e.name);
    if (existsSync(join(sub, 'package.json'))) dirs.push(sub);
  }
  return dirs;
}

/** 按 lockfile 类型选择包管理器 */
function installCommand(dir) {
  return existsSync(join(dir, 'pnpm-lock.yaml')) ? 'pnpm install' : 'npm install';
}

/** 在 cwd 执行命令；成功返回 true。非 verbose 模式下捕获输出，失败时仅打印尾部日志 */
function run(cmd, cwd) {
  if (verbose) {
    const r = spawnSync(cmd, { cwd, stdio: 'inherit', shell: true });
    return r.status === 0;
  }
  const r = spawnSync(cmd, {
    cwd,
    stdio: 'pipe',
    shell: true,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) {
    const out = `${r.stdout ?? ''}\n${r.stderr ?? ''}`.trim().split('\n');
    const tail = out.slice(-TAIL_LINES).join('\n');
    if (tail) console.error(tail);
  }
  return r.status === 0;
}

// ---------- 扫描 src/vendor ----------
if (!existsSync(VENDOR_DIR)) {
  console.error(`未找到 vendor 目录: ${VENDOR_DIR}`);
  process.exit(1);
}

const allDirs = readdirSync(VENDOR_DIR, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => join(VENDOR_DIR, e.name));

const results = []; // { name, status: 'ok'|'failed'|'skipped', note? }
const projects = [];
for (const dir of allDirs) {
  const name = basename(dir);
  const pkg = readJson(join(dir, 'package.json'));
  if (!pkg) {
    results.push({ name, status: 'skipped', note: '非 npm 项目（无 package.json）' });
    continue;
  }
  projects.push({ dir, name, pkg });
}

// ---------- 过滤 ----------
let selected = projects;
if (patterns) {
  selected = projects.filter((p) =>
    patterns.some((pat) => p.name.toLowerCase().includes(pat)),
  );
  if (selected.length === 0) {
    console.error(
      `--filter "${filter}" 没有匹配到任何项目。可用项目: ${projects.map((p) => p.name).join(', ')}`,
    );
    process.exit(1);
  }
}

log(
  `src/vendor 下共 ${allDirs.length} 个目录，其中 ${projects.length} 个 npm 项目，本次构建 ${selected.length} 个。\n`,
);

// ---------- dry-run：只列出动作 ----------
if (dryRun) {
  for (const r of results.filter((r) => r.status === 'skipped')) {
    log(`[skip   ] ${r.name}: ${r.note}`);
  }
  for (const p of selected) {
    const script = pickBuildScript(p.pkg.scripts);
    if (!script) {
      log(`[skip   ] ${p.name}: 没有 build / editor:build 脚本`);
      continue;
    }
    if (install) {
      for (const d of packagesToInstall(p.dir)) {
        log(`[install] ${installCommand(d)}  (${relative(ROOT, d)})`);
      }
    }
    log(`[build  ] ${p.name}: npm run ${script}`);
  }
  process.exit(0);
}

// ---------- 依次构建 ----------
for (const p of selected) {
  const script = pickBuildScript(p.pkg.scripts);
  if (!script) {
    log(`⏭  ${p.name}: 没有 build / editor:build 脚本，跳过`);
    results.push({ name: p.name, status: 'skipped', note: '没有构建脚本' });
    continue;
  }

  if (install) {
    let installOk = true;
    for (const d of packagesToInstall(p.dir)) {
      const cmd = installCommand(d);
      log(`📦 ${p.name}: ${cmd}（${relative(ROOT, d)}）`);
      if (!run(cmd, d)) {
        installOk = false;
        break;
      }
    }
    if (!installOk) {
      results.push({ name: p.name, status: 'failed', note: '依赖安装失败' });
      continue;
    }
  }

  log(`🔨 ${p.name}: npm run ${script}`);
  const ok = run(`npm run ${script}`, p.dir);
  results.push(
    ok
      ? { name: p.name, status: 'ok' }
      : { name: p.name, status: 'failed', note: `npm run ${script} 失败` },
  );
}

// ---------- 汇总 ----------
const okList = results.filter((r) => r.status === 'ok');
const failedList = results.filter((r) => r.status === 'failed');
const skippedList = results.filter((r) => r.status === 'skipped');

log('\n========== 构建汇总 ==========');
log(`✅ 成功 ${okList.length} 个${okList.length ? ': ' + okList.map((r) => r.name).join(', ') : ''}`);
log(
  `❌ 失败 ${failedList.length} 个${
    failedList.length ? ': ' + failedList.map((r) => `${r.name}（${r.note}）`).join('；') : ''
  }`,
);
log(`⏭  跳过 ${skippedList.length} 个${skippedList.length ? ': ' + skippedList.map((r) => `${r.name}（${r.note}）`).join('；') : ''}`);

process.exit(failedList.length > 0 ? 1 : 0);

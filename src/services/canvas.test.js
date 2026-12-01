import assert from 'node:assert/strict';
import test from 'node:test';
import canvasService from './canvas.js';

function createConfigContext(initial = null) {
  let value = initial;
  let path = '';
  return {
    ctx: {
      updateConfig(nextPath, update) {
        path = nextPath;
        value = update(value);
        return value;
      },
    },
    read: () => ({ path, value }),
  };
}

function canvasPage(id, extra = {}) {
  return {
    id, name: id, description: `${id} description`, createdAt: 123,
    nodes: [{ id: `${id}-node` }], edges: [{ id: `${id}-edge` }], groups: [{ id: `${id}-group` }],
    viewport: { x: 10, y: 20, zoom: 1 },
    ...extra,
  };
}

const canvasPath = 'workspaces/ws-pages/canvas.json';

test('save_canvas imports full pages and mirrors the active page instead of stale top-level data', () => {
  const ctx = createContext();
  const pages = [canvasPage('page-a'), canvasPage('page-b')];
  canvasService.save_canvas({ workspaceId: 'ws-pages', state: {
    pages, activePageId: 'page-b', nodes: [{ id: 'stale' }],
  } }, ctx);
  const saved = ctx.configs.get(canvasPath);
  assert.deepEqual(saved.pages, pages);
  assert.equal(saved.activePageId, 'page-b');
  for (const key of ['nodes', 'edges', 'groups', 'viewport']) assert.deepEqual(saved[key], pages[1][key]);
});

test('legacy save_canvas updates only the active page and preserves other pages and metadata', () => {
  const ctx = createContext();
  const pages = [canvasPage('page-a'), canvasPage('page-b')];
  ctx.configs.set(canvasPath, { pages, activePageId: 'page-b', ...pages[1] });
  const state = { nodes: [{ id: 'new-node' }], edges: [], groups: [], viewport: { x: 0, y: 0, zoom: 2 } };
  canvasService.save_canvas({ workspaceId: 'ws-pages', state }, ctx);
  const saved = ctx.configs.get(canvasPath);
  assert.deepEqual(saved.pages[0], pages[0]);
  assert.deepEqual(saved.pages[1], { ...pages[1], ...state });
  assert.equal(saved.activePageId, 'page-b');
  for (const key of ['nodes', 'edges', 'groups', 'viewport']) assert.deepEqual(saved[key], state[key]);
});

test('legacy canvas loads and saves as page-default without losing canvas content', () => {
  const ctx = createContext();
  const legacy = { nodes: [{ id: 'legacy' }], edges: [], groups: [], viewport: { x: 2, y: 3, zoom: 1 }, savedAt: 9 };
  ctx.configs.set(canvasPath, legacy);
  const loaded = canvasService.load_canvas({ workspaceId: 'ws-pages' }, ctx);
  assert.equal(loaded.activePageId, 'page-default');
  assert.equal(loaded.pages[0].id, 'page-default');
  assert.deepEqual(loaded.pages[0].nodes, legacy.nodes);
  assert.equal(loaded.savedAt, 9);
  assert.equal(ctx.configs.get(canvasPath), legacy, 'loading does not mutate configs');
  canvasService.save_canvas({ workspaceId: 'ws-pages', state: legacy }, ctx);
  assert.equal(ctx.configs.get(canvasPath).pages[0].id, 'page-default');
});

test('legacy save into a new workspace creates page-default and load mirrors persisted pages', () => {
  const ctx = createContext();
  const state = { nodes: [{ id: 'first' }], edges: [], groups: [] };
  canvasService.save_canvas({ workspaceId: 'ws-pages', state }, ctx);
  const saved = ctx.configs.get(canvasPath);
  assert.equal(saved.activePageId, 'page-default');
  assert.deepEqual(saved.pages[0].nodes, state.nodes);
  const page = canvasPage('page-a', { createdAt: 0 });
  ctx.configs.set(canvasPath, { nodes: [], pages: [page], activePageId: 'page-a', savedAt: 5 });
  const loaded = canvasService.load_canvas({ workspaceId: 'ws-pages' }, ctx);
  assert.deepEqual(loaded.nodes, page.nodes);
  assert.equal(loaded.pages[0].createdAt, 0);
  assert.equal(loaded.savedAt, 5);
});

test('invalid active page falls back to first page and an empty pages import gets a default page', () => {
  const ctx = createContext();
  canvasService.save_canvas({ workspaceId: 'ws-pages', state: {
    pages: [canvasPage('page-a')], activePageId: 'missing',
  } }, ctx);
  assert.equal(ctx.configs.get(canvasPath).activePageId, 'page-a');
  canvasService.save_canvas({ workspaceId: 'ws-pages', state: { pages: [] } }, ctx);
  assert.equal(ctx.configs.get(canvasPath).activePageId, 'page-default');
  assert.deepEqual(ctx.configs.get(canvasPath).nodes, []);
});

test('clear_canvas clears only active page and preserves other pages and shared history', () => {
  const ctx = createContext();
  const pages = [canvasPage('page-a'), canvasPage('page-b')];
  const history = [{ id: 'history' }];
  ctx.configs.set(canvasPath, { ...pages[1], pages, activePageId: 'page-b' });
  ctx.configs.set('workspaces/ws-pages/generation-history.json', history);
  canvasService.clear_canvas({ workspaceId: 'ws-pages' }, ctx);
  const saved = ctx.configs.get(canvasPath);
  assert.deepEqual(saved.pages[0], pages[0]);
  assert.equal(saved.pages[1].name, pages[1].name);
  assert.equal(saved.pages[1].description, pages[1].description);
  assert.equal(saved.activePageId, 'page-b');
  for (const key of ['nodes', 'edges', 'groups']) {
    assert.deepEqual(saved[key], []);
    assert.deepEqual(saved.pages[1][key], []);
  }
  assert.equal(saved.viewport, undefined);
  assert.equal(saved.pages[1].viewport, undefined);
  assert.equal(ctx.configs.get('workspaces/ws-pages/generation-history.json'), history);
});

function createContext() {
  const configs = new Map();
  return {
    configs,
    readConfig: (path) => configs.get(path),
    writeConfig: (path, value) => configs.set(path, value),
    updateConfig: (path, updater) => configs.set(path, updater(configs.get(path))),
  };
}

test('Spine reskin history is isolated by asset signature and replaces the same skin name', () => {
  const state = createConfigContext();
  canvasService.save_spine_reskin_history({
    assetSignature: 'spine-a', item: { id: '1', name: 'dark', assets: { pngUrl: '/a.png' } },
  }, state.ctx);
  canvasService.save_spine_reskin_history({
    assetSignature: 'spine-a', item: { id: '2', name: 'dark', assets: { pngUrl: '/b.png' } },
  }, state.ctx);
  canvasService.save_spine_reskin_history({
    assetSignature: 'spine-b', item: { id: '3', name: 'gold' },
  }, state.ctx);

  const { path, value } = state.read();
  assert.equal(path, 'spine-reskin-history.json');
  assert.deepEqual(value['spine-a'].map((item) => item.id), ['2']);
  assert.deepEqual(value['spine-b'].map((item) => item.id), ['3']);
});

test('Spine reskin history deletion only changes the selected asset', () => {
  const state = createConfigContext({
    a: [{ id: '1' }, { id: '2' }],
    b: [{ id: '1' }],
  });
  canvasService.delete_spine_reskin_history({ assetSignature: 'a', id: '1' }, state.ctx);
  assert.deepEqual(state.read().value, {
    a: [{ id: '2' }],
    b: [{ id: '1' }],
  });
});

test('save_generation_history replaces the workspace list without duplicating entries', () => {
  const ctx = createContext();
  canvasService.save_generation_history({
    workspaceId: 'ws-1',
    history: [{ id: 'hist-1', images: ['full.png'], resources: [{ url: 'full.png', thumb: 'thumb.jpg' }] }],
  }, ctx);

  assert.deepEqual(ctx.configs.get('workspaces/ws-1/generation-history.json'), [
    { id: 'hist-1', images: ['full.png'], resources: [{ url: 'full.png', thumb: 'thumb.jpg' }] },
  ]);
});

test('clear_download_queue preserves active tasks', () => {
  const ctx = createContext();
  ctx.configs.set('download-queue.json', [
    { id: 'queued', workspaceId: 'ws-1', status: 'queued' },
    { id: 'running', workspaceId: 'ws-1', status: 'running' },
    { id: 'done', workspaceId: 'ws-1', status: 'done' },
    { id: 'other', workspaceId: 'ws-2', status: 'done' },
  ]);
  const result = canvasService.clear_download_queue({ workspaceId: 'ws-1' }, ctx);
  assert.equal(result.count, 3);
  assert.deepEqual(ctx.configs.get('download-queue.json').map((item) => item.id), ['queued', 'running', 'other']);
});

test('save_asset_library preserves text metadata including empty documents', () => {
  const ctx = createContext();
  canvasService.save_asset_library({
    workspaceId: 'ws-docs',
    lib: { categories: [{ id: 'docs', name: '文档', assets: [
      { id: 'md', url: '/rules.md', name: 'rules.md', type: 'text', mimeType: 'text/markdown', text: '# 规则' },
      { id: 'empty', url: '/empty.txt', type: 'text', mimeType: 'text/plain', text: '' },
    ] }] },
  }, ctx);
  const assets = ctx.configs.get('workspaces/ws-docs/asset-library.json').categories[0].assets;
  assert.equal(assets[0].type, 'text');
  assert.equal(assets[0].mimeType, 'text/markdown');
  assert.equal(assets[0].text, '# 规则');
  assert.equal(assets[1].text, '');
});

test('save_asset_library preserves thumbnail metadata', () => {
  const ctx = createContext();
  canvasService.save_asset_library({
    workspaceId: 'ws-1',
    lib: {
      categories: [{
        id: 'cat-1',
        name: '角色',
        assets: [{ id: 'asset-1', url: 'full.png', thumb: 'thumb.jpg', name: 'hero.png' }],
      }],
    },
  }, ctx);

  const asset = ctx.configs.get('workspaces/ws-1/asset-library.json').categories[0].assets[0];
  assert.equal(asset.url, 'full.png');
  assert.equal(asset.thumb, 'thumb.jpg');
});

test('storyboard characters are isolated per workspace and upsert by id', () => {
  const ctx = createContext();
  canvasService.save_storyboard_character({ workspaceId: 'ws-a', character: { id: 'char-1', name: '旧名' } }, ctx);
  canvasService.save_storyboard_character({ workspaceId: 'ws-a', character: { id: 'char-1', name: '新名' } }, ctx);
  canvasService.save_storyboard_character({ workspaceId: 'ws-b', character: { id: 'char-2', name: '另一个' } }, ctx);

  assert.deepEqual(ctx.configs.get('workspaces/ws-a/storyboard-characters.json').characters, [{ id: 'char-1', name: '新名' }]);
  assert.deepEqual(ctx.configs.get('workspaces/ws-b/storyboard-characters.json').characters, [{ id: 'char-2', name: '另一个' }]);
});

test('create_categories batch-creates preset categories, skips existing names and empty input', () => {
  const ctx = createContext();
  ctx.configs.set('workspaces/ws-1/asset-library.json', {
    categories: [{ id: 'cat-1', name: '角色', createdAt: 1, assets: [{ id: 'a1', url: 'hero.png' }] }],
  });

  // 首次应用「2D游戏」预设（对象输入，角色分类声明 kind='character'）：8 新建 + 1 跳过（角色已存在，但会补 kind 升级为角色库入口）
  const PRESET = [
    { name: 'CG' }, { name: '场景' }, { name: '背景' }, { name: 'UI' },
    { name: '角色', kind: 'character' },
    { name: '道具图标' }, { name: '技能图标' }, { name: '音乐' }, { name: '音效' },
    { name: '  ' }, { name: '' },
  ];
  const first = canvasService.create_categories({ workspaceId: 'ws-1', names: PRESET }, ctx);
  assert.equal(first.createdNames.length, 8);
  assert.ok(!first.createdNames.includes('角色'));
  const lib = ctx.configs.get('workspaces/ws-1/asset-library.json');
  assert.equal(lib.categories.length, 9);
  // 已存在的分类不被重建（原分类与资产保持不变），且被幂等补写 kind='character'
  const preserved = lib.categories.find((c) => c.name === '角色');
  assert.equal(preserved.id, 'cat-1');
  assert.equal(preserved.assets.length, 1);
  assert.equal(preserved.kind, 'character');
  // 新分类均为空资产且带 id/createdAt；未声明 kind 的普通分类无 kind 字段
  for (const name of ['CG', '场景', '背景', 'UI', '道具图标', '技能图标', '音乐', '音效']) {
    const cat = lib.categories.find((c) => c.name === name);
    assert.ok(cat, `缺少分类 ${name}`);
    assert.deepEqual(cat.assets, []);
    assert.equal(cat.kind, undefined);
  }

  // 再次应用：全部同名跳过，不重复、createdNames 为空，kind 已存在不再改写
  const before = ctx.configs.get('workspaces/ws-1/asset-library.json');
  const second = canvasService.create_categories({ workspaceId: 'ws-1', names: [{ name: 'CG' }, { name: '角色', kind: 'character' }] }, ctx);
  assert.deepEqual(second.createdNames, []);
  const after = ctx.configs.get('workspaces/ws-1/asset-library.json');
  assert.equal(after.categories.length, before.categories.length);
  assert.equal(after.categories.find((c) => c.name === '角色').kind, 'character');
});


test('save_canvas preserves client mutation identity for exact echo suppression', () => {
  const ctx = createContext();
  canvasService.save_canvas({ workspaceId: 'ws-pages', state: {
    pages: [canvasPage('page-a')], activePageId: 'page-a', clientMutationId: 'client-1-save-2',
  } }, ctx);
  assert.equal(ctx.configs.get(canvasPath).clientMutationId, 'client-1-save-2');
});

// ===== sync_asset_category_from_folder（文件夹 → 分类反向同步）=====
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function syncEnv(t) {
  const prevData = process.env.FLOW_SPACES_DATA_DIR;
  const prevRoot = process.env.FLOW_SPACES_ASSET_UPLOADS_ROOT;
  const dir = mkdtempSync(join(tmpdir(), 'asset-folder-sync-'));
  const wsBase = join(dir, 'ws');
  const uploads = join(dir, 'uploads');
  mkdirSync(uploads, { recursive: true });
  // dataDir 指向临时目录防误写用户家目录；显式 uploads 根保证探测结果可预期
  process.env.FLOW_SPACES_DATA_DIR = dir;
  process.env.FLOW_SPACES_ASSET_UPLOADS_ROOT = uploads;
  t.after(() => {
    if (prevData === undefined) delete process.env.FLOW_SPACES_DATA_DIR;
    else process.env.FLOW_SPACES_DATA_DIR = prevData;
    if (prevRoot === undefined) delete process.env.FLOW_SPACES_ASSET_UPLOADS_ROOT;
    else process.env.FLOW_SPACES_ASSET_UPLOADS_ROOT = prevRoot;
    rmSync(dir, { recursive: true, force: true });
  });
  return { dir, wsBase, uploads, ctx: { ...createContext(), projectDir: dir } };
}

function syncSetup(env, assets, folderFiles) {
  const ctx = env.ctx;
  ctx.configs.set('workspaces.json', { workspaces: [{ id: 'ws-sync', directory: env.wsBase }] });
  ctx.configs.set('workspaces/ws-sync/asset-library.json', {
    categories: [{ id: 'cat-1', name: 'UI', createdAt: 1, assets }],
  });
  const catDir = join(env.wsBase, '素材库', 'UI');
  mkdirSync(catDir, { recursive: true });
  for (const [name, bytes] of folderFiles) writeFileSync(join(catDir, name), bytes);
  return catDir;
}

test('sync adds new folder files and keeps name-matched assets (no physical original)', async (t) => {
  const env = syncEnv(t);
  const catDir = syncSetup(env,
    [{ id: 'ast-1', url: '/static/uploads/a-src.png', name: 'a.png', type: 'image', size: 3, uploadedAt: 1 }],
    [['a.png', 'AAA'], ['b.png', 'BBB']]);
  const res = await canvasService.sync_asset_category_from_folder({ workspaceId: 'ws-sync', categoryId: 'cat-1' }, env.ctx);
  assert.equal(res.ok, true);
  assert.equal(res.added, 1);
  assert.equal(res.removed, 0);
  assert.equal(res.unchanged, 1);
  const assets = env.ctx.configs.get('workspaces/ws-sync/asset-library.json').categories[0].assets;
  assert.equal(assets.length, 2);
  const addedAsset = assets.find((a) => a.name === 'b.png');
  assert.ok(addedAsset);
  assert.match(addedAsset.url, /^\/static\/uploads\/b-[0-9a-f-]+\.png$/);
  assert.equal(addedAsset.type, 'image');
  assert.equal(addedAsset.mimeType, 'image/png');
  assert.equal(addedAsset.title, 'b');
  // 新增资产已复制进 uploads 目录且字节一致
  const stored = addedAsset.url.split('/').pop();
  assert.equal(readFileSync(join(env.uploads, stored)).toString(), 'BBB');
  // 文件名匹配的旧资产原样保留
  assert.equal(assets.find((a) => a.id === 'ast-1').url, '/static/uploads/a-src.png');
});

test('sync removes assets whose folder files are gone, and empty folder is rejected', async (t) => {
  const env = syncEnv(t);
  syncSetup(env, [
    { id: 'ast-1', url: '/static/uploads/a-src.png', name: 'a.png', type: 'image', size: 3, uploadedAt: 1 },
    { id: 'ast-2', url: '/static/uploads/b-src.png', name: 'b.png', type: 'image', size: 3, uploadedAt: 1 },
  ], [['a.png', 'AAA']]);
  const res = await canvasService.sync_asset_category_from_folder({ workspaceId: 'ws-sync', categoryId: 'cat-1' }, env.ctx);
  assert.equal(res.ok, true);
  assert.equal(res.removed, 1);
  assert.equal(res.unchanged, 1);
  const assets = env.ctx.configs.get('workspaces/ws-sync/asset-library.json').categories[0].assets;
  assert.equal(assets.length, 1);
  assert.equal(assets[0].id, 'ast-1');

  // 空文件夹 + 存量资产 → 拒绝同步（防误清空）
  rmSync(join(env.wsBase, '素材库', 'UI', 'a.png'));
  const guard = await canvasService.sync_asset_category_from_folder({ workspaceId: 'ws-sync', categoryId: 'cat-1' }, env.ctx);
  assert.equal(guard.ok, false);
  assert.match(guard.error, /为空/);
});

test('sync detects rename by content hash and keeps asset identity', async (t) => {
  const env = syncEnv(t);
  // 原始上传文件可读（在 uploads 根里）→ 哈希匹配可识别重命名
  writeFileSync(join(env.uploads, 'a-src.png'), 'AAA');
  syncSetup(env, [{ id: 'ast-1', url: '/static/uploads/a-src.png', name: 'a.png', type: 'image', size: 3, uploadedAt: 1 }],
    [['烈焰剑.png', 'AAA']]);
  const res = await canvasService.sync_asset_category_from_folder({ workspaceId: 'ws-sync', categoryId: 'cat-1' }, env.ctx);
  assert.equal(res.ok, true);
  assert.equal(res.renamed, 1);
  assert.equal(res.added, 0);
  assert.equal(res.removed, 0);
  const [asset] = env.ctx.configs.get('workspaces/ws-sync/asset-library.json').categories[0].assets;
  assert.equal(asset.id, 'ast-1'); // 身份保留
  assert.equal(asset.url, '/static/uploads/a-src.png'); // url 不变
  assert.equal(asset.name, '烈焰剑.png');
  assert.equal(asset.title, '烈焰剑');
});

test('sync imports text files with text field and skips unsupported extensions', async (t) => {
  const env = syncEnv(t);
  syncSetup(env, [], [['设定.md', '# 世界观'], ['pack.zip', 'ZIP!']]);
  const res = await canvasService.sync_asset_category_from_folder({ workspaceId: 'ws-sync', categoryId: 'cat-1' }, env.ctx);
  assert.equal(res.ok, true);
  assert.equal(res.added, 1);
  assert.equal(res.unsupported, 1);
  const [asset] = env.ctx.configs.get('workspaces/ws-sync/asset-library.json').categories[0].assets;
  assert.equal(asset.type, 'text');
  assert.equal(asset.mimeType, 'text/markdown');
  assert.equal(asset.text, '# 世界观');
  assert.equal(asset.title, '设定');
});

test('sync fails when the category folder does not exist yet', async (t) => {
  const env = syncEnv(t);
  const ctx = env.ctx;
  ctx.configs.set('workspaces.json', { workspaces: [{ id: 'ws-sync', directory: env.wsBase }] });
  ctx.configs.set('workspaces/ws-sync/asset-library.json', {
    categories: [{ id: 'cat-1', name: 'UI', createdAt: 1, assets: [] }],
  });
  const res = await canvasService.sync_asset_category_from_folder({ workspaceId: 'ws-sync', categoryId: 'cat-1' }, ctx);
  assert.equal(res.ok, false);
  assert.match(res.error, /不存在/);
  assert.ok(!existsSync(join(env.wsBase, '素材库')));
});

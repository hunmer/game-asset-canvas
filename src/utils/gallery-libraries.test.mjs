import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createGalleryLibraries, loadGalleryLibraries } from './gallery-libraries.js';
const catalog = JSON.parse(fs.readFileSync(new URL('../vendor/gallery/catalog.json', import.meta.url), 'utf8'));
const {
  GALLERY_LIBRARIES,
  GALLERY_LIBRARY_ORDER,
  GALLERY_LIBRARY_TOTAL,
  collectGallerySelection,
} = createGalleryLibraries(catalog);

test('all six galleries bundle searchable entries and resolvable image URLs', () => {
  assert.equal(Object.keys(GALLERY_LIBRARIES).length, 6);
  for (const [type, library] of Object.entries(GALLERY_LIBRARIES)) {
    assert.ok(library.COUNT > 0);
    assert.ok(library.COUNT > 0);
    assert.equal(library.ITEMS.length, library.COUNT);
    assert.equal(library.CATEGORIES.reduce((sum, item) => sum + item.count, 0), library.COUNT);
    const ids = new Set();
    for (const [id, category, search] of library.ITEMS) {
      assert.ok(id && category && search);
      assert.ok(!ids.has(id), `${type}: duplicate ${id}`);
      ids.add(id);
      assert.equal(new URL(library.thumbUrl(id)).protocol, 'https:');
      assert.equal(new URL(library.rawUrl(id)).protocol, 'https:');
    }
    assert.equal(library.rawUrl('missing-id'), '');
  }
});

test('merged gallery node imports the bundled registry instead of ignored runtime data', () => {
  const source = fs.readFileSync(new URL('../components/nodes/GalleryLibraryNode.jsx', import.meta.url), 'utf8');
  assert.match(source, /from '\.\.\/\.\.\/utils\/gallery-libraries'/);
  assert.doesNotMatch(source, /from ['"].*data\/gallery/);
  // 合并节点：多库 API（libraries + browsing），旧 6 个单库类型已删除、组件不再按类型分支
  assert.match(source, /GALLERY_LIBRARY_ORDER/);
  assert.match(source, /initialBrowsing/);
  for (const legacy of ['costumeGallery', 'costumeAnimeGallery', 'portraitGallery', 'poseGallery', 'depthGallery', 'animeGallery']) {
    assert.doesNotMatch(source, new RegExp(`NODE_TYPES\\.${legacy}`));
  }
});

test('gallery order and total cover all six libraries', () => {
  assert.deepEqual(GALLERY_LIBRARY_ORDER, Object.keys(GALLERY_LIBRARIES));
  assert.equal(GALLERY_LIBRARY_ORDER.length, 6);
  assert.equal(GALLERY_LIBRARY_TOTAL, Object.values(GALLERY_LIBRARIES).reduce((sum, l) => sum + l.COUNT, 0));
  // 目录键序即展示序：服装→动画服装→脸型→姿势→深度→二次元
  assert.deepEqual(GALLERY_LIBRARY_ORDER, [
    'costumeGallery', 'costumeAnimeGallery', 'portraitGallery', 'poseGallery', 'depthGallery', 'animeGallery',
  ]);
});

test('collectGallerySelection merges per-library selections in library order', () => {
  assert.deepEqual(collectGallerySelection(undefined), []);
  assert.deepEqual(collectGallerySelection({}), []);
  const browsing = {
    animeGallery: { category: '', keyword: '', selectedIds: ['A2', 'A1'] },
    costumeGallery: { category: '', keyword: '', selectedIds: ['C1'] },
    portraitGallery: { category: '', keyword: '', selectedIds: [] },
  };
  const entries = collectGallerySelection(browsing);
  // 库序（costume→anime）优先，库内保持选择顺序
  assert.deepEqual(entries, [
    { key: 'costumeGallery', id: 'C1' },
    { key: 'animeGallery', id: 'A2' },
    { key: 'animeGallery', id: 'A1' },
  ]);
  // 未列出的库不产生条目；非数组/缺失安全
  assert.deepEqual(collectGallerySelection({ poseGallery: { selectedIds: null } }), []);
  assert.deepEqual(collectGallerySelection({ depthGallery: {} }), []);
});


test('图库并发请求合并，加载失败后可重试', async (t) => {
  const previous = globalThis.window;
  t.after(() => { if (previous === undefined) delete globalThis.window; else globalThis.window = previous; });
  globalThis.window = { AgentSpaces: { srcFileUrl: (path) => path } };
  let requests = 0;
  t.mock.method(globalThis, 'fetch', async (path) => {
    assert.equal(path, 'vendor/gallery/catalog.json');
    return { ok: ++requests > 1, status: 503, json: async () => catalog };
  });
  const first = loadGalleryLibraries();
  assert.equal(first, loadGalleryLibraries());
  await assert.rejects(first, /503/);
  assert.equal((await loadGalleryLibraries()).GALLERY_LIBRARY_TOTAL, GALLERY_LIBRARY_TOTAL);
  assert.equal(requests, 2);
});

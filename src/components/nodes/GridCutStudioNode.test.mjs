import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

// 宿主 @babel/standalone 定位：优先宿主运行时路径（同 ImageComparePreview.test.mjs），
// 允许 GAME_ASSET_BABEL_ROOT 指向本机 DSH checkout（如 /…/flow_spaces/apps/web/package.json）；
// 都找不到则跳过（环境性，宿主内全量跑会覆盖）。
function loadBabel() {
  const candidates = [
    '../../../../../../../apps/web/package.json',
    process.env.GAME_ASSET_BABEL_ROOT,
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      const require = createRequire(new URL(candidate, import.meta.url));
      return require('@babel/standalone');
    } catch { /* 尝试下一个候选 */ }
  }
  return null;
}
const babel = loadBabel();
const maybeTest = (name, fn) => (
  babel ? test(name, fn) : test(name, { skip: '本机无宿主 @babel/standalone（环境性跳过）' }, fn)
);

// 与真实 UpstreamImageList.orderUpstream 同语义的桩（排序持久化经 onChangeOrder 回写）
function orderUpstream(raw, order) {
  if (!order?.length) return raw;
  const rawSet = new Set(raw);
  const ordered = order.filter((u) => rawSet.has(u));
  const orderedSet = new Set(ordered);
  for (const u of raw) {
    if (!orderedSet.has(u)) ordered.push(u);
  }
  return ordered;
}
function dedupeUrls(urls) {
  return [...new Set((Array.isArray(urls) ? urls : []).filter(Boolean))];
}
function occurrenceKeys(values) {
  const counts = new Map();
  return (Array.isArray(values) ? values : []).map((value) => {
    const text = String(value);
    const occurrence = counts.get(text) || 0;
    counts.set(text, occurrence + 1);
    return `${occurrence}:${text}`;
  });
}
// 与 GridCutStudioDialog.extractReadableFileName 近似的桩：取 URL 末段（带扩展名才算文件名）
function extractReadableFileName(url) {
  const s = String(url || '');
  if (!/^https?:\/\//i.test(s) && !s.startsWith('/')) return null;
  const last = s.split('?')[0].split('#')[0].split('/').filter(Boolean).pop() || '';
  return last.includes('.') ? last : null;
}

function mount(file, props) {
  const slots = [];
  let cursor = 0;
  const jsx = (type, props) => ({ type, props });
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], value => { slots[index] = value; }];
    },
    useCallback: callback => callback,
  };
  const code = babel.transform(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    filename: file, presets: [['react', { runtime: 'automatic' }]], plugins: ['transform-modules-commonjs'],
  }).code;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(name => {
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'fragment' };
    if (name === '@flow-spaces/ui') return new Proxy({}, { get: (_, key) => key });
    if (name === './NodeShell') return { __esModule: true, default: 'NodeShell' };
    if (name === './UploadSection') return { __esModule: true, default: 'UploadSection' };
    if (name === './UpstreamImageList') return { __esModule: true, default: 'UpstreamImageList', orderUpstream };
    if (name === '../GridCutStudioDialog') return { __esModule: true, default: 'GridCutStudioDialog', extractReadableFileName };
    if (name.includes('utils/constants')) return { NODE_TYPES: { gridCutStudio: 'gridCutStudio' } };
    if (name.includes('utils/workflow')) return { dedupeUrls };
    if (name.includes('list-keys')) return { occurrenceKeys };
    return { __esModule: true, default: name.split('/').at(-1) };
  }, module, module.exports);
  return { render() { cursor = 0; return module.exports.default(props); } };
}
function all(tree, predicate) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(item => all(item, predicate));
  return [...(predicate(tree) ? [tree] : []), ...all(tree.props?.children, predicate)];
}
const hasUpstreamLabel = (el) => Array.isArray(el.props?.children)
  && el.props.children.some((child) => typeof child === 'string' && child.includes('来自连线'));

maybeTest('网格拆分节点：上游图片与视频都展示「来自连线」', () => {
  const videoUrl = 'https://host/files/demo.mp4';
  const onDeleteUpstreamImage = () => {};
  const onDeleteUpstreamVideo = () => {};
  const tree = mount('./GridCutStudioNode.jsx', {
    id: 'gc', selected: false,
    data: {
      uploadedMedia: ['upload.png'],
      images: ['up-a.png', 'up-b.png'],
      imageResources: [],
      videos: [videoUrl],
      onDeleteUpstreamImage,
      onDeleteUpstreamVideo,
    },
  }).render();
  // 图片：通用上游缩略图列表（含排序与断连回调）
  const imageList = all(tree, el => el.type === 'UpstreamImageList')[0];
  assert.deepEqual(imageList.props.urls, ['up-a.png', 'up-b.png']);
  assert.equal(imageList.props.onDelete, onDeleteUpstreamImage);
  assert.equal(imageList.props.sortable, true);
  // 视频：紧凑行列表 = 标题计数 + 首帧 <video> 缩略图 + 文件名
  const videoHeader = all(tree, hasUpstreamLabel)
    .find(el => el.props.children.some((child) => typeof child === 'string' && child.includes('个视频')));
  assert.ok(videoHeader, '应有「来自连线 N 个视频」标题');
  assert.equal(videoHeader.props.children[1], 1);
  const videoThumb = all(tree, el => el.type === 'video' && el.props?.src === videoUrl);
  assert.equal(videoThumb.length, 1);
  const nameSpan = all(tree, el => el.type === 'span' && el.props?.children === 'demo.mp4');
  assert.equal(nameSpan.length, 1, '视频行应显示文件名');
});

maybeTest('视频行 hover × 调用 onDeleteUpstreamVideo（断开产出该视频的连线）', () => {
  const videoUrl = 'https://host/files/demo.mp4';
  let deleted = '';
  const tree = mount('./GridCutStudioNode.jsx', {
    id: 'gc', selected: false,
    data: { videos: [videoUrl], onDeleteUpstreamVideo: (url) => { deleted = url; } },
  }).render();
  const deleteButton = all(tree, el => el.type === 'button' && el.props?.title === '断开该上游连线')[0];
  assert.ok(deleteButton, '应有断开连线按钮');
  let stopped = false;
  deleteButton.props.onClick({ stopPropagation() { stopped = true; } });
  assert.equal(deleted, videoUrl);
  assert.equal(stopped, true);
});

maybeTest('无上游输入时不渲染来自连线区', () => {
  const tree = mount('./GridCutStudioNode.jsx', { id: 'gc', selected: false, data: {} }).render();
  assert.equal(all(tree, el => el.type === 'UpstreamImageList').length, 0);
  assert.equal(all(tree, el => el.type === 'video').length, 0);
  assert.equal(all(tree, hasUpstreamLabel).length, 0);
});

maybeTest('编辑器输入 = 上传 + 上游图片 + 上游视频（按序去重）', () => {
  const tree = mount('./GridCutStudioNode.jsx', {
    id: 'gc', selected: false,
    data: { uploadedMedia: ['a.png'], images: ['b.png'], videos: ['v.mp4'] },
  }).render();
  const dialog = all(tree, el => el.type === 'GridCutStudioDialog')[0];
  assert.deepEqual(dialog.props.inputFiles, ['a.png', 'b.png', 'v.mp4']);
});

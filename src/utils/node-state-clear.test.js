// node-state-clear 单测：「清空节点状态」的运行态清理逻辑。
// 纯函数无宿主依赖，node --test 可直接跑：
//   node --test src/utils/node-state-clear.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createClearedNodeData, NODE_STATE_CLEAR_KEYS } from './node-state-clear.js';

test('清空运行态字段：编辑器恢复数据/版本存档/上传图/媒体/错误信息', () => {
  const data = {
    status: 'error',
    editorState: { fileA: { angle: 1 } },
    versions: [{ params: {}, output: { images: ['a'] } }],
    activeVersion: 1,
    uploadedImages: ['u1'],
    uploadedAssets: { skel: 's' },
    images: ['i1'], videos: ['v1'], audios: ['a1'],
    paintData: { strokes: 3 },
    workflowExecution: { workflowId: 'w', logId: 'l' },
    error: 'boom', statusMsg: 'msg', uploadError: 'up',
    loading: true, uploading: true, progress: 42,
  };
  const next = createClearedNodeData(data, { status: 'idle', output: { images: [] } });
  for (const key of ['editorState', 'versions', 'activeVersion', 'uploadedImages', 'uploadedAssets',
    'images', 'videos', 'audios', 'paintData', 'workflowExecution',
    'error', 'statusMsg', 'uploadError', 'loading', 'uploading', 'progress']) {
    assert.equal(key in next, false, `key ${key} 应被删除`);
  }
  assert.equal(next.status, 'idle');
  assert.deepEqual(next.output, { images: [] });
});

test('保留用户配置字段：params/title/actionTemplate/未知未来字段不删', () => {
  const data = {
    title: '我的节点',
    params: { prompt: 'hello', model: 'm1' },
    actionTemplate: { foo: 1 },
    stagePrefs: { mode: 'advanced' },
    library: 'clothing',
    futureUnknownField: { keep: true },
    output: { images: ['a'] },
  };
  const next = createClearedNodeData(data, { status: 'idle', output: { images: [] } });
  assert.equal(next.title, '我的节点');
  assert.deepEqual(next.params, { prompt: 'hello', model: 'm1' });
  assert.deepEqual(next.actionTemplate, { foo: 1 });
  assert.deepEqual(next.stagePrefs, { mode: 'advanced' });
  assert.equal(next.library, 'clothing');
  assert.deepEqual(next.futureUnknownField, { keep: true });
});

test('output 键集合 = 当前键 ∪ 初始键，数组清空、字符串清空、对象归 null', () => {
  const data = { output: { images: ['a', 'b'], resources: [{ url: 'r' }], videos: ['v'] } };
  const next = createClearedNodeData(data, { status: 'idle', output: { images: [], audio: null } });
  // videos 来自当前、audio 来自初始，都保留键但清空值；resources 是数组→[]
  assert.deepEqual(next.output, { images: [], resources: [], videos: [], audio: null });
});

test('字符串型 output 值清成空串', () => {
  const data = { output: { audio: 'http://x/a.mp3' } };
  const next = createClearedNodeData(data, {});
  assert.deepEqual(next.output, { audio: '' });
});

test('当前与初始都无 output 时不强加 output 键', () => {
  const next = createClearedNodeData({ params: {} }, {});
  assert.equal('output' in next, false);
});

test('imageCompare 双槽位：uploadedImages 清空、槽位其余字段保留', () => {
  const data = {
    first: { uploadedImages: ['a'], label: '左' },
    second: { uploadedImages: ['b'], label: '右' },
  };
  const next = createClearedNodeData(data, {});
  assert.deepEqual(next.first, { uploadedImages: [], label: '左' });
  assert.deepEqual(next.second, { uploadedImages: [], label: '右' });
});

test('纯函数：不修改入参 data', () => {
  const data = { output: { images: ['a'] }, versions: [1], first: { uploadedImages: ['x'] } };
  const snapshot = JSON.stringify(data);
  createClearedNodeData(data, { output: { images: [] } });
  assert.equal(JSON.stringify(data), snapshot);
});

test('data 为空对象/null 也能工作，status 回落 idle', () => {
  const next = createClearedNodeData(null, {});
  assert.equal(next.status, 'idle');
  const next2 = createClearedNodeData({}, undefined);
  assert.equal(next2.status, 'idle');
});

test('黑名单本身覆盖关键运行态键', () => {
  for (const key of ['editorState', 'versions', 'uploadedImages', 'uploadedAssets',
    'paintData', 'campLayout', 'protoData', 'scenes', 'browsing', 'images', 'videos', 'audios']) {
    assert.ok(NODE_STATE_CLEAR_KEYS.includes(key), `NODE_STATE_CLEAR_KEYS 应含 ${key}`);
  }
  for (const preserved of ['params', 'title', 'actionTemplate', 'library', 'stagePrefs']) {
    assert.ok(!NODE_STATE_CLEAR_KEYS.includes(preserved), `黑名单不应含配置键 ${preserved}`);
  }
});

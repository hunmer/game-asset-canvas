import assert from 'node:assert/strict';
import test from 'node:test';

import { canvasStateSyncSignature, canvasHistorySignature, describeCanvasChange, restoreHistoryNodes } from './canvas-history.js';

test('canvas save echo ignores persisted metadata but detects canvas changes', () => {
  const local = {
    nodes: [{ id: 'node-1', type: 'note', data: { text: 'before' } }],
    edges: [],
    groups: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  };

  assert.equal(canvasStateSyncSignature(local), canvasStateSyncSignature({ ...local, savedAt: 123 }));
  assert.notEqual(
    canvasStateSyncSignature(local),
    canvasStateSyncSignature({ ...local, nodes: [{ ...local.nodes[0], data: { text: 'after' } }] }),
  );
});

test('相邻提交的历史判定与完整签名一致，包含重排、临时产出、连线和端口变更', () => {
  const a = { id: 'a', type: 'note', data: { params: { title: 'A' } } };
  const b = { id: 'b', type: 'note', data: {} };
  const edge = { id: 'e', source: 'a', target: 'b', data: { enabled: true } };
  const before = { nodes: [a, b], edges: [edge] };
  for (const patch of [
    { nodes: [b, a] }, { nodes: [a] }, { nodes: [a, { ...b, id: 'c' }] },
    { nodes: [{ ...a, position: { x: 10, y: 20 }, selected: true }, b] },
    { nodes: [{ ...a, data: { ...a.data, output: { text: '临时' }, status: 'done' } }, b] },
    { nodes: [{ ...a, type: 'other' }, b] },
    { edges: [{ ...edge, selected: true }] }, { edges: [{ ...edge, sourceHandle: 'alt' }] },
    { edges: [{ ...edge, data: { enabled: false } }] }, { edges: [] },
  ]) {
    const after = { ...before, ...patch };
    assert.equal(Boolean(describeCanvasChange(before, after)), canvasHistorySignature(before) !== canvasHistorySignature(after));
  }
});

test('修改单个节点不读取无关节点数据，恢复复用未变化的节点', () => {
  const shared = { id: 'a', data: { get text() { throw new Error('重复序列化'); } } };
  const old = { id: 'b', data: { title: 'B' } };
  const edited = { ...old, data: { title: 'C' }, position: { x: 10, y: 20 } };
  const before = { nodes: [shared, old], edges: [] };
  const after = { nodes: [shared, edited], edges: [] };
  assert.equal(describeCanvasChange(before, after).key, 'update-node:b');
  const restored = restoreHistoryNodes(after.nodes, before.nodes);
  assert.equal(restored[0], shared);
  assert.equal(restored[1].data, old.data);
  assert.equal(restored[1].position, edited.position);
});

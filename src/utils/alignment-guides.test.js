import assert from 'node:assert/strict';
import test from 'node:test';
import { applyDragPosition, computeAlignmentGuides, createAlignmentIndex } from './alignment-guides.js';

const node = (id, x, y) => ({ id, position: { x, y }, width: 100, height: 80 });
const nodes = [node('moving', 0, 0), node('first', 204, 96), node('last', 196, 104)];

test('同距离按节点原始顺序吸附，忽略隐藏节点并按缩放调整屏幕阈值', () => {
  const position = { x: 200, y: 100 };
  const lookup = createAlignmentIndex(nodes, 'moving');
  assert.deepEqual(lookup.align(nodes[0], position, 1), {
    position: { x: 204, y: 96 }, vertical: 254, horizontal: 136,
  });
  assert.deepEqual(lookup.align(nodes[0], position, 2), { position, vertical: null, horizontal: null });
  const hidden = [nodes[0], { ...nodes[1], hidden: true }, nodes[2]];
  assert.deepEqual(computeAlignmentGuides(hidden, 'moving', position).position, { x: 196, y: 104 });
});

test('索引仅复用静止节点，拖动目标变更、重排和尺寸变化会失效', () => {
  const lookup = createAlignmentIndex(nodes, 'moving');
  const moved = applyDragPosition(nodes, { id: 'moving', position: { x: 9, y: 8 }, dragging: true }, 0);
  assert.equal(lookup.matches(moved, 'moving'), true);
  assert.equal(lookup.matches(moved, 'first'), false);
  assert.equal(lookup.matches([moved[0], moved[2], moved[1]], 'moving'), false);
  assert.equal(lookup.matches([...moved, node('extra', 1, 2)], 'moving'), false);
  assert.equal(lookup.matches([moved[0], { ...moved[1], width: 90 }, moved[2]], 'moving'), false);
});

test('只替换移动节点，跳过重复位置，结束拖动必须提交 dragging=false', () => {
  const change = { id: 'first', position: { x: 5, y: 7 }, dragging: true };
  const moved = applyDragPosition(nodes, change, 0);
  assert.equal(moved[0], nodes[0]);
  assert.equal(moved[2], nodes[2]);
  assert.equal(moved[1].position, change.position);
  assert.equal(applyDragPosition(moved, change, 1), moved);
  assert.equal(applyDragPosition(moved, { ...change, dragging: false }, 1)[1].dragging, false);
  assert.equal(applyDragPosition(moved, { ...change, id: 'missing' }), moved);
  assert.equal(nodes[1].position.x, 204);
});

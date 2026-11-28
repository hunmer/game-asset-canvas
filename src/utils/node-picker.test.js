import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyNodePickerFilters, buildNodePickerTypeOptions, filterNodePickerItems,
} from './node-picker.js';

const ITEMS = [
  { id: 'n1', title: '立绘生成器', typeLabel: '文生图', subtitle: '3 个图产出' },
  { id: 'n2', title: '提示词', typeLabel: '文字', subtitle: '「让角色持剑」' },
  { id: 'n3', title: '立绘放大', typeLabel: '图像处理', subtitle: '暂无产出（可预连）' },
  { id: 'n4', title: 'Hero Pose', typeLabel: '文生图', subtitle: '' },
];

test('empty query returns the same list reference untouched', () => {
  assert.equal(filterNodePickerItems(ITEMS, ''), ITEMS);
  assert.equal(filterNodePickerItems(ITEMS, '   '), ITEMS);
  assert.deepEqual(filterNodePickerItems(null, 'x'), []);
});

test('keyword matches title, type label, or subtitle case-insensitively', () => {
  assert.deepEqual(filterNodePickerItems(ITEMS, '立绘').map((i) => i.id), ['n1', 'n3']);
  assert.deepEqual(filterNodePickerItems(ITEMS, '文生图').map((i) => i.id), ['n1', 'n4']);
  assert.deepEqual(filterNodePickerItems(ITEMS, '持剑').map((i) => i.id), ['n2']);
  assert.deepEqual(filterNodePickerItems(ITEMS, 'hero').map((i) => i.id), ['n4']);
  assert.deepEqual(filterNodePickerItems(ITEMS, '不存在的词'), []);
});

test('space-separated terms use AND semantics across all fields', () => {
  // 「立绘 文生图」→ 只命中同时含两词的条目
  assert.deepEqual(filterNodePickerItems(ITEMS, '立绘 文生图').map((i) => i.id), ['n1']);
  // 跨字段 AND：title 命中一词 + typeLabel 命中另一词
  assert.deepEqual(filterNodePickerItems(ITEMS, 'hero pose').map((i) => i.id), ['n4']);
  assert.deepEqual(filterNodePickerItems(ITEMS, '提示词 让').map((i) => i.id), ['n2']);
});

test('type options dedupe, count, and sort by frequency then label', () => {
  assert.deepEqual(buildNodePickerTypeOptions(ITEMS), [
    { label: '文生图', count: 2 },
    { label: '图像处理', count: 1 },
    { label: '文字', count: 1 },
  ]);
  assert.deepEqual(buildNodePickerTypeOptions([]), []);
  assert.deepEqual(buildNodePickerTypeOptions([{ id: 'x', title: 't' }]), []);
});

const OUTPUT_ITEMS = [
  { id: 'o1', title: '生成 A', typeLabel: '文生图', hasOutput: true },
  { id: 'o2', title: '生成 B', typeLabel: '文生图', hasOutput: false },
  { id: 'o3', title: '提示词', typeLabel: '文字', hasOutput: true },
  { id: 'o4', title: '占位节点', typeLabel: '图像处理' },
];

test('empty filters return the same list reference untouched', () => {
  assert.equal(applyNodePickerFilters(OUTPUT_ITEMS, []), OUTPUT_ITEMS);
  assert.equal(applyNodePickerFilters(OUTPUT_ITEMS, null), OUTPUT_ITEMS);
  assert.deepEqual(applyNodePickerFilters(null, [{ field: 'type', operator: 'is_any_of', values: ['文字'] }]), []);
});

test('hasOutput filter with is_any_of keeps only matching outputs', () => {
  const filter = { id: 'f1', field: 'hasOutput', operator: 'is_any_of', values: [true] };
  assert.deepEqual(applyNodePickerFilters(OUTPUT_ITEMS, [filter]).map((i) => i.id), ['o1', 'o3']);
  const both = { id: 'f2', field: 'hasOutput', operator: 'is_any_of', values: [true, false] };
  assert.deepEqual(applyNodePickerFilters(OUTPUT_ITEMS, [both]).map((i) => i.id), ['o1', 'o2', 'o3']);
});

test('type filter supports is_any_of, is_not_any_of and combines with hasOutput', () => {
  const anyOf = { id: 'f3', field: 'type', operator: 'is_any_of', values: ['文生图'] };
  assert.deepEqual(applyNodePickerFilters(OUTPUT_ITEMS, [anyOf]).map((i) => i.id), ['o1', 'o2']);
  const notAnyOf = { id: 'f4', field: 'type', operator: 'is_not_any_of', values: ['文生图'] };
  assert.deepEqual(applyNodePickerFilters(OUTPUT_ITEMS, [notAnyOf]).map((i) => i.id), ['o3', 'o4']);
  const type = { id: 'f5', field: 'type', operator: 'is_any_of', values: ['文生图'] };
  const output = { id: 'f6', field: 'hasOutput', operator: 'is_any_of', values: [true] };
  assert.deepEqual(applyNodePickerFilters(OUTPUT_ITEMS, [type, output]).map((i) => i.id), ['o1']);
});

test('unknown fields or operators leave items untouched', () => {
  assert.deepEqual(applyNodePickerFilters(OUTPUT_ITEMS, [{ field: 'nope', operator: 'is_any_of', values: [1] }]), OUTPUT_ITEMS);
  assert.deepEqual(applyNodePickerFilters(OUTPUT_ITEMS, [{ field: 'type', operator: 'weird', values: ['文生图'] }]), OUTPUT_ITEMS);
});

// 动作模板预览初始化参数 JSON 解析测试（node:test，无宿主依赖，可直接 node --test 跑）
import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePixellabInitJson } from './pixellab-anim.js';

test('parsePixellabInitJson flat object maps to animState with whitelisted fields', () => {
  const result = parsePixellabInitJson(JSON.stringify({
    animId: 'walk_01', dir: 'S', label: '步行', rotation: 0, cameraHeight: 90,
  }));
  assert.deepEqual(result, {
    animState: { animId: 'walk_01', dir: 'S', label: '步行', rotation: 0, cameraHeight: 90 },
  });
});

test('parsePixellabInitJson drops unknown fields and coerces numeric strings', () => {
  const result = parsePixellabInitJson('{"animId":"run_02","foo":"bar","rotation":"45","cameraHeight":"120"}');
  assert.deepEqual(result, {
    animState: { animId: 'run_02', rotation: 45, cameraHeight: 120 },
  });
});

test('parsePixellabInitJson nested selection and queue {items:[...]}', () => {
  const json = JSON.stringify({
    selection: { animId: 'jump_03', dir: 'N' },
    queue: { items: [{ animId: 'jump_03' }, { animId: 'walk_01' }] },
  });
  const result = parsePixellabInitJson(json);
  assert.deepEqual(result, {
    animState: { animId: 'jump_03', dir: 'N' },
    animQueue: { items: [{ animId: 'jump_03' }, { animId: 'walk_01' }] },
  });
});

test('parsePixellabInitJson accepts bare array queue without selection', () => {
  const result = parsePixellabInitJson('{"queue":[{"animId":"x"}]}');
  assert.deepEqual(result, { animQueue: { items: [{ animId: 'x' }] } });
});

test('parsePixellabInitJson returns error for empty or non-string input', () => {
  assert.equal(parsePixellabInitJson('').error, '初始化参数为空');
  assert.equal(parsePixellabInitJson('   ').error, '初始化参数为空');
  assert.equal(parsePixellabInitJson(null).error, '初始化参数为空');
});

test('parsePixellabInitJson returns error for invalid JSON syntax', () => {
  assert.equal(parsePixellabInitJson('{"animId":').error, '初始化参数不是合法 JSON');
  assert.equal(parsePixellabInitJson('not json').error, '初始化参数不是合法 JSON');
});

test('parsePixellabInitJson returns error for top-level array or scalar', () => {
  assert.equal(parsePixellabInitJson('[1,2]').error, '初始化参数必须是 JSON 对象');
  assert.equal(parsePixellabInitJson('42').error, '初始化参数必须是 JSON 对象');
});

test('parsePixellabInitJson returns error when no effective fields', () => {
  assert.ok(parsePixellabInitJson('{"foo":1}').error.includes('缺少有效字段'));
  assert.ok(parsePixellabInitJson('{"dir":"S"}').error.includes('缺少有效字段'));
});

test('parsePixellabInitJson returns error when explicit selection lacks animId', () => {
  assert.ok(parsePixellabInitJson('{"selection":{"dir":"S"}}').error.includes('selection 缺少 animId'));
});

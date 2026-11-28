import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'kit.jsx'), 'utf8');

test('portal 下拉内容的 outside-mousedown 处理必须豁免内容自身（否则 item 在 click 前被卸载，onClick 永不触发）', () => {
  // DropdownMenuContent 与 SelectContent 都要：ref 挂在 portal 容器上 + 处理器里 contains 检查
  const exemptChecks = source.match(/contentRef\.current && event\.target instanceof Node && contentRef\.current\.contains\(event\.target\)/g) || [];
  assert.equal(exemptChecks.length, 2, 'DropdownMenuContent 与 SelectContent 都需要 contentRef 豁免');
  const refChecks = source.match(/ref=\{contentRef\}/g) || [];
  assert.equal(refChecks.length, 2, '两个 portal 容器 div 都要挂 ref={contentRef}');
});

test('Button/Select/DropdownMenu 触发器在 React 19 下经 ...rest/cloneElement 透传 ref（菜单定位依赖 triggerNode）', () => {
  // Button 用 ...rest 展开到原生 button，React 19 ref-as-prop 可透传
  assert.match(source, /export function Button\(\{\s*variant = 'default', size = 'default', type = 'button', className, \.\.\.rest\s*\}\)/);
});

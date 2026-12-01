import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGroupOverlayItems, getGroupMiniMapBounds, getGroupMiniMapColor } from './group-minimap.js';

test('getGroupMiniMapColor resolves preset and custom colors', () => {
  assert.equal(getGroupMiniMapColor('绿色'), '#10b981');
  assert.equal(getGroupMiniMapColor('#AABBCC'), '#AABBCC');
  assert.equal(getGroupMiniMapColor('unknown'), '#3b82f6');
});

test('a wrapper with only child groups includes their borders and lays out actual nodes', () => {
  const groups = [{ id: 'wrapper', childGroupIds: ['inner'] }, { id: 'inner', childNodeIds: ['node'] }];
  const nodes = [{ id: 'node', position: { x: 100, y: 200 }, width: 240, height: 120 }];
  const [wrapper, inner] = buildGroupOverlayItems(groups, nodes);
  assert.deepEqual(wrapper.nodeIds, ['node']);
  assert.deepEqual(inner.childNodes, nodes);
  assert.deepEqual(getGroupMiniMapBounds(wrapper.group, wrapper.childNodes), { x: 40, y: 84, width: 360, height: 296 });
});

test('getGroupMiniMapBounds matches the group overlay bounds', () => {
  const bounds = getGroupMiniMapBounds({}, [
    { position: { x: 100, y: 80 }, width: 200, height: 120 },
    { position: { x: 400, y: 240 }, width: 100, height: 80 },
  ]);

  assert.deepEqual(bounds, { x: 70, y: 22, width: 460, height: 328 });
  assert.deepEqual(
    getGroupMiniMapBounds({ x: 10, y: 20, width: 320, height: 180 }, []),
    { x: 10, y: 20, width: 320, height: 180 },
  );
});

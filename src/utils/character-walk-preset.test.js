import test from 'node:test';
import assert from 'node:assert/strict';
import { NODE_TYPES } from './constants.js';
import { CHARACTER_WALK_PRESET } from './character-walk-preset.js';
import { branchHandle, fieldHandle, PREFERRED_INPUT } from './canvas-variables.js';
import { getConnectionTargets, getNodeEffectiveOutputType } from './connection-targets.js';
import { computeInputImages, computeInputTexts, computeInputVideos, resolveVariableOutputs } from './input-images.js';
import { instantiatePreset } from './node-preset.js';
import { ACTION_LISTS, ACTION_LIST_OPTIONS, buildActionQueue, WALK_CAMERA_OPTIONS } from './pixellab-anim.js';

test('walk preset forwards the character and switches exactly one camera branch', () => {
  let id = 0;
  const { nodes, edges } = instantiatePreset(CHARACTER_WALK_PRESET, { genId: () => `id-${++id}` });
  const byType = Object.fromEntries(nodes.map((node) => [node.type, node]));
  const source = byType.inputSource;
  const selector = byType.selector;
  const preview = byType.pixellabAnim;
  const table = byType.actionTable;
  source.data.inputFields = source.data.inputFields.map((field) => field.type === 'image' ? { ...field, value: '/character.png' } : field);
  assert.equal(getNodeEffectiveOutputType(source, fieldHandle('character')), 'image');
  assert.equal(getNodeEffectiveOutputType(source, fieldHandle('view')), 'text');
  assert.deepEqual(computeInputImages(nodes, edges).get(table.id).images, ['/character.png']);

  const backup = { id: 'backup', type: NODE_TYPES.text, data: { output: { text: '<p>89</p>' } } };
  nodes.push(backup);
  const backupEdge = { source: backup.id, target: selector.id, data: { inputType: 'text' } };
  edges.push(backupEdge);
  preview.data.output = { videos: ['/for-89.mp4'], actionPresetTilt: 89 };
  const tilt = () => computeInputTexts(nodes, edges).get(preview.id)?.cameraTilt;
  assert.equal(tilt(), '89');
  assert.deepEqual(computeInputVideos(nodes, edges).get(table.id).videos, ['/for-89.mp4']);
  source.data.inputFields = source.data.inputFields.map((field) => field.id === 'view' ? { ...field, value: '35.26' } : field);
  assert.equal(tilt(), '35.26');
  assert.deepEqual(computeInputVideos(nodes, edges).get(table.id).videos, []);
  selector.data.selectorField = { ...selector.data.selectorField, value: '0' };
  assert.equal(tilt(), '0');
  const { outputs } = resolveVariableOutputs(nodes, edges);
  assert.deepEqual(edges.filter((edge) => edge.source === selector.id && outputs.get(edge)).map((edge) => edge.sourceHandle), [branchHandle('0')]);
  const preferredEdge = edges.find((edge) => edge.target === selector.id && edge.targetHandle === PREFERRED_INPUT);
  selector.data.selectorField.value = '';
  preferredEdge.data = { ...preferredEdge.data, enabled: false };
  assert.equal(tilt(), '89');
  backupEdge.data.enabled = false;
  assert.equal(tilt(), undefined);
});

test('selector follows a media backup chain and skips a cycle', () => {
  const image = '/upstream.png';
  const nodes = [
    { id: 'selector', type: NODE_TYPES.selector, data: { selectorField: { type: 'image', value: '' } } },
    { id: 'cycle', type: NODE_TYPES.selector, data: { selectorField: { type: 'image' } } },
    { id: 'producer', type: NODE_TYPES.editImage, data: { output: { images: [image], resources: [{ url: image, thumb: '/thumb.png' }] } } },
    { id: 'display', type: NODE_TYPES.imageDisplay, data: { images: ['/stale.png'] } },
    { id: 'consumer', type: NODE_TYPES.editImage },
  ];
  const edge = (source, target) => ({ source, target, data: { inputType: 'image', inputTarget: 'images' } });
  const edges = [edge('cycle', 'selector'), edge('selector', 'cycle'), edge('producer', 'display'), edge('display', 'selector'), edge('selector', 'consumer')];
  const input = () => computeInputImages(nodes, edges).get('consumer');
  assert.deepEqual(input().images, [image]);
  assert.equal(input().resources[0].thumb, '/thumb.png');
  edges[3].data.enabled = false;
  assert.deepEqual(input().images, []);
  nodes[0].data.selectorField.value = '/manual.png';
  assert.deepEqual(input().images, ['/manual.png']);
});

test('walk queue keeps the center front-facing and preserves action metadata down the preset', () => {
  for (const { value } of WALK_CAMERA_OPTIONS) {
    const { animQueue: { items } } = buildActionQueue('walk9x9', value);
    assert.deepEqual(items.map(({ rotation }) => rotation), [225, 180, 135, 270, 0, 90, 315, 0, 45]);
    assert.ok(items.every(({ dir, cameraHeight }, index) => dir === 'south'
      && Math.abs(cameraHeight + 20 - (index === 4 ? 0 : Number(value))) < 0.0001));
  }
  const { nodes: template, edges } = CHARACTER_WALK_PRESET;
  const actions = [{ video: '/walk.webm', name: 'Walk', note: '', facingDegrees: 0, cameraTiltDegrees: 35.26 }];
  const nodes = template.map((node) => {
    if (node.type === NODE_TYPES.pixellabAnim) return { ...node, data: { output: { videos: ['/walk.webm'], actions } } };
    if (node.type === NODE_TYPES.actionTable) return { ...node, data: { output: { video: '/grid.mp4' } } };
    if (node.type === NODE_TYPES.gridCutStudio) return { ...node, data: { output: { videos: ['/slice.mp4'] } } };
    return node;
  });
  const videoInputs = computeInputVideos(nodes, edges);
  assert.deepEqual(videoInputs.get(NODE_TYPES.actionTable).actions, actions);
  assert.deepEqual(videoInputs.get(NODE_TYPES.gridCutStudio).videos, ['/grid.mp4']);
  assert.deepEqual(videoInputs.get(NODE_TYPES.frameEditor).videos, ['/slice.mp4']);
  // animPreset 数组标记：无标记（未挂预设）时动作列表/俯角字段隐藏；挂任一列表 id 时全部可见。
  const schema = [
    { key: 'initJson', type: 'textarea' },
    { key: 'actionList', type: 'text', animPreset: ['walk9x9', 'jrpg9'] },
    { key: 'cameraTilt', type: 'text', animPreset: ['walk9x9', 'jrpg9'] },
  ];
  assert.deepEqual(getConnectionTargets('text', NODE_TYPES.pixellabAnim, schema, 'text').targets.map(({ id }) => id), ['initJson']);
  assert.deepEqual(getConnectionTargets('text', NODE_TYPES.pixellabAnim, schema, 'text', { animPreset: 'jrpg9' }).targets.map(({ id }) => id), ['initJson', 'actionList', 'cameraTilt']);
});

test('action list select feeds the preview text input and the JRPG queue maps 9 preset motions', () => {
  let id = 0;
  const { nodes, edges } = instantiatePreset(CHARACTER_WALK_PRESET, { genId: () => `id-${++id}` });
  const byType = Object.fromEntries(nodes.map((node) => [node.type, node]));
  const source = byType.inputSource;
  const preview = byType.pixellabAnim;
  const listField = source.data.inputFields.find((field) => field.id === 'actionList');
  assert.equal(listField.type, 'select');
  assert.equal(listField.value, 'walk9x9');
  assert.deepEqual(listField.options, ACTION_LIST_OPTIONS);
  const listEdge = edges.find((edge) => edge.source === source.id && edge.target === preview.id
    && edge.data?.inputType === 'text' && edge.data?.inputTarget === 'actionList');
  assert.ok(listEdge, 'inputSource 应有 actionList → pixellabAnim 的 text 连线');
  assert.equal(computeInputTexts(nodes, edges).get(preview.id)?.actionList, 'walk9x9');

  const jrpg = buildActionQueue('jrpg9', '37.5');
  assert.deepEqual(jrpg.animQueue.items.map(({ id: animId, dir, rotation }) => [animId, dir, rotation]), [
    ['breathing-idle', 'south', 0], ['guard-hold', 'south', 0], ['staff-spell-cast', 'south', 0],
    ['taking-punch', 'south', 0], ['sword-three-combo', 'south', 0], ['cheer-jump', 'south', 0],
    ['walk', 'south', 0], ['two-footed-jump', 'south', 0], ['falling-back-death', 'south', 0],
  ]);
  assert.ok(jrpg.animQueue.items.every(({ cameraHeight }, index) => (
    index === 4 ? cameraHeight === -20 : Math.abs(cameraHeight - 17.5) < 0.0001
  )));
  assert.equal(jrpg.animState.animId, 'sword-three-combo');
  assert.equal(jrpg.animState.label, 'Sword 3-Hit Combo');
  assert.equal(jrpg.tilt, 37.5);
  assert.equal(buildActionQueue('nope'), null);
  assert.equal(ACTION_LISTS.jrpg9.motions.length, 9);
});

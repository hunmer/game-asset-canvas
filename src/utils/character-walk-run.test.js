import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTER_WALK_PRESET } from './character-walk-preset.js';
import { characterWalkCheckpointKey, executeCharacterWalk, resolveCharacterWalkRun } from './character-walk-run.js';
import { applyAssetToInputSource, applyAssetToNodeStates, countManualImageSlots } from './group-execution.js';

function setup() {
  const { nodes, edges } = structuredClone(CHARACTER_WALK_PRESET);
  nodes.find(({ type }) => type === 'inputSource').data.inputFields[0].value = '/role.png';
  return { nodes, edges, plan: resolveCharacterWalkRun(nodes, edges, 'inputSource') };
}

test('分组素材实例为输入源提供各自的角色图，并保留手动角色图及动作选项', () => {
  const { nodes, edges, plan } = setup();
  const source = nodes.find(({ type }) => type === 'inputSource');
  const sourceIds = [source.id];
  const template = { [source.id]: source.data };
  assert.equal(countManualImageSlots(nodes, edges, sourceIds), 1);

  const first = applyAssetToNodeStates(template, nodes, edges, sourceIds, '/asset-a.png');
  const second = applyAssetToNodeStates(template, nodes, edges, sourceIds, '/asset-b.png');
  const restored = applyAssetToInputSource(source.data, '/asset-a.png');
  assert.deepEqual(restored.inputFields, source.data.inputFields);
  assert.equal(applyAssetToInputSource(restored, '/asset-a.png'), restored);

  for (const [data, expectedImage] of [
    [first[source.id], '/asset-a.png'], [second[source.id], '/asset-b.png'],
    [restored, '/asset-a.png'], [source.data, '/role.png'],
  ]) {
    const graph = nodes.map((node) => node.id === source.id ? { ...node, data } : node);
    const run = resolveCharacterWalkRun(graph, edges, source.id);
    assert.equal(run.character, expectedImage);
    assert.equal(run.walk.listId, plan.walk.listId);
  }
});

test('旧预设可自动发现连线，视角覆盖和断点校验随输入更新', () => {
  const { nodes, edges, plan } = setup();
  nodes.find(({ type }) => type === 'selector').data.selectorField.value = '0';
  const flat = resolveCharacterWalkRun(nodes, edges, 'inputSource');
  assert.equal(flat.walk.tilt, 0);
  assert.notEqual(characterWalkCheckpointKey(plan, 'wf'), characterWalkCheckpointKey(flat, 'wf'));
  assert.notEqual(characterWalkCheckpointKey(plan, 'wf'), characterWalkCheckpointKey(plan, 'other'));
  const cutEdge = edges.find(({ target }) => target === 'frameEditor');
  cutEdge.data.enabled = false;
  assert.throws(() => resolveCharacterWalkRun(nodes, edges, 'inputSource'), /检查各节点间的连线/);
});

test('动作列表切换为 JRPG 常见动作后按 jrpg9 队列运行', () => {
  const { nodes, edges, plan } = setup();
  assert.equal(plan.walk.listId, 'walk9x9');
  const source = nodes.find(({ type }) => type === 'inputSource');
  source.data.inputFields = source.data.inputFields.map((field) => field.id === 'actionList'
    ? { ...field, value: 'jrpg9' } : field);
  const jrpg = resolveCharacterWalkRun(nodes, edges, 'inputSource');
  assert.equal(jrpg.walk.listId, 'jrpg9');
  assert.equal(jrpg.walk.animQueue.items[4].id, 'sword-three-combo');
  assert.equal(jrpg.walk.animState.label, 'Sword 3-Hit Combo');
  assert.equal(jrpg.walk.tilt, plan.walk.tilt);
  assert.notEqual(characterWalkCheckpointKey(plan, 'wf'), characterWalkCheckpointKey(jrpg, 'wf'));
  // 非法列表 id 给出可读错误
  source.data.inputFields = source.data.inputFields.map((field) => field.id === 'actionList'
    ? { ...field, value: 'nope' } : field);
  assert.throws(() => resolveCharacterWalkRun(nodes, edges, 'inputSource'), /未知动作列表/);
});

test('一次运行写回九向预览、动作表、九段切片和九张精灵图', async () => {
  const { plan } = setup();
  const calls = [];
  const actions = plan.walk.animQueue.items.map(({ rotation, cameraHeight }, index) => ({
    name: 'Walk', note: '', video: `/walk-${index}.webm`, facingDegrees: rotation, cameraTiltDegrees: cameraHeight + 20,
  }));
  const videos = actions.map((_, index) => `/slice-${index}.mp4`);
  const expectedSheets = actions.map((_, index) => ({ name: `walk-${index}.png`, url: `/walk-${index}.png`, size: 18 }));
  const patches = new Map();
  let checkpoint;
  const deps = {
    signal: new AbortController().signal,
    media: {
      renderActions: async () => { calls.push('render'); return actions; },
      stitchActions: async (input, grid) => {
        calls.push('stitch');
        assert.deepEqual(input, actions);
        assert.equal(grid.columns * grid.rows, 9);
        return { url: '/reference.mp4', slots: actions.map((_, index) => index) };
      },
      splitGrid: async (video, grid, inset) => {
        calls.push('split');
        assert.equal(video, '/generated.mp4');
        assert.equal(inset, 4);
        return { videos, duration: 5 };
      },
      exportSheets: async ({ videos: input }, grid, signal, progress) => {
        calls.push('sheets');
        assert.deepEqual(input, videos);
        progress(9, 9);
        return expectedSheets;
      },
    },
    generate: async (nodeId, input) => {
      calls.push('generate');
      assert.equal(nodeId, 'actionTable');
      assert.deepEqual([input.images, input.videos], [['/role.png'], ['/reference.mp4']]);
      assert.match(input.prompt, /第二行第二格（正中）[^\n]*角色朝向 0°、镜头平视 0°/);
      return '/generated.mp4';
    },
    update: (id, patch) => {
      const previous = patches.get(id) || {};
      patches.set(id, { ...previous, ...(typeof patch === 'function' ? patch(previous) : patch) });
    },
    progress: () => {},
    saveCheckpoint: (value) => { checkpoint = value; },
  };
  const failExport = { ...deps.media, exportSheets: async () => { throw new Error('PNG 写入失败'); } };
  await assert.rejects(executeCharacterWalk(plan, { ...deps, media: failExport }), /PNG 写入失败/);
  assert.deepEqual(calls, ['render', 'stitch', 'generate', 'split']);
  assert.equal(patches.has('frameEditor'), false);
  const sheets = await executeCharacterWalk(plan, { ...deps, checkpoint });
  assert.deepEqual(calls, ['render', 'stitch', 'generate', 'split', 'sheets']);
  assert.deepEqual(sheets, expectedSheets);
  assert.equal(patches.get('actionTable').output.video, '/generated.mp4');
  assert.deepEqual(patches.get('gridCutStudio').output.videos, videos);
  assert.deepEqual(patches.get('frameEditor').output.images, expectedSheets.map(({ url }) => url));
});

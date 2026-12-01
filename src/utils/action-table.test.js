import test from 'node:test';
import assert from 'node:assert/strict';
import { actionPromptToHtml, buildActionTablePrompt } from './action-table.js';
import { NODE_TYPES } from './constants.js';
import {
  CONNECTION_INPUT_TYPES, getNodeOutputType, getNodeEffectiveOutputType, getConnectionTargetsForInputType,
} from './connection-targets.js';
import { computeInputVideos } from './input-images.js';

test('action prompt uses edited annotations in the exported grid positions', () => {
  const actions = [
    { name: '行走', note: '朝镜头慢走' },
    { name: '欢呼', note: '原地跳起，双臂上举', facingDegrees: 0, cameraTiltDegrees: 30 },
  ];
  const prompt = buildActionTablePrompt(actions, [1, null, null, null, null, null, null, null, 0]);

  assert.match(prompt, /@视频1.*@图片1/);
  assert.match(prompt, /第一行第一格（左上）：欢呼，原地跳起，双臂上举，动作角度：角色朝向 0°、镜头俯视 30°；/);
  assert.match(prompt, /第一行第二格（中上）：留空，保持纯绿幕。/);
  assert.match(prompt, /第三行第三格（右下）：行走，朝镜头慢走；$/);
  assert.equal(actionPromptToHtml('A&B\n<动作>'), '<p>A&amp;B</p><p>&lt;动作&gt;</p>');
});

test('the action table forwards the generated video instead of the stitched reference', () => {
  assert.equal(getNodeOutputType(NODE_TYPES.actionTable), CONNECTION_INPUT_TYPES.video);
  const nodes = [
    { id: 'table', type: NODE_TYPES.actionTable, data: {
      actionReference: { url: '/reference.mp4' },
      output: { video: '/generated.mp4', videos: ['/generated.mp4'] },
    } },
    { id: 'result', type: NODE_TYPES.videoDisplay, data: {} },
  ];
  const edges = [{ source: 'table', target: 'result', data: { inputType: CONNECTION_INPUT_TYPES.video } }];
  assert.deepEqual(computeInputVideos(nodes, edges).get('result').videos, ['/generated.mp4']);
});

test('pixellab anim exported videos feed the action table as derived input (connection + derivation)', () => {
  // 双产出口径（对称 gridCutStudio）：导出动作视频后按视频输出（可连动作表），否则保持图片口径
  assert.equal(
    getNodeEffectiveOutputType({ type: NODE_TYPES.pixellabAnim, data: { output: { videos: ['/walk.mp4'] } } }),
    CONNECTION_INPUT_TYPES.video,
  );
  assert.equal(
    getNodeEffectiveOutputType({ type: NODE_TYPES.pixellabAnim, data: { output: { images: [] } } }),
    CONNECTION_INPUT_TYPES.image,
  );
  // 动作表是视频接收节点：视频源可连入（输入位 videos）
  assert.deepEqual(
    getConnectionTargetsForInputType(CONNECTION_INPUT_TYPES.video, NODE_TYPES.actionTable),
    { inputType: CONNECTION_INPUT_TYPES.video, targets: [{ id: 'videos', label: '输入视频', description: '作为节点的视频输入' }] },
  );
  // 上游 pixellabAnim 导出视频 → video 边 → actionTable 派生（组件内映射为动作行，手动 actions 优先）
  const nodes = [
    { id: 'anim', type: NODE_TYPES.pixellabAnim, data: { output: { videos: ['/idle.mp4', '/walk.mp4'] } } },
    { id: 'table', type: NODE_TYPES.actionTable, data: { actions: [] } },
  ];
  const edges = [{ source: 'anim', target: 'table', data: { inputType: CONNECTION_INPUT_TYPES.video } }];
  assert.deepEqual(computeInputVideos(nodes, edges).get('table'), { videos: ['/idle.mp4', '/walk.mp4'], isDisplay: false });
});

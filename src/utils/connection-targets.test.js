import test from 'node:test';
import assert from 'node:assert/strict';
import { NODE_TYPES } from './constants.js';
import {
  CONNECTION_INPUT_TYPES, DEFAULT_FILE_UPLOAD_TARGET, getConnectionTargets,
  getConnectionTargetsByInputType, getConnectionTargetsForInputType,
  extractTemplateVariables, getFileUploadTargets, getTextInputTargets,
  sampleOutputSources, hasNodeOutputCandidate, getNodeOutputCandidates, resolveFileUploadTarget, withTextTargetVariables,
} from './connection-targets.js';

test('edit image exposes both regular image and mask connection targets', () => {
  assert.deepEqual(
    getFileUploadTargets(NODE_TYPES.editImage).map((target) => target.id),
    ['images', 'mask'],
  );
});

test('single-upload nodes and invalid persisted targets fall back to regular images', () => {
  assert.deepEqual(getFileUploadTargets(NODE_TYPES.imageProcess).map((target) => target.id), ['images']);
  assert.equal(resolveFileUploadTarget(NODE_TYPES.editImage, 'unknown'), DEFAULT_FILE_UPLOAD_TARGET);
});

test('text products discover text fields from the target node schema', () => {
  const schema = [
    { key: 'prompt', label: '提示词', type: 'text', description: '生成内容' },
    { key: 'model', label: '模型', type: 'select' },
    { key: 'fileName', label: '文件名', type: 'text' },
  ];

  assert.deepEqual(getTextInputTargets(schema).map((target) => target.id), ['prompt', 'fileName']);
  assert.deepEqual(getConnectionTargets(NODE_TYPES.text, NODE_TYPES.textToImage, schema), {
    inputType: CONNECTION_INPUT_TYPES.text,
    targets: [
      { id: 'prompt', label: '提示词', description: '生成内容' },
      { id: 'fileName', label: '文件名', description: '写入「文件名」文本输入' },
    ],
  });
});

test('text targets expose unique template variables from plain text or html values', () => {
  assert.deepEqual(
    extractTemplateVariables('<p>让 {角色} 使用 {武器}，保持 {角色}</p>'),
    ['角色', '武器'],
  );
  assert.deepEqual(extractTemplateVariables('忽略 {two words} 和 {}'), []);
  assert.deepEqual(extractTemplateVariables('{"prompt":"value"}'), []);
  assert.deepEqual(withTextTargetVariables(
    [{ id: 'prompt', label: '提示词' }, { id: 'fileName', label: '文件名' }],
    { prompt: '生成 {subject}', fileName: 'hero.png' },
  ), [
    { id: 'prompt', label: '提示词', variables: ['subject'] },
    { id: 'fileName', label: '文件名', variables: [] },
  ]);
});

test('reverse-prompt nodes use text targets while image products keep upload targets', () => {
  const schema = [{ key: 'prompt', label: '提示词', type: 'text' }];
  assert.equal(
    getConnectionTargets(NODE_TYPES.promptReverse, NODE_TYPES.textToImage, schema).inputType,
    CONNECTION_INPUT_TYPES.text,
  );
  assert.deepEqual(
    getConnectionTargets(NODE_TYPES.textToImage, NODE_TYPES.editImage, schema),
    {
      inputType: CONNECTION_INPUT_TYPES.image,
      targets: getFileUploadTargets(NODE_TYPES.editImage),
    },
  );
});

test('media display nodes expose media-specific connection targets', () => {
  assert.deepEqual(getConnectionTargets(NODE_TYPES.videoDisplay, NODE_TYPES.frameEditor), {
    inputType: CONNECTION_INPUT_TYPES.video,
    targets: [{ id: 'videos', label: '输入视频', description: '作为节点的视频输入' }],
  });
  assert.deepEqual(getConnectionTargets(NODE_TYPES.audioDisplay, NODE_TYPES.audioDisplay), {
    inputType: CONNECTION_INPUT_TYPES.audio,
    targets: [{ id: 'audios', label: '输入音频', description: '作为节点的音频输入' }],
  });
});

test('pixellab anim preview accepts upstream image connections (topology only, no param consumption)', () => {
  // 动作模板预览节点支持连线（与 actionTable 同构先例）：图片产出节点可连入；
  // 节点本身不消费输入参数，连线仅建立拓扑，派生输入只进展示层。
  assert.deepEqual(getConnectionTargets(NODE_TYPES.textToImage, NODE_TYPES.pixellabAnim), {
    inputType: CONNECTION_INPUT_TYPES.image,
    targets: getFileUploadTargets(NODE_TYPES.pixellabAnim),
  });
  // 作为 source：导出产出按 image 口径（output.images 序列帧/精灵图）供下游连接
  assert.equal(
    getConnectionTargets(NODE_TYPES.pixellabAnim, NODE_TYPES.imageDisplay).inputType,
    CONNECTION_INPUT_TYPES.image,
  );
  // 输入源选择对话框（UploadSection「从画布节点选择输入」）与拖线口径一致
  const nodes = [{ id: 'gen', type: NODE_TYPES.textToImage, data: {} }];
  assert.deepEqual(
    getNodeOutputCandidates(nodes, 'self', NODE_TYPES.pixellabAnim).map((c) => c.id),
    ['gen'],
  );
});

test('pixellab anim preview accepts upstream text json connections (init params injection)', () => {
  // 文本 JSON 初始化参数：上游 text 节点（output.text）连线注入 initJson，
  // 解析（parsePixellabInitJson）为播放器初始 animState/animQueue。
  // schema 与 PixellabAnimNode.PARAMS_SCHEMA 同构（组件 import 链含宿主依赖，node:test 下用副本）：
  const pixellabAnimParams = [
    {
      key: 'initJson', label: '初始化参数（JSON）', type: 'textarea', required: false,
      description: '连线上游文本节点自动注入，也可手动填写。',
    },
  ];
  // text 源 → initJson 文本输入位（inputType 由 source 决定，与 image 白名单注册并存不冲突）
  assert.deepEqual(getConnectionTargets(NODE_TYPES.text, NODE_TYPES.pixellabAnim, pixellabAnimParams), {
    inputType: CONNECTION_INPUT_TYPES.text,
    targets: getTextInputTargets(pixellabAnimParams),
  });
  // promptReverse（另一个 text 源）同口径
  assert.equal(
    getConnectionTargets(NODE_TYPES.promptReverse, NODE_TYPES.pixellabAnim, pixellabAnimParams).inputType,
    CONNECTION_INPUT_TYPES.text,
  );
  // textarea 字段被 getTextInputTargets 认作文本输入位
  assert.deepEqual(getTextInputTargets(pixellabAnimParams).map((t) => t.id), ['initJson']);
});

test('explicit storyboard asset types only expose compatible target inputs', () => {
  assert.deepEqual(
    getConnectionTargetsForInputType(CONNECTION_INPUT_TYPES.video, NODE_TYPES.editImage),
    { inputType: CONNECTION_INPUT_TYPES.video, targets: [] },
  );
  assert.deepEqual(
    getConnectionTargetsForInputType(CONNECTION_INPUT_TYPES.image, NODE_TYPES.videoGenerator),
    { inputType: CONNECTION_INPUT_TYPES.image, targets: getFileUploadTargets(NODE_TYPES.videoGenerator) },
  );
  assert.deepEqual(
    getConnectionTargets(NODE_TYPES.storyboard, NODE_TYPES.frameEditor, [], CONNECTION_INPUT_TYPES.video),
    {
      inputType: CONNECTION_INPUT_TYPES.video,
      targets: [{ id: 'videos', label: '输入视频', description: '作为节点的视频输入' }],
    },
  );
  assert.deepEqual(
    getConnectionTargetsByInputType(['image', 'video', 'audio', 'video'], NODE_TYPES.videoGenerator),
    {
      image: getFileUploadTargets(NODE_TYPES.videoGenerator),
      video: [{ id: 'videos', label: '输入视频', description: '作为节点的视频输入' }],
      audio: [],
    },
  );
});

test('output candidates keep hand-drag compatibility and exclude the node itself', () => {
  const nodes = [
    { id: 'self', type: NODE_TYPES.imageDisplay, data: {} },
    { id: 'gen', type: NODE_TYPES.textToImage, data: { title: '生成器' } },
    { id: 'writer', type: NODE_TYPES.text, data: {} },
    { id: 'note', type: NODE_TYPES.note, data: {} },
  ];
  // imageDisplay 自身也是 image 产出，但必须排除；text 节点对无文本输入位的节点不兼容；
  // note 类型矩阵归 image 产出（与手工拖线判定一致），无产出仍可作为候选（预连）
  assert.deepEqual(
    getNodeOutputCandidates(nodes, 'self', NODE_TYPES.imageDisplay).map((candidate) => candidate.id),
    ['gen', 'note'],
  );
  assert.equal(getNodeOutputCandidates(null, 'self', NODE_TYPES.imageDisplay).length, 0);
  assert.equal(getNodeOutputCandidates(nodes, 'self', null).length, 0);
});

test('output candidates carry output summaries matching the connection derivation', () => {
  const nodes = [
    {
      id: 'images',
      type: NODE_TYPES.textToImage,
      data: {
        output: {
          images: ['a.png', 'b.png'],
          resources: [{ url: 'a.png', thumb: 'a-thumb.jpg' }, { url: 'b.png', thumb: 'b-thumb.jpg' }],
        },
      },
    },
    {
      id: 'empty',
      type: NODE_TYPES.imageDisplay,
      data: { output: {} },
    },
  ];
  const [first, second] = getNodeOutputCandidates(nodes, 'self', NODE_TYPES.editImage);
  assert.equal(first.id, 'images');
  assert.equal(first.inputType, CONNECTION_INPUT_TYPES.image);
  assert.equal(first.count, 2);
  assert.equal(first.thumb, 'a-thumb.jpg');
  // 无产出节点仍是候选（允许预连，与拖线行为一致）
  assert.equal(second.id, 'empty');
  assert.equal(second.count, 0);
  assert.equal(second.thumb, null);
});

test('text and media candidates follow the same input-type matrix', () => {
  const nodes = [
    {
      id: 'writer',
      type: NODE_TYPES.text,
      data: { output: { text: '<p>让 {角色} 使用一把很长的武器描述文本</p>' } },
    },
    { id: 'clip', type: NODE_TYPES.videoDisplay, data: { output: { videos: ['v1.mp4'] } } },
    { id: 'voice', type: NODE_TYPES.audioDisplay, data: { output: { audio: 'a1.mp3' } } },
  ];
  const schema = [{ key: 'prompt', label: '提示词', type: 'text' }];
  // 文本节点候选 + 文本预览（HTML 去标签）
  const textCandidates = getNodeOutputCandidates(nodes, 'self', NODE_TYPES.textToImage, schema);
  assert.deepEqual(textCandidates.map((candidate) => candidate.id), ['writer']);
  assert.equal(textCandidates[0].inputType, CONNECTION_INPUT_TYPES.text);
  assert.ok(textCandidates[0].textPreview.includes('让 {角色}'));
  // frameEditor 只认视频产出；audioDisplay 不在其输入矩阵内
  const videoCandidates = getNodeOutputCandidates(nodes, 'self', NODE_TYPES.frameEditor);
  assert.deepEqual(videoCandidates.map((candidate) => candidate.id), ['clip']);
  assert.equal(videoCandidates[0].count, 1);
  // audioDisplay 输入位在 audioDisplay 类型上
  const audioCandidates = getNodeOutputCandidates(nodes, 'self', NODE_TYPES.audioDisplay);
  assert.deepEqual(audioCandidates.map((candidate) => candidate.id), ['voice']);
  assert.equal(audioCandidates[0].inputType, CONNECTION_INPUT_TYPES.audio);
});

test('关闭选择器时跳过自身，找到可连节点后停止扫描且不读取摘要', () => {
  const self = { id: 'self', type: NODE_TYPES.editImage };
  assert.equal(hasNodeOutputCandidate([self], self.id, self.type), false);
  const source = { id: 'source', type: NODE_TYPES.imageDisplay,
    data: { get output() { throw new Error('不应生成摘要'); } } };
  const tail = { get id() { throw new Error('不应继续扫描'); } };
  assert.equal(hasNodeOutputCandidate([self, source, tail], self.id, self.type), true);
});

test('大图的来源样本与完整候选入口一致，排除自身且保留动态视频类型', () => {
  const nodes = Array.from({ length: 500 }, (_, i) => ({ id: String(i), type: NODE_TYPES.imageDisplay }));
  const clip = { id: 'clip', type: NODE_TYPES.gridCutStudio, data: { output: { videos: ['v.mp4'] } } };
  nodes.push(clip, { id: 'text', type: NODE_TYPES.text }, { id: 'audio', type: NODE_TYPES.audioDisplay });
  const sample = sampleOutputSources(nodes);
  assert.equal(sample.length, 5);
  for (const id of ['0', '1', '499', 'audio', 'clip', 'text', 'draft']) {
    for (const type of [NODE_TYPES.audioDisplay, NODE_TYPES.frameEditor, NODE_TYPES.editImage, NODE_TYPES.textToImage]) {
      const schema = [{ key: 'prompt', label: '提示词', type: 'text' }];
      assert.equal(hasNodeOutputCandidate(sample, id, type, schema),
        getNodeOutputCandidates(nodes, id, type, schema).length > 0);
    }
  }
});

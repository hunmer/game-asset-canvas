import { NODE_TYPES, NODE_META, isImageProcessNodeType, IMAGE_RECEIVER_NODE_TYPE_SET } from './constants.js';
import { getSourceVariable, variableInputType } from './canvas-variables.js';
import { ACTION_LISTS } from './pixellab-anim.js';

export const CONNECTION_INPUT_TYPES = {
  image: 'image',
  text: 'text',
  video: 'video',
  audio: 'audio',
};

export const DEFAULT_FILE_UPLOAD_TARGET = 'images';

const DEFAULT_TARGETS = [
  { id: DEFAULT_FILE_UPLOAD_TARGET, label: '输入图片', description: '作为节点的常规图片输入' },
];

const TARGETS_BY_NODE_TYPE = {
  [NODE_TYPES.editImage]: [
    ...DEFAULT_TARGETS,
    { id: 'mask', label: '蒙版图片', description: '白色区域编辑，黑色区域保留' },
  ],
};

export function getFileUploadTargets(nodeType) {
  return TARGETS_BY_NODE_TYPE[nodeType] || DEFAULT_TARGETS;
}

export function resolveFileUploadTarget(nodeType, targetId) {
  const targets = getFileUploadTargets(nodeType);
  return targets.some((target) => target.id === targetId)
    ? targetId
    : DEFAULT_FILE_UPLOAD_TARGET;
}

const TEXT_OUTPUT_NODE_TYPES = new Set([
  NODE_TYPES.text,
  NODE_TYPES.promptReverse,
]);

const VIDEO_OUTPUT_NODE_TYPES = new Set([
  NODE_TYPES.actionTable,
  NODE_TYPES.videoGenerator,
  NODE_TYPES.videoDisplay,
]);

const AUDIO_OUTPUT_NODE_TYPES = new Set([
  NODE_TYPES.textToVoice,
  NODE_TYPES.audioDisplay,
]);

// 图片输入白名单：统一由 constants.js 的 IMAGE_RECEIVER_NODE_TYPES 注册表派生（单一来源，勿在此另建清单）。

const VIDEO_INPUT_NODE_TYPES = new Set([
  NODE_TYPES.videoDisplay,
  NODE_TYPES.videoGenerator,
  NODE_TYPES.frameEditor,
  // 网格拆分：视频也作为待拆分文件输入（编辑器内经 FFmpeg 画面裁切导出视频切片）
  NODE_TYPES.gridCutStudio,
  // 动作表：上游动作视频（如 pixellabAnim 导出）派生为动作行（ActionTableNode 展示层消费）
  NODE_TYPES.actionTable,
]);

const AUDIO_INPUT_NODE_TYPES = new Set([
  NODE_TYPES.audioDisplay,
]);

export function getTextInputTargets(paramsSchema = []) {
  return paramsSchema
    .filter((field) => field?.key && (field.type === 'text' || field.type === 'textarea'))
    .map((field) => ({
      id: field.key,
      label: field.label || field.key,
      description: field.description || `写入「${field.label || field.key}」文本输入`,
    }));
}

/** 提取纯文本或富文本字段里的 {变量} 占位符，按出现顺序去重。 */
export function extractTemplateVariables(value) {
  if (typeof value !== 'string' || !value) return [];
  const variables = [];
  const seen = new Set();
  for (const match of value.matchAll(/\{([A-Za-z0-9_.\-\u3400-\u9fff]+)\}/g)) {
    const name = match[1];
    if (seen.has(name)) continue;
    seen.add(name);
    variables.push(name);
  }
  return variables;
}

/** 给文本连接目标附加当前字段中可选的变量，供连接弹窗展示。 */
export function withTextTargetVariables(targets = [], params = {}) {
  return targets.map((target) => ({
    ...target,
    variables: extractTemplateVariables(params?.[target.id]),
  }));
}

export function getNodeOutputType(nodeType) {
  if (TEXT_OUTPUT_NODE_TYPES.has(nodeType)) return CONNECTION_INPUT_TYPES.text;
  if (VIDEO_OUTPUT_NODE_TYPES.has(nodeType)) return CONNECTION_INPUT_TYPES.video;
  if (AUDIO_OUTPUT_NODE_TYPES.has(nodeType)) return CONNECTION_INPUT_TYPES.audio;
  return CONNECTION_INPUT_TYPES.image;
}

/**
 * 节点实际产出类型：默认按节点类型（单产出）。
 * 例外——双产出节点（图片 output.images + 视频 output.videos）：
 * - gridCutStudio：图片切片 + 视频切片，有视频切片时按视频输出。
 * - pixellabAnim：序列帧/精灵图 + 动作视频（「导入到画布」按导出形态写入），
 *   有导出视频时按视频输出（可连动作表等视频下游）。先导出再连线即可选对类型。
 */
export function getNodeEffectiveOutputType(node, sourceHandle) {
  if (node?.type === NODE_TYPES.inputSource) {
    const field = getSourceVariable(node, sourceHandle);
    return field ? variableInputType(field.type) : null;
  }
  if (node?.type === NODE_TYPES.selector) return variableInputType(node.data?.selectorField?.type);
  if (node?.type === NODE_TYPES.gridCutStudio || node?.type === NODE_TYPES.pixellabAnim) {
    const videos = Array.isArray(node?.data?.output?.videos) ? node.data.output.videos : [];
    // 挂了九宫格动作列表预设（animPreset 为 ACTION_LISTS 键）的 pixellabAnim 默认按视频输出。
    const expectsVideos = node.type === NODE_TYPES.pixellabAnim && ACTION_LISTS[node.data?.animPreset]
      && !node.data?.output?.images?.length;
    return videos.length || expectsVideos ? CONNECTION_INPUT_TYPES.video : CONNECTION_INPUT_TYPES.image;
  }
  return getNodeOutputType(node?.type);
}

export function getConnectionTargetsForInputType(inputType, targetNodeType, targetParamsSchema = []) {
  if (!inputType) return { inputType, targets: [] };
  if (targetNodeType === NODE_TYPES.selector) {
    return { inputType, targets: [{ id: 'value', label: '选择器输入' }] };
  }
  return {
    inputType,
    targets: inputType === CONNECTION_INPUT_TYPES.text
      ? getTextInputTargets(targetParamsSchema)
      : inputType === CONNECTION_INPUT_TYPES.video
        ? (VIDEO_INPUT_NODE_TYPES.has(targetNodeType)
          ? [{ id: 'videos', label: '输入视频', description: '作为节点的视频输入' }]
          : [])
        : inputType === CONNECTION_INPUT_TYPES.audio
          ? (AUDIO_INPUT_NODE_TYPES.has(targetNodeType)
            ? [{ id: 'audios', label: '输入音频', description: '作为节点的音频输入' }]
            : [])
          : (IMAGE_RECEIVER_NODE_TYPE_SET.has(targetNodeType) || isImageProcessNodeType(targetNodeType)
            ? getFileUploadTargets(targetNodeType)
            : []),
  };
}

export function getConnectionTargets(sourceNodeType, targetNodeType, targetParamsSchema = [], inputTypeOverride = getNodeOutputType(sourceNodeType), targetData) {
  // animPreset 标记：字段只在节点 data.animPreset（动作列表 id）匹配时可见；数组表示任一匹配。
  const matchesPreset = (field) => !field.animPreset
    || (Array.isArray(field.animPreset) ? field.animPreset.includes(targetData?.animPreset)
      : field.animPreset === targetData?.animPreset);
  return getConnectionTargetsForInputType(
    inputTypeOverride,
    targetNodeType,
    targetParamsSchema.filter(matchesPreset),
  );
}

export function getConnectionTargetsByInputType(inputTypes, targetNodeType, targetParamsSchema = []) {
  return Object.fromEntries(Array.from(new Set(inputTypes || [])).map((inputType) => [
    inputType,
    getConnectionTargetsForInputType(inputType, targetNodeType, targetParamsSchema).targets,
  ]));
}

/**
 * 节点产出摘要（输入源选择对话框展示用，纯函数）。
 * 读取口径与连线派生一致：image=output.images、video=output.videos/video、audio=output.audios/audio、text=output.text。
 */
function summarizeNodeOutput(node, inputType) {
  const output = node?.data?.output;
  if (inputType === CONNECTION_INPUT_TYPES.image) {
    const images = Array.isArray(output?.images) ? output.images : [];
    const resources = Array.isArray(output?.resources) ? output.resources : [];
    const first = images.find((url) => typeof url === 'string' && url) || null;
    const thumb = (first && (resources.find((resource) => resource?.url === first)?.thumb || first)) || null;
    return { count: images.length, thumb, textPreview: '' };
  }
  if (inputType === CONNECTION_INPUT_TYPES.video) {
    const videos = Array.isArray(output?.videos) ? output.videos : (output?.video ? [output.video] : []);
    return { count: videos.length, thumb: null, textPreview: '' };
  }
  if (inputType === CONNECTION_INPUT_TYPES.audio) {
    const audios = Array.isArray(output?.audios) ? output.audios : (output?.audio ? [output.audio] : []);
    return { count: audios.length, thumb: null, textPreview: '' };
  }
  const text = typeof output?.text === 'string' ? output.text : '';
  const plain = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return { count: plain ? 1 : 0, thumb: null, textPreview: plain.slice(0, 60) };
}

/**
 * 枚举「可作为指定节点输入来源」的画布节点候选（通用输入源选择对话框用，纯函数）。
 *
 * 兼容性口径与手工拖线完全一致（getConnectionTargetsForInputType）：
 * 候选 = 除自身外、其产出类型在目标节点上有可用输入位的节点。
 * 产出摘要供对话框展示；count=0 表示该节点尚无产出，仍可作为候选（允许预连，与拖线行为一致）。
 *
 * @param {Array} nodes 画布节点（ReactFlow 受控节点）
 * @param {string} selfId 目标节点 id（排除自身；null 时不过滤自身）
 * @param {string} selfType 目标节点类型
 * @param {Array} paramsSchema 目标节点参数 schema（文本输入位来源）
 * @returns {Array<{id:string,type:string,title:string,inputType:string,count:number,thumb:string|null,textPreview:string}>}
 */
export function getNodeOutputCandidates(nodes, selfId, selfType, paramsSchema = []) {
  if (!Array.isArray(nodes) || !selfType) return [];
  const candidates = [];
  for (const node of nodes) {
    if (!node || node.id === selfId) continue;
    const inputType = compatibleOutputType(node, selfType, paramsSchema);
    if (!inputType) continue;
    const data = node.data || {};
    candidates.push({
      id: node.id,
      type: node.type,
      title: data.title || data.label || NODE_META[node.type]?.label || node.type,
      inputType,
      ...summarizeNodeOutput(node, inputType),
    });
  }
  return candidates;
}

function compatibleOutputType(node, selfType, paramsSchema) {
  const inputType = getNodeEffectiveOutputType(node);
  return getConnectionTargetsForInputType(inputType, selfType, paramsSchema).targets.length ? inputType : null;
}

// 关闭弹窗时只需判断入口是否可用，不生成每个来源的缩略图和文本摘要。
export function hasNodeOutputCandidate(nodes, selfId, selfType, paramsSchema = []) {
  return Boolean(selfType && Array.isArray(nodes) && nodes.some((node) =>
    node && node.id !== selfId && compatibleOutputType(node, selfType, paramsSchema)));
}

// 入口只排除当前节点，每种产出保留两个不同来源就足够。
export function sampleOutputSources(nodes) {
  const counts = new Map();
  const sources = [];
  for (const node of nodes) {
    const type = getNodeEffectiveOutputType(node);
    const count = counts.get(type) || 0;
    if (!type || count >= 2) continue;
    counts.set(type, count + 1);
    sources.push(node);
  }
  return sources;
}

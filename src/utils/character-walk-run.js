import { ACTION_TABLE_VIDEO_PARAMS, ACTION_TEMPLATES, buildActionTablePrompt } from './action-table.js';
import { isEdgeEnabled } from './canvas-edges.js';
import { fieldHandle } from './canvas-variables.js';
import { NODE_TYPES } from './constants.js';
import { computeInputTexts, resolveVariableOutputs } from './input-images.js';
import { ACTION_LISTS, buildActionQueue } from './pixellab-anim.js';

export const WALK_VIDEO_PARAMS = { ...ACTION_TABLE_VIDEO_PARAMS, quality: '720', duration: '5', enableSound: 'off' };

export function resolveCharacterWalkRun(nodes, edges, sourceId) {
  const graph = new Map(nodes.map((node) => [node.id, node]));
  const source = graph.get(sourceId);
  const links = edges.filter(isEdgeEnabled);
  const findTarget = (id, type, inputType, handle) => {
    if (!id) return null;
    const matches = links.filter((edge) => edge.source === id && edge.data?.inputType === inputType
      && (!handle || edge.sourceHandle === handle) && graph.get(edge.target)?.type === type);
    return new Set(matches.map((edge) => edge.target)).size === 1 ? graph.get(matches[0].target) : null;
  };
  const selector = findTarget(sourceId, NODE_TYPES.selector, 'text', fieldHandle('view'));
  const preview = findTarget(selector?.id, NODE_TYPES.pixellabAnim, 'text');
  const table = findTarget(preview?.id, NODE_TYPES.actionTable, 'video');
  const split = findTarget(table?.id, NODE_TYPES.gridCutStudio, 'video');
  const frame = findTarget(split?.id, NODE_TYPES.frameEditor, 'video');
  const characterEdge = links.find((edge) => edge.source === sourceId && edge.target === table?.id
    && edge.sourceHandle === fieldHandle('character') && edge.data?.inputType === 'image');
  if (source?.type !== NODE_TYPES.inputSource || !ACTION_LISTS[preview?.data?.animPreset] || !table || !split || !frame || !characterEdge) {
    throw new Error('请使用「九宫格动作生成」预设，并检查各节点间的连线。');
  }
  if ([preview, table, split, frame].some((node) => node.data?.status === 'running')) {
    throw new Error('流程中的节点正在运行，请稍后再试。');
  }
  const variableOutputs = resolveVariableOutputs(nodes, edges);
  const character = variableOutputs.outputs.get(characterEdge)?.images?.[0];
  if (!character) throw new Error('请先在输入源上传角色图。');
  const text = computeInputTexts(nodes, edges, variableOutputs).get(preview.id);
  // 动作列表 id：输入源 actionList select 连线注入 → 节点参数回退 → 节点预设标记兜底。
  const listId = text?.actionList || preview.data?.params?.actionList || preview.data?.animPreset;
  const walk = buildActionQueue(listId, text?.cameraTilt || preview.data.params?.cameraTilt);
  if (!walk) throw new Error(`未知动作列表：${listId}（可选 ${Object.keys(ACTION_LISTS).join(' / ')}）。`);
  const inset = Math.max(0, Math.round(Number(split.data?.editorState?.states?.f0?.cellInset ?? 4) || 0));
  return { source, preview, table, split, frame, character, walk, inset };
}

export function characterWalkCheckpointKey(plan, workflowKey) {
  return JSON.stringify([
    plan.preview.id, plan.table.id, plan.split.id, plan.frame.id,
    plan.character, plan.walk.listId, plan.walk.tilt, plan.inset, workflowKey, WALK_VIDEO_PARAMS,
  ]);
}

/** Keep completed stages reusable when a later stage fails. */
export async function executeCharacterWalk(plan, { media, generate, update, progress, checkpoint, saveCheckpoint, signal }) {
  const { preview, table, split, frame, character, walk, inset } = plan;
  const grid = ACTION_TEMPLATES['3x3'];
  const cellCount = grid.columns * grid.rows;
  const completed = { ...checkpoint };
  async function step(key, label, run, valid) {
    signal.throwIfAborted();
    progress(label);
    if (valid(completed[key])) return completed[key];
    const result = await run();
    signal.throwIfAborted();
    if (!valid(result)) throw new Error(`${label}未返回完整结果`);
    completed[key] = result;
    saveCheckpoint({ ...completed });
    return result;
  }

  const actions = await step('actions', '导出九宫格动作', () => media.renderActions(walk, signal), (value) => (
    Array.isArray(value) && value.length === cellCount && value.every((action) => action?.video)
  ));
  update(preview.id, (data) => ({
    status: 'done', error: undefined,
    animState: walk.animState, animQueue: walk.animQueue, animPresetTilt: walk.tilt, animPreset: walk.listId,
    output: { ...data.output, videos: actions.map(({ video }) => video), actions, actionPresetTilt: walk.tilt, actionPresetList: walk.listId },
  }));

  const stitched = await step('reference', '拼接动作参考视频', () => media.stitchActions(actions, grid, signal), (value) => (
    value?.url && value.slots?.length === cellCount && new Set(value.slots).size === cellCount
      && value.slots.every((index) => Number.isInteger(index) && index >= 0 && index < cellCount)
  ));
  const reference = { ...stitched, sourceVideos: actions.map(({ video }) => video) };
  update(table.id, { actionReference: reference, actions: [], error: undefined });

  const video = await step('video', '生成角色视频', () => generate(table.id, {
    ...WALK_VIDEO_PARAMS,
    prompt: buildActionTablePrompt(actions, reference.slots),
    images: [character],
    videos: [reference.url],
  }), (value) => typeof value === 'string' && value.length > 0);
  update(table.id, { status: 'done', error: undefined, output: { video, videos: [video] } });

  const slices = await step('slices', '拆分 3×3 视频', () => media.splitGrid(video, grid, inset, signal), (value) => (
    value?.duration > 0 && value.videos?.length === cellCount && value.videos.every(Boolean)
  ));
  update(split.id, { status: 'done', error: undefined, output: { images: [], videos: slices.videos } });

  signal.throwIfAborted();
  progress('去绿幕并导出精灵图');
  const files = await media.exportSheets(slices, grid, signal, (done, total) => progress(`去绿幕并导出精灵图 ${done}/${total}`));
  signal.throwIfAborted();
  if (files?.length !== cellCount || !files.every((file) => file?.url)) throw new Error('精灵图导出不完整');
  update(frame.id, {
    status: 'done', error: undefined, output: { images: files.map(({ url }) => url), videos: [] }, exportFiles: files,
  });
  return files;
}

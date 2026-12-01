/**
 * 「清空节点状态」纯函数（从 canvas-constants.js 抽出，便于 node:test 直接测）。
 *
 * 清理节点保存的运行态数据：输出产物、版本历史、上传输入、
 * 上次打开编辑器的恢复数据（editorState/paintData 等）一键清空，
 * 节点回到「刚创建」的空载状态；保留 title/params/actionTemplate 等用户配置。
 *
 * 与 useNodeCrud.handleResetParams（只重置 params）互补。
 */

// 要删除的运行态/编辑器恢复字段（黑名单清理：未知字段默认保留，
// 避免误删未来新增的用户配置字段；配置类如 params/actionTemplate/stagePrefs/title 不在此列）。
export const NODE_STATE_CLEAR_KEYS = [
  'editorState',          // gridCutStudio/frameEditor 编辑器每文件编辑态（重开恢复用）
  'versions',             // 自动版本存档
  'activeVersion',
  'uploadedImages',       // 用户上传图（图片处理/蒙版/导演台等）
  'uploadedMedia',        // gridCutStudio 上传的图/视频文件
  'uploadedAssets',       // spineEditor 上传的 skel/atlas/png 三件套
  'upstreamOrder',        // 上游连线图顺序记录
  'exportFiles',          // frameEditor 归档等附加产物文件
  'exportedPose',         // spineEditor 导出的姿势 JSON
  'paintData',            // maskPaint 蒙版笔触快照
  'campLayout',           // campBuilder 场景搭建文档
  'protoData',            // uiPrototype 原型工程
  'scenes',               // storyboard 生成的分镜场景
  'workflowExecution',    // 最近一次执行的工作流记录（跳转执行日志用）
  'walkCheckpoint',       // 一键运行断点
  'groupAssetInputUrls',  // 分组执行注入的资产图
  'browsing',             // galleryLibrary 每库浏览/选择状态
  'images', 'videos', 'audios', // 展示节点存储/派生的媒体
  'tags',                 // 产出来源标签（展示态）
  'source',               // 展示节点来源标记（展示态）
  'error', 'statusMsg', 'uploadError',
];

function clearOutputValue(value) {
  if (Array.isArray(value)) return [];
  if (typeof value === 'string') return '';
  if (value === null || value === undefined) return value;
  return null; // audio/video/对象类产物
}

/**
 * 生成清空后的节点 data。纯函数：不修改入参。
 * @param {object} data 当前节点 data（可空）
 * @param {object} initial 该节点类型的 initialData(type)（可空）
 */
export function createClearedNodeData(data, initial) {
  const current = data || {};
  const initialData = initial || {};
  const next = { ...current };
  for (const key of NODE_STATE_CLEAR_KEYS) {
    if (key in next) delete next[key];
  }
  delete next.loading;
  delete next.uploading;
  delete next.progress;
  next.status = initialData.status ?? 'idle';
  // 双槽位（imageCompare）：first/second 里的上传图清空，槽位对象其余字段保留
  for (const slot of ['first', 'second']) {
    if (next[slot] && typeof next[slot] === 'object' && !Array.isArray(next[slot])) {
      next[slot] = { ...next[slot], uploadedImages: [] };
    }
  }
  // output 回到清空形态：键集合 = 当前键 ∪ 该类型初始键（缺的键补上，防消费方解构 undefined）
  if (current.output || initialData.output) {
    const currentOutput = current.output && typeof current.output === 'object' ? current.output : {};
    const initialOutput = initialData.output && typeof initialData.output === 'object' ? initialData.output : {};
    const output = {};
    for (const key of new Set([...Object.keys(currentOutput), ...Object.keys(initialOutput)])) {
      output[key] = clearOutputValue(key in currentOutput ? currentOutput[key] : initialOutput[key]);
    }
    next.output = output;
  }
  return next;
}

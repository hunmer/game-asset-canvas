/**
 * 工作流执行 shim（iframe 侧）——把宿主 src/utils/workflow.js 的
 * runWorkflow / generateImages 经桥 RPC 转发到宿主执行（宿主侧持有
 * callPluginTool / persistImagesToBackend / fillWorkflowSelectDefaults 全量逻辑）。
 *
 * reskin/reskinPipeline.js 通过 '../workflow' 导入本模块，签名保持一致：
 * 回调型 opts（onExecution 等）不可序列化，直接丢弃（换肤链路不需要 logId 回传）。
 */

import { invokeHost, isEmbedded } from './bridge';

/**
 * 规范化图片 URL：相对路径补全为完整 http URL（与宿主实现一致）。
 */
export function normalizeImageUrl(url) {
  if (!url) return url;
  const s = String(url);
  if (/^https?:\/\//i.test(s) || s.startsWith('data:')) return s;
  if (s.startsWith('/')) return `${window.location.origin}${s}`;
  return s;
}

export function normalizeImageUrls(urls) {
  if (!Array.isArray(urls)) return urls;
  return urls.map(normalizeImageUrl);
}

function sanitizeOpts(opts = {}) {
  const out = {};
  for (const [key, value] of Object.entries(opts || {})) {
    if (typeof value === 'function') continue;
    out[key] = value;
  }
  return out;
}

/**
 * 执行工作流（同步等待宿主完成）。与宿主 runWorkflow(workflowId, input, opts) 同签名。
 * @returns 宿主 runWorkflow 的 output 对象（{ result: string[] } 等）
 */
export async function runWorkflow(workflowId, input, opts = {}) {
  if (!isEmbedded()) throw new Error('工作流执行需要宿主环境（独立模式不可用）');
  return invokeHost('runWorkflow', {
    workflowId,
    input,
    opts: sanitizeOpts(opts),
  });
}

/**
 * 生成图片：宿主侧完成 runWorkflow + normalize + persistImagesToBackend。
 * @returns {{urls: string[], resources: Array<{url,thumb}>, workflowExecution: object|null}}
 */
export async function generateImages(workflowId, input, opts = {}) {
  if (!isEmbedded()) throw new Error('图片生成需要宿主环境（独立模式不可用）');
  return invokeHost('generateImages', {
    workflowId,
    input,
    opts: sanitizeOpts(opts),
  });
}

/**
 * 抠图 shim（iframe 侧）——转发宿主 src/utils/cutout.js 的 runCutout。
 *
 * 宿主 runCutout(mode, inputUrls, modeParams, ctx) 中 ctx.runWorkflowFn 是函数
 * 不可序列化；宿主桥侧会自动注入自身 runWorkflow。reskinPipeline 只用
 * 'workflow' 模式 + ctx.workflowId（image_enchanter），本 shim 只透传可序列化字段。
 */

import { invokeHost, isEmbedded } from './bridge';

export async function runCutout(mode, inputUrls, modeParams = {}, ctx = {}) {
  if (!isEmbedded()) throw new Error('抠图工作流需要宿主环境（独立模式不可用）');
  const serializableCtx = {};
  for (const [key, value] of Object.entries(ctx || {})) {
    if (typeof value === 'function') continue;
    serializableCtx[key] = value;
  }
  return invokeHost('runCutout', { mode, inputUrls, modeParams, ctx: serializableCtx });
}

/**
 * PixelFX 特效编辑器加载器（vendor pixelfx-studio editor 构建产物）。
 *
 * vendor/pixelfx-studio/editor/dist/ 是上游 Vite 构建产物（base './'，
 * 页面内资源全部相对路径）。与 LPC 角色工坊同款机制：不走 srcdoc 重写，
 * 直接用宿主静态路由的「路径段形式」同源加载 iframe，相对路径在服务端
 * 路由下自然解析：
 *
 *   {origin}/api/mini-apps/{projectId}/src/file/vendor/pixelfx-studio/editor/dist/index.html
 *
 * 页面由 editor 源码内的 canvasBridge.ts（已随 dist 打包）提供宿主通信：
 *   - pixelfx-editor:ready                              UI 挂载完成
 *   - 宿主 → editor pixelfx-editor:select { fxId }      定位初始特效
 *   - editor → 宿主 pixelfx-editor:export { filename, blob, fxId, displayName, fps, frames, w, h }
 *     （见 vendor/pixelfx-studio/editor/src/engine/canvasBridge.ts）
 */

export const PIXELFX_EDITOR_REL = 'vendor/pixelfx-studio/editor/dist/index.html';

/**
 * 构建编辑器页面的同源 URL。
 * 从 AS.srcFileUrl() 的返回值里提取 projectId（复用 lpc-workshop 的推导方式），
 * 再拼路径段形式路由。
 * @returns {string} iframe 可直接加载的同源绝对 URL
 */
export function buildPixelFxEditorUrl() {
  const AS = window.AgentSpaces;
  const origin = window.location.origin;
  const sample = AS?.srcFileUrl ? AS.srcFileUrl('x') : '';
  const m = /\/api\/mini-apps\/([^/]+)\/src\/file/.exec(sample);
  const projectId = m ? m[1] : '';
  if (!projectId) {
    throw new Error('无法从宿主 srcFileUrl 推导 mini-app projectId');
  }
  return `${origin}/api/mini-apps/${projectId}/src/file/${PIXELFX_EDITOR_REL}`;
}

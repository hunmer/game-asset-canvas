/**
 * JSZip 宿主运行时：懒加载本地 vendor dist（src/vendor/jszip-3.10.1.min.js）。
 *
 * 旧实现在 src/spine/runtime.js 内（Spine 子域整体迁往 vendor/spine-editor 后删除），
 * 本文件只保留宿主仍需要的 JSZip（utils/export.js 导出画布包、PixelFxDialog 特效包）。
 *
 * 加载方式与旧实现一致：srcFileUrl → fetch → UMD 包裹 eval → window.JSZip。
 * 宿主无构建步骤，源码由 renderer 即时编译，刷新即生效。
 */

const VENDOR_FILE = 'vendor/jszip-3.10.1.min.js';

let jszipPromise = null;

async function fetchVendor(fileName) {
  const AS = window.AgentSpaces;
  if (!AS?.srcFileUrl) {
    throw new Error('宿主未提供 srcFileUrl，无法加载 JSZip 本地运行时');
  }
  const response = await fetch(AS.srcFileUrl(fileName));
  if (!response.ok) {
    throw new Error(`JSZip vendor 加载失败 (${response.status}): ${fileName}`);
  }
  return response.text();
}

export async function getJSZip() {
  if (window.JSZip) return window.JSZip;
  if (!jszipPromise) {
    jszipPromise = (async () => {
      const code = await fetchVendor(VENDOR_FILE);
      // UMD 包裹：避免 dist 内的 define/exports 分支干扰宿主全局
      const wrapped = `(function(exports,module,define){${code}\n}).call(globalThis,undefined,undefined,undefined)`;
      (0, eval)(wrapped);
      if (!window.JSZip) throw new Error('JSZip 本地运行时初始化失败');
      return window.JSZip;
    })().catch((error) => {
      jszipPromise = null;
      throw error;
    });
  }
  return jszipPromise;
}

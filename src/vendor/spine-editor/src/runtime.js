/**
 * Spine 本地运行时加载（骨骼编辑器独立应用版）。
 *
 * 与宿主版（game-asset-canvas src/spine/runtime.js，经 AS.srcFileUrl 加载）的区别：
 * 运行时 dist 文件已随本应用打包到 public/vendor/，直接相对路径 fetch 求值，
 * 不再依赖宿主 AgentSpaces API。
 *
 * 加载策略保持与原版一致：
 * - pixi + pixi-spine(3.8) 全局求值 → window.PIXI
 * - spine-pixi 4.2 在 Function 作用域求值并捕获返回值，避免污染 window.spine
 * - jszip 直接用 npm 依赖（不再 eval vendored UMD）
 */

const VENDOR_BASE = 'vendor/';

const RUNTIME_FILES = [
  'pixi-7.3.3.min.js',
  'pixi-spine-3.8-4.0.6.js',
];

let runtimePromise = null;
let spine42Promise = null;
let spine42Runtime = null;

async function fetchVendor(fileName) {
  // 相对路径：dev 与 dist（--base=./）下均相对 document.baseURI 解析
  const response = await fetch(`${VENDOR_BASE}${fileName}`);
  if (!response.ok) {
    throw new Error(`Spine vendor 加载失败 (${response.status}): ${fileName}`);
  }
  return response.text();
}

async function evalGlobalVendor(fileName) {
  const code = await fetchVendor(fileName);
  (0, eval)(code);
}

async function evalSpine42Vendor(fileName) {
  const code = await fetchVendor(fileName);
  return new Function(`${code}\nreturn typeof spine !== 'undefined' ? spine : null;`)();
}

export async function loadSpineRuntime() {
  if (window.PIXI?.VERSION === '7.3.3' && window.PIXI?.spine?.Spine) return window.PIXI;
  if (!runtimePromise) {
    runtimePromise = (async () => {
      for (const fileName of RUNTIME_FILES) {
        if (fileName.startsWith('pixi-') && !fileName.startsWith('pixi-spine') && window.PIXI?.VERSION === '7.3.3') continue;
        if (fileName.startsWith('pixi-spine') && window.PIXI?.spine?.Spine) continue;
        await evalGlobalVendor(fileName);
      }
      if (!window.PIXI?.Application || !window.PIXI?.spine?.Spine) {
        throw new Error('Spine 本地运行时初始化失败');
      }
      return window.PIXI;
    })().catch((error) => {
      runtimePromise = null;
      throw error;
    });
  }
  return runtimePromise;
}

export function getSpineRuntime() {
  if (!window.PIXI?.spine?.Spine) {
    throw new Error('Spine 运行时尚未加载');
  }
  return window.PIXI.spine;
}

export async function loadSpine42Runtime() {
  if (spine42Runtime?.Spine && spine42Runtime?.SkeletonJson) return spine42Runtime;
  if (!spine42Promise) {
    spine42Promise = (async () => {
      await loadSpineRuntime();
      const previousSpine = window.spine;
      const previousRequire = window.require;
      try {
        const loaded = await evalSpine42Vendor('spine-pixi-v7-4.2.119.min.js');
        if (!loaded?.Spine || !loaded?.SkeletonJson || !loaded?.SpineTexture) {
          throw new Error('Spine 4.2 本地运行时初始化失败');
        }
        spine42Runtime = loaded;
        return loaded;
      } finally {
        window.spine = previousSpine;
        if (previousRequire === undefined) delete window.require;
        else window.require = previousRequire;
      }
    })().catch((error) => {
      spine42Promise = null;
      throw error;
    });
  }
  return spine42Promise;
}

export const PIXI = new Proxy({}, {
  get(_target, key) {
    if (!window.PIXI) throw new Error('PixiJS 运行时尚未加载');
    return window.PIXI[key];
  },
});

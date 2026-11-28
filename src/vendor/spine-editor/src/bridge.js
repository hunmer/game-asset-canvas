/**
 * 骨骼编辑器 iframe ↔ 宿主桥（应用侧）。
 *
 * 协议（前缀 spine:，camp-builder 同款 request/response RPC 风格）：
 *
 * iframe → host：
 *  - spine:ready                       {}                          通知宿主 iframe 已就绪
 *  - spine:invoke          {requestId, method, args}     通用 RPC 请求
 *  - spine:invoke-response {requestId, ok, result|error} RPC 响应（宿主→iframe 也会用到同型消息）
 *  - spine:save-state      {reskinEditorData, reskinLogs} 换肤编辑状态持久化（单向，防抖由调用方负责）
 *  - spine:export-request  {requestId, kind, items}      kind: 'image' | 'video' | 'spine'（三件套）
 *  - spine:reskin-complete {requestId, assets}           换肤完成回传三件套（带响应）
 *  - spine:mask-paint-request {requestId, imageSrc}      请宿主打开蒙版绘制对话框
 *  - spine:gallery-request {requestId, items, startIndex} 请宿主打开画布媒体画廊
 *  - spine:close           {}                            请求关闭编辑器
 *
 * host → iframe：
 *  - spine:init            {assets, reskinEditorData, reskinLogs, settings}   初始数据
 *  - spine:invoke-response （同上）
 *  - spine:mask-paint-result {requestId, urls}      蒙版绘制结果
 *  - spine:gallery-response {requestId, ok}         画廊打开结果（无数据回传）
 *  - spine:config-changed  {path, value}            宿主配置变更转发（spine-reskin-history.json 等）
 *
 * standalone（window.parent === window）：request 直接抛错，UI 侧走本地下载。
 */

const PREFIX = 'spine:';

let requestSeq = 0;
const pendingRequests = new Map();
const eventHandlers = new Set();
let listenerAttached = false;
const initWaiters = new Set();
let initPayload = null;

/** 是否嵌在宿主 iframe 里 */
export function isEmbedded() {
  try {
    return window.parent && window.parent !== window;
  } catch {
    return false;
  }
}

function sameOrigin(event) {
  return event.origin === window.location.origin || event.source === window.parent;
}

function attachListener() {
  if (listenerAttached) return;
  listenerAttached = true;
  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;
    if (!data.type.startsWith(PREFIX)) return;
    if (!sameOrigin(event)) return;
    const type = data.type.slice(PREFIX.length);
    const payload = data.payload || {};

    if (type === 'invoke-response') {
      const entry = pendingRequests.get(payload.requestId);
      if (!entry) return;
      pendingRequests.delete(payload.requestId);
      clearTimeout(entry.timer);
      if (payload.ok) entry.resolve(payload.result);
      else entry.reject(new Error(payload.error || '宿主 RPC 调用失败'));
      return;
    }

    if (type === 'init') {
      initPayload = payload;
      initWaiters.forEach((waiter) => { waiter.resolve(payload); });
      initWaiters.clear();
      return;
    }

    eventHandlers.forEach((handler) => {
      try { handler(type, payload); } catch (err) { console.error('[bridge] handler error:', err); }
    });
  });
}

function postMessage(type, payload) {
  window.parent.postMessage({ type: `${PREFIX}${type}`, payload }, window.location.origin);
}

/**
 * 初始化桥。必须在 React 渲染前调用（main.jsx）。
 * @param {(type: string, payload: object) => void} [onEvent] 宿主事件回调（mask-paint-result / config-changed 等）
 */
export function connectBridge(onEvent) {
  attachListener();
  if (onEvent) eventHandlers.add(onEvent);
  if (isEmbedded()) postMessage('ready', {});
}

/** 等待宿主 spine:init 载荷（嵌宿主时；standalone 立即返回 null） */
export function waitForInit(timeoutMs = 60000) {
  if (!isEmbedded()) return Promise.resolve(null);
  if (initPayload) return Promise.resolve(initPayload);
  return new Promise((resolve, reject) => {
    const waiter = { resolve, reject };
    initWaiters.add(waiter);
    setTimeout(() => {
      if (initWaiters.has(waiter)) {
        initWaiters.delete(waiter);
        reject(new Error('等待宿主 spine:init 超时'));
      }
    }, timeoutMs);
  });
}

/**
 * 通用 RPC：宿主侧执行 method(args) 并返回结果。
 * @param {string} method uploadFile | fetchUrl | callPluginTool | invokeService | getConfig |
 *                       generateImages | runWorkflow | runCutout | proxyImageUrl
 */
export function invokeHost(method, args = {}, { timeoutMs = 600000 } = {}) {
  if (!isEmbedded()) {
    return Promise.reject(new Error(`宿主方法 ${method} 不可用（独立模式）`));
  }
  const requestId = `req-${Date.now().toString(36)}-${++requestSeq}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingRequests.delete(requestId);
      reject(new Error(`宿主 RPC 超时: ${method}`));
    }, timeoutMs);
    pendingRequests.set(requestId, { resolve, reject, timer });
    postMessage('invoke', { requestId, method, args });
  });
}

/** 订阅宿主事件（返回退订函数）。事件名不带前缀。 */
export function onHostEvent(handler) {
  eventHandlers.add(handler);
  return () => eventHandlers.delete(handler);
}

/** 单向通知（save-state / close） */
export function notifyHost(type, payload = {}) {
  if (!isEmbedded()) return;
  postMessage(type, payload);
}

/* ------------------------------------------------------------------ 高层 API */

/** 上传文件 → {url, httpPath}（standalone 返回 null） */
export async function bridgeUploadFile(file) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsDataURL(file);
  });
  const result = await invokeHost('uploadFile', {
    dataUrl,
    fileName: file.name || 'file',
    type: file.type,
  });
  return result || null;
}

/** 拉取任意 URL 内容 → dataUrl（宿主侧带 proxy 兜底）；standalone 走直连 fetch */
export async function bridgeFetchUrl(url) {
  if (!url) throw new Error('URL 为空');
  if (url.startsWith('data:')) return url;
  if (isEmbedded()) {
    try {
      const result = await invokeHost('fetchUrl', { url }, { timeoutMs: 120000 });
      if (result?.dataUrl) return result.dataUrl;
    } catch (err) {
      console.warn('[bridge] fetchUrl fallback to direct:', err?.message || err);
    }
  }
  const response = await fetch(url, { mode: 'cors' });
  if (!response.ok) throw new Error(`资源加载失败 (${response.status}): ${url}`);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('资源转 dataUrl 失败'));
    reader.readAsDataURL(blob);
  });
}

/* -------------------------------------------------- window.AgentSpaces 垫片 */

/**
 * 在 iframe 里安装 window.AgentSpaces 垫片，让移植代码无改动继续调用
 * AS.uploadFile / AS.callPluginTool / AS.getConfig / AS.onConfigReady / AS.invokeService。
 * proxyImageUrl 保持未定义（直连 fallback）——CORS 敏感像素读取已改走 bridgeFetchUrl。
 *
 * getConfig / onConfigReady 语义与宿主一致（同步读取 + ready 回调）：
 * 宿主在 spine:ready 后推 spine:config-ready {configs}（全量），此后增量
 * spine:config-changed {path, value} 会同步更新本地缓存。
 */
export function installAgentSpacesShim() {
  if (!isEmbedded()) return;
  const AS = window.AgentSpaces || (window.AgentSpaces = {});
  let configsCache = {};
  let configsLoaded = false;
  const readyCallbacks = new Set();

  const applyConfigs = (configs) => {
    configsCache = configs && typeof configs === 'object' ? configs : {};
    configsLoaded = true;
    readyCallbacks.forEach((callback) => {
      try { callback(configsCache); } catch (err) { console.error('[bridge] onConfigReady callback error:', err); }
    });
  };

  onHostEvent((type, payload) => {
    if (type === 'config-ready') applyConfigs(payload?.configs);
    else if (type === 'config-changed') {
      if (payload?.path) configsCache[payload.path] = payload.value;
    }
  });

  AS.uploadFile = async (file) => bridgeUploadFile(file);

  AS.callPluginTool = (pluginId, toolName, args) => (
    invokeHost('callPluginTool', { pluginId, toolName, args })
  );

  AS.invokeService = (handler, payload) => (
    invokeHost('invokeService', { handler, payload })
  );

  AS.getConfig = (path) => (path ? configsCache[path] : configsCache);

  AS.onConfigReady = (callback) => {
    if (typeof callback !== 'function') return () => {};
    readyCallbacks.add(callback);
    if (configsLoaded) {
      try { callback(configsCache); } catch (err) { console.error('[bridge] onConfigReady callback error:', err); }
    }
    return () => readyCallbacks.delete(callback);
  };

  // 请求宿主立即推送一次全量 configs
  notifyHost('request-config', {});
}

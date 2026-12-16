/**
 * hostBridge — iframe 子侧 postMessage 管道。
 *
 * 仅负责消息收发（前缀过滤、origin 校验、requestId 请求-响应配对），
 * 语义层见 ./flowApi.ts。协议消息：
 *
 * iframe → 宿主：
 *   - `sprstudio:ready`   {}                                    （加载完成，宿主应回 init）
 *   - `sprstudio:state`   { state }                             （防抖快照，宿主持久化到节点 data.editorState）
 *   - `sprstudio:generate` { requestId, prompt, images, aspect, modelDisplayName } （图生图请求）
 *   - `sprstudio:upload`  { requestId, base64, mimeType, name } （上传换持久 URL）
 *   - `sprstudio:export`  { requestId, images: [{dataUrl, fileName}] }（导出，宿主上传后写节点输出）
 *
 * 宿主 → iframe：
 *   - `sprstudio:init`      { state, skeletonUrl }               （编辑器草稿 + 画布骨架图输入）
 *   - `sprstudio:generated` { requestId, ok, url?, error? }
 *   - `sprstudio:uploaded`  { requestId, ok, url?, error? }
 *   - `sprstudio:exported`  { requestId, ok, urls?, error? }
 */

export const HOST_BRIDGE_PREFIX = 'sprstudio:';

export interface BridgeMessage {
  type: string;
  payload?: Record<string, unknown>;
}

/** 是否嵌在宿主画布 iframe 中 */
export function isEmbedded(): boolean {
  return typeof window !== 'undefined' && window.parent !== window;
}

export function postToHost(type: string, payload: Record<string, unknown> = {}): void {
  if (!isEmbedded()) return;
  window.parent.postMessage(
    { type: `${HOST_BRIDGE_PREFIX}${type}`, payload },
    window.location.origin,
  );
}

type HostHandler = (type: string, payload: Record<string, unknown>) => void;

/** 监听宿主消息；返回卸载函数 */
export function onHostMessage(handler: HostHandler): () => void {
  const listener = (event: MessageEvent) => {
    if (event.source !== window.parent) return;
    if (event.origin !== window.location.origin) return;
    const data = event.data as BridgeMessage | null;
    if (!data || typeof data.type !== 'string' || !data.type.startsWith(HOST_BRIDGE_PREFIX)) return;
    handler(data.type.slice(HOST_BRIDGE_PREFIX.length), (data.payload ?? {}) as Record<string, unknown>);
  };
  window.addEventListener('message', listener);
  return () => window.removeEventListener('message', listener);
}

let requestSeq = 0;
const pendingRequests = new Map<
  string,
  { resolve: (value: unknown) => void; reject: (err: Error) => void; timer: ReturnType<typeof setTimeout> }
>();

/** 发起一次请求-响应调用，超时自动拒绝 */
export function bridgeRequest(
  action: 'generate' | 'upload' | 'export',
  payload: Record<string, unknown>,
  timeoutMs: number,
): Promise<Record<string, unknown>> {
  if (!isEmbedded()) {
    return Promise.reject(new Error('此功能需要从画布节点中打开使用'));
  }
  const requestId = `req_${Date.now()}_${++requestSeq}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingRequests.delete(requestId);
      reject(new Error(`宿主响应超时（${action}）`));
    }, timeoutMs);
    pendingRequests.set(requestId, {
      resolve: resolve as (value: unknown) => void,
      reject,
      timer,
    });
    postToHost(action, { ...payload, requestId });
  });
}

/** 解析（或拒绝）一个挂起请求；返回是否命中 */
export function settleRequest(payload: Record<string, unknown>): boolean {
  const requestId = typeof payload.requestId === 'string' ? payload.requestId : null;
  if (!requestId) return false;
  const pending = pendingRequests.get(requestId);
  if (!pending) return false;
  pendingRequests.delete(requestId);
  clearTimeout(pending.timer);
  if (payload.ok) {
    pending.resolve(payload);
  } else {
    pending.reject(new Error(typeof payload.error === 'string' ? payload.error : '宿主处理失败'));
  }
  return true;
}

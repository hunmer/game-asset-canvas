import { useEffect, useRef } from 'react';
import type { ProcessMode, ProcessParams } from '../types';

/**
 * 宿主桥（画布节点嵌入模式）：与宿主 TachiSnapDialog.jsx 的 postMessage 协议。
 * 独立打开（window.parent === window）时桥全部停用。
 *
 *   - iframe→父 `tachisnap:ready`：应用挂载完成
 *   - 父→iframe `tachisnap:load-media`：
 *       payload = { files: [{ id, dataUrl, fileName }], state?: { mode?, params? } }
 *       整批注入图片（替换现有列表），state 恢复上次的模式与参数
 *   - 父→iframe `tachisnap:export`：payload = {}
 *       批量处理全部图片并回传结果
 *   - iframe→父 `tachisnap:exported`：
 *       payload = { images: [{ dataUrl, fileName }], error? }
 *       宿主逐张 uploadFile 落盘为 http URL 后回写节点输出
 *   - iframe→父 `tachisnap:state`（去抖 300ms）：
 *       payload = { mode, params, items: [{ name, width, height }] }
 *       宿主关闭对话框时持久化到节点 data.editorState（只存参数与素材身份，
 *       不含 bytes/base64，遵守「避免大数据入节点」约定）
 */
export const TACHISNAP_MSG = {
  ready: 'tachisnap:ready',
  loadMedia: 'tachisnap:load-media',
  export: 'tachisnap:export',
  exported: 'tachisnap:exported',
  state: 'tachisnap:state',
} as const;

export interface BridgeInputFile {
  id: string;
  dataUrl: string;
  fileName: string;
}

export interface BridgeStateRestore {
  mode?: ProcessMode;
  params?: Partial<ProcessParams>;
}

/** 持久化快照：只存参数与素材身份（不含图片数据） */
export interface TachiSnapBridgeState {
  mode: ProcessMode;
  params: ProcessParams;
  items: { name: string; width: number; height: number }[];
}

export interface TachiSnapExportResult {
  images: { dataUrl: string; fileName: string }[];
  error?: string;
}

/** 是否被宿主以 iframe 方式嵌入（独立打开时桥自动停用） */
export function isEmbedded(): boolean {
  try {
    return window.parent !== window;
  } catch {
    return false;
  }
}

/** 导出完成（嵌入模式）把结果推给宿主 */
export function postExportedToParent(payload: TachiSnapExportResult): void {
  if (!isEmbedded()) return;
  try {
    window.parent.postMessage({ type: TACHISNAP_MSG.exported, payload }, window.location.origin);
  } catch {
    /* 独立模式忽略 */
  }
}

function postToParent(type: string, payload?: unknown): void {
  if (!isEmbedded()) return;
  window.parent.postMessage({ type, payload }, window.location.origin);
}

export function useHostBridge(opts: {
  state: TachiSnapBridgeState;
  onLoadMedia: (payload: { files: BridgeInputFile[]; state?: BridgeStateRestore }) => Promise<void>;
  exportAll: () => Promise<TachiSnapExportResult>;
}): void {
  const optsRef = useRef(opts);
  optsRef.current = opts;

  // 握手 + 指令监听（只在嵌入时挂）
  useEffect(() => {
    if (!isEmbedded()) return;
    postToParent(TACHISNAP_MSG.ready);

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
      if (msg.type === TACHISNAP_MSG.loadMedia) {
        optsRef.current
          .onLoadMedia(msg.payload ?? {})
          .catch((err) => console.error('[tachisnap-hostbridge] load-media failed:', err));
      } else if (msg.type === TACHISNAP_MSG.export) {
        (async () => {
          try {
            const result = await optsRef.current.exportAll();
            postToParent(TACHISNAP_MSG.exported, result);
          } catch (err) {
            postToParent(TACHISNAP_MSG.exported, {
              images: [],
              error: err instanceof Error ? err.message : String(err),
            });
          }
        })();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // 编辑态推送（去抖）：宿主用于关闭对话框时持久化参数/素材身份
  const stateKey = JSON.stringify(opts.state);
  useEffect(() => {
    if (!isEmbedded()) return;
    const timer = window.setTimeout(() => {
      postToParent(TACHISNAP_MSG.state, opts.state);
    }, 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateKey]);
}

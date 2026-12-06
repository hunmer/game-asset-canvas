import { useCallback, useEffect, useRef } from 'react';
import type { AtlasFrame, GridConfig, SpriteAction, StageConfig } from '../types/sprite';

/**
 * SpriteStage ↔ 画布宿主桥。
 *
 * 仅当应用被嵌入 flow-spaces 画布节点的同源 iframe 时激活（isEmbedded()）；
 * 独立打开时桥自动关闭，应用行为与原版完全一致。
 *
 * 通信协议（{type, payload}，两端都校验 event.origin / event.source）：
 *   - iframe→宿主 `spritestage:ready`     挂载完成（宿主随后注入素材与草稿）
 *   - 宿主→iframe `spritestage:load-media`
 *       payload = {
 *         sheet?:      { dataUrl, fileName, url?, origin?: 'input'|'preset'|'editor',
 *                         atlasFrames?, sourceFormat? },   // 载入精灵表（可带 Godot/Unity/图集帧）
 *         background?: { dataUrl, fileName, url? },        // 载入舞台背景图（自动切 background='image'）
 *         state?:      { grid?, actions?, config? },       // 恢复编辑草稿（缺省字段不动）
 *       }
 *   - 宿主→iframe `spritestage:export`    请求舞台截图（当前渲染画面）
 *   - iframe→宿主 `spritestage:exported`  payload = { images: [{ dataUrl, fileName }] } / { error }
 *   - iframe→宿主 `spritestage:state`（防抖 300ms，应用网格时立即发送）
 *       payload = {
 *         grid, actions, config, gridSetupPending, gridApplied?,
 *         sheet:      { origin: 'default'|'input'|'preset'|'editor', url?, fileName?,
 *                       dataUrl?, atlasFrames?, sourceFormat? },   // dataUrl 仅在表变化时随消息携带
 *         background: { present, url?, fileName?, dataUrl? },     // dataUrl 同上
 *       }
 *       宿主在应用网格或关闭对话框时落地素材，并回写节点 data.editorState。
 */

export const SPRITESTAGE_MSG = {
  ready: 'spritestage:ready',
  loadMedia: 'spritestage:load-media',
  export: 'spritestage:export',
  exported: 'spritestage:exported',
  state: 'spritestage:state',
} as const;

/** 精灵表来源：default=内置骑士表；input/preset=宿主注入；editor=编辑器内导入 */
export type SpriteStageSheetOrigin = 'default' | 'input' | 'preset' | 'editor';

export interface HostLoadMediaSheet {
  dataUrl: string;
  fileName: string;
  /** 宿主侧原始 URL（用于快照身份回传，避免编辑器素材反复上传） */
  url?: string;
  origin?: Exclude<SpriteStageSheetOrigin, 'default'>;
  /** Godot .tres / Unity .meta / Atlas JSON 解析出的显式帧矩形 */
  atlasFrames?: AtlasFrame[];
  sourceFormat?: 'image' | 'godot' | 'unity' | 'atlas';
}

export interface HostLoadMediaPayload {
  sheet?: HostLoadMediaSheet;
  background?: { dataUrl: string; fileName: string; url?: string };
  state?: {
    grid?: GridConfig;
    actions?: SpriteAction[];
    config?: Partial<StageConfig>;
  };
}

/** 供防抖快照读取的当前编辑器状态（App 侧 useMemo 构建） */
export interface HostBridgeSnapshotSource {
  grid: GridConfig;
  gridSetupPending: boolean;
  actions: SpriteAction[];
  config: StageConfig;
  sheet: {
    name: string;
    src: string;
    presetUrl?: string;
    atlasFrames?: AtlasFrame[];
    sourceFormat?: string;
  };
  customBackground: { name: string; src: string } | null;
}

interface InjectedSheetIdentity {
  key: string;
  origin: 'input' | 'preset' | 'editor';
  url?: string;
  atlasFrames?: AtlasFrame[];
  sourceFormat?: string;
}

interface InjectedBackgroundIdentity {
  src: string;
  url?: string;
}

/** 是否被嵌入宿主 iframe（独立打开时 window.parent === window） */
export function isEmbedded(): boolean {
  return typeof window !== 'undefined' && window.parent !== window;
}

/** 向宿主发消息（同源 targetOrigin，防泄漏） */
function postToParent(type: string, payload: unknown): void {
  if (!isEmbedded()) return;
  try {
    window.parent.postMessage({ type, payload }, window.location.origin);
  } catch (err) {
    console.error('[spritestage-bridge] postToParent failed:', err);
  }
}

/** 精灵表指纹：src 相同但帧矩形/格式变化（如拖入 .tres 配置）也能识别为编辑器内改动 */
function sheetKeyOf(sheet: {
  src: string;
  atlasFrames?: AtlasFrame[];
  sourceFormat?: string;
}): string {
  return `${sheet.sourceFormat ?? ''}|${sheet.src}|${sheet.atlasFrames?.length ?? 0}`;
}

/** 截取舞台画布当前画面（StageCanvas 容器 data-testid="stage-canvas"） */
function captureStageCanvasDataUrl(): string | null {
  const el = document.querySelector('[data-testid="stage-canvas"] canvas');
  if (!(el instanceof HTMLCanvasElement)) return null;
  try {
    return el.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * 宿主桥 hook：挂 ready + 消息监听（load-media / export），编辑器状态防抖快照推送。
 *
 * @param options.defaultSheetSrc 内置默认骑士表的 dataUrl（快照时识别 origin='default'）
 * @param options.snapshot        当前编辑器状态（App useMemo，引用变化触发防抖快照）
 * @param options.onLoadMedia     宿主注入素材/草稿回调（App 应用到 state）
 */
export function useHostBridge(options: {
  defaultSheetSrc: string;
  snapshot: HostBridgeSnapshotSource;
  onLoadMedia: (payload: HostLoadMediaPayload) => void;
}): (snapshot: HostBridgeSnapshotSource, gridApplied?: boolean) => void {
  const { defaultSheetSrc, snapshot, onLoadMedia } = options;

  const injectedSheetRef = useRef<InjectedSheetIdentity | null>(null);
  const injectedBackgroundRef = useRef<InjectedBackgroundIdentity | null>(null);
  const lastSentSheetKeyRef = useRef<string>('');
  const lastSentBackgroundSrcRef = useRef<string>('');
  const onLoadMediaRef = useRef(onLoadMedia);
  onLoadMediaRef.current = onLoadMedia;

  // ready + 消息监听（挂载一次）
  useEffect(() => {
    if (!isEmbedded()) return;
    const targetOrigin = window.location.origin;

    postToParent(SPRITESTAGE_MSG.ready, {});

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== targetOrigin || event.source !== window.parent) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

      if (msg.type === SPRITESTAGE_MSG.loadMedia) {
        const payload = (msg.payload ?? {}) as HostLoadMediaPayload;
        const sheet = payload.sheet;
        if (sheet?.dataUrl) {
          injectedSheetRef.current = {
            key: sheetKeyOf({
              src: sheet.dataUrl,
              atlasFrames: sheet.atlasFrames,
              sourceFormat: sheet.sourceFormat ?? 'image',
            }),
            origin: sheet.origin ?? 'editor',
            url: sheet.url,
            atlasFrames: sheet.atlasFrames,
            sourceFormat: sheet.sourceFormat,
          };
          // 身份变化后强制重发一次完整快照（含 dataUrl），宿主据此上传/记录
          lastSentSheetKeyRef.current = '';
        }
        const background = payload.background;
        if (background?.dataUrl) {
          injectedBackgroundRef.current = { src: background.dataUrl, url: background.url };
          lastSentBackgroundSrcRef.current = '';
        }
        onLoadMediaRef.current(payload);
      } else if (msg.type === SPRITESTAGE_MSG.export) {
        const dataUrl = captureStageCanvasDataUrl();
        if (dataUrl) {
          postToParent(SPRITESTAGE_MSG.exported, {
            images: [
              {
                dataUrl,
                fileName: `sprite-stage-${Date.now()}.png`,
              },
            ],
          });
        } else {
          postToParent(SPRITESTAGE_MSG.exported, {
            error: '未找到舞台画布（网格编辑模式？切回舞台后重试）',
          });
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
    };
  }, []);

  const sendSnapshot = useCallback((snapshot: HostBridgeSnapshotSource, gridApplied = false) => {
    if (!isEmbedded()) return;
    const sheetKey = sheetKeyOf(snapshot.sheet);
    const injected = injectedSheetRef.current;
    let sheetInfo: {
      origin: SpriteStageSheetOrigin;
      url?: string;
      fileName?: string;
      dataUrl?: string;
      atlasFrames?: AtlasFrame[];
      sourceFormat?: string;
    };
    if (injected && sheetKey === injected.key) {
      sheetInfo = {
        origin: injected.origin,
        url: injected.url,
        fileName: snapshot.sheet.name,
        atlasFrames: injected.atlasFrames,
        sourceFormat: injected.sourceFormat,
      };
    } else if (snapshot.sheet.presetUrl) {
      sheetInfo = { origin: 'preset', url: snapshot.sheet.presetUrl, fileName: snapshot.sheet.name };
    } else if (snapshot.sheet.src === defaultSheetSrc) {
      sheetInfo = { origin: 'default' };
    } else {
      sheetInfo = { origin: 'editor', fileName: snapshot.sheet.name };
      // 大字段（dataUrl/帧矩形）仅在身份变化的那一次消息携带，避免每次快照重发 1MB+
      if (sheetKey !== lastSentSheetKeyRef.current) {
        sheetInfo.dataUrl = snapshot.sheet.src;
        if (snapshot.sheet.atlasFrames?.length) {
          sheetInfo.atlasFrames = snapshot.sheet.atlasFrames;
        }
        if (snapshot.sheet.sourceFormat) {
          sheetInfo.sourceFormat = snapshot.sheet.sourceFormat;
        }
      }
    }
    lastSentSheetKeyRef.current = sheetKey;

    const bg = snapshot.customBackground;
    const injectedBg = injectedBackgroundRef.current;
    let backgroundInfo: {
      present: boolean;
      url?: string;
      fileName?: string;
      dataUrl?: string;
    };
    if (!bg) {
      backgroundInfo = { present: false };
    } else {
      backgroundInfo = {
        present: true,
        fileName: bg.name,
        url:
          injectedBg && injectedBg.src === bg.src ? injectedBg.url : undefined,
      };
      if (bg.src !== lastSentBackgroundSrcRef.current) {
        backgroundInfo.dataUrl = bg.src;
      }
    }
    lastSentBackgroundSrcRef.current = bg?.src ?? '';

    postToParent(SPRITESTAGE_MSG.state, {
      grid: snapshot.grid,
      gridSetupPending: snapshot.gridSetupPending,
      gridApplied,
      actions: snapshot.actions,
      config: snapshot.config,
      sheet: sheetInfo,
      background: backgroundInfo,
    });
  }, [defaultSheetSrc]);

  // 普通编辑防抖，显式应用网格由 App 直接发送。
  useEffect(() => {
    if (!isEmbedded()) return;
    const timer = window.setTimeout(() => sendSnapshot(snapshot), 300);
    return () => window.clearTimeout(timer);
  }, [snapshot, sendSnapshot]);

  return sendSnapshot;
}

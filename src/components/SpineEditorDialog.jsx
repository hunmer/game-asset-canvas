import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@flow-spaces/ui';
import MaskPaintDialog from './MaskPaintDialog';
import useSettings from '../hooks/useSettings';
import { useCanvasGallery } from '../utils/canvas-gallery';
import { generateImages, runWorkflow } from '../utils/workflow';
import { runCutout } from '../utils/cutout';
import { onAnyConfigChanged } from '../utils/storage';

/**
 * 骨骼编辑器对话框（宿主侧壳）：iframe 加载 vendor/spine-editor 构建产物
 * （dist/index.html），编辑核心（PixiJS/pixi-spine/换肤管线）全部在 app 内。
 *
 * 通信协议（spine-editor/src/bridge.js 已实现，spine: 前缀）：
 *   - iframe→父 spine:ready      → 父回 spine:init { assets, reskinEditorData, reskinLogs, settings }
 *   - iframe→父 spine:invoke     { requestId, method, args } 通用 RPC：
 *       uploadFile{dataUrl,fileName,type} / fetchUrl{url}→{dataUrl}（带 proxyImageUrl 兜底）
 *       callPluginTool / invokeService / generateImages / runWorkflow / runCutout
 *       reskinComplete{assets}→persisted 三件套 / maskPaint{imageSrc}→蒙版 URLs
 *       openGallery{items,startIndex}
 *     父回 spine:invoke-response { requestId, ok, result|error }
 *   - iframe→父 spine:save-state { reskinEditorData?, reskinLogs? } → 写节点 data（换肤状态持久化）
 *   - iframe→父 spine:save-image { url }  → onSave([url])          （截图 → output.images）
 *   - iframe→父 spine:save-video { url }  → onExportVideo(url)     （录制 → output.videos）
 *   - iframe→父 spine:save-spine { name, skel, atlas, png } → onExportSpine（三件套 → uploadedAssets + output.images）
 *   - iframe→父 spine:request-config → 父回 spine:config-ready { configs }（全量）
 *   - 父→iframe spine:config-changed { path, value }（spine-reskin-history.json 等增量转发）
 *   - iframe→父 spine:close      → onClose
 *
 * 蒙版重绘复用宿主 MaskPaintDialog（binary-mask 模式），结果经 RPC 响应回 iframe。
 * iframe 同源（父页面 origin + srcFileUrl 路径段），无跨域阻断。
 */
export default function SpineEditorDialog({
  open,
  assets,
  onSave,
  onExportVideo,
  onExportSpine,
  onReskinComplete,
  initialReskinData,
  onReskinDataChange,
  initialReskinLogs,
  onReskinLogsChange,
  onClose,
}) {
  const iframeRef = useRef(null);
  const readyRef = useRef(false);
  const [statusMsg, setStatusMsg] = useState('');
  const { settings } = useSettings();
  const openCanvasGallery = useCanvasGallery();

  // 稳定回调 refs：message 监听只订阅一次
  const callbacksRef = useRef({
    onSave, onExportVideo, onExportSpine, onReskinComplete, onReskinDataChange, onReskinLogsChange, onClose,
  });
  callbacksRef.current = {
    onSave, onExportVideo, onExportSpine, onReskinComplete, onReskinDataChange, onReskinLogsChange, onClose,
  };
  const propsRef = useRef({ assets, initialReskinData, initialReskinLogs });
  propsRef.current = { assets, initialReskinData, initialReskinLogs };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // 蒙版绘制（复用 MaskPaintDialog）：RPC promise 由对话框 onSave/onClose 决议
  const [maskPaintOpen, setMaskPaintOpen] = useState(false);
  const [maskPaintImages, setMaskPaintImages] = useState([]);
  const [maskPaintData, setMaskPaintData] = useState(null);
  const maskPaintResolveRef = useRef(null);

  // 构造 spine-editor dist/index.html 的同源 URL（projectId 从 srcFileUrl 解析）
  const appUrl = (() => {
    const AS = window.AgentSpaces;
    let projectId = 'game-asset-canvas';
    if (AS?.srcFileUrl) {
      const sample = AS.srcFileUrl('x');
      const m = sample.match(/\/api\/mini-apps\/([^\/]+)\/src\/file/);
      if (m) projectId = m[1];
    }
    return `${window.location.origin}/api/mini-apps/${projectId}/src/file/vendor/spine-editor/dist/index.html`;
  })();

  const postToIframe = useCallback((type, payload = {}) => {
    try {
      const w = iframeRef.current?.contentWindow;
      if (!w) return false;
      w.postMessage({ type, payload }, window.location.origin);
      return true;
    } catch (err) {
      console.error('[spine-parent] postToIframe failed:', type, err);
      return false;
    }
  }, []);

  // fetchUrl 用：http URL → dataUrl（宿主 proxyImageUrl 兜底跨域）
  const toDataUrl = useCallback(async (url) => {
    if (!url) throw new Error('URL 为空');
    if (url.startsWith('data:')) return url;
    const AS = window.AgentSpaces;
    const requestUrl = AS?.proxyImageUrl ? AS.proxyImageUrl(url) : url;
    const response = await fetch(requestUrl);
    if (!response.ok) throw new Error(`资源加载失败 (${response.status}): ${url}`);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('资源转 dataUrl 失败'));
      reader.readAsDataURL(blob);
    });
  }, []);

  const dataUrlToFile = async (dataUrl, fileName, fallbackType) => {
    const blob = await (await fetch(dataUrl)).blob();
    return new File([blob], fileName, { type: blob.type || fallbackType || 'application/octet-stream' });
  };

  // 通用 RPC 方法表：iframe 调用的宿主能力都在这里落地
  const invokeHandlersRef = useRef({
    uploadFile: async ({ dataUrl, fileName, type }) => {
      const AS = window.AgentSpaces;
      if (!AS?.uploadFile) throw new Error('宿主 uploadFile 不可用');
      const file = await dataUrlToFile(dataUrl, fileName || 'file', type);
      return await AS.uploadFile(file);
    },
    fetchUrl: async ({ url }) => ({ dataUrl: await toDataUrl(url) }),
    callPluginTool: async ({ pluginId, toolName, args }) => {
      const AS = window.AgentSpaces;
      if (!AS?.callPluginTool) throw new Error('宿主 callPluginTool 不可用');
      return await AS.callPluginTool(pluginId, toolName, args);
    },
    invokeService: async ({ handler, payload }) => {
      const AS = window.AgentSpaces;
      if (!AS?.invokeService) throw new Error('宿主 invokeService 不可用');
      return await AS.invokeService(handler, payload);
    },
    generateImages: async ({ workflowId, input, opts }) => (
      generateImages(workflowId, input, opts || {})
    ),
    runWorkflow: async ({ workflowId, input, opts }) => (
      runWorkflow(workflowId, input, opts || {})
    ),
    runCutout: async ({ mode, inputUrls, modeParams, ctx }) => (
      runCutout(mode, inputUrls, modeParams || {}, { ...(ctx || {}), runWorkflowFn: runWorkflow })
    ),
    reskinComplete: async ({ reskinAssets }) => {
      const result = await callbacksRef.current.onReskinComplete?.(reskinAssets);
      return result || null;
    },
    maskPaint: async ({ imageSrc }) => new Promise((resolve, reject) => {
      maskPaintResolveRef.current = { resolve, reject };
      setMaskPaintImages(imageSrc ? [imageSrc] : []);
      setMaskPaintOpen(true);
      setStatusMsg('蒙版绘制中…（在弹出的画板中涂白需要重绘的部件区域）');
    }),
    openGallery: async ({ items, startIndex }) => {
      openCanvasGallery?.(items || [], startIndex || 0);
      return null;
    },
  });
  // openCanvasGallery 来自 hook，可能随 context 变化，单独同步
  const galleryRef = useRef(openCanvasGallery);
  galleryRef.current = openCanvasGallery;
  useEffect(() => {
    invokeHandlersRef.current.openGallery = async ({ items, startIndex }) => {
      galleryRef.current?.(items || [], startIndex || 0);
      return null;
    };
  }, []);

  // 全局 message 监听（打开时订阅）
  useEffect(() => {
    if (!open) return undefined;
    const onMsg = async (event) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data || {};
      if (typeof msg !== 'object' || typeof msg.type !== 'string' || !msg.type.startsWith('spine:')) return;
      const p = msg.payload || {};
      const type = msg.type.slice('spine:'.length);

      if (type === 'ready') {
        readyRef.current = true;
        const { assets: initAssets, initialReskinData: initData, initialReskinLogs: initLogs } = propsRef.current;
        const canvasSettings = settingsRef.current?.canvasSettings || {};
        postToIframe('spine:init', {
          assets: initAssets || null,
          reskinEditorData: initData || null,
          reskinLogs: initLogs || null,
          settings: {
            editImageWorkflowId: canvasSettings.editImageWorkflowId || '',
            imageEnchanterWorkflowId: canvasSettings.imageEnchanterWorkflowId || '',
            editImageModels: canvasSettings.editImageModels || null,
          },
        });
        setStatusMsg('骨骼编辑器已就绪');
        return;
      }

      if (type === 'invoke') {
        const { requestId, method, args } = p;
        const handler = invokeHandlersRef.current[method];
        if (!handler) {
          postToIframe('spine:invoke-response', { requestId, ok: false, error: `未知宿主方法: ${method}` });
          return;
        }
        try {
          const result = await handler(args || {});
          postToIframe('spine:invoke-response', { requestId, ok: true, result: result === undefined ? null : result });
        } catch (err) {
          console.error('[spine-parent] invoke failed:', method, err);
          postToIframe('spine:invoke-response', { requestId, ok: false, error: err?.message || String(err) });
        }
        return;
      }

      if (type === 'save-state') {
        if (p.reskinEditorData !== undefined) callbacksRef.current.onReskinDataChange?.(p.reskinEditorData);
        if (p.reskinLogs !== undefined) callbacksRef.current.onReskinLogsChange?.(p.reskinLogs);
        return;
      }

      if (type === 'save-image') {
        if (p.url) callbacksRef.current.onSave?.([p.url]);
        return;
      }

      if (type === 'save-video') {
        if (p.url) callbacksRef.current.onExportVideo?.(p.url);
        return;
      }

      if (type === 'save-spine') {
        if (p.skel && p.atlas && p.png) {
          callbacksRef.current.onExportSpine?.({
            name: p.name || 'spine', skel: p.skel, atlas: p.atlas, png: p.png,
          });
          setStatusMsg(`已导出 Spine 三件套：${p.name || 'spine'}`);
        }
        return;
      }

      if (type === 'request-config') {
        const AS = window.AgentSpaces;
        AS?.onConfigReady?.((configs) => {
          postToIframe('spine:config-ready', { configs: configs || {} });
        });
        return;
      }

      if (type === 'close') {
        callbacksRef.current.onClose?.();
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [open, postToIframe, toDataUrl]);

  // 宿主配置变更 → 转发 iframe（换肤历史 spine-reskin-history.json 等）
  useEffect(() => {
    if (!open) return undefined;
    return onAnyConfigChanged((path, value) => {
      postToIframe('spine:config-changed', { path, value });
    });
  }, [open, postToIframe]);

  // 打开时重置
  useEffect(() => {
    if (open) {
      readyRef.current = false;
      setStatusMsg('正在加载骨骼编辑器…');
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
      <DialogContent
        className="gap-0 p-0 overflow-hidden flex flex-col w-[96vw] max-w-[96vw] sm:max-w-none"
        style={{ width: '96vw', maxWidth: '96vw', maxHeight: '94vh', height: '94vh' }}
      >
        <DialogHeader className="px-4 py-3 border-b border-border !gap-0">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle>🦴 骨骼编辑器</DialogTitle>
          </div>
          {statusMsg && <div className="mt-1 text-[11px] text-muted-foreground">{statusMsg}</div>}
        </DialogHeader>

        <div className="relative flex min-h-0 flex-1 bg-muted">
          <iframe
            ref={iframeRef}
            src={appUrl}
            title="骨骼编辑器"
            allow="autoplay; fullscreen"
            className="h-full w-full border-0"
            onLoad={() => { if (!readyRef.current) setStatusMsg(''); }}
          />
        </div>

        <MaskPaintDialog
          open={maskPaintOpen}
          mode="binary-mask"
          inputImages={maskPaintImages}
          initialData={maskPaintData}
          onDataChange={setMaskPaintData}
          onSave={(urls) => {
            maskPaintResolveRef.current?.resolve?.(urls);
            maskPaintResolveRef.current = null;
            setMaskPaintOpen(false);
            setStatusMsg('蒙版已回传骨骼编辑器');
          }}
          onClose={() => {
            if (maskPaintResolveRef.current) {
              maskPaintResolveRef.current.reject?.(new Error('蒙版绘制已取消'));
              maskPaintResolveRef.current = null;
            }
            setMaskPaintOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

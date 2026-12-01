import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@flow-spaces/ui';
import { extractReadableFileName } from './GridCutStudioDialog';

/**
 * 完美像素工作台对话框（TachiSnap Studio）：iframe 加载本地
 * vendor/tachisnap-studio/dist/index.html。
 *
 * 通信协议（vendor/tachisnap-studio/src/services/hostBridge.ts 已实现，同源 postMessage）：
 *   - iframe→父 `tachisnap:ready`：工作台挂载完成
 *   - 父→iframe `tachisnap:load-media`：
 *       payload = { files: [{ id, dataUrl, fileName }], state: { mode?, params? } }
 *       整批导入为图片列表（替换现有），state 恢复上次的模式与处理参数
 *   - 父→iframe `tachisnap:export`：payload = {}（批量处理全部图片）
 *   - iframe→父 `tachisnap:exported`：
 *       payload = { images: [{ dataUrl, fileName }], error? }
 *       每张 dataUrl 经宿主 uploadFile 落盘为 http URL，回调 onSave({ images })
 *   - iframe→父 `tachisnap:state`（去抖）：
 *       payload = { mode, params, items: [{ name, width, height }] }
 *       存 ref，关闭时经 onPersistState 回写节点（下次打开恢复模式/参数；图片不持久化，
 *       上游素材每次经 load-media 重新注入）
 *
 * 文件 id 用 `f${index}` 与输入列表位置一一对应。
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {string[]} props.inputFiles 输入图片 URL（上游连线派生 data.images），就绪后整批注入
 * @param {object} [props.editorState] 节点持久化的编辑态 { mode, params, items }
 * @param {(result: { images: string[] }) => void} props.onSave 导出完成回调
 * @param {(snapshot: object) => void} [props.onPersistState] 关闭时回写编辑态
 * @param {() => void} props.onClose
 */
export default function TachiSnapDialog({
  open, inputFiles, editorState, onSave, onPersistState, onClose,
}) {
  const iframeRef = useRef(null);
  const readyRef = useRef(false);          // 工作台是否已就绪
  const injectedKeyRef = useRef('');       // 本轮注入的输入文件指纹（避免重复注入）
  const stateRef = useRef(null);           // 工作台推送的最新编辑态快照
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const onPersistStateRef = useRef(onPersistState);
  onPersistStateRef.current = onPersistState;
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [exporting, setExporting] = useState(false);

  const inputs = Array.isArray(inputFiles) ? inputFiles : [];

  // 构造 TachiSnap Studio dist/index.html 的同源 URL（projectId 解析同 GridCutStudioDialog）
  const editorUrl = (() => {
    const AS = window.AgentSpaces;
    let projectId = 'game-asset-canvas';
    if (AS?.srcFileUrl) {
      const sample = AS.srcFileUrl('x');
      const m = sample.match(/\/api\/mini-apps\/([^/]+)\/src\/file/);
      if (m) projectId = m[1];
    }
    return `${window.location.origin}/api/mini-apps/${projectId}/src/file/vendor/tachisnap-studio/dist/index.html`;
  })();

  // postMessage 到 iframe（同源，可直访 contentWindow；try/catch 兜底）
  const postToIframe = useCallback((type, payload = {}) => {
    try {
      const w = iframeRef.current?.contentWindow;
      if (!w) return false;
      w.postMessage({ type, payload }, window.location.origin);
      return true;
    } catch (err) {
      console.error('[tachisnap-parent] postToIframe failed:', err);
      return false;
    }
  }, []);

  // 把一个图片 URL 转成 dataUrl（fetch 同源 / proxyImageUrl）
  const urlToDataUrl = useCallback(async (url) => {
    const AS = window.AgentSpaces;
    const proxied = AS?.proxyImageUrl ? AS.proxyImageUrl(url) : url;
    const resp = await fetch(proxied);
    if (!resp.ok) throw new Error(`图片读取失败（${resp.status}）`);
    const blob = await resp.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('图片转 base64 失败'));
      reader.readAsDataURL(blob);
    });
  }, []);

  // 就绪后注入输入文件（按指纹去重，同一组文件不重复导入）
  const injectFiles = useCallback(async () => {
    if (!readyRef.current || !inputs.length) return;
    const key = inputs.join('|');
    if (injectedKeyRef.current === key) return;
    injectedKeyRef.current = key;
    setStatusMsg(`正在载入 ${inputs.length} 张输入图片…`);
    try {
      const files = [];
      for (let i = 0; i < inputs.length; i++) {
        files.push({
          id: `f${i}`,
          dataUrl: await urlToDataUrl(inputs[i]),
          // 可读文件名（去 uuid 后缀）：文件名与导出名前缀更友好，失败回退序号
          fileName: extractReadableFileName(inputs[i]) || `输入图片-${i + 1}`,
        });
      }
      const ok = postToIframe('tachisnap:load-media', {
        files,
        // 恢复上次的模式/参数（图片本身不持久化，经上方 files 重新注入）
        state: editorState ? { mode: editorState.mode, params: editorState.params } : undefined,
      });
      if (!ok) throw new Error('postMessage 到 iframe 失败');
      setStatusMsg(`已载入 ${files.length} 张图片`);
    } catch (err) {
      console.error('[tachisnap-parent] inject files failed:', err);
      setLoadError(`输入图片载入失败：${err?.message || String(err)}`);
    }
  }, [inputs, editorState, urlToDataUrl, postToIframe]);

  // 全局 message 监听
  useEffect(() => {
    if (!open) return;
    const onMsg = async (event) => {
      if (event.origin !== window.location.origin || event.source !== iframeRef.current?.contentWindow) return;
      const msg = event.data || {};
      if (typeof msg !== 'object' || !msg.type) return;
      if (msg.type === 'tachisnap:ready') {
        readyRef.current = true;
        setReady(true);
        setStatusMsg(inputs.length ? '工作台已就绪，准备载入输入图片…' : '工作台已就绪（可在顶部上传或拖入/粘贴图片）');
        injectFiles();
      } else if (msg.type === 'tachisnap:state') {
        // 工作台编辑态快照（去抖推送）：存 ref，关闭时回写节点
        stateRef.current = msg.payload || null;
      } else if (msg.type === 'tachisnap:exported') {
        // 导出列表：图片 dataUrl 逐张 uploadFile 落盘为 http URL
        const images = msg.payload?.images || [];
        if (!images.length) {
          setExporting(false);
          setLoadError(`导出失败：${msg.payload?.error || '没有可导出的图片'}`);
          return;
        }
        try {
          const AS = window.AgentSpaces;
          if (!AS?.uploadFile) throw new Error('宿主 uploadFile 不可用');
          const imageUrls = [];
          for (let i = 0; i < images.length; i++) {
            const dataUrl = images[i].dataUrl;
            const fileName = images[i].fileName || `tachisnap-${i + 1}.png`;
            const blob = await (await fetch(dataUrl)).blob();
            const file = new File([blob], fileName, { type: blob.type || 'image/png' });
            const uploaded = await AS.uploadFile(file);
            const httpUrl = uploaded?.url || uploaded?.httpPath;
            if (httpUrl) imageUrls.push(httpUrl);
            setStatusMsg(`导出中 ${i + 1}/${images.length}…`);
          }
          setExporting(false);
          if (imageUrls.length) {
            setStatusMsg(`已导出 ${imageUrls.length} 张图片`);
            onSaveRef.current?.({ images: imageUrls });
          } else {
            setStatusMsg('导出图片上传失败');
          }
        } catch (err) {
          console.error('[tachisnap-parent] exported upload failed:', err);
          setExporting(false);
          setLoadError(err?.message || String(err));
        }
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [open, injectFiles]);

  // 打开时重置状态（iframe 每次重挂）
  useEffect(() => {
    if (open) {
      readyRef.current = false;
      injectedKeyRef.current = '';
      stateRef.current = null;
      setReady(false);
      setLoadError('');
      setExporting(false);
      setStatusMsg('正在加载完美像素工作台…');
    }
  }, [open]);

  // 关闭时把工作台编辑态回写节点（下次打开恢复模式/参数）
  const handleClose = useCallback(() => {
    const snapshot = stateRef.current;
    if (snapshot && typeof snapshot === 'object' && snapshot.mode && snapshot.params) {
      onPersistStateRef.current?.(snapshot);
    }
    onClose?.();
  }, [onClose]);

  // 头部「导出到画布」按钮：请求 iframe 批量处理全部图片
  const handleExport = useCallback(() => {
    if (!readyRef.current || exporting) return;
    setExporting(true);
    setLoadError('');
    setStatusMsg('正在批量处理并导出全部图片…');
    const ok = postToIframe('tachisnap:export', {});
    if (!ok) {
      setExporting(false);
      setLoadError('工作台尚未就绪');
    }
  }, [exporting, postToIframe]);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !exporting) handleClose(); }}>
      <DialogContent
        className="gap-0 p-0 overflow-hidden flex flex-col w-[92vw] max-w-[92vw] sm:max-w-none"
        style={{ width: '92vw', maxWidth: '92vw', maxHeight: '94vh', height: '94vh' }}
      >
        <DialogHeader className="px-4 py-3 pr-12 border-b border-border !gap-0">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle>📷 完美像素工作台</DialogTitle>
            <button
              type="button"
              onClick={handleExport}
              disabled={!ready || exporting}
              className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              {exporting ? '导出中…' : '导出图片到画布'}
            </button>
          </div>
          {statusMsg && <div className="mt-1 text-[11px] text-muted-foreground">{statusMsg}</div>}
        </DialogHeader>

        {loadError && (
          <p className="px-4 py-2 text-xs text-red-500 bg-red-500/10 whitespace-pre-wrap">
            {loadError}
          </p>
        )}

        {/* 工作台 iframe 主体 */}
        <div className="relative flex min-h-0 flex-1 bg-white">
          <iframe
            ref={iframeRef}
            src={editorUrl}
            title="完美像素工作台"
            allow="fullscreen"
            className="h-full w-full border-0"
          />
        </div>

        <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
          支持上游连线注入或编辑器内上传/拖拽/粘贴图片；WASM 像素化（降色/去背景/放大）或精灵图网格化，
          导出后回写节点输出。「导出到画布」会按当前参数批量处理全部图片。
        </div>
      </DialogContent>
    </Dialog>
  );
}

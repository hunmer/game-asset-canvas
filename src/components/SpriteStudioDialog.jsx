import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@flow-spaces/ui';
import { DEFAULT_MODEL, MODEL_OPTIONS, WORKFLOWS } from '../utils/constants';
import { generateImages } from '../utils/workflow';

/**
 * 精灵动作表工作台对话框：iframe 加载 vendored sprite-sheet-studio 构建产物
 * （vendor/sprite-sheet-studio/dist/index.html）。
 *
 * 通信协议（vendor/sprite-sheet-studio/src/services/hostBridge.ts 已实现）：
 *   - iframe→父 `sprstudio:ready`：编辑器挂载完成
 *   - 父→iframe `sprstudio:init`：payload = { state, skeletonUrl }，
 *       state 为节点 data.editorState 草稿，skeletonUrl 为节点第一张输入图
 *       （画布输入是骨架图的权威源，非空时编辑器内替换 skeleton）
 *   - iframe→父 `sprstudio:state`：payload = { state }，防抖快照，父侧经
 *       onStateChange 存回节点 data.editorState
 *   - iframe→父 `sprstudio:generate` { requestId, prompt, images, aspect, modelDisplayName }：
 *       图生图请求，父侧走 generateImages + WORKFLOWS.edit_image（与【图生图】节点同一执行链）
 *   - 父→iframe `sprstudio:generated` { requestId, ok, url? | error? }
 *   - iframe→父 `sprstudio:upload` { requestId, base64, mimeType, name }：
 *       dataUrl 上传换持久 http URL → `sprstudio:uploaded` { requestId, ok, url? | error? }
 *   - 父→iframe `sprstudio:export` { requestId }：请求编辑器收集当前主图 + 图层
 *   - iframe→父 `sprstudio:exported` { requestId, images: [{dataUrl, fileName}] }：
 *       每张经宿主 uploadFile 转 http URL 后回调 onSave(urls)
 *
 * iframe 同源（父页面 origin + srcFileUrl 路径段），无跨域阻断。
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {string[]} props.inputImages 输入图 URL（上传 + 上游连线，去重保序），第一张作为编辑器骨架图
 * @param {object|null} props.editorState 节点存的编辑器草稿（StudioState 快照）
 * @param {(state: object) => void} props.onStateChange 编辑器状态防抖回调（写节点 data.editorState）
 * @param {(urls: string[]) => void} props.onSave 应用到画布：导出图上传后的 http URL 列表
 * @param {() => void} props.onClose
 */
export default function SpriteStudioDialog({ open, inputImages, editorState, onStateChange, onSave, onClose }) {
  const iframeRef = useRef(null);
  const readyRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [exporting, setExporting] = useState(false);

  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  const inputs = Array.isArray(inputImages) ? inputImages : [];

  // editorState 只在 iframe ready 时注入一次；后续编辑由 state 消息回写
  const editorStateRef = useRef(editorState);
  const stateInjectedRef = useRef(false);
  editorStateRef.current = editorState;
  const inputsRef = useRef(inputs);
  inputsRef.current = inputs;

  // onStateChange 防抖：编辑器内每次操作都会上报快照，直接透传会高频触发画布写
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;
  const stateFlushTimer = useRef(undefined);

  // cache-bust：dist/index.html 无内容 hash，浏览器可能缓存旧构建；每次打开用新时间戳强制拉最新产物
  const editorUrl = useMemo(() => {
    const AS = window.AgentSpaces;
    let projectId = 'game-asset-canvas';
    if (AS?.srcFileUrl) {
      const sample = AS.srcFileUrl('x');
      const m = sample.match(/\/api\/mini-apps\/([^/]+)\/src\/file/);
      if (m) projectId = m[1];
    }
    const bust = open ? `?_v=${Date.now()}` : '';
    return `${window.location.origin}/api/mini-apps/${projectId}/src/file/vendor/sprite-sheet-studio/dist/index.html${bust}`;
  }, [open]);

  const postToIframe = useCallback((type, payload = {}) => {
    try {
      const w = iframeRef.current?.contentWindow;
      if (!w) return false;
      w.postMessage({ type, payload }, window.location.origin);
      return true;
    } catch (err) {
      console.error('[sprite-studio-parent] postToIframe failed:', err);
      return false;
    }
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onMsg = async (event) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data || {};
      if (typeof msg !== 'object' || !msg.type) return;

      if (msg.type === 'sprstudio:ready') {
        readyRef.current = true;
        setReady(true);
        setStatusMsg('工作台已就绪');
        stateInjectedRef.current = true;
        postToIframe('sprstudio:init', {
          state: editorStateRef.current ?? null,
          skeletonUrl: inputsRef.current[0] || null,
        });
        return;
      }

      if (msg.type === 'sprstudio:state') {
        const state = msg.payload?.state;
        if (state && typeof state === 'object') {
          clearTimeout(stateFlushTimer.current);
          stateFlushTimer.current = setTimeout(() => {
            onStateChangeRef.current?.(state);
          }, 500);
        }
        return;
      }

      if (msg.type === 'sprstudio:generate') {
        const { requestId, prompt, images, aspect, modelDisplayName } = msg.payload || {};
        if (!requestId) return;
        try {
          setStatusMsg('图生图生成中…（走【图生图】工作流，可能需要几分钟）');
          // vendor 侧传的是显示名（如 '🍌 Nano Banana 3'），不在画布模型列表时回退默认模型
          const model = MODEL_OPTIONS.some((o) => o.value === modelDisplayName)
            ? modelDisplayName
            : DEFAULT_MODEL;
          const result = await generateImages(WORKFLOWS.edit_image, {
            images: Array.isArray(images) ? images : [],
            prompt: String(prompt || ''),
            model,
            aspect: aspect || '16:9',
            size: '1k',
          });
          const url = result?.urls?.[0];
          if (!url) throw new Error('工作流未返回图片');
          setStatusMsg('生成完成');
          postToIframe('sprstudio:generated', { requestId, ok: true, url });
        } catch (err) {
          console.error('[sprite-studio-parent] generate failed:', err);
          setStatusMsg('生成失败');
          postToIframe('sprstudio:generated', {
            requestId,
            ok: false,
            error: err?.message || String(err),
          });
        }
        return;
      }

      if (msg.type === 'sprstudio:upload') {
        const { requestId, base64, mimeType, name } = msg.payload || {};
        if (!requestId) return;
        try {
          const AS = window.AgentSpaces;
          if (!AS?.uploadFile) throw new Error('宿主 uploadFile 不可用');
          const blob = await (await fetch(`data:${mimeType || 'image/png'};base64,${base64}`)).blob();
          const file = new File([blob], name || 'upload.png', { type: blob.type || 'image/png' });
          const uploaded = await AS.uploadFile(file);
          const url = uploaded?.url || uploaded?.httpPath;
          if (!url) throw new Error('上传失败');
          postToIframe('sprstudio:uploaded', { requestId, ok: true, url });
        } catch (err) {
          console.error('[sprite-studio-parent] upload failed:', err);
          postToIframe('sprstudio:uploaded', {
            requestId,
            ok: false,
            error: err?.message || String(err),
          });
        }
        return;
      }

      if (msg.type === 'sprstudio:exported') {
        const { requestId, images } = msg.payload || {};
        if (!requestId) return;
        try {
          const list = Array.isArray(images) ? images : [];
          if (!list.length) throw new Error('没有可导出的内容（请先生成或上传）');
          const AS = window.AgentSpaces;
          if (!AS?.uploadFile) throw new Error('宿主 uploadFile 不可用');
          const urls = [];
          for (let i = 0; i < list.length; i++) {
            const blob = await (await fetch(list[i].dataUrl)).blob();
            const fileName = list[i].fileName || `sprite-${i + 1}.png`;
            const file = new File([blob], fileName, { type: blob.type || 'image/png' });
            const uploaded = await AS.uploadFile(file);
            const url = uploaded?.url || uploaded?.httpPath;
            if (!url) throw new Error(`第 ${i + 1} 张上传失败`);
            urls.push(url);
            setStatusMsg(`导出中 ${i + 1}/${list.length}…`);
          }
          postToIframe('sprstudio:exported', { requestId, ok: true, urls });
          setExporting(false);
          setStatusMsg(`已应用 ${urls.length} 张图到画布节点`);
          onSaveRef.current?.(urls);
        } catch (err) {
          console.error('[sprite-studio-parent] exported upload failed:', err);
          setExporting(false);
          setStatusMsg('导出失败');
          postToIframe('sprstudio:exported', {
            requestId,
            ok: false,
            error: err?.message || String(err),
          });
          setLoadError(`应用到画布失败：${err?.message || String(err)}`);
        }
        return;
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [open, postToIframe]);

  useEffect(() => {
    if (open) {
      readyRef.current = false;
      stateInjectedRef.current = false;
      setReady(false);
      setLoadError('');
      setExporting(false);
      setStatusMsg('正在加载精灵动作表工作台…');
    } else {
      clearTimeout(stateFlushTimer.current);
    }
  }, [open]);

  const handleApply = useCallback(() => {
    if (!readyRef.current || exporting) return;
    setExporting(true);
    setStatusMsg('正在收集编辑器内容…');
    const requestId = `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const ok = postToIframe('sprstudio:export', { requestId });
    if (!ok) {
      setExporting(false);
      setLoadError('工作台尚未就绪');
    }
  }, [exporting, postToIframe]);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent
        className="gap-0 p-0 overflow-hidden flex flex-col w-[92vw] max-w-[92vw] sm:max-w-none"
        style={{ width: '92vw', maxWidth: '92vw', maxHeight: '94vh', height: '94vh' }}
      >
        <DialogHeader className="px-4 py-3 border-b border-border !gap-0">
          <div className="flex items-center justify-between gap-3 pr-12">
            <DialogTitle>精灵动作表工作台</DialogTitle>
            <button
              type="button"
              onClick={handleApply}
              disabled={!ready || exporting}
              className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              {exporting ? '导出中…' : '应用到画布'}
            </button>
          </div>
          {statusMsg && <div className="mt-1 text-[11px] text-muted-foreground">{statusMsg}</div>}
        </DialogHeader>

        {loadError && (
          <p className="px-4 py-2 text-xs text-red-500 bg-red-500/10 whitespace-pre-wrap">
            {loadError}
          </p>
        )}

        <div className="relative flex min-h-0 flex-1 bg-white">
          <iframe
            ref={iframeRef}
            src={editorUrl}
            title="精灵动作表工作台"
            allow="fullscreen; downloads"
            className="h-full w-full border-0"
          />
        </div>

        <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
          上传骨架图 → 生成动作序列帧 → 勾选合并 → 换装/拆部件 · 生成走【图生图】工作流 · 「应用到画布」把当前主图与图层写回节点输出
        </div>
      </DialogContent>
    </Dialog>
  );
}

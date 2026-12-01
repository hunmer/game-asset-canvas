import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@flow-spaces/ui';
import { getInputName, projectFrameEditorState, retainHiddenFrameEditorAssets } from '../utils/frame-editor-inputs';
import {
  extractFrameEditorVideo,
  loadFrameEditorState,
  persistFrameEditorSnapshot,
  resolveFrameEditorSnapshot,
  saveFrameEditorBlob,
  storeFrameEditorState,
} from '../utils/frame-editor-storage';

/**
 * 帧编辑器（FrameStudio）对话框：iframe 加载本地 framepacker 构建产物
 * （vendor/framepacker/dist/index.html）。
 *
 * 通信协议（双向，同源 postMessage）：
 *   - iframe→父 `framestudio:ready`：
 *       FrameStudio 挂载完成后通知宿主。
 *   - 父→iframe `framestudio:restore-state`：
 *       payload = { snapshot }；宿主从节点 data.editorState 读取内联快照或快照 URL，
 *       iframe 恢复完成回执 `framestudio:state-restored`。
 *   - 父→iframe `framestudio:import-from-node`：
 *       payload = { files: [{ name, url }] }（http URL，iframe 同源 fetch 成 File），
 *       把「尚未注入过」的上游连线输入导入为编辑素材（快照 importedInputs 去重）。
 *   - iframe→父 `framestudio:export-to-node`：
 *       payload = { files: [{ name, mimeType, dataUrl }] }
 *       导出对话框点【导出到节点】触发；Dialog 把每个 dataUrl 经宿主
 *       uploadFile 转 http URL，按 mimeType 分流后一次性 onExport(result)。
 *       result = { images: string[], videos: string[], files: [{name,size,url}] }
 *   - 父→iframe `framestudio:collect-state`（关闭前）：
 *       iframe 用 `framestudio:collected-state` 回发工作区和新增 Blob。
 *       宿主保存二进制文件后，把含文件引用的快照写回节点。
 *       上传失败则放弃本次保存（节点保留上次状态）并仍然关闭。
 *
 * iframe 同源（父页面 origin + srcFileUrl 路径段），无跨域阻断。
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {string[]} [props.inputImages] 上游连线的图片 URL（打开时注入 iframe）
 * @param {string[]} [props.inputVideos] 上游连线的视频 URL（打开时注入 iframe）
 * @param {object} [props.editorState] 节点保存的编辑器工作区快照（data.editorState）
 * @param {(snapshot: object) => void} [props.onPersistState] 关闭时把最终快照写回节点
 * @param {(result: {images: string[], videos: string[], files: Array<{name: string, size: number, url: string}>}) => void} props.onExport
 * @param {() => void} props.onClose
 */
export default function FrameEditorDialog({
  open,
  inputImages = [],
  inputVideos = [],
  editorState,
  onPersistState,
  onExport,
  onClose,
  /**
   * 宿主预设参数（可选，透传 framestudio:apply-params 给 iframe）：
   * { fps?, frameCount?, format?, lockFps?, lockFormat? }
   * - frameCount：按视频时长换算 fps（如 72 = 每 5° 一帧，立绘转台用）
   * - lockFps/lockFormat：锁死帧编辑器对应控件，防止与消费端约定错位
   */
  presetParams,
}) {
  const [loaded, setLoaded] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [loadError, setLoadError] = useState('');
  const iframeRef = useRef(null);
  const pendingInputRef = useRef(null);
  const readyRef = useRef(false);
  const restoreBlockedRef = useRef(false);
  const loadedSnapshotRef = useRef(null);
  const videoJobsRef = useRef(new Map());
  const hiddenAssetsRef = useRef([]);
  const persistingRef = useRef(false);
  const restoredResolveRef = useRef(null);
  const collectedResolveRef = useRef(null);
  const onExportRef = useRef(onExport);
  onExportRef.current = onExport;
  const onPersistStateRef = useRef(onPersistState);
  onPersistStateRef.current = onPersistState;
  const editorStateRef = useRef(editorState);
  editorStateRef.current = editorState;
  const presetParamsRef = useRef(presetParams);
  presetParamsRef.current = presetParams;

  // 上游输入文件清单（url → iframe fetch 成 File），name 从 URL 尾段提取
  const inputFiles = useMemo(
    () => [...new Set([...inputImages, ...inputVideos].filter(Boolean))].map((url) => ({
      url,
      name: getInputName(url),
    })),
    [inputImages, inputVideos]
  );
  // iframe 就绪时一次性取当前输入，恢复和导入使用同一份清单。
  pendingInputRef.current = inputFiles;

  // 注入上游输入：跳过快照 importedInputs 中已注入过的 URL（重开不重复导入）
  const sendInputsToIframe = useCallback((win, files, importedInputs) => {
    const imported = Array.isArray(importedInputs) ? importedInputs : [];
    const fresh = files.filter((f) => !imported.includes(f.url));
    if (!fresh.length) return;
    win.postMessage({ type: 'framestudio:import-from-node', payload: { files: fresh } }, window.location.origin);
    setStatusMsg(`已注入 ${fresh.length} 个上游输入`);
  }, []);

  // 构造 FrameStudio index.html 的同源 URL（projectId 解析同 DirectorDeskDialog）
  const editorUrl = useMemo(() => {
    const AS = window.AgentSpaces;
    let projectId = 'game-asset-canvas';
    if (AS?.srcFileUrl) {
      const sample = AS.srcFileUrl('x');
      const m = sample.match(/\/api\/mini-apps\/([^/]+)\/src\/file/);
      if (m) projectId = m[1];
    }
    return `${window.location.origin}/api/mini-apps/${projectId}/src/file/vendor/framepacker/dist/index.html`;
  }, []);

  // 「导出到节点」：接收 iframe 产物 → uploadFile → 按 mimeType 分流 → onExport
  const handleExportMessage = useCallback(async (payload) => {
    const files = payload?.files || [];
    if (!files.length) {
      setStatusMsg('没有收到导出内容');
      return;
    }
    try {
      const AS = window.AgentSpaces;
      if (!AS?.uploadFile) throw new Error('宿主 uploadFile 不可用');
      const images = [];
      const videos = [];
      const exported = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        setStatusMsg(`上传中 ${i + 1}/${files.length}…`);
        const blob = await (await fetch(f.dataUrl)).blob();
        const file = new File([blob], f.name || `framestudio-export-${i + 1}`, {
          type: blob.type || f.mimeType || 'application/octet-stream',
        });
        const uploaded = await AS.uploadFile(file);
        const httpUrl = uploaded?.url || uploaded?.httpPath;
        if (!httpUrl) continue;
        const mime = file.type || '';
        if (mime.startsWith('image/')) images.push(httpUrl);
        else if (mime.startsWith('video/')) videos.push(httpUrl);
        exported.push({ name: file.name, size: blob.size, url: httpUrl });
      }
      const total = images.length + videos.length;
      setStatusMsg(
        total || exported.length
          ? `已导出到节点：${exported.length} 个文件（图片 ${images.length} · 视频 ${videos.length}）`
          : '上传失败',
      );
      if (exported.length) {
        onExportRef.current?.({ images, videos, files: exported });
      }
    } catch (err) {
      console.error('[frame-editor-parent] export upload failed:', err);
      setLoadError(`导出上传失败：${err?.message || String(err)}`);
    }
  }, []);

  const handleReady = useCallback(async () => {
    if (readyRef.current) return;
    readyRef.current = true;
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const host = window.AgentSpaces;
    win.postMessage({
      type: 'framestudio:extraction-backend',
      enabled: Boolean(host?.callPluginTool && host?.dataFileUrl),
    }, window.location.origin);
    // 宿主预设（可选）：锁帧率/导出格式。先于导入/恢复下发——iframe 会把预设
    // 存为状态并应用到后续导入的素材，与消息时序解耦。
    if (presetParamsRef.current && typeof presetParamsRef.current === 'object') {
      win.postMessage(
        { type: 'framestudio:apply-params', payload: { preset: presetParamsRef.current } },
        window.location.origin,
      );
    }
    restoreBlockedRef.current = true;
    setStatusMsg('正在恢复编辑状态…');
    try {
      const savedState = editorStateRef.current;
      const { snapshot: saved, usedFallback } = await loadFrameEditorState(host, savedState);
      if (iframeRef.current?.contentWindow !== win) return;
      if (usedFallback) {
        setLoadError('完整快照读取失败，当前显示节点中的备用素材，自动保存已暂停。重新打开可重试。');
      } else if (savedState?.snapshotUrl) {
        loadedSnapshotRef.current = saved;
      }

      const files = pendingInputRef.current;
      const { snapshot, hiddenAssets } = projectFrameEditorState(saved, files.map(({ url }) => url));
      hiddenAssetsRef.current = hiddenAssets;
      if (!Array.isArray(snapshot?.assets)
        || (!snapshot.assets.length && !hiddenAssets.length && !snapshot.importedInputs?.length)) {
        setStatusMsg('');
        restoreBlockedRef.current = usedFallback;
        if (!usedFallback) sendInputsToIframe(win, files, snapshot?.importedInputs);
        return;
      }

      // 恢复完成后再注入新输入，避免恢复流程覆盖新导入的素材。
      const resolved = await resolveFrameEditorSnapshot(host, snapshot);
      if (iframeRef.current?.contentWindow !== win) return;
      const restored = new Promise((resolve) => {
        restoredResolveRef.current = resolve;
      });
      win.postMessage({
        type: 'framestudio:restore-state',
        payload: { snapshot: resolved },
      }, window.location.origin);
      const result = await restored;
      if (iframeRef.current?.contentWindow !== win) return;
      if (result?.error) throw new Error(result.error);
      restoreBlockedRef.current = usedFallback;
      if (!usedFallback) sendInputsToIframe(win, files, snapshot.importedInputs);
    } catch (error) {
      setStatusMsg('');
      setLoadError(`无法恢复帧编辑器：${error.message}`);
    }
  }, [sendInputsToIframe]);

  // 关闭前向 iframe 收集快照和新增 Blob。
  const requestCollectedState = useCallback((win) => new Promise((resolve) => {
    const timer = setTimeout(() => {
      collectedResolveRef.current = null;
      resolve(null);
    }, 20000);
    collectedResolveRef.current = (payload) => {
      clearTimeout(timer);
      resolve(payload);
    };
    win.postMessage({ type: 'framestudio:collect-state' }, window.location.origin);
  }), []);

  // 文件全部保存成功后才写回节点。
  const handleCloseRequest = useCallback(() => {
    if (persistingRef.current) return; // 保存中忽略重复关闭请求
    const win = iframeRef.current?.contentWindow;
    if (!readyRef.current || !win || restoreBlockedRef.current || !onPersistStateRef.current) {
      onClose?.();
      return;
    }
    persistingRef.current = true;
    setStatusMsg('正在保存编辑器状态…');
    void (async () => {
      try {
        const payload = await requestCollectedState(win);
        if (!payload || !payload.snapshot) {
          throw new Error(payload?.error || '未收到工作区快照（超时）');
        }
        const host = window.AgentSpaces;
        const snapshot = retainHiddenFrameEditorAssets(payload.snapshot, hiddenAssetsRef.current);
        let savedFiles = 0;
        const saved = await persistFrameEditorSnapshot(host, snapshot, (blob, name) => {
          setStatusMsg(`正在保存编辑器文件 ${++savedFiles}…`);
          return saveFrameEditorBlob(host, blob, name);
        });
        const state = await storeFrameEditorState(host, saved, editorStateRef.current, loadedSnapshotRef.current);
        onPersistStateRef.current?.(state);
      } catch (err) {
        console.error('[frame-editor-parent] persist state failed:', err);
        setLoadError(`编辑状态保存失败：${err?.message || String(err)}（节点保留上次保存的状态）`);
      } finally {
        persistingRef.current = false;
        onClose?.();
      }
    })();
  }, [onClose, requestCollectedState]);

  // Dialog 每次打开（false→true）：Radix 卸载重建 iframe，重置会话标记。
  // 注意 deps 只用 [open]：inputImages/inputVideos 是派生数组，每次画布重渲染
  // 都会换引用；若放进 deps 会在会话中途把 readyRef 清掉，导致关闭时直接
  // 走「未就绪」早退分支、跳过编辑状态保存。
  useEffect(() => {
    if (open) {
      readyRef.current = false;
      restoreBlockedRef.current = false;
      loadedSnapshotRef.current = null;
      hiddenAssetsRef.current = [];
      restoredResolveRef.current = null;
    }
  }, [open]);

  // message 监听（open 时挂载，origin 校验同源）
  useEffect(() => {
    if (!open) return;
    const jobs = videoJobsRef.current;
    const onMsg = async (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== iframeRef.current?.contentWindow) return;
      const msg = event.data || {};
      if (typeof msg !== 'object' || !msg.type) return;
      if (msg.type === 'framestudio:export-to-node') {
        await handleExportMessage(msg.payload);
      } else if (msg.type === 'framestudio:ready') {
        // FrameStudio 挂载完成：恢复快照（如有）→ 注入新的上游输入
        void handleReady();
      } else if (msg.type === 'framestudio:state-restored') {
        if (restoredResolveRef.current) setStatusMsg('');
        restoredResolveRef.current?.(msg.payload);
        restoredResolveRef.current = null;
      } else if (msg.type === 'framestudio:collected-state') {
        collectedResolveRef.current?.(msg.payload);
        collectedResolveRef.current = null;
      } else if (msg.type === 'framestudio:extract-video') {
        const { id, payload } = msg;
        if (typeof id !== 'string' || !payload || jobs.has(id)) return;
        const controller = new AbortController();
        jobs.set(id, controller);
        const reply = (result) => {
          if (!controller.signal.aborted) {
            event.source.postMessage({ type: 'framestudio:video-frames', id, ...result }, event.origin);
          }
        };
        try {
          reply({ payload: await extractFrameEditorVideo(window.AgentSpaces, payload, controller.signal) });
        } catch (error) {
          reply({ error: error.message });
        } finally {
          jobs.delete(id);
        }
      } else if (msg.type === 'framestudio:cancel-extraction') {
        jobs.get(msg.id)?.abort();
      }
    };
    window.addEventListener('message', onMsg);
    return () => {
      window.removeEventListener('message', onMsg);
      for (const job of jobs.values()) job.abort();
      jobs.clear();
    };
  }, [open, handleExportMessage, handleReady]);

  // 打开时重置状态（同 DirectorDeskDialog 的 open useEffect 模式）
  useEffect(() => {
    if (open) {
      setLoaded(false);
      setLoadError('');
      setStatusMsg('');
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleCloseRequest(); }}>
      <DialogContent
        className="gap-0 p-0 overflow-hidden flex flex-col w-[92vw] max-w-[92vw] sm:max-w-none"
        style={{ width: '92vw', maxWidth: '92vw', maxHeight: '94vh', height: '94vh' }}
      >
        <DialogHeader className="px-4 py-3 border-b border-border !gap-0">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle>🎬 帧编辑器</DialogTitle>
          </div>
          {(statusMsg || !loaded) && (
            <div className="mt-1 text-[11px] text-muted-foreground">
              {statusMsg || '正在加载 FrameStudio…'}
            </div>
          )}
        </DialogHeader>

        {loadError && (
          <p className="px-4 py-2 text-xs text-red-500 bg-red-500/10 whitespace-pre-wrap">
            {loadError}
          </p>
        )}

        {/* FrameStudio iframe 主体 */}
        <div className="relative flex min-h-0 flex-1 bg-[#F5F9FF]">
          {!loaded && (
            <div className="absolute inset-0 z-10 flex items-center justify-center text-xs text-muted-foreground">
              正在加载帧编辑器…
            </div>
          )}
          <iframe
            ref={iframeRef}
            src={editorUrl}
            title="帧编辑器"
            onLoad={() => setLoaded(true)}
            className="h-full w-full border-0"
          />
        </div>

        <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
          关闭对话框自动保存编辑状态 · 可下载导出文件，也可导出到节点供下游连线
        </div>
      </DialogContent>
    </Dialog>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@flow-spaces/ui';
import { getInputName, projectFrameEditorState, retainHiddenFrameEditorAssets } from '../utils/frame-editor-inputs';

/**
 * 帧编辑器（FrameStudio）对话框：iframe 加载本地 framepacker 构建产物
 * （vendor/framepacker/dist/index.html）。
 *
 * 通信协议（双向，同源 postMessage）：
 *   - iframe→父 `framestudio:ready`：
 *       FrameStudio 挂载完成后通知宿主。
 *   - 父→iframe `framestudio:restore-state`：
 *       payload = { snapshot }（节点 data.editorState）；ready 后优先恢复上次
 *       保存的工作区，iframe 恢复完成回执 `framestudio:state-restored`。
 *   - 父→iframe `framestudio:import-from-node`：
 *       payload = { files: [{ name, url }] }（http URL，iframe 同源 fetch 成 File），
 *       把「尚未注入过」的上游连线输入导入为编辑素材（快照 importedInputs 去重）。
 *   - iframe→父 `framestudio:export-to-node`：
 *       payload = { files: [{ name, mimeType, dataUrl }] }
 *       导出对话框点【导出到节点】触发；Dialog 把每个 dataUrl 经宿主
 *       uploadFile 转 http URL，按 mimeType 分流后一次性 onExport(result)。
 *       result = { images: string[], videos: string[], files: [{name,size,url}] }
 *   - 父→iframe `framestudio:collect-state`（关闭前）：
 *       iframe 序列化整个工作区（blob 内联 dataUrl）回发
 *       `framestudio:collected-state` { snapshot }；Dialog 把其中每个 dataUrl
 *       经 uploadFile 上传为 httpUrl 引用后 onPersistState(snapshot) 写回节点。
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

  const handleReady = useCallback(() => {
    if (readyRef.current) return;
    readyRef.current = true;
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    // 宿主预设（可选）：锁帧率/导出格式。先于导入/恢复下发——iframe 会把预设
    // 存为状态并应用到后续导入的素材，与消息时序解耦。
    if (presetParamsRef.current && typeof presetParamsRef.current === 'object') {
      win.postMessage(
        { type: 'framestudio:apply-params', payload: { preset: presetParamsRef.current } },
        window.location.origin,
      );
    }
    const files = pendingInputRef.current;
    const { snapshot, hiddenAssets } = projectFrameEditorState(
      editorStateRef.current,
      files.map(({ url }) => url),
    );
    hiddenAssetsRef.current = hiddenAssets;
    if (!Array.isArray(snapshot?.assets) || (!snapshot.assets.length && !hiddenAssets.length && !snapshot.importedInputs?.length)) {
      sendInputsToIframe(win, files, snapshot?.importedInputs);
      return;
    }
    // 先恢复快照（iframe 回执 state-restored），再注入尚未导入过的上游输入，
    // 避免恢复 setAssets 覆盖并发 import 的新素材。
    setStatusMsg('正在恢复编辑状态…');
    const restored = new Promise((resolve) => {
      restoredResolveRef.current = resolve;
    });
    win.postMessage({ type: 'framestudio:restore-state', payload: { snapshot } }, window.location.origin);
    void Promise.race([restored, new Promise((r) => setTimeout(r, 8000))]).then(() => {
      if (iframeRef.current?.contentWindow === win) sendInputsToIframe(win, files, snapshot.importedInputs);
    });
  }, [sendInputsToIframe]);

  // 关闭前：向 iframe 收集工作区快照（内部含未上传 blob 的 dataUrl）
  const requestCollectedState = useCallback((win) => new Promise((resolve) => {
    collectedResolveRef.current = resolve;
    win.postMessage({ type: 'framestudio:collect-state' }, window.location.origin);
    // 序列化 + FileReader 较多时可能较慢；超时按失败处理（保留节点旧状态）
    setTimeout(() => resolve(null), 20000);
  }), []);

  // 把快照里所有 dataUrl 引用上传为宿主 httpUrl（就地替换为 { httpUrl }）
  const uploadSnapshotRefs = useCallback(async (snapshot) => {
    const AS = window.AgentSpaces;
    if (!AS?.uploadFile) throw new Error('宿主 uploadFile 不可用');
    const uploads = [];
    const pushUpload = (ref, name, mime) => {
      if (ref && ref.dataUrl && !ref.httpUrl) uploads.push({ ref, name, mime });
    };
    for (const asset of snapshot.assets || []) {
      if (asset.source) {
        pushUpload(asset.source, asset.source.name || `${asset.name || 'video'}-source`, asset.source.mimeType);
      }
      for (const frame of asset.frames || []) {
        pushUpload(frame.original, `fs-orig-${asset.id}-${frame.uid}.png`, 'image/png');
        if (frame.edited) pushUpload(frame.edited, `fs-edit-${asset.id}-${frame.uid}.png`, 'image/png');
      }
    }
    if (!uploads.length) return 0;
    for (let i = 0; i < uploads.length; i++) {
      const { ref, name, mime } = uploads[i];
      setStatusMsg(`保存编辑器状态：上传素材 ${i + 1}/${uploads.length}…`);
      const blob = await (await fetch(ref.dataUrl)).blob();
      const file = new File([blob], name, { type: blob.type || mime || 'application/octet-stream' });
      const uploaded = await AS.uploadFile(file);
      const httpUrl = uploaded?.url || uploaded?.httpPath;
      if (!httpUrl) throw new Error(`上传失败：${name}`);
      ref.httpUrl = httpUrl;
      delete ref.dataUrl;
    }
    return uploads.length;
  }, []);

  // 关闭流程：收集 → 上传 → 写回节点；失败则保留节点旧状态（fail-closed）后关闭
  const handleCloseRequest = useCallback(() => {
    if (persistingRef.current) return; // 保存中忽略重复关闭请求
    const win = iframeRef.current?.contentWindow;
    if (!readyRef.current || !win || restoredResolveRef.current) {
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
        await uploadSnapshotRefs(payload.snapshot);
        onPersistStateRef.current?.(retainHiddenFrameEditorAssets(payload.snapshot, hiddenAssetsRef.current));
      } catch (err) {
        console.error('[frame-editor-parent] persist state failed:', err);
        setLoadError(`编辑状态保存失败：${err?.message || String(err)}（节点保留上次保存的状态）`);
      } finally {
        persistingRef.current = false;
        onClose?.();
      }
    })();
  }, [onClose, requestCollectedState, uploadSnapshotRefs]);

  // Dialog 每次打开（false→true）：Radix 卸载重建 iframe，重置会话标记。
  // 注意 deps 只用 [open]：inputImages/inputVideos 是派生数组，每次画布重渲染
  // 都会换引用；若放进 deps 会在会话中途把 readyRef 清掉，导致关闭时直接
  // 走「未就绪」早退分支、跳过编辑状态保存。
  useEffect(() => {
    if (open) {
      readyRef.current = false;
      hiddenAssetsRef.current = [];
      restoredResolveRef.current = null;
    }
  }, [open]);

  // message 监听（open 时挂载，origin 校验同源）
  useEffect(() => {
    if (!open) return;
    const onMsg = async (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== iframeRef.current?.contentWindow) return;
      const msg = event.data || {};
      if (typeof msg !== 'object' || !msg.type) return;
      if (msg.type === 'framestudio:export-to-node') {
        await handleExportMessage(msg.payload);
      } else if (msg.type === 'framestudio:ready') {
        // FrameStudio 挂载完成：恢复快照（如有）→ 注入新的上游输入
        handleReady();
      } else if (msg.type === 'framestudio:state-restored') {
        if (restoredResolveRef.current) setStatusMsg('');
        restoredResolveRef.current?.();
        restoredResolveRef.current = null;
      } else if (msg.type === 'framestudio:collected-state') {
        collectedResolveRef.current?.(msg.payload);
        collectedResolveRef.current = null;
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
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
          浏览器本地处理 · 关闭对话框自动把编辑状态存回画布节点 · 导出对话框可「导出文件」下载到本机，或「导出到节点」作为画布节点产出供下游连线
        </div>
      </DialogContent>
    </Dialog>
  );
}

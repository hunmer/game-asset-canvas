import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@flow-spaces/ui';
import { normalizeImageUrl } from '../utils/workflow';

const FFMPEG_PLUGIN_ID = 'workflow.ffmpeg';
const FFMPEG_CUSTOM = 'ffmpeg_custom';

/** 宿主上传文件名的 uuid 后缀：`<原名>-<uuid>.<ext>` */
const UUID_SUFFIX_RE = /-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.[^./\\]+)?$/i;

/**
 * 从宿主 URL 提取可读文件名（优先 data/file?path= 的真实文件段，去掉 uuid 后缀），
 * 用作 tab 展示名与导出编号名前缀；路由末段（如 `file`）不算文件名，返回 null。
 * 导出供 GridCutStudioNode 的上游视频列表复用（同一 URL 口径）。
 */
export function extractReadableFileName(url) {
  const s = String(url);
  // 仅处理绝对/根相对 URL（裸字符串不当作文件地址）
  if (!/^(https?:)?\/\//i.test(s) && !s.startsWith('/')) return null;
  try {
    const u = new URL(s, window.location.origin);
    let last = '';
    const pathParam = u.searchParams.get('path') || u.searchParams.get('url');
    if (pathParam) {
      const segs = decodeURIComponent(pathParam).split(/[\\/]/).filter(Boolean);
      last = segs[segs.length - 1] || '';
    }
    if (!last) {
      const segs = u.pathname.split('/').filter(Boolean);
      last = segs[segs.length - 1] || '';
      // pathname 段是百分号编码（CJK 文件名），需解码
      if (last) {
        try { last = decodeURIComponent(last); } catch { /* 保留原样 */ }
      }
    }
    if (!last || /^(file|local-file|proxy-image|src|data)$/i.test(last)) return null;
    const cleaned = last.replace(UUID_SUFFIX_RE, '$1');
    return cleaned || null;
  } catch {
    return null;
  }
}

/**
 * 网格拆分工作台对话框：iframe 加载本地 GridCut Studio 构建产物
 * （vendor/gridcut-studio/dist/index.html）。
 *
 * 通信协议（vendor/gridcut-studio/src/services/hostBridge.ts 已实现，同源 postMessage）：
 *   - iframe→父 `gridcut:ready`：工作台挂载完成
 *   - 父→iframe `gridcut:load-media`：
 *       payload = { files: [{ id, dataUrl, fileName }], states: Record<id, FileEditState> }
 *       整批导入为文件标签页（替换现有 tab），states 按文件 id 恢复每文件独立编辑态
 *   - 父→iframe `gridcut:export`：payload = {}
 *   - iframe→父 `gridcut:export-videos`：
 *       payload = { items: [{ id, tabId, fileName, cell: {x,y,width,height}, sourceDataUrl? }] }
 *       视频文件的切片请求（vendor 不本地录屏）：父页逐项调 workflow.ffmpeg 的
 *       ffmpeg_custom 做 `-vf crop=W:H:X:Y` 画面裁切，整段重编码输出 mp4。
 *       bridge 注入的 tab 父页按 tabId 映射原始 URL；编辑器内新增的 tab（sourceDataUrl）
 *       先 AS.uploadFile 上传再裁切。
 *   - 父→iframe `gridcut:export-videos-progress`：payload = { done, total, label }（进度展示）
 *   - 父→iframe `gridcut:export-videos-result`：payload = { results: { [id]: { url | error } } }
 *       逐项回填，全部到齐后 vendor 合成最终导出结果
 *   - iframe→父 `gridcut:exported`：
 *       payload = { images: [{ dataUrl, fileName }], videos: [{ url, fileName }] }
 *       图片 dataUrl 与视频 url（ffmpeg 产物）都经宿主 uploadFile 落盘成可读编号名
 *       （`<文件名>_r{行}_c{列}.<ext>`）的 http URL，再回调 onSave({ images, videos })
 *   - iframe→父 `gridcut:state`（去抖）：
 *       payload = { tabs: [{ id, name, kind }], states }
 *       存 ref，关闭时经 onPersistState 回写节点（下次打开恢复）
 *
 * 文件 id 用 `f${index}` 与输入列表位置一一对应，保证编辑态跨开关恢复。
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {string[]} props.inputFiles 输入文件 URL（上传 + 上游连线），就绪后整批注入为标签页
 * @param {object} [props.editorState] 节点持久化的编辑态 { states: Record<id, FileEditState> }
 * @param {(result: {images: string[], videos: string[]} | string[]) => void} props.onSave 导出完成回调
 * @param {(snapshot: object) => void} [props.onPersistState] 关闭时回写编辑态
 * @param {() => void} props.onClose
 */
export default function GridCutStudioDialog({
  open, inputFiles, editorState, onSave, onPersistState, onClose,
}) {
  const iframeRef = useRef(null);
  const readyRef = useRef(false);          // 工作台是否已就绪
  const injectedKeyRef = useRef('');       // 本轮注入的输入文件指纹（避免重复注入）
  const stateRef = useRef(null);           // 工作台推送的最新编辑态快照
  /** tabId → 注入时的原始输入 URL（视频切片 ffmpeg 源；f${i} ↔ inputFiles[i]） */
  const tabSourceMapRef = useRef(new Map());
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const onPersistStateRef = useRef(onPersistState);
  onPersistStateRef.current = onPersistState;
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [exporting, setExporting] = useState(false);

  const inputs = Array.isArray(inputFiles) ? inputFiles : [];

  // 构造 GridCut Studio dist/index.html 的同源 URL（projectId 解析同 GridStitchStudioDialog）
  const editorUrl = (() => {
    const AS = window.AgentSpaces;
    let projectId = 'game-asset-canvas';
    if (AS?.srcFileUrl) {
      const sample = AS.srcFileUrl('x');
      const m = sample.match(/\/api\/mini-apps\/([^/]+)\/src\/file/);
      if (m) projectId = m[1];
    }
    return `${window.location.origin}/api/mini-apps/${projectId}/src/file/vendor/gridcut-studio/dist/index.html`;
  })();

  // postMessage 到 iframe（同源，可直访 contentWindow；try/catch 兜底）
  const postToIframe = useCallback((type, payload = {}) => {
    try {
      const w = iframeRef.current?.contentWindow;
      if (!w) return false;
      w.postMessage({ type, payload }, window.location.origin);
      return true;
    } catch (err) {
      console.error('[gridcut-parent] postToIframe failed:', err);
      return false;
    }
  }, []);

  // 把一个文件 URL 转成 dataUrl（fetch 同源 / proxyImageUrl）
  const urlToDataUrl = useCallback(async (url) => {
    const AS = window.AgentSpaces;
    const proxied = AS?.proxyImageUrl ? AS.proxyImageUrl(url) : url;
    const resp = await fetch(proxied);
    if (!resp.ok) throw new Error(`文件读取失败（${resp.status}）`);
    const blob = await resp.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('文件转 base64 失败'));
      reader.readAsDataURL(blob);
    });
  }, []);

  // 就绪后注入输入文件（按指纹去重，同一组文件不重复导入）
  const injectFiles = useCallback(async () => {
    if (!readyRef.current || !inputs.length) return;
    const key = inputs.join('|');
    if (injectedKeyRef.current === key) return;
    injectedKeyRef.current = key;
    setStatusMsg(`正在载入 ${inputs.length} 个输入文件…`);
    try {
      const files = [];
      const sourceMap = new Map();
      for (let i = 0; i < inputs.length; i++) {
        const id = `f${i}`;
        files.push({
          id,
          dataUrl: await urlToDataUrl(inputs[i]),
          // 可读文件名（去 uuid 后缀）：tab 名与导出编号名前缀更友好，失败回退序号
          fileName: extractReadableFileName(inputs[i]) || `输入文件-${i + 1}`,
        });
        sourceMap.set(id, inputs[i]);
      }
      tabSourceMapRef.current = sourceMap;
      const ok = postToIframe('gridcut:load-media', {
        files,
        states: editorState?.states,
      });
      if (!ok) throw new Error('postMessage 到 iframe 失败');
      setStatusMsg(`已载入 ${files.length} 个文件，每个文件独立编辑`);
    } catch (err) {
      console.error('[gridcut-parent] inject files failed:', err);
      setLoadError(`输入文件载入失败：${err?.message || String(err)}`);
    }
  }, [inputs, editorState, urlToDataUrl, postToIframe]);

  /**
   * 视频切片处理：逐项解析源 URL（bridge tab 按 tabId 映射；本地 tab 上传 sourceDataUrl），
   * 调 workflow.ffmpeg 的 ffmpeg_custom 做 crop 画面裁切，逐项回填结果 + 上报进度。
   */
  const handleVideoCellSlicing = useCallback(async (items) => {
    const AS = window.AgentSpaces;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const label = item?.fileName || `视频切片 ${i + 1}`;
      let result;
      try {
        if (!AS?.callPluginTool) throw new Error('宿主 ffmpeg 插件不可用（callPluginTool 缺失）');
        let sourceUrl = item?.tabId ? tabSourceMapRef.current.get(item.tabId) : null;
        if (!sourceUrl && item?.sourceDataUrl) {
          const blob = await (await fetch(item.sourceDataUrl)).blob();
          const file = new File([blob], item.fileName || 'source.mp4', { type: blob.type || 'video/mp4' });
          if (!AS?.uploadFile) throw new Error('宿主 uploadFile 不可用，无法上传本地视频');
          const uploaded = await AS.uploadFile(file);
          sourceUrl = uploaded?.url || uploaded?.httpPath;
        }
        if (!sourceUrl) throw new Error('无法解析视频源文件');
        const cell = item?.cell || {};
        const args = `-vf crop=${Math.round(cell.width)}:${Math.round(cell.height)}:${Math.round(cell.x)}:${Math.round(cell.y)} -c:a copy`;
        const ret = await AS.callPluginTool(FFMPEG_PLUGIN_ID, FFMPEG_CUSTOM, {
          inputPath: sourceUrl,
          args,
          outputExt: 'mp4',
        });
        if (!ret?.success || !ret?.data?.httpPath) throw new Error(ret?.message || 'FFmpeg 裁切失败');
        result = { url: normalizeImageUrl(ret.data.httpPath) };
      } catch (err) {
        console.error('[gridcut-parent] video cell slice failed:', err);
        result = { error: err?.message || String(err) };
      }
      postToIframe('gridcut:export-videos-result', { results: { [item.id]: result } });
      postToIframe('gridcut:export-videos-progress', { done: i + 1, total: items.length, label });
    }
  }, [postToIframe]);

  // 全局 message 监听
  useEffect(() => {
    if (!open) return;
    const onMsg = async (event) => {
      if (event.origin !== window.location.origin || event.source !== iframeRef.current?.contentWindow) return;
      const msg = event.data || {};
      if (typeof msg !== 'object' || !msg.type) return;
      if (msg.type === 'gridcut:ready') {
        readyRef.current = true;
        setReady(true);
        setStatusMsg(inputs.length ? '工作台已就绪，准备载入输入文件…' : '工作台已就绪（可在顶部上传或拖入文件）');
        injectFiles();
      } else if (msg.type === 'gridcut:state') {
        // 工作台编辑态快照（去抖推送）：存 ref，关闭时回写节点
        stateRef.current = msg.payload || null;
      } else if (msg.type === 'gridcut:export-videos') {
        const items = Array.isArray(msg.payload?.items) ? msg.payload.items : [];
        if (!items.length) return;
        setStatusMsg(`FFmpeg 视频画面裁切（${items.length} 个切片）…`);
        handleVideoCellSlicing(items).catch((err) => {
          console.error('[gridcut-parent] handleVideoCellSlicing failed:', err);
        });
      } else if (msg.type === 'gridcut:exported') {
        // 导出列表：图片 dataUrl、视频 url 都经 uploadFile 落盘（视频用编号名重上传）
        const images = msg.payload?.images || [];
        const videos = msg.payload?.videos || [];
        if (!images.length && !videos.length) {
          setExporting(false);
          setLoadError(`导出失败：${msg.payload?.error || '没有可导出的切片'}`);
          return;
        }
        try {
          const AS = window.AgentSpaces;
          if (!AS?.uploadFile) throw new Error('宿主 uploadFile 不可用');
          const imageUrls = [];
          for (let i = 0; i < images.length; i++) {
            const dataUrl = images[i].dataUrl;
            const fileName = images[i].fileName || `gridcut-${i + 1}.png`;
            const blob = await (await fetch(dataUrl)).blob();
            const file = new File([blob], fileName, { type: blob.type || 'image/png' });
            const uploaded = await AS.uploadFile(file);
            const httpUrl = uploaded?.url || uploaded?.httpPath;
            if (httpUrl) imageUrls.push(httpUrl);
            setStatusMsg(`导出中 ${i + 1}/${images.length}…`);
          }
          const videoUrls = [];
          for (let i = 0; i < videos.length; i++) {
            const rawUrl = videos[i]?.url;
            if (!rawUrl) continue;
            // 重上传落盘：ffmpeg 产物 URL 是 video-output/<时间戳>_<随机>.mp4（不可区分），
            // 用 vendor 已算好的编号名（*_r{行}_c{列}.mp4）重新上传，得到可读且唯一的 URL
            const fileName = videos[i]?.fileName || `gridcut-video-${i + 1}.mp4`;
            try {
              const blob = await (await fetch(rawUrl)).blob();
              const file = new File([blob], fileName, { type: blob.type || 'video/mp4' });
              const uploaded = await AS.uploadFile(file);
              const httpUrl = uploaded?.url || uploaded?.httpPath;
              videoUrls.push(httpUrl || rawUrl);
            } catch (err) {
              console.warn('[gridcut-parent] video re-upload failed, fallback raw url:', err);
              videoUrls.push(rawUrl);
            }
            setStatusMsg(`视频切片上传 ${i + 1}/${videos.length}…`);
          }
          setExporting(false);
          if (imageUrls.length || videoUrls.length) {
            setStatusMsg(`已导出 ${imageUrls.length} 张图片切片 / ${videoUrls.length} 个视频切片`);
            onSaveRef.current?.({ images: imageUrls, videos: videoUrls });
          } else {
            setStatusMsg('导出切片上传失败');
          }
        } catch (err) {
          console.error('[gridcut-parent] exported upload failed:', err);
          setExporting(false);
          setLoadError(err?.message || String(err));
        }
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [open, injectFiles, handleVideoCellSlicing]);

  // 打开时重置状态（iframe 每次重挂）
  useEffect(() => {
    if (open) {
      readyRef.current = false;
      injectedKeyRef.current = '';
      stateRef.current = null;
      tabSourceMapRef.current = new Map();
      setReady(false);
      setLoadError('');
      setExporting(false);
      setStatusMsg('正在加载网格拆分工作台…');
    }
  }, [open]);

  // 关闭时把工作台编辑态回写节点（下次打开按文件 id 恢复）
  const handleClose = useCallback(() => {
    const snapshot = stateRef.current;
    if (snapshot && typeof snapshot === 'object' && snapshot.states) {
      onPersistStateRef.current?.({ states: snapshot.states });
    }
    onClose?.();
  }, [onClose]);

  // 头部「导出到画布」按钮：请求 iframe 导出全部文件的切片
  const handleExport = useCallback(() => {
    if (!readyRef.current || exporting) return;
    setExporting(true);
    setLoadError('');
    setStatusMsg('正在导出全部文件的切片…');
    const ok = postToIframe('gridcut:export', {});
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
            <DialogTitle>▦ 网格拆分工作台</DialogTitle>
            <button
              type="button"
              onClick={handleExport}
              disabled={!ready || exporting}
              className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              {exporting ? '导出中…' : '导出切片到画布'}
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
            title="网格拆分工作台"
            allow="fullscreen"
            className="h-full w-full border-0"
          />
        </div>

        <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
          顶部标签页切换文件，每个文件独立的网格/参考线/裁切编辑态；图片切片与视频切片（FFmpeg 画面裁切）导出后回写节点输出。
        </div>
      </DialogContent>
    </Dialog>
  );
}

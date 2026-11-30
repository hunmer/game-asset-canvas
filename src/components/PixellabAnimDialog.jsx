import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@flow-spaces/ui';
import { buildPixellabAnimUrl } from '../utils/pixellab-anim';

/**
 * Pixellab 动作模板预览对话框：iframe（同源路径段 URL）加载
 * vendor/pixellab-anim/pixellab-anim-preview.html（单文件构建产物，
 * 由 template.html + build.js 注入 data/fbx/three 等资源生成）。
 *
 * 页面复刻 pixellab.ai "Template Motion"：85 个 mannequin 骨骼动作 × 8 朝向（680 份骨架数据），
 * 分类筛选（All/Movement/Combat/Interactions）、8fps 循环播放、帧滑块、
 * three.js 渲染紫色 stand-in 身体。
 *
 * 导出协议（iframe → parent postMessage，source 精确匹配 iframe）：
 *   { type: 'pixellab-anim:export', payload: {
 *       kind: 'video' | 'frames' | 'sheet' | 'action-table',
 *       animId, dir, label,
 *       files: [{ name, dataUrl, mime }],
 *       frameCount?, grid? (sheet: {columns,rows,frameWidth,frameHeight,frames,fps})
 *       batch?, motions? (批量导出：末尾合并成一条消息，files 含全部动作的产物)
 *   } }
 * action-table → 上传动作视频，并把每项的名称、注释和角度交给动作表节点
 * video → 上传全部 webm → onSave({ videos: urls })
 * frames → 逐张上传 png → onSave({ images: urls })
 * sheet → 上传全部 png → onSave({ images: urls })（单个=1 张；批量=N 张。
 *   meta JSON 不上传，网格信息显示在状态条；下载走播放器内打 zip，不经此协议）
 *
 * 选择持久化协议（iframe → parent，动作/朝向/视图变化时 + boot 恢复后各发一条）：
 *   { type: 'pixellab-anim:selection', payload: { animId, dir, label, rotation, cameraHeight } }
 *   → 300ms 防抖后写入 data.animState。
 *   重开对话框时 selection（=data.animState）经 buildPixellabAnimUrl(selection)
 *   变成 URL 查询参数传回播放器，boot 时恢复（见 vendor build/app/14-boot.js）。
 *   顶部队列通过 pixellab-anim:queue 写入 data.animQueue，播放器就绪后由宿主回传。
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {(output: { images?: string[], videos?: string[] }) => void} [props.onSave]
 *   导入完成回调，节点侧与 data.output 既有值合并
 * @param {object} [props.selection] 上次持久化的选择（节点 data.animState），
 *   仅在 open 翻真时读取一次构建 iframe src（后续变化不重载 iframe）
 * @param {object} [props.queue] 节点保存的顶部队列快照
 * @param {(patch: object) => void} [props.onStateChange] 更新节点数据，关窗时提交待保存的修改
 */
export default function PixellabAnimDialog({ open, onClose, onSave, onActionTable, selection, queue, onStateChange }) {
  const [animUrl, setAnimUrl] = useState('');
  const [loadError, setLoadError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [importing, setImporting] = useState(false);
  const iframeRef = useRef(null);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const onActionTableRef = useRef(onActionTable);
  onActionTableRef.current = onActionTable;
  const uploadingTableRef = useRef(false);
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const selectionRef = useRef(selection);
  selectionRef.current = selection;

  // 打开时构建同源 URL（静态单文件，直接给 iframe src）。
  // 仅在 open 翻真时取一次 selection —— 之后的 selection 消息只更新节点数据，
  // 绝不能引起 src 变化（否则 iframe 整页重载、选择状态丢失）。
  useEffect(() => {
    if (!open) return;
    setLoadError('');
    setStatusMsg('');
    try {
      setAnimUrl(buildPixellabAnimUrl(selectionRef.current));
    } catch (err) {
      console.error('[pixellab-anim-dialog] build url failed:', err);
      setLoadError(err?.message || String(err));
    }
  }, [open]);

  // dataUrl → 上传 → http URL
  const uploadDataUrl = async (dataUrl, name, mime) => {
    const AS = window.AgentSpaces;
    if (!AS?.uploadFile) throw new Error('宿主 uploadFile 不可用');
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], name, { type: blob.type || mime || 'application/octet-stream' });
    const uploaded = await AS.uploadFile(file);
    const httpUrl = uploaded?.url || uploaded?.httpPath;
    if (!httpUrl) throw new Error('上传返回为空');
    return httpUrl;
  };

  // iframe → 父消息处理
  useEffect(() => {
    if (!open) return;
    let timer;
    let pendingPatch;
    const flushState = () => {
      clearTimeout(timer);
      if (!pendingPatch) return;
      const patch = pendingPatch;
      pendingPatch = null;
      onStateChangeRef.current?.(patch);
    };
    const queueStateUpdate = (patch) => {
      pendingPatch = { ...pendingPatch, ...patch };
      clearTimeout(timer);
      timer = setTimeout(flushState, 300);
    };
    const onMsg = async (event) => {
      // 只信自己 iframe 的消息（source 精确匹配）
      if (event.source !== iframeRef.current?.contentWindow || event.origin !== window.location.origin) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'pixellab-anim:ready') {
        event.source.postMessage({
          type: 'pixellab-anim:restore-queue',
          payload: pendingPatch?.animQueue ?? queueRef.current,
        }, event.origin);
        return;
      }
      if (msg.type === 'pixellab-anim:queue') {
        if (Array.isArray(msg.payload?.items)) queueStateUpdate({ animQueue: msg.payload });
        return;
      }
      // 选择上报：播放器 loadAnim / 视图滑杆变化时发出（含 boot 恢复后的初始上报）
      if (msg.type === 'pixellab-anim:selection') {
        const p = msg.payload;
        if (!p || !p.animId) return;
        queueStateUpdate({ animState: p });
        return;
      }
      if (msg.type !== 'pixellab-anim:export') return;
      const p = msg.payload || {};
      const files = Array.isArray(p.files) ? p.files.filter((f) => f && f.dataUrl) : [];
      if (p.kind === 'action-table' && uploadingTableRef.current) return;
      if (!files.length) {
        setStatusMsg(p.kind === 'action-table' ? '导入失败：部分动作未成功导出，请重试' : '页面没有发送导出内容');
        return;
      }
      setImporting(true);
      try {
        if (p.kind === 'action-table') {
          uploadingTableRef.current = true;
          const actions = [];
          for (const file of files) {
            setStatusMsg(`正在上传动作 ${actions.length + 1} / ${files.length}…`);
            const video = await uploadDataUrl(file.dataUrl, file.name, file.mime);
            actions.push({
              video,
              name: file.label || file.name,
              note: file.description || '',
              facingDegrees: file.facingDegrees,
              cameraTiltDegrees: file.cameraTiltDegrees,
            });
          }
          onActionTableRef.current?.(actions);
        } else if (p.kind === 'video') {
          const urls = [];
          for (let i = 0; i < files.length; i++) {
            setStatusMsg(`正在上传视频 ${i + 1} / ${files.length}…`);
            urls.push(await uploadDataUrl(files[i].dataUrl, files[i].name, files[i].mime));
          }
          onSaveRef.current?.({ videos: urls });
          setStatusMsg(`已导入视频 ${urls.length} 个：${p.label || ''}`);
        } else if (p.kind === 'frames') {
          const urls = [];
          for (let i = 0; i < files.length; i++) {
            setStatusMsg(`正在上传序列帧 ${i + 1} / ${files.length}…`);
            urls.push(await uploadDataUrl(files[i].dataUrl, files[i].name, files[i].mime));
          }
          onSaveRef.current?.({ images: urls });
          setStatusMsg(`已导入 ${urls.length} 张序列帧：${p.label || ''}`);
        } else if (p.kind === 'sheet') {
          // 上传全部 PNG（单个导出=1 张；批量导出合并消息=N 张），JSON 留作网格信息展示
          const pngs = files.filter((f) => (f.mime || '').startsWith('image/'));
          const urls = [];
          for (let i = 0; i < pngs.length; i++) {
            setStatusMsg(`正在上传精灵图 ${i + 1} / ${pngs.length}…`);
            urls.push(await uploadDataUrl(pngs[i].dataUrl, pngs[i].name, pngs[i].mime));
          }
          onSaveRef.current?.({ images: urls });
          const g = p.grid;
          const gridTxt = g ? `（${g.columns}×${g.rows} 网格 · ${g.frames} 帧 · ${g.frameWidth}×${g.frameHeight}）` : '';
          setStatusMsg(`已导入 ${urls.length} 张精灵图：${p.label || ''} ${gridTxt}`);
        }
      } catch (err) {
        console.error('[pixellab-anim-dialog] import failed:', err);
        setStatusMsg(`导入失败：${err?.message || err}`);
      } finally {
        if (p.kind === 'action-table') uploadingTableRef.current = false;
        setImporting(false);
      }
    };
    window.addEventListener('message', onMsg);
    return () => {
      window.removeEventListener('message', onMsg);
      flushState();
    };
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !uploadingTableRef.current) onClose?.(); }}>
      <DialogContent
        className="gap-0 p-0 overflow-hidden flex flex-col w-[92vw] max-w-[92vw] sm:max-w-none"
        style={{ width: '92vw', maxWidth: '92vw', maxHeight: '94vh', height: '94vh' }}
      >
        <DialogHeader className="px-4 py-3 border-b border-border !gap-0">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle>🏃 动作模板预览</DialogTitle>
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            85 个 mannequin 骨骼动作 × 8 朝向 · 左侧选动作，右侧预览播放（8fps）；header 队列可批量导出（下载合并 zip / 导入合并产出），右上导出单个动作
          </div>
        </DialogHeader>

        {loadError && (
          <p className="px-4 py-2 text-xs text-red-500 bg-red-500/10 whitespace-pre-wrap">
            {loadError}
          </p>
        )}
        {(statusMsg || importing) && (
          <p
            className={`px-4 py-1.5 text-[11px] whitespace-pre-wrap border-b border-border ${
              statusMsg.startsWith('导入失败') ? 'text-red-500' : 'text-muted-foreground'
            }`}
            data-testid="pixellab-anim-status"
          >
            {importing ? '⏳ ' : ''}{statusMsg}
          </p>
        )}

        {/* 预览页 iframe 主体（同源路径段 URL，单文件产物无外部资源） */}
        <div className="relative flex min-h-0 flex-1 bg-black">
          {animUrl ? (
            <iframe
              ref={iframeRef}
              src={animUrl}
              title="动作模板预览"
              className="h-full w-full border-0"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
              {loadError || '正在准备预览页面…'}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

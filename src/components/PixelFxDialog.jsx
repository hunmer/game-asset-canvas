import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@flow-spaces/ui';
import { buildPixelFxEditorUrl } from '../utils/pixelfx-editor';
import { getJSZip } from '../utils/jszip-runtime';

/**
 * 像素特效编辑器对话框：iframe（同源路径段 URL）加载 vendor
 * pixelfx-studio/editor 构建产物。编辑器自带 279 个特效的浏览、
 * 预览、参数调整与导出（GIF / PNG 精灵表 / PNG 序列 ZIP / WebM / 预设）。
 *
 * 通信协议（iframe → 父，postMessage；见 vendor/.../editor/src/engine/canvasBridge.ts）：
 *   - pixelfx-editor:ready                                   UI 挂载完成（父页回 select 定位特效）
 *   - pixelfx-editor:export { filename, blob, fxId, … }      导出文件回传
 *       GIF / 精灵表 PNG：上传后作为节点产出图片
 *       PNG 序列 ZIP：JSZip 解包逐帧上传（帧序列）
 *       WebM / .pfx.json：作为附加资源（resources）上传
 *       上传完成 onSave(urls, meta, resources)（不自动关闭，可反复导出）
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {string} props.effectId 打开时定位的特效 id（如 fire/torch）
 * @param {(urls: string[], meta: object, resources: Array) => void} props.onSave
 * @param {() => void} props.onClose
 */
export default function PixelFxDialog({ open, effectId, onSave, onClose }) {
  const iframeRef = useRef(null);
  const [editorUrl, setEditorUrl] = useState('');
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const effectIdRef = useRef(effectId);
  effectIdRef.current = effectId;

  // 打开时构建同源 URL（静态产物直接给 iframe src）
  useEffect(() => {
    if (!open) return;
    setReady(false);
    setLoadError('');
    setStatusMsg('正在加载像素特效编辑器…');
    try {
      setEditorUrl(buildPixelFxEditorUrl());
    } catch (err) {
      console.error('[pixel-fx-dialog] build url failed:', err);
      setLoadError(err?.message || String(err));
    }
  }, [open]);

  // iframe → 父消息处理
  useEffect(() => {
    if (!open) return;
    const onMsg = async (event) => {
      // 只信自己 iframe 的消息（source 精确匹配）
      if (event.source !== iframeRef.current?.contentWindow) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || !msg.type) return;

      if (msg.type === 'pixelfx-editor:ready') {
        setReady(true);
        setStatusMsg('编辑器已就绪：左侧挑选特效，右侧调参数，右下「导出」回传节点');
        // 定位到节点当前特效（未知 id 时编辑器保持默认）
        const fxId = effectIdRef.current;
        if (fxId) {
          iframeRef.current?.contentWindow?.postMessage({ type: 'pixelfx-editor:select', fxId }, '*');
        }
        return;
      }

      if (msg.type === 'pixelfx-editor:export') {
        const { filename, blob } = msg;
        if (!(blob instanceof Blob)) {
          setStatusMsg('编辑器没有发送文件');
          return;
        }
        const meta = {
          effectId: msg.fxId || '',
          displayName: msg.displayName || '',
          fps: Number(msg.fps) || 0,
          frames: Number(msg.frames) || 0,
          w: Number(msg.w) || 0,
          h: Number(msg.h) || 0,
        };
        try {
          const AS = window.AgentSpaces;
          if (!AS?.uploadFile) throw new Error('宿主 uploadFile 不可用');
          const upload = async (b, name) => {
            const file = new File([b], name, { type: b.type || 'application/octet-stream' });
            const uploaded = await AS.uploadFile(file);
            const httpUrl = uploaded?.url || uploaded?.httpPath;
            if (!httpUrl) throw new Error(`上传失败：${name}`);
            return httpUrl;
          };

          const isZip = (blob.type || '').includes('zip') || /\.zip$/i.test(filename || '');
          const urls = [];
          const resources = [];

          if (isZip) {
            // PNG 序列 ZIP：解包逐帧上传（帧序列 → images[]，下游可连线）
            setStatusMsg('正在解包 PNG 序列…');
            const JSZip = await getJSZip();
            const zip = await JSZip.loadAsync(blob);
            const entries = Object.values(zip.files)
              .filter((f) => !f.dir && /\.(png|gif|webp)$/i.test(f.name))
              .sort((a, b) => a.name.localeCompare(b.name));
            if (!entries.length) throw new Error('ZIP 内没有图片帧');
            setStatusMsg(`正在上传 ${entries.length} 帧…`);
            for (let i = 0; i < entries.length; i++) {
              const frameBlob = await entries[i].async('blob');
              urls.push(await upload(frameBlob, `pixelfx-${filename.replace(/\.zip$/i, '')}-${entries[i].name}`));
            }
          } else if (/^image\//.test(blob.type)) {
            setStatusMsg('正在上传导出图片…');
            urls.push(await upload(blob, filename || `pixelfx-${Date.now()}.png`));
          } else {
            // WebM / .pfx.json 等非图片产物 → 附加资源
            setStatusMsg('正在上传导出文件…');
            const label = /webm$/i.test(filename || blob.type) ? 'WebM 视频' : '预设文件';
            const url = await upload(blob, filename || `pixelfx-${Date.now()}`);
            resources.push({ url, label: `${label} ${filename || ''}`.trim() });
          }

          if (urls.length || resources.length) {
            setStatusMsg(
              urls.length
                ? `已导出 ${urls.length} 张${meta.frames ? `（${meta.w}×${meta.h} · ${meta.fps}fps）` : ''}到节点产出`
                : '已导出文件到节点附加资源'
            );
            onSaveRef.current?.(urls, meta, resources);
          } else {
            setStatusMsg('导出上传失败');
          }
        } catch (err) {
          console.error('[pixel-fx-dialog] export upload failed:', err);
          setStatusMsg(`导出失败：${err?.message || err}`);
        }
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent
        className="gap-0 p-0 overflow-hidden flex flex-col w-[92vw] max-w-[92vw] sm:max-w-none"
        style={{ width: '92vw', maxWidth: '92vw', maxHeight: '94vh', height: '94vh' }}
      >
        <DialogHeader className="px-4 py-3 pr-12 border-b border-border !gap-0">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle>✨ 像素特效编辑器（PixelFX Studio）</DialogTitle>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">{ready ? '已就绪' : '加载中…'}</span>
            </div>
          </div>
          {statusMsg && <div className="mt-1 text-[11px] text-muted-foreground">{statusMsg}</div>}
        </DialogHeader>

        {loadError && (
          <p className="px-4 py-2 text-xs text-red-500 bg-red-500/10 whitespace-pre-wrap">
            {loadError}
          </p>
        )}

        {/* 编辑器 iframe 主体（同源路径段 URL，相对资源由宿主静态路由解析） */}
        <div className="relative flex min-h-0 flex-1 bg-black">
          {editorUrl ? (
            <iframe
              ref={iframeRef}
              src={editorUrl}
              title="像素特效编辑器"
              className="h-full w-full border-0"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
              {loadError || '正在准备编辑器页面…'}
            </div>
          )}
        </div>

        <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
          279 个像素特效（21 分类）本地渲染：左侧挑特效、右侧调参数与背景、导出 GIF / 精灵表 / PNG 序列回传节点产出 · 可连线下游
        </div>
      </DialogContent>
    </Dialog>
  );
}

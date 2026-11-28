import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@flow-spaces/ui';

/**
 * Tessera 像素工作室对话框：启动本地 Gradio 服务器（services/tessera-studio.js
 * 的 tessera_studio_start，vendor/tessera-pixel-studio 完整上游 UI）并在 iframe 中打开。
 *
 * 节点本体不带任何表单：生成 / inpaint 补全 / 像素编辑器 / Explore 画廊全部复用
 * 上游工作室界面（Memory.md vendor 铁律）。
 *
 * 通信协议（ui/studio.js 末尾 host bridge 已实现，前缀 tessera:，跨源 postMessage）：
 *   - 父→iframe `tessera:hello`：握手请求（iframe load 后发送并按秒重试）
 *   - iframe→父 `tessera:ping`：脚本就绪时主动通告（父收到后补发 hello）
 *   - iframe→父 `tessera:ready`：握手完成（payload.device = 服务器算力标签）
 *   - iframe→父 `tessera:export`：payload = { blob, name }（PNG Blob 结构化克隆），
 *     工作室内任意下载入口（瓦片 ⤓ / 详情页 PNG / 编辑器导出）都会经 exportPng
 *     分流到此消息；宿主 uploadFile 后逐张 onSave([url]) 追加写节点输出
 *
 * 冷启动提示：首次启动含 torch 导入 + 模型加载（CPU 约 30-90 秒）。
 */
export default function TesseraStudioDialog({ open, onSave, onClose }) {
  const iframeRef = useRef(null);
  const readyRef = useRef(false);
  const exportCountRef = useRef(0);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  const [serverUrl, setServerUrl] = useState('');
  const [serverOrigin, setServerOrigin] = useState('');
  const [ready, setReady] = useState(false);
  const [starting, setStarting] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [exportCount, setExportCount] = useState(0);

  // 打开时启动本地服务器（同 installDir 单例；宿主重启后的孤儿按配置复用）
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setServerUrl('');
    setServerOrigin('');
    setReady(false);
    setStarting(true);
    setLoadError('');
    setExportCount(0);
    exportCountRef.current = 0;
    setStatusMsg('正在启动本地服务器（首次需加载模型，约 30-90 秒）…');
    (async () => {
      try {
        const AS = window.AgentSpaces;
        if (!AS?.invokeService) throw new Error('服务调用能力不可用（AgentSpaces.invokeService 缺失）');
        const result = await AS.invokeService('tessera_studio_start', {});
        if (cancelled) return;
        const url = result?.url;
        if (!url || !/^http:\/\/127\.0\.0\.1:\d+/.test(url)) throw new Error(`服务返回地址异常：${url || '(空)'}`);
        setServerUrl(url);
        setServerOrigin(new URL(url).origin);
        setStatusMsg(result.reused ? '已复用运行中的本地服务器，正在加载工作室…' : '服务器已启动，正在加载工作室…');
      } catch (err) {
        if (cancelled) return;
        console.error('[tessera-dialog] server start failed:', err);
        setLoadError(`本地服务器启动失败：${err?.message || String(err)}`);
        setStatusMsg('');
      } finally {
        if (!cancelled) setStarting(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open]);

  // 握手：iframe load 后发送 hello 并按秒重试（子页也可能先发 ping）
  const postHello = useCallback(() => {
    if (!serverOrigin) return;
    try {
      const target = iframeRef.current?.contentWindow;
      if (target) target.postMessage({ type: 'tessera:hello' }, serverOrigin);
    } catch (err) { /* iframe 尚未就绪 */ }
  }, [serverOrigin]);

  useEffect(() => {
    if (!open || !serverOrigin || readyRef.current) return;
    postHello();
    let tries = 0;
    const timer = setInterval(() => {
      if (readyRef.current || tries >= 15) { clearInterval(timer); return; }
      tries += 1;
      postHello();
    }, 1000);
    return () => clearInterval(timer);
  }, [open, serverOrigin, postHello]);

  // 消息处理：握手 + 导出分流（blob → uploadFile → onSave）
  useEffect(() => {
    if (!open || !serverOrigin) return;
    const onMessage = async (event) => {
      if (event.origin !== serverOrigin) return;
      if (event.source !== iframeRef.current?.contentWindow) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || !msg.type) return;

      if (msg.type === 'tessera:ping') {
        postHello();
        return;
      }
      if (msg.type === 'tessera:ready') {
        readyRef.current = true;
        setReady(true);
        const device = msg.payload?.device || 'CPU';
        setStatusMsg(`工作室已就绪（${device}）：生成后点任意下载按钮即可把 PNG 导出到节点输出`);
        return;
      }
      if (msg.type === 'tessera:export') {
        const blob = msg.payload?.blob;
        if (!blob) return;
        setStatusMsg('正在上传导出的 PNG…');
        try {
          const AS = window.AgentSpaces;
          if (!AS?.uploadFile) throw new Error('宿主 uploadFile 不可用');
          const fileName = exportFileName(msg.payload?.name);
          const file = new File([blob], fileName, { type: 'image/png' });
          const uploaded = await AS.uploadFile(file);
          const httpUrl = uploaded?.url || uploaded?.httpPath;
          if (!httpUrl) throw new Error('上传未返回地址');
          onSaveRef.current?.([httpUrl]);
          exportCountRef.current += 1;
          setExportCount(exportCountRef.current);
          setStatusMsg(`已导出 ${exportCountRef.current} 张 PNG 到节点输出`);
        } catch (err) {
          console.error('[tessera-dialog] export upload failed:', err);
          setLoadError(`导出上传失败：${err?.message || String(err)}`);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open, serverOrigin, postHello]);

  // 关闭时重置握手状态（服务器保持运行，下次秒开）
  useEffect(() => {
    if (open) return;
    readyRef.current = false;
  }, [open]);

  const handleRetry = useCallback(() => {
    setLoadError('');
    // 触发重启流程：清空 serverUrl 后模拟一次 open（下一轮 effect 重新拉起）
    setServerUrl('');
    setReady(false);
    setStarting(true);
    setStatusMsg('正在启动本地服务器…');
    (async () => {
      try {
        const AS = window.AgentSpaces;
        const result = await AS?.invokeService?.('tessera_studio_start', {});
        const url = result?.url;
        if (!url || !/^http:\/\/127\.0\.0\.1:\d+/.test(url)) throw new Error(`服务返回地址异常：${url || '(空)'}`);
        setServerUrl(url);
        setServerOrigin(new URL(url).origin);
        setStatusMsg('服务器已启动，正在加载工作室…');
      } catch (err) {
        setLoadError(`本地服务器启动失败：${err?.message || String(err)}`);
        setStatusMsg('');
      } finally { setStarting(false); }
    })();
  }, []);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent
        className="gap-0 p-0 overflow-hidden flex flex-col w-[92vw] max-w-[92vw] sm:max-w-none"
        style={{ width: '92vw', maxWidth: '92vw', maxHeight: '94vh', height: '94vh' }}
      >
        {/* pr-12：给 DialogContent 右上角内置关闭按钮让位（同 PixelLighterDialog） */}
        <DialogHeader className="px-4 py-3 pr-12 border-b border-border !gap-0">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle>👾 Tessera 像素工作室</DialogTitle>
            <span className="text-[11px] text-muted-foreground whitespace-nowrap">
              {starting ? '启动中…' : ready ? '已连接' : serverUrl ? '连接中…' : ''}
            </span>
          </div>
          {statusMsg && <div className="mt-1 text-[11px] text-muted-foreground">{statusMsg}</div>}
        </DialogHeader>

        {loadError && (
          <div className="px-4 py-2 text-xs text-red-500 bg-red-500/10">
            <p className="whitespace-pre-wrap">{loadError}</p>
            <button
              type="button"
              onClick={handleRetry}
              disabled={starting}
              className="mt-2 rounded-md border border-red-500/40 px-2.5 py-1 text-[11px] font-medium text-red-500 transition hover:bg-red-500/10 disabled:opacity-50"
            >
              重试启动
            </button>
          </div>
        )}

        {/* 工作室 iframe 主体（启动前留加载占位） */}
        <div className="relative flex min-h-0 flex-1 bg-[#202024]">
          {serverUrl ? (
            <iframe
              ref={iframeRef}
              key={serverUrl}
              src={serverUrl}
              title="Tessera 像素工作室"
              allow="fullscreen"
              className="h-full w-full border-0"
              onLoad={postHello}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-muted-foreground">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground" />
              <p className="text-xs">正在启动本地 Tessera 服务器（模型加载约 30-90 秒）…</p>
            </div>
          )}
        </div>

        <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
          输入提示词生成 16×16 像素精灵（支持 inpaint 编辑与 Explore 画廊）· 点瓦片 ⤓ 或详情页/编辑器下载按钮即导出到节点输出
          {exportCount > 0 ? ` · 本次已导出 ${exportCount} 张` : ''}· 关闭对话框后服务器保持运行
        </div>
      </DialogContent>
    </Dialog>
  );
}

// 提示词 → 安全文件名（与上游 slug 口径接近，保留中文）
function exportFileName(name) {
  const slug = String(name || '').trim().replace(/[^\w\u4e00-\u9fa5-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
  return `tessera-${slug || 'sprite'}.png`;
}

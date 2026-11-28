import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, Loader } from '@flow-spaces/ui';

/**
 * 图片去噪对话框：iframe 嵌入本地 Python web 编辑器
 * （vendor/gpt-anime-denoise/denoise_app.py，127.0.0.1:7865）。
 *
 * 通信协议（vendor/gpt-anime-denoise/app/index.html 尾部已加 bridge，前缀 adn:）：
 *   - 父→iframe `adn:hello`：{ params?: { down, l0 } } 握手 + 应用快速表单参数
 *   - iframe→父 `adn:ready`：{ down, l0 } 编辑器已挂载
 *   - 父→iframe `adn:open`：{ images: [dataUrl...], names? } 注入输入图（编辑器自动入队去噪）
 *   - iframe→父 `adn:saved`：{ name, dataUrl, saved } 每张去噪结果自动保存时回传
 *   - iframe→父 `adn:export`：{ name, dataUrl } 编辑器内「导出到节点」按钮——单张即时上传并追加到节点输出
 *   - iframe→父 `adn:error`：{ message }
 *
 * 跨域（127.0.0.1:7865 vs 宿主 origin）：denoise_app.py 的 CSP 已放行
 * frame-ancestors http://127.0.0.1:* http://localhost:*；postMessage 目标 origin
 * 锁定为实际启动的编辑器 URL origin。
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {string[]} props.inputImages 输入图 URL（上传 + 上游连线），打开时注入编辑器
 * @param {{down: number, l0: number}} props.params 快速表单参数（握手时同步给编辑器）
 * @param {(payload: { images: string[] }) => void} props.onSave
 * @param {() => void} props.onClose
 */
const MAX_IMPORT_IMAGES = 8;

function isLocalHttpOrigin(origin) {
  try {
    const url = new URL(origin);
    return /^https?:$/.test(url.protocol) && ['127.0.0.1', 'localhost'].includes(url.hostname);
  } catch { return false; }
}

async function imageUrlToDataUrl(url) {
  const AS = window.AgentSpaces;
  const proxied = AS?.proxyImageUrl ? AS.proxyImageUrl(url) : url;
  const response = await fetch(proxied);
  if (!response.ok) throw new Error(`获取图片失败（${response.status}）`);
  const blob = await response.blob();
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('图片转 base64 失败'));
    reader.readAsDataURL(blob);
  });
}

export default function AnimeDenoiseDialog({ open, inputImages, params, onSave, onClose }) {
  const iframeRef = useRef(null);
  const serverUrlRef = useRef('');
  const readyRef = useRef(false);
  const injectedKeyRef = useRef('');
  const resultsRef = useRef(new Map());
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const [serverUrl, setServerUrl] = useState('');
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const [ready, setReady] = useState(false);
  const [importing, setImporting] = useState(false);
  const [resultCount, setResultCount] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');

  const inputs = Array.isArray(inputImages) ? inputImages : [];

  // 打开时启动/复用本地编辑器服务
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    serverUrlRef.current = '';
    readyRef.current = false;
    injectedKeyRef.current = '';
    resultsRef.current = new Map();
    exportedRef.current = new Map();
    setServerUrl(''); setStarting(true); setStartError(''); setReady(false);
    setResultCount(0); setStatusMsg('正在启动图片去噪编辑器（首次需加载模型，可能要一会儿）…');
    (async () => {
      try {
        const AS = window.AgentSpaces;
        if (!AS?.invokeService) throw new Error('服务调用能力不可用');
        const response = await AS.invokeService('anime_denoise_server_start', { timeoutMs: 60000 });
        if (cancelled) return;
        if (!response?.running || !response.url) throw new Error(response?.error || '编辑器启动失败：未返回地址');
        serverUrlRef.current = response.url;
        setServerUrl(response.url);
        setStatusMsg(response.resumed ? '已连接运行中的编辑器，正在加载页面…' : '编辑器已启动，正在加载页面…');
      } catch (err) {
        if (!cancelled) setStartError(err?.message || String(err));
      } finally {
        if (!cancelled) setStarting(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open]);

  // postMessage 到 iframe（目标 origin = 编辑器服务 origin）
  const postToEditor = useCallback((type, payload = {}) => {
    try {
      const target = iframeRef.current?.contentWindow;
      const origin = serverUrlRef.current ? new URL(serverUrlRef.current).origin : '';
      if (!target || !origin) return false;
      target.postMessage({ type, payload }, origin);
      return true;
    } catch { return false; }
  }, []);

  // 就绪后注入输入图（按指纹去重；一次最多 8 张，编辑器内可继续手动加）
  const injectImages = useCallback(async () => {
    if (!readyRef.current || !inputs.length) return;
    const key = inputs.slice(0, MAX_IMPORT_IMAGES).join('|');
    if (injectedKeyRef.current === key) return;
    injectedKeyRef.current = key;
    const list = inputs.slice(0, MAX_IMPORT_IMAGES);
    setStatusMsg(`正在注入 ${list.length} 张输入图，编辑器将自动去噪…`);
    try {
      const images = [];
      const names = [];
      for (const url of list) {
        images.push(await imageUrlToDataUrl(url));
        names.push(`输入-${names.length + 1}.png`);
      }
      const ok = postToEditor('adn:open', { images, names });
      if (!ok) throw new Error('postMessage 到编辑器失败');
      setStatusMsg(`已注入 ${images.length} 张图，去噪完成后会自动出现在下方结果区…`);
    } catch (err) {
      setStatusMsg('');
      setStartError(`输入图注入失败：${err?.message || String(err)}`);
    }
  }, [inputs, postToEditor]);

  // 编辑器内「导出到节点」按钮：单张即时上传并追加到节点输出（同名图片会复用已上传地址，避免重复上传）
  // 注意：必须声明在下方 message 监听 useEffect 之前——该 effect 的依赖数组引用了 exportOne，
  // 若放在其后会在渲染期触发 TDZ ReferenceError（Cannot access 'exportOne' before initialization）。
  const exportedRef = useRef(new Map());
  const exportingRef = useRef(false);
  const exportOne = useCallback(async (name, dataUrl) => {
    if (exportingRef.current) { setStatusMsg('正在导出，请稍候…'); return; }
    exportingRef.current = true;
    setStartError('');
    try {
      const AS = window.AgentSpaces;
      if (!AS?.uploadFile) throw new Error('上传能力不可用');
      let url = exportedRef.current.get(name);
      if (!url) {
        const blob = await (await fetch(dataUrl)).blob();
        const fileName = name.endsWith('.png') ? name : `${name}.png`;
        const uploaded = await AS.uploadFile(new File([blob], fileName, { type: 'image/png' }));
        url = uploaded?.url || uploaded?.httpPath;
        if (!url) throw new Error('图片上传未返回地址，请重试');
        exportedRef.current.set(name, url);
      }
      onSaveRef.current?.({ images: [url], append: true });
      setStatusMsg(`已导出「${name}」到节点输出`);
    } catch (err) {
      setStartError(err?.message || String(err));
    } finally {
      exportingRef.current = false;
    }
  }, []);

  // 全局 message 监听（编辑器 origin 与启动 URL 一致才接受）
  useEffect(() => {
    if (!open) return;
    const origin = serverUrlRef.current ? new URL(serverUrlRef.current).origin : '';
    const onMessage = (event) => {
      if (!origin || event.origin !== origin) return;
      const msg = event.data;
      if (typeof msg !== 'object' || !msg.type || !msg.type.startsWith('adn:')) return;
      const payload = msg.payload || {};
      if (msg.type === 'adn:ready') {
        readyRef.current = true;
        setReady(true);
        setStatusMsg(inputs.length ? '编辑器已就绪，准备注入输入图…' : '编辑器已就绪（可直接拖入 / 粘贴图片）');
        injectImages();
      } else if (msg.type === 'adn:saved') {
        if (typeof payload.name === 'string' && typeof payload.dataUrl === 'string' && payload.dataUrl.startsWith('data:image/')) {
          resultsRef.current.set(payload.name, payload.dataUrl);
          setResultCount(resultsRef.current.size);
          setStatusMsg(`已收到 ${resultsRef.current.size} 张去噪结果（可在编辑器里继续微调后重新保存）`);
        }
      } else if (msg.type === 'adn:export') {
        // 编辑器底部「导出到节点」按钮：单张即时上传并追加到节点输出
        if (typeof payload.name === 'string' && typeof payload.dataUrl === 'string' && payload.dataUrl.startsWith('data:image/')) {
          exportOne(payload.name, payload.dataUrl);
        }
      } else if (msg.type === 'adn:error') {
        setStartError(payload.message || '编辑器通信失败');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open, serverUrl, injectImages, exportOne]);

  // iframe 加载完成后握手
  const handleIframeLoad = useCallback(() => {
    readyRef.current = false;
    setReady(false);
    setStatusMsg('正在与编辑器握手…');
    postToEditor('adn:hello', { params: { down: Number(params?.down) || 60, l0: Number(params?.l0) || 0.001 } });
  }, [params, postToEditor]);

  // 健康检查兜底：握手 5 秒未响应再补发一次 hello
  useEffect(() => {
    if (!open || !serverUrl) return;
    const timer = setTimeout(() => { if (!readyRef.current) postToEditor('adn:hello', { params: { down: Number(params?.down) || 60, l0: Number(params?.l0) || 0.001 } }); }, 5000);
    return () => clearTimeout(timer);
  }, [open, serverUrl, params, postToEditor]);

  const importResults = useCallback(async () => {
    if (!resultsRef.current.size || importing) return;
    setImporting(true);
    setStartError('');
    try {
      const AS = window.AgentSpaces;
      if (!AS?.uploadFile) throw new Error('上传能力不可用');
      const urls = [];
      let index = 0;
      for (const [name, dataUrl] of resultsRef.current) {
        index += 1;
        setStatusMsg(`正在导入结果 ${index}/${resultsRef.current.size}…`);
        const blob = await (await fetch(dataUrl)).blob();
        const fileName = name.endsWith('.png') ? name : `${name}.png`;
        const uploaded = await AS.uploadFile(new File([blob], fileName, { type: 'image/png' }));
        const url = uploaded?.url || uploaded?.httpPath;
        if (!url) throw new Error('图片上传未返回地址，请重试');
        urls.push(url);
      }
      resultsRef.current = new Map();
      setResultCount(0);
      setStatusMsg(`已导入 ${urls.length} 张去噪结果到节点`);
      onSaveRef.current?.({ images: urls });
    } catch (err) {
      setStartError(err?.message || String(err));
    } finally {
      setImporting(false);
    }
  }, [importing]);

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value && !importing) onClose?.(); }}>
      <DialogContent
        className="gap-0 p-0 overflow-hidden flex flex-col w-[92vw] max-w-[92vw] sm:max-w-none"
        style={{ width: '92vw', maxWidth: '92vw', maxHeight: '94vh', height: '94vh' }}
      >
        <DialogHeader className="px-4 py-3 pr-12 border-b border-border !gap-0">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle>🧽 图片去噪编辑器</DialogTitle>
            {importing && <span className="text-[11px] text-muted-foreground">导入中，请勿关闭…</span>}
          </div>
          {statusMsg && <div className="mt-1 text-[11px] text-muted-foreground">{statusMsg}</div>}
        </DialogHeader>

        {startError && (
          <p className="px-4 py-2 text-xs text-red-500 bg-red-500/10 whitespace-pre-wrap">{startError}</p>
        )}

        <div className="relative flex min-h-0 flex-1 bg-[#17171b]">
          {starting && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background/80 text-xs text-muted-foreground">
              <Loader className="h-4 w-4 animate-spin" />
              正在启动本地去噪编辑器…
            </div>
          )}
          {serverUrl ? (
            <iframe
              ref={iframeRef}
              src={serverUrl}
              title="图片去噪编辑器"
              onLoad={handleIframeLoad}
              allow="fullscreen"
              className="h-full w-full border-0"
            />
          ) : !starting && !startError ? (
            <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">编辑器未启动</div>
          ) : null}
        </div>

        <DialogFooter className="!flex-none !m-0 shrink-0 justify-between rounded-b-lg border-t border-border bg-background px-4 py-2.5">
          <span className="text-[11px] text-muted-foreground">
            {ready
              ? `编辑器内自动去噪并保存 · 已收到 ${resultCount} 张结果`
              : '等待编辑器就绪…'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="inline-flex items-center justify-center gap-1 rounded border border-border px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50"
              disabled={!resultCount || importing}
              onClick={importResults}
            >
              {importing ? '导入中…' : `导入 ${resultCount} 张到节点`}
            </button>
            <button
              type="button"
              className="inline-flex items-center justify-center gap-1 rounded px-3 py-1.5 text-xs text-primary-foreground bg-primary hover:bg-primary/90 disabled:opacity-50"
              disabled={importing}
              onClick={() => onClose?.()}
            >
              完成
            </button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { FileUpload, Loader } from '@flow-spaces/ui';
import NodeShell from './NodeShell';
import UpstreamImageList, { orderUpstream } from './UpstreamImageList';
import LocalProgramSetup from '../LocalProgramSetup';
import AnimeDenoiseDialog from '../AnimeDenoiseDialog';
import { NODE_TYPES } from '../../utils/constants';
import { dedupeUrls } from '../../utils/workflow';
import UploadSection from './UploadSection';

/**
 * 图片去噪节点（imageDenoise）：GPT 鱼鳞噪点清理。
 *
 * 本地 Python（vendor/gpt-anime-denoise，GitHub CXP-2024/gpt-anime-denoise）：
 * 缩到 60% → RealESRGAN anime 6B 超分放回原尺寸 → L0 平滑。
 *
 * 两种用法（并存）：
 * 1. 快速设置表单：选预设（轻柔/推荐/强力）或微调参数 → 一键批量去噪输入图；
 * 2. 表单下方「打开编辑器」：iframe 嵌入本地 web 编辑器（127.0.0.1:7865），
 *    输入图自动注入、编辑器内继续微调（遮罩/画笔/对比），结果自动保存并回传节点。
 *
 * 输入（可选，单图管线批量执行）：
 * 1. FileUpload 用户上传（data.uploadedImages: string[]，持久化）
 * 2. 上游连线推入（data.images: string[]，computeInputImages 派生）
 *
 * 输出：data.output.images（去噪 PNG）。
 */
const fieldClass = 'w-full rounded border border-border bg-background px-2 py-1.5 text-xs';
const buttonClass = 'inline-flex items-center justify-center gap-1 rounded border border-border px-2 py-1.5 text-xs hover:bg-muted disabled:opacity-50';

const PRESETS = {
  gentle: { label: '轻柔', down: 80, l0: 0.0006 },
  recommended: { label: '推荐', down: 60, l0: 0.001 },
  strong: { label: '强力', down: 45, l0: 0.0018 },
};

const MAX_BATCH = 8;

async function invokeService(name, payload = {}) {
  if (!window.AgentSpaces?.invokeService) throw new Error('服务调用能力不可用');
  return window.AgentSpaces.invokeService(name, payload);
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

function presetOf(down, l0) {
  for (const [key, preset] of Object.entries(PRESETS)) {
    if (Number(preset.down) === Number(down) && Math.abs(Number(preset.l0) - Number(l0)) < 1e-9) return key;
  }
  return 'custom';
}

export default function ImageDenoiseNode({ id, data, selected }) {
  const uploadedImages = Array.isArray(data?.uploadedImages) ? data.uploadedImages : [];
  const rawUpstream = Array.isArray(data?.images) ? data.images : [];
  const upstreamOrder = Array.isArray(data?.upstreamOrder) ? data.upstreamOrder : [];
  const upstreamImages = orderUpstream(rawUpstream, upstreamOrder);
  const allInputs = dedupeUrls([...uploadedImages, ...upstreamImages]);
  const uploading = data?.uploading;
  const onUpdate = data?.onUpdate;
  const [editorOpen, setEditorOpen] = useState(false);
  const [setup, setSetup] = useState({ status: 'checking' });
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const mounted = useRef(true);

  const ready = setup.status === 'ready';
  const installing = setup.status === 'installing';
  const outputImages = Array.isArray(data?.output?.images) ? data.output.images : [];
  const params = { preset: 'recommended', down: 60, l0: 0.001, ...data?.params };
  const currentPreset = presetOf(params.down, params.l0);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const updateParams = (patch) => {
    const next = { ...params, ...patch };
    next.preset = presetOf(next.down, next.l0);
    onUpdate?.({ params: next });
  };

  const applyPreset = (key) => {
    const preset = PRESETS[key];
    if (!preset) return;
    onUpdate?.({ params: { preset: key, down: preset.down, l0: preset.l0 } });
  };

  const handleFilesChange = useCallback(async (files) => {
    const AS = window.AgentSpaces;
    if (!AS?.uploadFile) return;
    const list = files || [];
    if (!list.length) { onUpdate?.({ uploadedImages: [] }); return; }
    const collected = [];
    const pending = [];
    for (const item of list) {
      const file = item?.file;
      if (!file) continue;
      const existing = file.uploadedUrl || file.uploadedHttpPath || file.url || file.httpPath;
      if (existing) { collected.push(existing); continue; }
      if (file instanceof File) pending.push(file);
    }
    onUpdate?.({ uploading: true, uploadError: undefined });
    try {
      for (const file of pending) {
        const uploaded = await AS.uploadFile(file);
        const url = uploaded?.url || uploaded?.httpPath;
        if (url) collected.push(url);
      }
      onUpdate?.({ uploadedImages: collected, uploading: false, error: undefined });
    } catch (err) {
      onUpdate?.({ uploading: false, uploadError: err?.message || String(err) });
    }
  }, [onUpdate]);

  // 快速表单：批量去噪输入图（每张独立调用本地 Python）
  const runDenoise = async () => {
    if (!ready || running || !allInputs.length) return;
    const batch = allInputs.slice(0, MAX_BATCH);
    setRunning(true);
    setError('');
    setProgress('准备去噪…');
    onUpdate?.({ status: 'running' });
    try {
      const AS = window.AgentSpaces;
      if (!AS?.invokeService) throw new Error('服务调用能力不可用');
      if (!AS?.uploadFile) throw new Error('上传能力不可用');
      const urls = [];
      for (let i = 0; i < batch.length; i++) {
        if (!mounted.current) return;
        setProgress(`去噪中 ${i + 1}/${batch.length}…`);
        const image = await imageUrlToDataUrl(batch[i]);
        const response = await AS.invokeService('anime_denoise_denoise', {
          image,
          params: { down: Number(params.down), l0: Number(params.l0) },
        });
        if (!response?.image || !response.image.startsWith('data:image/png;base64,')) {
          throw new Error('去噪失败：未返回结果图');
        }
        const blob = await (await fetch(response.image)).blob();
        const uploaded = await AS.uploadFile(new File([blob], `denoised-${i + 1}.png`, { type: 'image/png' }));
        const url = uploaded?.url || uploaded?.httpPath;
        if (!url) throw new Error('图片上传未返回地址，请重试');
        urls.push(url);
      }
      if (!mounted.current) return;
      onUpdate?.({ status: 'done', output: { images: urls }, error: undefined });
      setProgress(`完成：${urls.length} 张`);
    } catch (err) {
      if (mounted.current) {
        setError(err?.message || '去噪失败');
        onUpdate?.({ status: 'error', error: err?.message || '去噪失败' });
      }
    } finally {
      if (mounted.current) setRunning(false);
    }
  };

  const handleDialogSave = useCallback((payload) => {
    // append 模式（编辑器内「导出到节点」单张导出）：追加到现有输出，按 url 去重，不关闭编辑器
    if (payload?.append) {
      const urls = payload.images || [];
      if (!urls.length) return;
      const existing = data.output?.images || [];
      const merged = existing.concat(urls.filter((u) => !existing.includes(u)));
      onUpdate?.({ status: 'done', output: { images: merged }, error: undefined });
      return;
    }
    onUpdate?.({ status: 'done', output: { images: payload?.images || [] }, error: undefined });
    setEditorOpen(false);
  }, [onUpdate, data.output]);

  const fileUploadValue = uploadedImages.map((url, i) => ({
    id: `up-${i}-${url.slice(-12)}`,
    file: { name: `denoise-src-${i + 1}.png`, size: 0, type: 'image/png', url, httpPath: url },
    preview: url,
  }));

  return (
    <NodeShell
      id={id}
      nodeType={NODE_TYPES.imageDenoise}
      data={data}
      selected={selected}
      targetHandle
      sourceHandle
    >
      <div className="nodrag nopan nowheel space-y-3 text-xs">
        <LocalProgramSetup
          statusService="anime_denoise_status" installService="anime_denoise_install"
          title="图片去噪引擎" readyLabel="本地去噪引擎已就绪"
          installLabel="安装 Python 环境与模型" directoryPlaceholder="例如 D:/AnimeDenoise"
          description="选择服务器本机的安装目录。首次将部署独立 Python 环境（PyTorch / spandrel / NumPy / Pillow，约 1-2 GB）并下载 RealESRGAN 动画模型（18MB），完成后可离线去噪；所有图片去噪节点共用此安装。"
          disabled={running || uploading} onStatusChange={setSetup}
        />

        <UploadSection>
          <FileUpload
            value={fileUploadValue}
            onChange={handleFilesChange}
            accept={{ 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.tiff'] }}
            maxFiles={MAX_BATCH}
            placeholder="可选：上传要去噪的图片（最多 8 张）"
          />
        </UploadSection>
        {uploading && <p className="text-[10px] text-primary">上传中…</p>}
        {data?.uploadError && <p className="text-[10px] text-red-500">上传失败：{data.uploadError}</p>}

        {upstreamImages.length > 0 && (
          <UpstreamImageList
            nodeId={id}
            urls={upstreamImages}
            resources={data?.imageResources}
            sortable
            onChangeOrder={(next) => onUpdate?.({ upstreamOrder: next })}
            itemLabel={(i) => `图 ${i + 1}`}
            onDelete={data?.onDeleteUpstreamImage}
          />
        )}

        {/* 快速设置表单 */}
        <form onSubmit={(event) => { event.preventDefault(); runDenoise(); }} className="space-y-2">
          <div className="flex gap-2">
            <label className="flex-1 space-y-1">
              <span>强度预设</span>
              <select className={fieldClass} value={currentPreset} disabled={running} onChange={(event) => applyPreset(event.target.value)}>
                <option value="gentle">轻柔（留最多细节）</option>
                <option value="recommended">推荐（平衡）</option>
                <option value="strong">强力（最干净）</option>
                <option value="custom">自定义</option>
              </select>
            </label>
            <label className="w-20 space-y-1">
              <span>预缩 %</span>
              <input className={fieldClass} type="number" min={10} max={100} step={1} value={params.down} disabled={running}
                onChange={(event) => updateParams({ down: event.target.value })} />
            </label>
          </div>
          <label className="block space-y-1">
            <span>L0 平滑强度（0 = 关闭，越大越平）</span>
            <input className={fieldClass} type="number" min={0} max={0.05} step={0.0002} value={params.l0} disabled={running}
              onChange={(event) => updateParams({ l0: event.target.value })} />
          </label>
          <p className="text-muted-foreground">
            {allInputs.length
              ? `将批量去噪输入图 ${Math.min(allInputs.length, MAX_BATCH)} 张（共 ${allInputs.length} 张，单次最多 ${MAX_BATCH} 张）`
              : '无输入图：先上传或从上游连线（也可在编辑器里直接拖入）'}
          </p>
          <button type="submit" className={`${buttonClass} w-full`} disabled={!ready || installing || running || uploading || !allInputs.length}>
            {running ? <Loader className="h-3 w-3 animate-spin" /> : null}{running ? progress || '去噪中…' : '⚡ 批量去噪'}
          </button>
        </form>

        {/* 表单下方：打开编辑器（iframe 嵌入本地 web） */}
        <button
          type="button"
          onClick={() => setEditorOpen(true)}
          disabled={uploading || installing}
          className="w-full rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {installing ? '安装中…' : ready ? '🧽 打开图片去噪编辑器' : '🧽 打开编辑器（需先完成安装）'}
        </button>
        <p className="text-muted-foreground">编辑器里可逐张微调（遮罩保护 / 画笔修复 / 前后对比），保存的结果自动回传节点。</p>

        {outputImages.length > 0 && (
          <div className="space-y-1">
            <div className="flex gap-1 overflow-x-auto pb-1">
              {outputImages.map((url) => (
                <img
                  key={url}
                  src={url}
                  alt="去噪结果"
                  title="去噪结果（可拖拽到画布）"
                  className="h-12 w-12 shrink-0 rounded border border-border bg-white object-contain"
                />
              ))}
            </div>
            {data?.onExportImages && (
              <button type="button" className={`${buttonClass} w-full`} onClick={() => data.onExportImages(outputImages)}>
                导出图片到画布
              </button>
            )}
          </div>
        )}

        {error && <p role="alert" className="break-words text-destructive">{error}</p>}
        {data?.error && <p className="break-words text-destructive">{data.error}</p>}
      </div>

      <AnimeDenoiseDialog
        open={editorOpen}
        inputImages={allInputs}
        params={{ down: Number(params.down) || 60, l0: Number(params.l0) || 0.001 }}
        onSave={handleDialogSave}
        onClose={() => setEditorOpen(false)}
      />
    </NodeShell>
  );
}

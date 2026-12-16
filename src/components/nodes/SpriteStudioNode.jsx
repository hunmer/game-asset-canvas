import { useCallback, useState } from 'react';
import { FileUpload } from '@flow-spaces/ui';
import NodeShell from './NodeShell';
import UpstreamImageList from './UpstreamImageList';
import SpriteStudioDialog from '../SpriteStudioDialog';
import { NODE_TYPES } from '../../utils/constants';
import { dedupeUrls } from '../../utils/workflow';
import UploadSection from './UploadSection';

/**
 * 精灵动作表工作台节点：上传/连线骨架图 → 打开 vendored sprite-sheet-studio
 * 编辑器（iframe 桥接），生成动作序列帧 / 换装 / 拆部件；编辑器内「应用到画布」
 * 把当前主图与图层上传后写回 output.images 供下游连线消费。
 *
 * - 输入来源（合并去重，第一张作为编辑器骨架图）：FileUpload 上传
 *   （data.uploadedImages: string[]）+ 上游连线（data.images，computeInputImages 派生）
 * - 编辑器草稿（data.editorState）随节点持久化，重开时经 init 注入恢复；
 *   节点有输入图时骨架图以画布输入为权威源（编辑器内自动替换）
 * - 生成请求由宿主走【图生图】执行链（generateImages + WORKFLOWS.edit_image）
 */
export default function SpriteStudioNode({ id, data, selected }) {
  const uploadedImages = Array.isArray(data?.uploadedImages) ? data.uploadedImages : [];
  const upstreamImages = Array.isArray(data?.images) ? data.images : [];
  const inputImages = dedupeUrls([...uploadedImages, ...upstreamImages]);
  const outputs = Array.isArray(data?.output?.images) ? data.output.images : [];
  const hasDraft = !!data?.editorState && typeof data.editorState === 'object';
  const status = data?.status || 'idle';
  const error = data?.error;
  const onUpdate = data?.onUpdate;
  const uploading = data?.uploading;
  const [dialogOpen, setDialogOpen] = useState(false);

  const handleFilesChange = useCallback(async (files) => {
    const AS = window.AgentSpaces;
    if (!AS?.uploadFile) {
      console.warn('AgentSpaces.uploadFile 不可用');
      return;
    }
    const urls = [];
    const pending = [];
    for (const item of files || []) {
      const f = item?.file;
      if (!f) continue;
      const existing = f.uploadedUrl || f.uploadedHttpPath || f.url || f.httpPath;
      if (existing) { urls.push(existing); continue; }
      if (f instanceof File) pending.push(f);
    }
    if (pending.length) {
      onUpdate?.({ uploading: true, uploadError: undefined });
      try {
        for (const f of pending) {
          const uploaded = await AS.uploadFile(f);
          const httpUrl = uploaded?.url || uploaded?.httpPath;
          if (httpUrl) urls.push(httpUrl);
        }
      } catch (err) {
        console.error('SpriteStudio upload failed:', err);
        onUpdate?.({ uploading: false, uploadError: err?.message || String(err) });
        return;
      }
    }
    onUpdate?.({ uploadedImages: urls, uploading: false, error: undefined });
  }, [onUpdate]);

  // urls = 导出图上传后的 http URL 列表（当前主图 + 图层）
  const handleSave = useCallback((urls) => {
    const list = (Array.isArray(urls) ? urls : []).filter(Boolean);
    onUpdate?.({ status: 'done', output: { images: list }, error: undefined });
  }, [onUpdate]);

  // 编辑器草稿防抖快照（Dialog 内已 500ms 防抖），随节点持久化
  const handleStateChange = useCallback((state) => {
    onUpdate?.({ editorState: state });
  }, [onUpdate]);

  const fileUploadValue = uploadedImages.map((url, i) => ({
    id: `up-${i}-${url.slice(-12)}`,
    file: { name: `skeleton-${i + 1}.png`, size: 0, type: 'image/png', url, httpPath: url },
    preview: url,
  }));

  return (
    <NodeShell id={id} nodeType={NODE_TYPES.spriteStudio} data={data} selected={selected} targetHandle sourceHandle>
      <UploadSection>
        <FileUpload
        value={fileUploadValue}
        onChange={handleFilesChange}
        accept={{ 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.gif'] }}
        maxFiles={0}
        sortable
        placeholder="上传角色骨架图（第一张作为编辑器骨架）"
        />
      </UploadSection>
      {uploading && <p className="text-[10px] text-primary">上传中…</p>}
      {data?.uploadError && (
        <p className="text-[10px] text-red-500">上传失败：{data.uploadError}</p>
      )}

      {upstreamImages.length > 0 && (
        <UpstreamImageList nodeId={id} urls={upstreamImages} resources={data?.imageResources} sortable onChangeOrder={(next) => onUpdate?.({ upstreamOrder: next })} onDelete={data?.onDeleteUpstreamImage} nonDeletableUrls={data?.protectedUpstreamImageUrls} />
      )}

      <div className="text-[11px] text-muted-foreground">
        {inputImages.length > 0
          ? `输入 ${inputImages.length} 张${uploadedImages.length ? `（上传 ${uploadedImages.length}` : ''}${uploadedImages.length && upstreamImages.length ? ' + ' : ''}${upstreamImages.length ? `连线 ${upstreamImages.length}` : ''}${uploadedImages.length || upstreamImages.length ? '）' : ''}`
          : '输入：无（也可在编辑器内直接上传骨架图）'}
      </div>

      <button
        type="button"
        onClick={() => setDialogOpen(true)}
        disabled={uploading}
        className="w-full rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        打开精灵动作表工作台{hasDraft ? '（继续编辑）' : ''}
      </button>

      {outputs.length > 0 && (
        <div className="space-y-1">
          <div className="text-[11px] text-muted-foreground">输出 {outputs.length} 张</div>
          <div className="flex flex-wrap gap-1">
            {outputs.slice(0, 4).map((url, i) => (
              <img
                key={`out-${i}-${url.slice(-16)}`}
                src={url}
                alt={`输出 ${i + 1}`}
                draggable={false}
                className="h-12 w-12 rounded border border-border object-cover"
              />
            ))}
            {outputs.length > 4 && (
              <span className="self-center text-[10px] text-muted-foreground">+{outputs.length - 4}</span>
            )}
          </div>
        </div>
      )}

      {status === 'running' && (
        <p className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">处理中…</p>
      )}
      {error && (
        <p className="rounded-md bg-red-500/10 px-2 py-1 text-xs text-red-500">{error}</p>
      )}

      <SpriteStudioDialog
        open={dialogOpen}
        inputImages={inputImages}
        editorState={data?.editorState ?? null}
        onStateChange={handleStateChange}
        onSave={handleSave}
        onClose={() => setDialogOpen(false)}
      />
    </NodeShell>
  );
}

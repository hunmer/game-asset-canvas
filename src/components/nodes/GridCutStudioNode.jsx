import { useCallback, useState } from 'react';
import { FileUpload, LayoutGrid, X } from '@flow-spaces/ui';
import NodeShell from './NodeShell';
import UpstreamImageList, { orderUpstream } from './UpstreamImageList';
import GridCutStudioDialog, { extractReadableFileName } from '../GridCutStudioDialog';
import { NODE_TYPES } from '../../utils/constants';
import { dedupeUrls } from '../../utils/workflow';
import { occurrenceKeys } from '../../utils/list-keys';
import UploadSection from './UploadSection';

/**
 * 网格拆分节点（GridCutStudio）：iframe 嵌入本地
 * vendor/gridcut-studio/dist 构建产物。多文件网格拆分编辑器：
 * 顶部文件标签页，每文件独立的网格/参考线/裁切编辑态；
 * 「导出到画布」把全部文件的切片写回 data.output.images。
 *
 * 节点表单展示上传区 + 上游连线输入列表（图片「🔗 来自连线 N 张」缩略图列表、
 * 视频「🔗 来自连线 N 个视频」紧凑行列表），其余编辑统一经底部按钮打开对话框编辑器。
 *
 * 输入（可选，打开时整批注入为标签页）：
 * 1. FileUpload 用户上传的文件（data.uploadedMedia: string[]，持久化，图片/视频）
 * 2. 上游连线推入的图（data.images: string[]，由 computeInputImages 派生）
 * 3. 上游视频输出节点连入的视频（data.videos: string[]，由 computeInputVideos 派生，
 *    视频输出节点的边 inputType=video，编辑器内经 FFmpeg 画面裁切导出视频切片）
 *
 * 产出（data.output）：图片切片 → images: string[]；视频文件切片 → videos: string[]
 * （工作流 ffmpeg_custom crop 重编码 mp4）。下游连线类型随产出内容动态
 * （getNodeEffectiveOutputType：有 videos 时按视频输出，否则按图片）。
 *
 * 编辑态持久化：data.editorState = { states: Record<tabId, FileEditState> }，
 * 文件 id 按输入位置（f0/f1/…）对应，关闭编辑器时回写。
 */
export default function GridCutStudioNode({ id, data, selected }) {
  const uploadedMedia = Array.isArray(data?.uploadedMedia) ? data.uploadedMedia : [];
  const rawUpstream = Array.isArray(data?.images) ? data.images : [];
  const upstreamOrder = Array.isArray(data?.upstreamOrder) ? data.upstreamOrder : [];
  const upstreamImages = orderUpstream(rawUpstream, upstreamOrder);
  // 上游视频输出节点（videoGenerator/videoDisplay/actionTable）连入的边 inputType=video，
  // 派生到 data.videos（computeInputVideos）；同样作为待拆分文件注入编辑器（视频按首帧切片）
  const upstreamVideos = Array.isArray(data?.videos) ? data.videos : [];
  const allInputs = dedupeUrls([...uploadedMedia, ...upstreamImages, ...upstreamVideos]);
  // 上游视频列表 key：同一 URL 可能来自多条边，用出现次序区分（同 UpstreamImageList）
  const videoKeys = occurrenceKeys(upstreamVideos);
  const uploading = data?.uploading;
  const onUpdate = data?.onUpdate;
  const [editorOpen, setEditorOpen] = useState(false);

  const handleFilesChange = useCallback(async (files) => {
    const AS = window.AgentSpaces;
    if (!AS?.uploadFile) {
      console.warn('AgentSpaces.uploadFile 不可用');
      return;
    }
    const list = files || [];
    if (!list.length) {
      onUpdate?.({ uploadedMedia: [] });
      return;
    }
    const collected = [];
    const pending = [];
    for (const it of list) {
      const f = it?.file;
      if (!f) continue;
      const existing = f.uploadedUrl || f.uploadedHttpPath || f.url || f.httpPath;
      if (existing) { collected.push(existing); continue; }
      if (f instanceof File) pending.push(f);
    }
    onUpdate?.({ uploading: true, uploadError: undefined });
    try {
      for (const f of pending) {
        const uploaded = await AS.uploadFile(f);
        const httpUrl = uploaded?.url || uploaded?.httpPath;
        if (httpUrl) collected.push(httpUrl);
      }
      onUpdate?.({ uploadedMedia: collected, uploading: false, error: undefined });
    } catch (err) {
      console.error('GridCutStudio upload failed:', err);
      onUpdate?.({ uploading: false, uploadError: err?.message || String(err) });
    }
  }, [onUpdate]);

  // 导出结果：{ images: string[], videos: string[] }（兼容旧版纯数组＝图片）
  const handleSave = useCallback((result) => {
    const isPlain = Array.isArray(result);
    const images = isPlain ? result : (Array.isArray(result?.images) ? result.images : []);
    const videos = isPlain ? [] : (Array.isArray(result?.videos) ? result.videos : []);
    onUpdate?.({ status: 'done', output: { images, videos }, error: undefined });
  }, [onUpdate]);

  const handlePersistState = useCallback((snapshot) => {
    onUpdate?.({ editorState: snapshot });
  }, [onUpdate]);

  const fileUploadValue = uploadedMedia.map((url, i) => ({
    id: `up-${i}-${url.slice(-12)}`,
    file: { name: `文件-${i + 1}`, size: 0, type: 'application/octet-stream', url, httpPath: url },
    preview: url,
  }));

  return (
    <NodeShell
      id={id}
      nodeType={NODE_TYPES.gridCutStudio}
      data={data}
      selected={selected}
      targetHandle
      sourceHandle
      toolbarActions={[
        { label: '网格拆分', icon: <LayoutGrid className="h-3.5 w-3.5" />, title: '打开网格拆分编辑器', onClick: () => setEditorOpen(true), disabled: uploading },
      ]}
    >
      <UploadSection>
        <FileUpload
          value={fileUploadValue}
          onChange={handleFilesChange}
          accept={{ 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.gif'], 'video/*': ['.mp4', '.webm', '.mov', '.m4v'] }}
          maxFiles={0}
          placeholder="上传图片/视频（可多个），打开编辑器逐个拆分"
        />
      </UploadSection>

      {/* 上游连线输入（图片 + 视频）：与网格拼接/帧编辑器一致，节点表单直接展示「来自连线」，
          不必打开编辑器才知道有没有输入。图片走通用 UpstreamImageList（缩略图 + 排序 + 断连线）；
          视频无通用列表组件，渲染紧凑行列表（首帧缩略图 + 文件名 + 断连线）。 */}
      {(upstreamImages.length > 0 || upstreamVideos.length > 0) && (
        <div className="nodrag nopan flex flex-col gap-1">
          {upstreamImages.length > 0 && (
            <UpstreamImageList
              nodeId={id}
              urls={upstreamImages}
              resources={data?.imageResources}
              sortable
              onChangeOrder={(next) => onUpdate?.({ upstreamOrder: next })}
              itemLabel={(i) => `图 ${i + 1}`}
              onDelete={data?.onDeleteUpstreamImage}
              nonDeletableUrls={data?.protectedUpstreamImageUrls}
            />
          )}
          {upstreamVideos.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-muted-foreground">
                🔗 来自连线 {upstreamVideos.length} 个视频
              </span>
              {upstreamVideos.map((url, i) => {
                const displayName = extractReadableFileName(url) || `视频 ${i + 1}`;
                return (
                  <div
                    key={videoKeys[i]}
                    title={displayName}
                    className="group relative flex items-center gap-2 rounded border border-primary/40 bg-muted/30 px-1.5 py-1"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded bg-black/80">
                      <video src={url} preload="metadata" muted playsInline draggable={false} className="pointer-events-none h-full w-full object-cover" />
                    </div>
                    <span className="flex-1 truncate text-[10px] text-muted-foreground">{displayName}</span>
                    {/* hover 删除按钮：断开产出该视频的上游连线（对称图片列表的 ×）。 */}
                    {data?.onDeleteUpstreamVideo && (
                      <button
                        type="button"
                        title="断开该上游连线"
                        onClick={(e) => { e.stopPropagation(); data.onDeleteUpstreamVideo(url); }}
                        className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-destructive/30 bg-background text-destructive opacity-0 shadow-sm transition hover:bg-destructive hover:text-destructive-foreground group-hover:opacity-100"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setEditorOpen(true)}
        disabled={uploading}
        className="w-full rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        ▦ 打开网格拆分编辑器
      </button>

      {(uploading || data?.uploadError || data?.error) && (
        <p className="text-[10px] text-muted-foreground">
          {uploading ? '上传中…' : data?.uploadError ? `上传失败：${data.uploadError}` : data?.error}
        </p>
      )}

      <GridCutStudioDialog
        open={editorOpen}
        inputFiles={allInputs}
        editorState={data?.editorState}
        onSave={handleSave}
        onPersistState={handlePersistState}
        onClose={() => setEditorOpen(false)}
      />
    </NodeShell>
  );
}

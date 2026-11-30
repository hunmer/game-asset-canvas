import { useCallback, useState } from 'react';
import { FileUpload, LayoutGrid } from '@flow-spaces/ui';
import NodeShell from './NodeShell';
import { orderUpstream } from './UpstreamImageList';
import GridCutStudioDialog from '../GridCutStudioDialog';
import { NODE_TYPES } from '../../utils/constants';
import { dedupeUrls } from '../../utils/workflow';
import UploadSection from './UploadSection';

/**
 * 网格拆分节点（GridCutStudio）：iframe 嵌入本地
 * vendor/gridcut-studio/dist 构建产物。多文件网格拆分编辑器：
 * 顶部文件标签页，每文件独立的网格/参考线/裁切编辑态；
 * 「导出到画布」把全部文件的切片写回 data.output.images。
 *
 * 节点表单只展示上传区，其余编辑统一经底部按钮打开对话框编辑器。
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

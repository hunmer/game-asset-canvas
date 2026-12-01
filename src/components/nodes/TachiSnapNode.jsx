import { useCallback, useState } from 'react';
import { Camera } from '@flow-spaces/ui';
import NodeShell from './NodeShell';
import UpstreamImageList, { orderUpstream } from './UpstreamImageList';
import TachiSnapDialog from '../TachiSnapDialog';
import { NODE_TYPES } from '../../utils/constants';
import { dedupeUrls } from '../../utils/workflow';

/**
 * 完美像素节点（TachiSnapStudio，展示名；类型 key tachiSnap）：iframe 嵌入本地
 * vendor/tachisnap-studio/dist 构建产物。WASM 像素图处理工作台：
 * 多图导入（拖/粘贴/上传）→ 降色量化/去背景/放大（image 模式）或
 * 精灵图网格化（spritesheet 模式）→ PNG 导出。
 *
 * 节点本体不展示表单：只有上游连线图片列表 + 摘要行 + 底部
 * 「打开完美像素编辑器」按钮（NodeShell footer 机制），上传与全部
 * 参数编辑都在编辑器对话框内完成。
 *
 * 输入（可选，打开时整批注入）：上游连线推入的图（data.images: string[]，
 * 由 computeInputImages 派生）。
 *
 * 产出（data.output）：images: string[]（「导出到画布」按当前参数批量
 * 处理全部图片后回写）。
 *
 * 编辑态持久化：data.editorState = { mode, params, items: [{name,width,height}] }，
 * 只存模式/参数与素材身份（不含图片数据），关闭编辑器时回写。
 */
export default function TachiSnapNode({ id, data, selected }) {
  const rawUpstream = Array.isArray(data?.images) ? data.images : [];
  const upstreamOrder = Array.isArray(data?.upstreamOrder) ? data.upstreamOrder : [];
  const upstreamImages = orderUpstream(rawUpstream, upstreamOrder);
  const inputFiles = dedupeUrls(upstreamImages);
  const onUpdate = data?.onUpdate;
  const [editorOpen, setEditorOpen] = useState(false);

  const handleSave = useCallback((result) => {
    const images = Array.isArray(result?.images) ? result.images : [];
    onUpdate?.({ status: 'done', output: { images }, error: undefined });
  }, [onUpdate]);

  const handlePersistState = useCallback((snapshot) => {
    onUpdate?.({ editorState: snapshot });
  }, [onUpdate]);

  // 摘要行：编辑态快照（模式/参数/素材身份）+ 产出数量
  const editorState = data?.editorState;
  const outputCount = Array.isArray(data?.output?.images) ? data.output.images.length : 0;
  const summary = (() => {
    if (outputCount > 0) return `已产出 ${outputCount} 张图片`;
    if (editorState?.mode) {
      const modeText = editorState.mode === 'spritesheet' ? '精灵图网格' : '像素化';
      const kColors = editorState.params?.kColors;
      const itemCount = Array.isArray(editorState.items) ? editorState.items.length : 0;
      const parts = [`${modeText}${kColors ? ` · ${kColors} 色` : ''}`];
      if (itemCount) parts.push(`上次 ${itemCount} 张`);
      parts.push('参数已保存');
      return parts.join(' · ');
    }
    return '尚未配置';
  })();

  return (
    <NodeShell
      id={id}
      nodeType={NODE_TYPES.tachiSnap}
      data={data}
      selected={selected}
      targetHandle
      sourceHandle
      toolbarActions={[
        { label: '完美像素', icon: <Camera className="h-3.5 w-3.5" />, title: '打开完美像素编辑器', onClick: () => setEditorOpen(true) },
      ]}
    >
      {/* 上游连线输入（图片）：节点本体不展示上传表单，素材在编辑器内上传/粘贴/拖入。
          列表展示「来自连线 N 张」缩略图（排序 + 断连线），打开编辑器时整批注入。 */}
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

      <p className="text-[10px] text-muted-foreground">{summary}</p>

      {data?.error && (
        <p className="text-[10px] text-destructive">{data.error}</p>
      )}

      <button
        type="button"
        onClick={() => setEditorOpen(true)}
        className="w-full rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90"
      >
        📷 打开完美像素编辑器
      </button>

      <TachiSnapDialog
        open={editorOpen}
        inputFiles={inputFiles}
        editorState={editorState}
        onSave={handleSave}
        onPersistState={handlePersistState}
        onClose={() => setEditorOpen(false)}
      />
    </NodeShell>
  );
}

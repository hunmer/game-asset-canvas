import { useCallback, useState } from 'react';
import NodeShell from './NodeShell';
import SpriteTurntableDialog from '../SpriteTurntableDialog';
import { NODE_TYPES } from '../../utils/constants';
import { dedupeUrls } from '../../utils/workflow';

/**
 * 立绘转台节点（SpriteTurntable）：参考立绘 → 360° 环绕视频 → 抠绿幕 → 交互转台。
 *
 * 节点本体不展示任何表单（vendor 自带编辑器铁律）：只展示
 * 参考图缩略图预览 + 底部「打开立绘转台」按钮；全部交互在
 * SpriteTurntableDialog（iframe 嵌入 vendor/sprite-turntable/dist）：
 * 1. 左侧参考图列表点「生成视频」→ 弹出视频生成参数表单（video_generator 工作流）
 * 2. 生成 360° 环绕视频 → 嵌套帧编辑器（FrameEditorDialog）抠绿幕
 * 3. 透明帧回传 → 角色加入 iframe 左侧角色列表，点击切换/拖拽旋转
 * 4. 角色「⤓ 输出」→ data.output.images（转身动作帧序列，下游图片节点可用）
 *
 * 输入：
 * 1. 上游连线推入的参考图（data.images: string[]，computeInputImages 派生）
 * 2. 编辑器内「＋ 参考图」上传（data.uploadedImages: string[]，持久化）
 *
 * 产出（data.output）：images: string[]（单角色转身动作透明帧序列）+ resources 标注角度。
 *
 * 编辑态持久化：data.editorState = { characters, frameStates, settings }
 * （characters 含每角色 frames/thumb/sourceVideo/direction；frameStates 按角色 id
 * 存帧编辑器快照，重开时恢复抠绿幕上下文；settings 存舞台主题）。
 */
export default function SpriteTurntableNode({ id, data, selected }) {
  const rawUpstream = Array.isArray(data?.images) ? data.images : [];
  const uploadedImages = Array.isArray(data?.uploadedImages) ? data.uploadedImages : [];
  const inputImages = dedupeUrls([...rawUpstream, ...uploadedImages]);
  const characters = Array.isArray(data?.editorState?.characters) ? data.editorState.characters : [];
  const onUpdate = data?.onUpdate;
  const [editorOpen, setEditorOpen] = useState(false);

  /** 编辑器内「＋ 参考图」上传回传：合并进 data.uploadedImages（去重） */
  const handleAddReferences = useCallback((urls) => {
    if (!Array.isArray(urls) || !urls.length) return;
    const current = Array.isArray(data?.uploadedImages) ? data.uploadedImages : [];
    onUpdate?.({ uploadedImages: dedupeUrls([...current, ...urls]) });
  }, [data, onUpdate]);

  return (
    <NodeShell
      id={id}
      nodeType={NODE_TYPES.spriteTurntable}
      data={data}
      selected={selected}
      targetHandle
      sourceHandle
    >
      {/* 参考图预览（只读缩略图行，无表单输入） */}
      {inputImages.length > 0 ? (
        <div className="nodrag nopan nowheel flex flex-col gap-1">
          <span className="text-[11px] text-muted-foreground">🖼 参考图 {inputImages.length} 张</span>
          <div className="flex flex-wrap gap-1">
            {inputImages.slice(0, 8).map((url, i) => (
              <img
                key={`${i}-${url.slice(-16)}`}
                src={url}
                alt=""
                draggable={false}
                title={url}
                className="h-10 w-8 rounded border border-border object-contain"
              />
            ))}
            {inputImages.length > 8 && (
              <span className="flex h-10 w-8 items-center justify-center rounded border border-border text-[10px] text-muted-foreground">
                +{inputImages.length - 8}
              </span>
            )}
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground">
          连线上游图片（角色立绘）或在编辑器内上传参考图
        </p>
      )}

      {/* 角色概览（editorState 持久化，重开画布仍在） */}
      {characters.length > 0 && (
        <p className="text-[11px] text-muted-foreground">
          🎭 {characters.length} 个角色
          {characters.map((c) => ` · ${c.name}`).join('')}
        </p>
      )}

      <button
        type="button"
        onClick={() => setEditorOpen(true)}
        className="w-full rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90"
      >
        🎡 打开立绘转台
      </button>

      {data?.error && (
        <p className="text-[10px] text-red-500" title={String(data.error)}>{String(data.error)}</p>
      )}

      <SpriteTurntableDialog
        open={editorOpen}
        nodeId={id}
        inputImages={inputImages}
        editorState={data?.editorState}
        onUpdate={onUpdate}
        onAddReferences={handleAddReferences}
        getLastParams={data?.getLastParams}
        saveLastParams={data?.saveLastParams}
        onClose={() => setEditorOpen(false)}
      />
    </NodeShell>
  );
}

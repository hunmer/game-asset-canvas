import { createContext, useContext } from 'react';
import { NODE_META } from '../../utils/constants';

export const NodePresentationContext = createContext('canvas');
export const useNodePresentation = () => useContext(NodePresentationContext);

/**
 * 当前节点自身的上下文（{ id, type, data }）：由 NodeShell 顶层 Provider 注入。
 * 不用 @xyflow/react 的 useNodeId——宿主提供的版本未导出该 API，
 * 且 conversation 视图（NodeFormCard）不在 ReactFlow 节点树内，拿不到 NodeIdContext。
 * 对话视图的草稿表单不在画布 useNodes() 里（提交后才成为真实节点），自身 data 只能从 NodeShell props 拿。
 * 无 Provider 时 useContext 返回 null（如对话框外直接渲染节点组件），调用方据此隐藏入口。
 */
export const CanvasNodeSelfContext = createContext(null);
export const useCanvasNodeSelf = () => useContext(CanvasNodeSelfContext);

// Only the shell changes. Children and their data callbacks remain the original node form.
export function NodeFormCard({ nodeType, data, children, onRun }) {
  const meta = NODE_META[nodeType] || {};
  return (
    <section className="rounded-2xl border border-border bg-card shadow-lg">
      <header className="flex items-center justify-between border-b border-border px-5 py-3 text-sm font-medium">
        <span>{meta.icon} {data?.title || data?.label || meta.label}</span>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">{data?.isConversationDraft ? '提交后创建画布节点' : '编辑内容同步到画布'}</span>
          {onRun && <button type="button" onClick={onRun} disabled={data?.status === 'running' || data?.loading}
            className="rounded-md border border-border px-3 py-1 text-xs hover:bg-muted disabled:opacity-50">运行节点</button>}
        </div>
      </header>
      <div className="flex flex-col gap-3 p-5">{children}</div>
      {data?.error && <p role="alert" className="px-5 pb-4 text-sm text-destructive">{data.error}</p>}
    </section>
  );
}

// 只向上传控件传递可连接性样本，位置、尺寸、悬停和播放状态不需要全图订阅。
export const OutputSourcesContext = createContext([]);

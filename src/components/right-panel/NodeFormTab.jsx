// 节点表单 tab：展示当前选中节点（或待提交草稿）的编辑表单。
// 内容迁移自 ConversationView 原右下角浮动表单卡：节点切换下拉 + conversation 呈现态的
// 节点组件表单 + 草稿时「提交到画布」底部条。挂在 RightPanel 的 hidden 容器内，
// 高度由 tab 内容卡片（flex 容器）撑满，长表单在 .conversation-editor 内滚动。
import { NodePresentationContext } from '../nodes/NodePresentationContext';
import { NODE_META } from '../../utils/constants';

/**
 * @param {Object} props
 * @param {Array} props.nodes                        可选节点列表（下拉 + 兜底选中）
 * @param {Object} props.nodeTypes                   节点类型 → 组件映射（渲染表单本体）
 * @param {string|null} [props.selectedId]           当前选中节点 id（draftNode 优先）
 * @param {(id:string)=>void} [props.onSelect]       切换选中节点（调用方负责清草稿）
 * @param {Object|null} [props.draftNode]            待提交草稿节点（新增节点流程）
 * @param {()=>void} [props.onSubmitDraft]           提交草稿到画布（不运行）
 */
export default function NodeFormTab({
  nodes, nodeTypes, selectedId, onSelect, draftNode, onSubmitDraft,
}) {
  const selected = draftNode
    || nodes.find((node) => node.id === selectedId)
    || nodes.find((node) => node.selected)
    || nodes.at(-1);
  const NodeComponent = selected && nodeTypes?.[selected.type];

  return (
    <div className="node-form-tab flex h-full min-h-0 flex-col">
      <style>{`.node-form-tab .react-flow__handle,
        .node-form-tab .react-flow__resize-control { display: none !important; }
        .node-form-tab .conversation-editor > * { max-width: 100%; }
        .node-form-tab .conversation-editor .conversation-form > div { height: 100%; }
        .node-form-tab .conversation-editor [data-fixed-footer] { position: static; }`}</style>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-2 text-xs text-muted-foreground">
        <label htmlFor="conversation-node" className="shrink-0">{draftNode ? '待提交表单' : '当前编辑节点'}</label>
        <select id="conversation-node" value={selected?.id || ''} onChange={(event) => onSelect?.(event.target.value)}
          className="min-w-0 flex-1 rounded-md border border-border bg-card px-2 py-1.5 text-foreground">
          {draftNode && <option value={draftNode.id}>{NODE_META[draftNode.type]?.label} · 提交后创建</option>}
          {nodes.map((node) => <option key={node.id} value={node.id}>{node.data?.title || node.data?.label || NODE_META[node.type]?.label || node.type} · {node.id}</option>)}
        </select>
      </div>
      <div className="conversation-editor min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <NodePresentationContext.Provider value="conversation">
          <div className="conversation-form h-full">
            {NodeComponent ? <NodeComponent key={selected.id} id={selected.id} type={selected.type} selected={false} data={{
              ...selected.data, compactView: false, outputPreviewMode: false, isConversationDraft: !!draftNode,
              onAutoSize: undefined, onAutoSizeToContent: undefined, onOutputPreviewHeight: undefined,
            }} /> : <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">暂无节点，先在「新增节点」中选择类型。</div>}
          </div>
        </NodePresentationContext.Provider>
      </div>
      {draftNode && (
        <div className="shrink-0 border-t border-border p-3">
          <button type="button" onClick={onSubmitDraft} className="inline-flex items-center rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted">提交到画布（不运行）</button>
        </div>
      )}
    </div>
  );
}

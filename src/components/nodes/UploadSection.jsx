/**
 * 节点上传控件容器：为子 FileUpload 默认开启图片悬浮预览；
 * 并在下方追加「从画布节点选择输入」入口（通用输入源选择）。
 *
 * 通用输入源选择 = 对话框挑选画布节点的输出 → 程序化建边（与手工拖线同一条路径），
 * 之后由 computeInputImages 等派生体系接管输入，上游重跑自动跟随——节点自身零改动。
 * 仅在节点拿到 onConnectFromNodeOutput 注入、且画布存在可连候选时渲染入口。
 *
 * ReactFlow API 注意：宿主 react-renderer 的 allowlist 只放行 useNodes/useReactFlow 等，
 * 不含 useNodeId/useEdges——节点 id 与自身 data 走 NodeShell 注入的 CanvasNodeSelfContext
 * （对话视图草稿表单不在画布 useNodes() 里），edges 在打开对话框时经
 * useReactFlow().getEdges() 取快照（模态对话框足够）。
 */
import { useContext, useMemo, useState } from 'react';
import { useNodes, useReactFlow } from '@xyflow/react';
import { OutputSourcesContext, useCanvasNodeSelf } from './NodePresentationContext.jsx';
import NodeOutputPickerDialog from '../NodeOutputPickerDialog.jsx';
import { NODE_PARAMS_SCHEMA } from '../../utils/canvas-constants';
import { getNodeOutputCandidates, hasNodeOutputCandidate } from '../../utils/connection-targets';
import { isEdgeEnabled } from '../../utils/canvas-edges';

export default function UploadSection({ children }) {
  return (
    <div className="flex flex-col gap-1.5">
      {injectFileUploadProps(children)}
      <NodeOutputSourceEntry />
    </div>
  );
}

// 「从画布节点选择输入」入口 + 对话框（挂在 UploadSection 内，全部裸用节点自动获得）
// 两层组件：外层先读 CanvasNodeSelfContext（NodeShell 注入；无 id 时安全返回 null，
// 如不经 NodeShell 的对话框上下文），再渲染内层入口。
function NodeOutputSourceEntry() {
  const self = useCanvasNodeSelf();
  if (!self?.id) return null;
  return <NodeOutputSourcePicker self={self} />;
}

function NodeOutputSourcePicker({ self }) {
  const sources = useContext(OutputSourcesContext);
  const reactFlow = useReactFlow();
  const [open, setOpen] = useState(false);
  // 打开对话框那一刻的已连线来源快照（「已连接」徽章；模态期间不需要跟随）
  const [connectedIds, setConnectedIds] = useState([]);

  const selfId = self.id;
  const selfType = self.type;
  const hasCallback = !!self.data?.onConnectFromNodeOutput;

  if (!hasCallback || !hasNodeOutputCandidate(sources, selfId, selfType, NODE_PARAMS_SCHEMA[selfType])) return null;

  const openPicker = () => {
    const connected = reactFlow.getEdges()
      .filter((edge) => edge.target === selfId && isEdgeEnabled(edge))
      .map((edge) => edge.source);
    setConnectedIds([...new Set(connected)]);
    setOpen(true);
  };

  const handleConnect = (sourceNodeIds) => {
    self.data?.onConnectFromNodeOutput?.(sourceNodeIds);
  };

  return (
    <>
      <button
        type="button"
        className="nodrag nopan w-full rounded-md border border-dashed border-border px-3 py-1.5 text-[11px] text-muted-foreground transition hover:border-primary/60 hover:text-foreground"
        onClick={openPicker}
      >
        从画布节点选择输入…
      </button>
      {open && <LiveOutputPicker
        selfId={selfId}
        selfType={selfType}
        connectedIds={connectedIds}
        onConnect={handleConnect}
        onClose={() => setOpen(false)}
      />}
    </>
  );
}

// 仅打开的选择器订阅完整节点，确保弹窗内的产出摘要仍实时更新。
function LiveOutputPicker({ selfId, selfType, ...props }) {
  const nodes = useNodes();
  const candidates = useMemo(
    () => getNodeOutputCandidates(nodes, selfId, selfType, NODE_PARAMS_SCHEMA[selfType]),
    [nodes, selfId, selfType],
  );
  return <NodeOutputPickerDialog open candidates={candidates} {...props} />;
}

// 递归注入节点上传控件参数（处理 Fragment/数组等情况）
function injectFileUploadProps(node) {
  if (node == null || typeof node !== 'object') return node;
  // FileUpload 类型（type 为函数且名为 FileUpload）直接注入
  const typeName =
    typeof node.type === 'function' ? node.type.displayName || node.type.name
    : typeof node.type === 'string' ? node.type : '';
  if (typeName === 'FileUpload') {
    const props = { ...node.props };
    if (!Object.prototype.hasOwnProperty.call(props, 'imageHoverPreview')) props.imageHoverPreview = true;
    return { ...node, props };
  }
  // Fragment 或其他容器：递归处理 children
  if (node.props && node.props.children) {
    return { ...node, props: { ...node.props, children: injectFileUploadProps(node.props.children) } };
  }
  return node;
}

import { getConnectionTargets } from './connection-targets.js';

export const INPUT_EDGE_COLOR = '#2563eb';
export const OUTPUT_EDGE_COLOR = '#16a34a';
export const SELECTED_EDGE_COLOR = '#6366f1';

export const EDGE_COLOR_PALETTE = [
  '#2563eb', '#16a34a', '#dc2626', '#9333ea', '#0891b2', '#ea580c',
  '#a16207', '#db2777', '#4f46e5', '#0d9488', '#65a30d', '#c026d3',
];

/** 同一 edges 顺序下稳定分配颜色；edge.data.edgeColor 可覆盖自动颜色。 */
export function getEdgeColor(edge, index = 0) {
  if (edge?.data?.edgeColor) return edge.data.edgeColor;
  if (index < EDGE_COLOR_PALETTE.length) return EDGE_COLOR_PALETTE[index];
  const hue = Math.round((index * 137.508) % 360);
  return `hsl(${hue} 68% 42%)`;
}

export function decorateEdgesForSelection(
  edges, nodes, lineStyle, nodeParamsSchema = {}, hoveredNodeId = null,
) {
  return createEdgeDisplay(edges, nodes, lineStyle, nodeParamsSchema)(hoveredNodeId);
}

// 悬停只替换相邻边的标签，复用其余边和关联状态。
export function createEdgeDisplay(edges, nodes, lineStyle, nodeParamsSchema = {}) {
  const selectedIds = new Set(nodes.filter((node) => node.selected).map((node) => node.id));
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const indices = [];
  const inputEdges = new Map();
  const outputEdges = new Map();
  const enabled = new Map();
  for (const edge of edges) {
    enabled.set(edge.id, edge.data?.enabled !== false);
    if (!inputEdges.has(edge.target)) inputEdges.set(edge.target, []);
    if (!outputEdges.has(edge.source)) outputEdges.set(edge.source, []);
    inputEdges.get(edge.target).push(edge.id);
    outputEdges.get(edge.source).push(edge.id);
    indices.push({ input: inputEdges.get(edge.target).length, output: outputEdges.get(edge.source).length });
  }

  const base = edges.map((edge, edgeIndex) => {
    // 只有选中边的编辑菜单需要互斥开关，扇出较多时避免为每条边复制整个邻接表。
    const relatedEdgeIds = edge.selected ? Array.from(new Set([
      ...(inputEdges.get(edge.target) || []),
      ...(outputEdges.get(edge.source) || []),
    ])) : undefined;
    const relatedEdgeEnabled = relatedEdgeIds && Object.fromEntries(
      relatedEdgeIds.map((id) => [id, enabled.get(id)]),
    );

    const isInput = selectedIds.has(edge.target);
    const isOutput = !isInput && selectedIds.has(edge.source);
    const highlightColor = getEdgeColor(edge, edgeIndex);

    return {
      ...edge,
      type: 'floating',
      animated: false,
      label: null,
      data: {
        ...(edge.data || {}), lineStyle, highlightColor,
        selected: edge.selected === true,
        source: edge.source, target: edge.target, sourceHandle: edge.sourceHandle,
        relatedEdgeIds, relatedEdgeEnabled,
      },
      markerEnd: { ...(edge.markerEnd || { type: 'arrowclosed' }), color: highlightColor },
      style: {
        ...(withoutDash(edge.style) || {}),
        stroke: highlightColor,
        strokeWidth: edge.selected ? 3 : (isInput || isOutput ? 2.5 : 1.75),
      },
    };
  });
  return (id) => {
    if (!inputEdges.has(id) && !outputEdges.has(id)) return base;
    return base.map((edge, index) => {
      if (edge.target !== id && edge.source !== id) return edge;
      const label = getEdgeTargetLabel(edge, nodeMap, nodeParamsSchema)
        || (edge.target === id ? `输入${indices[index].input}` : `输出${indices[index].output}`);
      return { ...edge, label };
    });
  };
}

function getEdgeTargetLabel(edge, nodeMap, nodeParamsSchema) {
  const sourceNode = nodeMap.get(edge.source);
  const targetNode = nodeMap.get(edge.target);
  if (!sourceNode || !targetNode) return null;

  const { targets } = getConnectionTargets(
    sourceNode.type,
    targetNode.type,
    nodeParamsSchema[targetNode.type] || [],
    edge.data?.inputType,
    targetNode.data,
  );
  const targetId = edge.data?.inputTarget;
  const targetLabel = (targets.find((target) => target.id === targetId) || targets[0])?.label || targetId || null;
  const inputVariable = edge.data?.inputVariable;
  return targetLabel && inputVariable ? `${targetLabel} · {${inputVariable}}` : targetLabel;
}

function withoutDash(style) {
  if (!style?.strokeDasharray && !style?.['stroke-dasharray']) return style;
  const next = { ...style };
  delete next.strokeDasharray;
  delete next['stroke-dasharray'];
  return next;
}

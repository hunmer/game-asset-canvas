const GROUP_COLOR_VALUES = {
  '蓝色': '#3b82f6',
  '绿色': '#10b981',
  '紫色': '#8b5cf6',
  '橙色': '#f97316',
  '粉色': '#ec4899',
};

export function getGroupMiniMapColor(color) {
  if (/^#[0-9a-f]{6}$/i.test(color || '')) return color;
  return GROUP_COLOR_VALUES[color] || GROUP_COLOR_VALUES['蓝色'];
}

export function getGroupMiniMapBounds(group, childNodes) {
  if (!childNodes.length) {
    return {
      x: group.x ?? 50,
      y: group.y ?? 50,
      width: group.width ?? 300,
      height: group.height ?? 200,
    };
  }

  const padding = 30;
  const headerHeight = 28;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of childNodes) {
    minX = Math.min(minX, node.position.x - padding);
    minY = Math.min(minY, node.position.y - headerHeight - padding);
    maxX = Math.max(maxX, node.position.x + (node.width || 200) + padding);
    maxY = Math.max(maxY, node.position.y + (node.height || 100) + padding);
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(200, maxX - minX),
    height: Math.max(100, maxY - minY),
  };
}

/** 把子组包围盒作为父组的视觉子项，同时提供实际节点 ID 供布局使用。 */
export function buildGroupOverlayItems(groups, nodes) {
  const groupsById = new Map(groups.map((group) => [group.id, group]));
  const nodesById = new Map(nodes.map(({ id, position, width, height }) => [id, { id, position, width, height }]));
  const resolved = new Map();
  const visiting = new Set();

  function build(group) {
    if (visiting.has(group.id)) return null;
    if (resolved.has(group.id)) return resolved.get(group.id);
    visiting.add(group.id);
    const childNodes = (group.childNodeIds || []).map((id) => nodesById.get(id)).filter(Boolean);
    const nodeIds = new Set(childNodes.map(({ id }) => id));
    for (const childId of group.childGroupIds || []) {
      const childGroup = groupsById.get(childId);
      const child = childGroup && build(childGroup);
      if (!child) continue;
      const { x, y, width, height } = getGroupMiniMapBounds(childGroup, child.childNodes);
      childNodes.push({ id: childId, position: { x, y }, width, height });
      child.nodeIds.forEach((id) => nodeIds.add(id));
    }
    const item = { group, childNodes, nodeIds: [...nodeIds] };
    visiting.delete(group.id);
    resolved.set(group.id, item);
    return item;
  }

  return groups.map(build);
}

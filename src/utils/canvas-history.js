const TRANSIENT_DATA_KEYS = new Set([
  'status', 'statusMsg', 'loading', 'error', 'output', 'versions', 'activeVersion',
]);

export function createCanvasSnapshot(nodes, edges, groups) {
  return { nodes, edges, groups };
}

export function canvasStateSyncSignature(state) {
  return JSON.stringify({
    nodes: state?.nodes || [],
    edges: state?.edges || [],
    groups: state?.groups || [],
    viewport: state?.viewport,
    activePageId: state?.activePageId,
    pages: state?.pages,
  });
}

const historyReplacer = (key, value) => TRANSIENT_DATA_KEYS.has(key) ? undefined : value;
const historyNode = ({ id, type, data }) => ({ id, type, data });
const historyEdge = ({ id, source, target, sourceHandle, targetHandle, type, data }) =>
  ({ id, source, target, sourceHandle, targetHandle, type, data });

export function canvasHistorySignature(snapshot) {
  return JSON.stringify({
    nodes: snapshot.nodes.map(historyNode),
    edges: snapshot.edges.map(historyEdge),
  }, historyReplacer);
}

// 数组顺序未变时按下标比较，仅增删或重排才建索引。
function compareIds(before, after) {
  if (before === after || (before.length === after.length && after.every((item, i) => item.id === before[i].id))) {
    return null;
  }
  const byId = new Map(before.map((item) => [item.id, item]));
  let added = 0;
  for (const item of after) if (!byId.has(item.id)) added++;
  return { byId, added, removed: before.length + added - after.length };
}

function sameData(a, b) {
  return a === b || JSON.stringify(a, historyReplacer) === JSON.stringify(b, historyReplacer);
}

export function describeCanvasChange(before, after) {
  const nodes = compareIds(before.nodes, after.nodes);
  if (nodes?.added) return operation(`新增${countText(nodes.added)}节点`, 'add-node');
  if (nodes?.removed) return operation(`删除${countText(nodes.removed)}节点`, 'delete-node');
  const edges = compareIds(before.edges, after.edges);
  if (edges?.added) return operation(`新增${countText(edges.added)}连线`, 'add-edge');
  if (edges?.removed) return operation(`删除${countText(edges.removed)}连线`, 'delete-edge');

  const changedIds = [];
  if (before.nodes !== after.nodes) {
    after.nodes.forEach((node, i) => {
      const previous = nodes ? nodes.byId.get(node.id) : before.nodes[i];
      if (node.type !== previous.type || !sameData(node.data, previous.data)) changedIds.push(node.id);
    });
  }
  if (!changedIds.length && !nodes && !edges) {
    const changedEdge = before.edges !== after.edges && after.edges.some((edge, i) => {
      const prev = before.edges[i];
      return edge !== prev && !sameData(historyEdge(edge), historyEdge(prev));
    });
    if (!changedEdge) return null;
  }

  return operation('修改节点表单', `update-node:${changedIds.sort().join(',')}`);
}

export function restoreHistoryNodes(currentNodes, savedNodes) {
  const byId = new Map(currentNodes.map((node) => [node.id, node]));
  return savedNodes.map((saved) => {
    const current = byId.get(saved.id);
    if (!current) return saved;
    if (current.type === saved.type && current.data === saved.data) return current;
    return { ...current, type: saved.type, data: saved.data };
  });
}

function operation(label, key) {
  return { label, key };
}

function countText(count) {
  return count > 1 ? ` ${count} 个` : '';
}

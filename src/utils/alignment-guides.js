const ALIGNMENT_SCREEN_THRESHOLD = 6;

function toSize(value) {
  const size = typeof value === 'string' ? Number.parseFloat(value) : Number(value);
  return Number.isFinite(size) && size > 0 ? size : 0;
}

function getNodeSize(node) {
  return {
    width: toSize(node?.measured?.width ?? node?.width ?? node?.style?.width),
    height: toSize(node?.measured?.height ?? node?.height ?? node?.style?.height),
  };
}

function getAnchors(start, size) {
  return [start + size / 2, start, start + size];
}

// 相同距离保持原先的遍历顺序：目标节点、移动锚点、目标锚点。
function sortedAnchors(nodes, movingId, axis, dimension) {
  const anchors = [];
  nodes.forEach((node, index) => {
    if (node.id === movingId || node.hidden) return;
    const size = getNodeSize(node)[dimension];
    getAnchors(node.position[axis], size).forEach((value, order) => {
      anchors.push({ value, index, order });
    });
  });
  anchors.sort((a, b) => a.value - b.value);
  return anchors.filter((a, i) => !i || a.value !== anchors[i - 1].value);
}

function nearest(anchors, moving, threshold) {
  let best = null;
  moving.forEach((value, i) => {
    let lo = 0;
    let hi = anchors.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (anchors[mid].value < value) lo = mid + 1;
      else hi = mid;
    }
    for (let j = lo - 1; j <= lo; j++) {
      const anchor = anchors[j];
      if (!anchor) continue;
      const delta = anchor.value - value;
      const distance = Math.abs(delta);
      const order = anchor.index * 9 + i * 3 + anchor.order;
      if (distance <= threshold && (!best || distance < best.distance
        || (distance === best.distance && order < best.order))) {
        best = { delta, distance, guide: anchor.value, order };
      }
    }
  });
  return best;
}

// 拖动期间复用静止节点的坐标索引。节点增删、重排、尺寸与位置变化时重建。
export function createAlignmentIndex(nodes, id) {
  const index = nodes.findIndex((node) => node.id === id);
  if (index < 0) return null;
  const x = sortedAnchors(nodes, id, 'x', 'width');
  const y = sortedAnchors(nodes, id, 'y', 'height');
  return {
    index,
    matches(current, movingId) {
      return movingId === id && current.length === nodes.length && current[index]?.id === id
        && current.every((node, i) => i === index || node === nodes[i]);
    },
    align(moving, position, zoom) {
      const threshold = ALIGNMENT_SCREEN_THRESHOLD / (Number.isFinite(zoom) && zoom > 0 ? zoom : 1);
      const size = getNodeSize(moving);
      const vertical = nearest(x, getAnchors(position.x, size.width), threshold);
      const horizontal = nearest(y, getAnchors(position.y, size.height), threshold);
      return {
        position: { x: position.x + (vertical?.delta || 0), y: position.y + (horizontal?.delta || 0) },
        vertical: vertical?.guide ?? null,
        horizontal: horizontal?.guide ?? null,
      };
    },
  };
}

export function computeAlignmentGuides(nodes, id, position, zoom) {
  const lookup = position && createAlignmentIndex(nodes, id);
  return lookup ? lookup.align(nodes[lookup.index], position, zoom)
    : { position, vertical: null, horizontal: null };
}

// React Flow 的单节点位置事件只更新 position 和 dragging。其他事件仍走原生批处理。
export function applyDragPosition(nodes, change, index) {
  if (nodes[index]?.id !== change.id) index = nodes.findIndex((node) => node.id === change.id);
  const node = nodes[index];
  if (!node || (node.dragging === change.dragging && node.position.x === change.position.x
    && node.position.y === change.position.y)) return nodes;
  const next = nodes.slice();
  next[index] = { ...node, position: change.position, dragging: change.dragging };
  return next;
}

import { createContext, memo, useContext, useMemo } from 'react';
import { MiniMap } from '@xyflow/react';
import { getGroupMiniMapBounds, getGroupMiniMapColor } from '../../utils/group-minimap';

const AnchorNodeContext = createContext(null);
const GroupRectsContext = createContext([]);

function GroupRects() {
  const rects = useContext(GroupRectsContext);
  return rects.map(({ id, x, y, width, height, color }) => (
    <rect
      key={id}
      className="game-asset-minimap-group"
      x={x}
      y={y}
      width={width}
      height={height}
      rx={8}
      ry={8}
      fill={color}
      fillOpacity={0.2}
      stroke={color}
      strokeWidth={3}
      pointerEvents="none"
    />
  ));
}

const MiniMapNode = memo(function MiniMapNode({ id, x, y, width, height, color }) {
  const anchorNodeId = useContext(AnchorNodeContext);
  return (
    <>
      {id === anchorNodeId && <GroupRects />}
      <rect x={x} y={y} width={width} height={height} rx={2} ry={2} fill={color || '#e2e8f0'} pointerEvents="none" />
    </>
  );
});

export default function GroupMiniMap({ items, nodes, ...props }) {
  const anchorNodeId = nodes.find((node) => !node.hidden)?.id ?? null;
  const groupRects = useMemo(() => items.map(({ group, childNodes }) => ({
    id: group.id,
    color: getGroupMiniMapColor(group.color),
    ...getGroupMiniMapBounds(group, childNodes),
  })), [items]);

  // 节点组件保持稳定。分组位置改变时只更新锚点下的分组图形。
  return (
    <AnchorNodeContext.Provider value={anchorNodeId}>
      <GroupRectsContext.Provider value={groupRects}>
        <MiniMap {...props} nodeComponent={MiniMapNode} offsetScale={30} />
      </GroupRectsContext.Provider>
    </AnchorNodeContext.Provider>
  );
}

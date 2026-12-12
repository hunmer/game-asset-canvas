import { createContext, memo, useContext, useLayoutEffect, useMemo, useRef } from 'react';
import { MiniMap, useReactFlow } from '@xyflow/react';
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

export default function GroupMiniMap({ items, nodes, viewportListener, ...props }) {
  const anchorNodeId = nodes.find((node) => !node.hidden)?.id ?? null;
  const groupRects = useMemo(() => items.map(({ group, childNodes }) => ({
    id: group.id,
    color: getGroupMiniMapColor(group.color),
    ...getGroupMiniMapBounds(group, childNodes),
  })), [items]);

  if (nodes.length >= 100) {
    return <Overview nodes={nodes} groups={groupRects} color={props.nodeColor} listener={viewportListener} />;
  }

  // 节点组件保持稳定。分组位置改变时只更新锚点下的分组图形。
  return (
    <AnchorNodeContext.Provider value={anchorNodeId}>
      <GroupRectsContext.Provider value={groupRects}>
        <MiniMap {...props} nodeComponent={MiniMapNode} offsetScale={30} />
      </GroupRectsContext.Provider>
    </AnchorNodeContext.Provider>
  );
}

// 大图只在节点变化时计算边界。平移仅更新 SVG 视窗和遮罩，不订阅全量节点。
const Overview = memo(function Overview({ nodes, groups, color, listener }) {
  const svg = useRef(null);
  const mask = useRef(null);
  const drag = useRef(null);
  const { getViewport, setViewport, zoomTo } = useReactFlow();
  const geometry = useMemo(() => {
    const rects = nodes.filter((n) => !n.hidden).map((n) => ({
      id: n.id, ...n.position, width: n.measured?.width || n.width || parseFloat(n.style?.width) || 200,
      height: n.measured?.height || n.height || parseFloat(n.style?.height) || 100, color: color(n),
    }));
    const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (const r of [...rects, ...groups]) {
      bounds.left = Math.min(bounds.left, r.x);
      bounds.top = Math.min(bounds.top, r.y);
      bounds.right = Math.max(bounds.right, r.x + r.width);
      bounds.bottom = Math.max(bounds.bottom, r.y + r.height);
    }
    return { bounds, shapes: rects.map((r) => (
      <rect key={r.id} x={r.x} y={r.y} width={r.width} height={r.height} fill={r.color} rx={2} />
    )) };
  }, [nodes, groups, color]);

  // 节点测量会在 ResizeObserver 回调内触发渲染。只更新边界，避免重复观察祖先元素。
  const boundsRef = useRef(geometry.bounds);
  useLayoutEffect(() => {
    boundsRef.current = geometry.bounds;
    listener.current?.();
  }, [geometry, listener]);

  useLayoutEffect(() => {
    const root = svg.current.closest('.react-flow');
    let timer;
    const draw = () => {
      timer = undefined;
      const { x, y, zoom } = getViewport();
      const vx = -x / zoom, vy = -y / zoom;
      const w = root.clientWidth / zoom, h = root.clientHeight / zoom;
      const b = boundsRef.current;
      const left = Math.min(vx, b.left), top = Math.min(vy, b.top);
      const right = Math.max(vx + w, b.right), bottom = Math.max(vy + h, b.bottom);
      const scale = Math.max((right - left) / 180, (bottom - top) / 130, 1);
      const width = scale * 200, height = scale * 150;
      const sx = (left + right - width) / 2, sy = (top + bottom - height) / 2;
      svg.current.setAttribute('viewBox', [sx, sy, width, height].join(' '));
      mask.current.setAttribute('d', `M${sx} ${sy}h${width}v${height}h${-width}z M${vx} ${vy}h${w}v${h}h${-w}z`);
    };
    listener.current = () => { timer ??= setTimeout(draw, 66); };
    const resize = new ResizeObserver(listener.current);
    resize.observe(root);
    draw();
    return () => { clearTimeout(timer); resize.disconnect(); listener.current = null; };
  }, [getViewport, listener]);

  return (
    <div className="react-flow__panel react-flow__minimap bottom right nopan nowheel">
      <svg ref={svg} className="react-flow__minimap-svg" width="200" height="150" aria-label="画布小地图" style={{ touchAction: 'none', cursor: 'grab' }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { start: getViewport(), x: e.clientX, y: e.clientY,
            scale: e.currentTarget.viewBox.baseVal.width / e.currentTarget.getBoundingClientRect().width };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const { x, y, zoom } = d.start;
          void setViewport({ x: x - (e.clientX - d.x) * d.scale * zoom, y: y - (e.clientY - d.y) * d.scale * zoom, zoom });
        }}
        onLostPointerCapture={() => { drag.current = null; }}
        onWheel={(e) => {
          e.stopPropagation();
          void zoomTo(getViewport().zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2));
        }}
      >
        <GroupRectsContext.Provider value={groups}><GroupRects /></GroupRectsContext.Provider>
        {geometry.shapes}
        <path ref={mask} className="react-flow__minimap-mask" fillRule="evenodd" />
      </svg>
    </div>
  );
},
// 位置拖动期间保留上一帧缩略图，松手时以最终坐标重绘。视口遮罩独立更新。
(previous, next) => previous.listener === next.listener && previous.color === next.color
  && (next.nodes.some((node) => node.dragging)
    || (previous.nodes === next.nodes && previous.groups === next.groups)));

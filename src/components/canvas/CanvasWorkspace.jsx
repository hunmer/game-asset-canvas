import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Background, Controls, ControlButton, MarkerType, ReactFlow, useReactFlow,
} from '@xyflow/react';
import {
  ResizablePanelGroup, ResizablePanel, ResizableHandle, Images, MapPinned,
} from '@flow-spaces/ui';

import { ExportContext, ImageDetailContext, PlaybackPausedContext } from '../../hooks/useViewportActivation';
import Toolbar from '../Toolbar';
import ConversationView from './ConversationView';
import CanvasPagesSidebar from './CanvasPagesSidebar';
import RightPanel from '../RightPanel';
import ConnectionLine from '../ConnectionLine';
import ExecutionQueuePopover from '../ExecutionQueuePopover';
import DownloadQueuePopover from '../DownloadQueuePopover';
import WorkspaceSwitcher from '../WorkspaceSwitcher';
import CanvasContextMenu from './CanvasContextMenu';
import DropNodeMenu from './DropNodeMenu';
import MultiSelectToolbar from './MultiSelectToolbar';
import ImageSelectionToolbar from './ImageSelectionToolbar';
import GroupOverlays from './GroupOverlays';
import GroupMiniMap from './GroupMiniMap';
import FloatingEdge, { ViewportEdge } from './FloatingEdge';
import AlignmentGuides from './AlignmentGuides';
import { NODE_META } from '../../utils/constants';
import { PANEL_ID_MAIN, PANEL_ID_RIGHT } from '../../utils/canvas-constants';
import { FLOATING_RADIUS, FLOATING_SHADOW } from '../floatingStyles';

const EDGE_TYPES = { floating: FloatingEdge };
const LARGE_EDGE_TYPES = { floating: ViewportEdge };
const DEFAULT_EDGE_OPTIONS = {
  type: 'floating',
  markerEnd: { type: MarkerType.ArrowClosed },
};
const SNAP_GRID = [16, 16];
const FLOW_STYLE = { borderRadius: FLOATING_RADIUS, boxShadow: FLOATING_SHADOW };
const PRO_OPTIONS = { hideAttribution: true };
const minimapNodeColor = (node) => NODE_META[node.type]?.color || '#94a3b8';

function RestoreViewport({ viewport }) {
  const { setViewport } = useReactFlow();
  const previous = useRef(viewport);
  useEffect(() => {
    if (viewport === previous.current) return;
    previous.current = viewport;
    // 首次挂载由 defaultViewport 或 fitView 初始化。此处处理同一页的远端更新。
    void setViewport(viewport);
  }, [setViewport, viewport]);
  return null;
}

// 将移动状态限制在播放器订阅范围，避免工具栏、侧栏和所有节点跟着刷新。
function FlowSurface({ exporting, compact, children, ...props }) {
  const [moving, setMoving] = useState(false);
  const inMotion = useRef(false);
  const start = useCallback(() => {
    if (inMotion.current) return;
    inMotion.current = true;
    setMoving(true);
  }, []);
  const [detail, setDetail] = useState(() => props.defaultViewport?.zoom >= 1.25);
  const end = useCallback((_event, viewport) => {
    inMotion.current = false;
    setMoving(false);
    setDetail((high) => viewport.zoom >= (high ? 1.1 : 1.25));
  }, []);
  return (
    <ExportContext.Provider value={exporting}>
      <ImageDetailContext.Provider value={compact ? 'compact' : detail && !exporting ? 'high' : 'normal'}>
        <PlaybackPausedContext.Provider value={moving || compact}>
          <ReactFlow {...props} onMove={start} onMoveEnd={end}
            data-exporting={exporting || undefined} data-moving={moving || undefined}>
            {children}
          </ReactFlow>
        </PlaybackPausedContext.Provider>
      </ImageDetailContext.Provider>
    </ExportContext.Provider>
  );
}

export default function CanvasWorkspace({
  activeId,
  pageSidebarProps,
  panelLayout,
  onPanelLayoutChange,
  toolbarProps,
  workspaceSwitcherProps,
  downloadQueueProps,
  queueProps,
  canvasContainerProps,
  canvasContextMenuProps,
  compact,
  reactFlowProps,
  backgroundVariant,
  alignmentProps,
  previewControl,
  minimapControl,
  minimapProps,
  groupOverlayProps,
  multiSelectProps,
  imageSelectionMenuProps,
  dropNodeMenuProps,
  rightPanelProps,
  conversationProps,
  children,
}) {
  const minimapListener = useRef(null);
  const guideViewportListener = useRef(null);
  const onViewportChange = reactFlowProps.onViewportChange;
  const handleViewportChange = useCallback((viewport) => {
    onViewportChange(viewport);
    guideViewportListener.current?.(viewport);
    minimapListener.current?.();
  }, [onViewportChange]);
  return (
    <>
      <style>{`.game-asset-canvas-resize-handle {
  opacity: 0;
  transition: opacity 150ms ease;
}
/* 多选框低于节点视口，避免拦截框内节点的连线端口；空白处仍可拖动整组选区。 */
.game-asset-canvas-flow .react-flow__nodesselection {
  z-index: 1;
}
/* 可滚动表单保留状态与尺寸，离屏跳过布局和绘制，导出时恢复全部内容。 */
.game-asset-canvas-flow:not([data-exporting]) [data-output-body],
.game-asset-canvas-flow:not([data-exporting]) [data-node-content] {
  content-visibility: auto;
  contain-intrinsic-size: auto 160px;
}
.game-asset-canvas-flow[data-moving] .react-flow__node *,
.game-asset-canvas-flow[data-moving] .react-flow__edge * {
  animation-play-state: paused !important;
  transition-duration: 0s !important;
}
.game-asset-canvas-flow[data-moving] .react-flow__node .backdrop-blur-sm,
.game-asset-canvas-flow .react-flow__pane.dragging .react-flow__node .backdrop-blur-sm {
  backdrop-filter: none;
}
.game-asset-canvas-resize-handle:hover,
.game-asset-canvas-resize-handle:focus-visible {
  opacity: 1;
}.react-flow__edgelabel-renderer {
  z-index: 1000;
  pointer-events: none;
}
.react-flow__edgelabel-renderer > * {
  pointer-events: all;
}`}</style>
      <div className="flex h-full min-h-0 min-w-0 overflow-hidden">
      <CanvasPagesSidebar {...pageSidebarProps} />
      <div className="h-full min-w-0 flex-1">
      <ResizablePanelGroup
        direction="horizontal"
        className="h-full min-h-0"
        hideHandleOnIdle
        defaultLayout={panelLayout}
        onLayoutChange={onPanelLayoutChange}
      >
      <ResizablePanel id={PANEL_ID_MAIN} order={1} minSize="40%">
        <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
          <Toolbar
            {...toolbarProps}
            workspaceSlot={<WorkspaceSwitcher {...workspaceSwitcherProps} />}
            downloadQueueSlot={<DownloadQueuePopover {...downloadQueueProps} />}
            queueSlot={<ExecutionQueuePopover {...queueProps} />}
          />
          <div className="relative flex min-h-0 flex-1 flex-col">
          <div className={toolbarProps.viewMode === 'conversation' ? 'pointer-events-none absolute inset-0 invisible' : 'relative flex min-h-0 flex-1 flex-col'} aria-hidden={toolbarProps.viewMode === 'conversation'}>
          <CanvasContextMenu
            triggerElement={<div className="relative min-h-0 flex-1 p-3" {...canvasContainerProps} />}
            {...canvasContextMenuProps}
          >
            <FlowSurface
              exporting={toolbarProps.isExportingPreview}
              compact={compact}
              key={activeId}
              {...reactFlowProps}
              onViewportChange={handleViewportChange}
              className="game-asset-canvas-flow h-full w-full overflow-hidden border border-border bg-card"
              style={FLOW_STYLE}
              connectionLineComponent={ConnectionLine}
              connectionRadius={160}
              nodeTypes={reactFlowProps.nodeTypes}
              edgeTypes={reactFlowProps.edges.length >= 150 ? LARGE_EDGE_TYPES : EDGE_TYPES}
              defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
              snapGrid={SNAP_GRID}
              minZoom={0.01}
              proOptions={PRO_OPTIONS}
            >
              <RestoreViewport viewport={reactFlowProps.defaultViewport} />
              <Background variant={backgroundVariant} gap={16} size={1} />
              <AlignmentGuides {...alignmentProps} viewportListener={guideViewportListener} />
              <Controls>
                <ControlButton
                  title={previewControl.title}
                  aria-label={previewControl.title}
                  aria-pressed={previewControl.enabled}
                  onClick={previewControl.onToggle}
                  style={{ background: previewControl.enabled ? 'var(--accent)' : undefined }}
                >
                  <Images className="h-4 w-4" />
                </ControlButton>
                <ControlButton
                  title={minimapControl.visible ? '隐藏小地图' : '显示小地图'}
                  onClick={minimapControl.onToggle}
                  style={{ background: minimapControl.visible ? undefined : 'var(--accent)' }}
                >
                  <MapPinned className="h-4 w-4" />
                </ControlButton>
              </Controls>
              {minimapControl.visible && (
                <GroupMiniMap
                  {...minimapProps}
                  viewportListener={minimapListener}
                  pannable
                  zoomable
                  nodeColor={minimapNodeColor}
                />
              )}
              <GroupOverlays {...groupOverlayProps} />
            </FlowSurface>

            <MultiSelectToolbar {...multiSelectProps} />
            <ImageSelectionToolbar {...imageSelectionMenuProps} />
            <DropNodeMenu {...dropNodeMenuProps} />
          </CanvasContextMenu>
          </div>
          {toolbarProps.viewMode === 'conversation' && <ConversationView key={`${activeId}:${pageSidebarProps.activePageId}`} {...conversationProps} />}
          </div>
        </div>
      </ResizablePanel>

      <ResizableHandle className="game-asset-canvas-resize-handle" />

      <ResizablePanel id={PANEL_ID_RIGHT} order={2} minSize="18%" maxSize="48%">
        <RightPanel {...rightPanelProps} />
      </ResizablePanel>

      {children}
      </ResizablePanelGroup>
      </div>
      </div>
    </>
  );
}

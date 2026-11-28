import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, ClipboardCopy, Download, Pencil, toast } from '@flow-spaces/ui';
import { NODE_META } from '../../utils/constants';
import { conversationRecords } from '../../utils/conversation-records';
import { downloadImages } from '../../utils/export';
import { NodePresentationContext } from '../nodes/NodePresentationContext';
import NodeHoverMenu from '../nodes/NodeHoverMenu';
import NodeOutput from '../nodes/NodeOutput';
export default function ConversationView({ nodes, nodeTypes, history, selectedId, onSelect, onEditRecord, draftNode, onSubmitDraft, onRunNode, onDeleteNode }) {
  const records = useMemo(() => conversationRecords(history, nodes), [history, nodes]);
  const nodeById = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  // 与画布节点同等的 hover 菜单：hover 卡片或菜单展开期间显示。
  const [hoveredRecordId, setHoveredRecordId] = useState(null);
  const [menuOpenRecordId, setMenuOpenRecordId] = useState(null);

  const closeRecordMenu = () => setMenuOpenRecordId(null);
  const exportRecordImages = async (record) => {
    try {
      const { failed, total } = await downloadImages(record.images || []);
      if (failed > 0) toast.warning(`下载失败：${failed}/${total}`);
      else toast.success('已导出图片');
    } catch (err) {
      toast.error(err?.message || '导出失败');
    } finally {
      closeRecordMenu();
    }
  };
  const copyRecordNodeInfo = async (record) => {
    try {
      const node = nodeById.get(record.editorNodeId);
      const text = node ? JSON.stringify({ id: node.id, type: node.type, data: node.data }, null, 2) : JSON.stringify(record, null, 2);
      await navigator.clipboard.writeText(text);
      toast.success('已复制节点信息');
    } catch {
      toast.error('复制节点信息失败');
    } finally {
      closeRecordMenu();
    }
  };
  // 菜单项对齐画布 NodeShell.menuActions：导出图片（音视频记录排除）+ 复制节点信息。
  const recordMenuActions = (record) => [
    record.images?.length && record.mediaType !== 'audio' && record.mediaType !== 'video' ? {
      key: 'export-images',
      label: '导出图片',
      icon: <Download className="h-3.5 w-3.5" />,
      onClick: () => exportRecordImages(record),
    } : null,
    {
      key: 'copy-node-info',
      label: '复制节点信息',
      icon: <ClipboardCopy className="h-3.5 w-3.5" />,
      onClick: () => copyRecordNodeInfo(record),
    },
  ];
  const selected = draftNode || nodes.find((node) => node.id === selectedId) || nodes.find((node) => node.selected) || nodes.at(-1);
  const NodeComponent = selected && nodeTypes[selected.type];
  // 横向瀑布流卡片墙（参考 flow-spaces masonry 的自适应卡片理念）：卡片高度随内容自适应、
  // 顶部对齐、超高时在行槽内滚动兜底；行数随视口高度自适应，滚动跟随最右列（最新记录）。
  const scroller = useRef(null);
  const followLatest = useRef(true);
  const [awayFromLatest, setAwayFromLatest] = useState(false);
  const scrollToLatest = () => {
    const element = scroller.current;
    if (element) element.scrollLeft = element.scrollWidth;
    followLatest.current = true;
    setAwayFromLatest(false);
  };
  useEffect(() => {
    const element = scroller.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(() => {
      if (followLatest.current) element.scrollLeft = element.scrollWidth;
    });
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (followLatest.current) scrollToLatest();
  }, [records.length]);
  // running/queued/error 节点以占位卡片进入卡片墙。
  const queuedNodes = nodes.filter((node) => node.data?.status === 'running' || node.data?.status === 'error' || node.data?.queueStatus === 'running' || node.data?.queueStatus === 'queued');
  const hasCards = records.length > 0 || queuedNodes.length > 0;

  return (
    <div className="conversation-view relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <style>{`.conversation-view .react-flow__handle,
        .conversation-view .react-flow__resize-control { display: none !important; }
        .conversation-editor > * { max-width: 100%; }
        .conversation-editor .conversation-form > div { height: 100%; }
        .conversation-editor [data-fixed-footer] { position: static; }
        .conversation-scroller { padding: 16px 432px 16px 20px; }
        @media (max-width: 900px) { .conversation-scroller { padding: 16px 20px; } }`}</style>
      <div
        ref={scroller}
        className="conversation-scroller min-h-0 flex-1 overflow-x-auto overflow-y-hidden overscroll-contain"
        onScroll={() => {
          const element = scroller.current;
          const away = element.scrollWidth - element.scrollLeft - element.clientWidth > 80;
          followLatest.current = !away;
          setAwayFromLatest(away);
        }}
      >
        {hasCards ? (
          <div
            className="grid h-full gap-4"
            style={{
              gridAutoFlow: 'column',
              gridTemplateRows: 'repeat(auto-fill, minmax(260px, 1fr))',
              gridAutoColumns: 'min(340px, calc(100vw - 56px))',
            }}
          >
            {records.map((record) => {
              const recordData = nodeById.get(record.editorNodeId)?.data;
              const running = recordData?.status === 'running' || recordData?.queueStatus === 'running';
              return (
                <article
                  key={record.id}
                  className="relative flex min-h-[170px] max-h-full flex-col self-start rounded-xl border border-border bg-card p-3"
                  onMouseEnter={() => setHoveredRecordId(record.id)}
                  onMouseLeave={() => setHoveredRecordId((current) => (current === record.id ? null : current))}
                >
                  <NodeHoverMenu
                    actions={recordMenuActions(record)}
                    visible={hoveredRecordId === record.id || menuOpenRecordId === record.id}
                    open={menuOpenRecordId === record.id}
                    onOpenChange={(open) => setMenuOpenRecordId(open ? record.id : null)}
                    onRun={onRunNode ? () => onRunNode(record.editorNodeId) : undefined}
                    onDelete={onDeleteNode ? () => onDeleteNode(record.editorNodeId) : undefined}
                    running={running}
                  />
                  <div className="mb-2 flex shrink-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="min-w-0 truncate font-medium text-foreground">{NODE_META[record.nodeType]?.icon} {NODE_META[record.nodeType]?.label || '节点执行'}</span>
                    <time className="ml-auto shrink-0">{record.createdAt ? new Date(record.createdAt).toLocaleString() : ''}</time>
                    {record.model && <span className="min-w-0 truncate">{record.model}</span>}
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    {record.prompt && <p className="mb-2 whitespace-pre-wrap break-words text-sm leading-normal">{record.prompt}</p>}
                    <NodeOutput status="done" hideToggle
                      images={record.mediaType === 'audio' || record.mediaType === 'video' ? [] : (record.images || [])}
                      videos={record.mediaType === 'video' ? (record.images || []) : []}
                      text={record.text || ''} resources={record.resources || []} />
                    {record.mediaType === 'audio' && (record.images || []).map((url, index) => (
                      <audio key={`${url}-${index}`} controls preload="none" src={url} className="my-2 w-full" />
                    ))}
                  </div>
                  <button type="button" onClick={() => onEditRecord(record)}
                    className="mt-2 inline-flex shrink-0 self-start items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-xs hover:bg-muted">
                    <Pencil className="h-3.5 w-3.5" />重新编辑
                  </button>
                </article>
              );
            })}
            {queuedNodes.map((node) => (
              <div key={node.id} className="flex min-h-[170px] max-h-full flex-col self-start justify-center rounded-xl border border-border p-3 text-sm text-muted-foreground" role="status">
                {NODE_META[node.type]?.label} · {node.data?.status === 'error' ? node.data.error || '执行失败' : node.data?.status === 'running' || node.data?.queueStatus === 'running' ? '正在执行…' : '排队中…'}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">暂无执行记录，选择节点并在右下角表单中运行。</div>
        )}
      </div>
      {awayFromLatest && (
        <button type="button" onClick={scrollToLatest}
          className="absolute bottom-4 left-4 z-10 inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground shadow-md hover:bg-muted">
          <ChevronRight className="h-3 w-3" />滚动到最新
        </button>
      )}
      <div
        className="absolute bottom-4 right-4 z-50 flex w-[400px] max-w-[calc(100%-2rem)] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
        style={{ minHeight: 220, maxHeight: '70%' }}
      >
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-2 text-xs text-muted-foreground">
          <label htmlFor="conversation-node" className="shrink-0">{draftNode ? '待提交表单' : '当前编辑节点'}</label>
          <select id="conversation-node" value={selected?.id || ''} onChange={(event) => onSelect(event.target.value)}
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
              }} /> : <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">从右侧添加节点后即可编辑。</div>}
            </div>
          </NodePresentationContext.Provider>
        </div>
        {draftNode && (
          <div className="shrink-0 border-t border-border p-3">
            <button type="button" onClick={onSubmitDraft} className="inline-flex items-center rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted">提交到画布（不运行）</button>
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ClipboardCopy, Download, Masonry, Pencil, toast } from '@flow-spaces/ui';
import { NODE_META } from '../../utils/constants';
import { conversationRecords } from '../../utils/conversation-records';
import { downloadImages } from '../../utils/export';
import NodeHoverMenu from '../nodes/NodeHoverMenu';
import NodeOutput from '../nodes/NodeOutput';

// 测量前的粗略高度估算：Masonry 布局需要预知卡片高度，首帧用估算值占位，
// ResizeObserver 测得实际内容高度后回填 getMeta 触发重排（layout 动画平滑修正）。
const estimateCardHeight = (card) => {
  if (card.type !== 'record') return 120;
  const record = card.record;
  const textLength = (record.prompt || '').length + (record.text || '').length;
  const mediaCount = record.images?.length || 0;
  const mediaHeight = record.mediaType === 'audio' ? mediaCount * 54 : mediaCount * 200;
  return Math.max(200, 100 + Math.min(Math.ceil(textLength / 30), 16) * 21 + mediaHeight);
};

export default function ConversationView({ nodes, history, onEditRecord, onRunNode, onDeleteNode }) {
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

  // 垂直瀑布流卡片墙（flow-spaces Masonry 纵向列流）：列数随容器宽度自适应，
  // 卡片高度完全由内容决定（RO 测量回填），滚动跟随底部（最新记录）。
  const scroller = useRef(null);
  const followLatest = useRef(true);
  const [awayFromLatest, setAwayFromLatest] = useState(false);
  const scrollToLatest = () => {
    const element = scroller.current;
    if (element) element.scrollTop = element.scrollHeight;
    followLatest.current = true;
    setAwayFromLatest(false);
  };
  useEffect(() => {
    const element = scroller.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(() => {
      if (followLatest.current) element.scrollTop = element.scrollHeight;
    });
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (followLatest.current) scrollToLatest();
  }, [records.length]);

  // 卡片高度测量：单实例 ResizeObserver 观察每张卡片（挂载时经 callback ref 注册），
  // 实际高度写回 cardHeights 驱动 Masonry 重排；估算值只在首帧占位。
  const [cardHeights, setCardHeights] = useState({});
  const cardObserver = useRef(null);
  const cardKeys = useRef(new WeakMap());
  const measureCard = (key) => (element) => {
    if (!element) return;
    if (!cardObserver.current) {
      cardObserver.current = new ResizeObserver((entries) => {
        const updates = {};
        for (const entry of entries) {
          const k = cardKeys.current.get(entry.target);
          if (k != null) updates[k] = entry.target.getBoundingClientRect().height;
        }
        const keys = Object.keys(updates);
        if (keys.length) {
          setCardHeights((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const k of keys) {
              if (next[k] !== updates[k]) {
                next[k] = updates[k];
                changed = true;
              }
            }
            return changed ? next : prev;
          });
        }
      });
    }
    cardKeys.current.set(element, key);
    cardObserver.current.observe(element);
  };

  // running/queued/error 节点以占位卡片进入瀑布流。
  const queuedNodes = useMemo(() => nodes.filter((node) => node.data?.status === 'running' || node.data?.status === 'error' || node.data?.queueStatus === 'running' || node.data?.queueStatus === 'queued'), [nodes]);
  const cards = useMemo(() => [
    ...records.map((record) => ({ key: record.id, type: 'record', record })),
    ...queuedNodes.map((node) => ({ key: node.id, type: 'queued', node })),
  ], [records, queuedNodes]);
  const hasCards = cards.length > 0;

  const renderRecordCard = (record) => {
    const recordData = nodeById.get(record.editorNodeId)?.data;
    const running = recordData?.status === 'running' || recordData?.queueStatus === 'running';
    return (
      <article
        ref={measureCard(record.id)}
        className="relative flex flex-col rounded-xl border border-border bg-card p-3"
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
          files={record.images || []}
          downloadName={NODE_META[record.nodeType]?.label || '节点输出'}
        />
        <div className="mb-2 flex shrink-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span className="min-w-0 truncate font-medium text-foreground">{NODE_META[record.nodeType]?.icon} {NODE_META[record.nodeType]?.label || '节点执行'}</span>
          <time className="ml-auto shrink-0">{record.createdAt ? new Date(record.createdAt).toLocaleString() : ''}</time>
          {record.model && <span className="min-w-0 truncate">{record.model}</span>}
        </div>
        {record.prompt && <p className="mb-2 whitespace-pre-wrap break-words text-sm leading-normal">{record.prompt}</p>}
        <NodeOutput status="done" hideToggle
          images={record.mediaType === 'audio' || record.mediaType === 'video' ? [] : (record.images || [])}
          videos={record.mediaType === 'video' ? (record.images || []) : []}
          text={record.text || ''} resources={record.resources || []} />
        {record.mediaType === 'audio' && (record.images || []).map((url, index) => (
          <audio key={`${url}-${index}`} controls preload="none" src={url} className="my-2 w-full" />
        ))}
        <button type="button" onClick={() => onEditRecord(record)}
          className="mt-2 inline-flex shrink-0 self-start items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-xs hover:bg-muted">
          <Pencil className="h-3.5 w-3.5" />重新编辑
        </button>
      </article>
    );
  };

  return (
    <div className="conversation-view relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <style>{`.conversation-scroller { padding: 16px 20px; }`}</style>
      <div
        ref={scroller}
        className="conversation-scroller min-h-0 flex-1 overflow-y-auto overscroll-contain"
        onScroll={() => {
          const element = scroller.current;
          const away = element.scrollHeight - element.scrollTop - element.clientHeight > 80;
          followLatest.current = !away;
          setAwayFromLatest(away);
        }}
      >
        {hasCards ? (
          <Masonry
            data={cards}
            getKey={(card) => card.key}
            getMeta={(card) => ({ height: cardHeights[card.key] ?? estimateCardHeight(card), lazy: true })}
            renderItem={(card) => (card.type === 'record'
              ? renderRecordCard(card.record)
              : (
                <div ref={measureCard(card.key)} className="flex min-h-[120px] flex-col justify-center rounded-xl border border-border p-3 text-sm text-muted-foreground" role="status">
                  {NODE_META[card.node.type]?.label} · {card.node.data?.status === 'error' ? card.node.data.error || '执行失败' : card.node.data?.status === 'running' || card.node.data?.queueStatus === 'running' ? '正在执行…' : '排队中…'}
                </div>
              ))}
            columns={{ base: 1, sm: 2, md: 3, xl: 4 }}
            gap={16}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">暂无执行记录，在右侧「节点表单」中选择节点并运行。</div>
        )}
      </div>
      {awayFromLatest && (
        <button type="button" onClick={scrollToLatest}
          className="absolute bottom-4 left-4 z-10 inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground shadow-md hover:bg-muted">
          <ChevronDown className="h-3 w-3" />滚动到最新
        </button>
      )}
    </div>
  );
}

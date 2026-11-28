import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, Pencil } from '@flow-spaces/ui';
import { NODE_META } from '../../utils/constants';
import { conversationRecords } from '../../utils/conversation-records';
import { NodePresentationContext } from '../nodes/NodePresentationContext';
import NodeOutput from '../nodes/NodeOutput';
export default function ConversationView({ nodes, nodeTypes, history, selectedId, onSelect, onEditRecord, draftNode, onSubmitDraft }) {
  const records = useMemo(() => conversationRecords(history, nodes), [history, nodes]);
  const selected = draftNode || nodes.find((node) => node.id === selectedId) || nodes.find((node) => node.selected) || nodes.at(-1);
  const NodeComponent = selected && nodeTypes[selected.type];
  const scroller = useRef(null);
  const followBottom = useRef(true);
  const [awayFromBottom, setAwayFromBottom] = useState(false);
  const scrollToBottom = () => {
    const element = scroller.current;
    if (element) element.scrollTop = element.scrollHeight;
    followBottom.current = true;
    setAwayFromBottom(false);
  };
  useEffect(() => {
    const element = scroller.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(() => {
      if (followBottom.current) element.scrollTop = element.scrollHeight;
    });
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (followBottom.current) scrollToBottom();
  }, [records.length]);

  return (
    <div className="conversation-view relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <style>{`.conversation-view .react-flow__handle,
        .conversation-view .react-flow__resize-control { display: none !important; }
        .conversation-editor > * { max-width: 100%; }
        .conversation-editor .conversation-form > div { height: 360px; }
        .conversation-editor [data-fixed-footer] { position: static; }`}</style>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5"
        onScroll={() => {
          const element = scroller.current;
          const away = element.scrollHeight - element.scrollTop - element.clientHeight > 80;
          followBottom.current = !away;
          setAwayFromBottom(away);
        }}>
        <div className="mx-auto w-full max-w-4xl py-8" style={{ display: 'flex', flexDirection: 'column', gap: 48 }}>
          {records.length === 0 && <div className="py-12 text-center text-sm text-muted-foreground">暂无执行记录，选择节点并在下方表单中运行。</div>}
          {records.map((record) => (
            <article key={record.id} className="rounded-2xl border border-border bg-card p-5">
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{NODE_META[record.nodeType]?.icon} {NODE_META[record.nodeType]?.label || '节点执行'}</span>
                <time className="ml-auto">{record.createdAt ? new Date(record.createdAt).toLocaleString() : ''}</time>
                {record.model && <span>{record.model}</span>}
              </div>
              {record.prompt && <p className="mb-4 whitespace-pre-wrap break-words text-sm leading-relaxed">{record.prompt}</p>}
              <NodeOutput status="done" hideToggle
                images={record.mediaType === 'audio' || record.mediaType === 'video' ? [] : (record.images || [])}
                videos={record.mediaType === 'video' ? (record.images || []) : []}
                text={record.text || ''} resources={record.resources || []} />
              {record.mediaType === 'audio' && (record.images || []).map((url, index) => (
                <audio key={`${url}-${index}`} controls preload="none" src={url} className="my-2 w-full" />
              ))}
              <button type="button" onClick={() => onEditRecord(record)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-muted">
                <Pencil className="h-3.5 w-3.5" />重新编辑
              </button>
            </article>
          ))}
          {nodes.filter((node) => node.data?.status === 'running' || node.data?.status === 'error' || node.data?.queueStatus === 'running' || node.data?.queueStatus === 'queued').map((node) => (
            <div key={node.id} className="rounded-xl border border-border p-4 text-sm text-muted-foreground" role="status">
              {NODE_META[node.type]?.label} · {node.data?.status === 'error' ? node.data.error || '执行失败' : node.data?.status === 'running' || node.data?.queueStatus === 'running' ? '正在执行…' : '排队中…'}
            </div>
          ))}
        </div>
      </div>
      <div className="shrink-0 border-t border-border bg-background px-5 pb-4 pt-3" style={{ height: 360, maxHeight: '50%' }}>
        <div className="mx-auto flex h-full min-h-0 w-full max-w-4xl flex-col">
          <div className="mb-2 flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
            <label htmlFor="conversation-node">{draftNode ? '待提交表单' : '当前编辑节点'}</label>
            <select id="conversation-node" value={selected?.id || ''} onChange={(event) => onSelect(event.target.value)}
              className="min-w-0 flex-1 rounded-md border border-border bg-card px-2 py-1.5 text-foreground">
              {draftNode && <option value={draftNode.id}>{NODE_META[draftNode.type]?.label} · 提交后创建</option>}
              {nodes.map((node) => <option key={node.id} value={node.id}>{node.data?.title || node.data?.label || NODE_META[node.type]?.label || node.type} · {node.id}</option>)}
            </select>
            {awayFromBottom && <button type="button" onClick={scrollToBottom} className="inline-flex shrink-0 items-center gap-1 hover:text-foreground"><ArrowDown className="h-3 w-3" />回到底部</button>}
          </div>
          <div className="conversation-editor min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-2xl">
            <NodePresentationContext.Provider value="conversation">
              <div className="conversation-form">
              {NodeComponent ? <NodeComponent key={selected.id} id={selected.id} type={selected.type} selected={false} data={{
                ...selected.data, compactView: false, outputPreviewMode: false, isConversationDraft: !!draftNode,
                onAutoSize: undefined, onAutoSizeToContent: undefined, onOutputPreviewHeight: undefined,
              }} /> : <div className="p-6 text-center text-sm text-muted-foreground">从右侧添加节点后即可编辑。</div>}
              </div>
            </NodePresentationContext.Provider>
          </div>
          {draftNode && <button type="button" onClick={onSubmitDraft} className="mt-2 shrink-0 self-start rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted">提交到画布（不运行）</button>}
        </div>
      </div>
    </div>
  );
}

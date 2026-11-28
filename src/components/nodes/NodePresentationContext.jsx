import { createContext, useContext } from 'react';
import { NODE_META } from '../../utils/constants';

export const NodePresentationContext = createContext('canvas');
export const useNodePresentation = () => useContext(NodePresentationContext);

// Only the shell changes. Children and their data callbacks remain the original node form.
export function NodeFormCard({ nodeType, data, children, onRun }) {
  const meta = NODE_META[nodeType] || {};
  return (
    <section className="rounded-2xl border border-border bg-card shadow-lg">
      <header className="flex items-center justify-between border-b border-border px-5 py-3 text-sm font-medium">
        <span>{meta.icon} {data?.title || data?.label || meta.label}</span>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">{data?.isConversationDraft ? '提交后创建画布节点' : '编辑内容同步到画布'}</span>
          {onRun && <button type="button" onClick={onRun} disabled={data?.status === 'running' || data?.loading}
            className="rounded-md border border-border px-3 py-1 text-xs hover:bg-muted disabled:opacity-50">运行节点</button>}
        </div>
      </header>
      <div className="flex flex-col gap-3 p-5">{children}</div>
      {data?.error && <p role="alert" className="px-5 pb-4 text-sm text-destructive">{data.error}</p>}
    </section>
  );
}

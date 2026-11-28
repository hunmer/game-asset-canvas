import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useDecoratedNodes from './useDecoratedNodes';
import { NODE_META } from '../utils/constants';
import { genId } from '../utils/canvas-id';

// Draft forms never enter canvas state. Promote exactly once when submitted.
export default function useConversationDraft({ scope, settings, callbacks, createNodeAt, initialData, getLastParams, onSelect, characters }) {
  const [draft, setDraft] = useState(null);
  const draftRef = useRef(null);
  const targets = useRef(new Map());
  useEffect(() => {
    draftRef.current = null;
    setDraft(null);
    targets.current.clear();
  }, [scope]);

  const choose = useCallback((type) => {
    const base = initialData(type);
    const next = { id: genId('draft'), type, position: { x: 0, y: 0 }, data: {
      ...base, label: NODE_META[type]?.label,
      ...(base.params ? { params: { ...base.params, ...getLastParams?.(type) } } : {}),
    } };
    draftRef.current = next;
    setDraft(next);
  }, [getLastParams, initialData]);
  const clear = useCallback(() => {
    draftRef.current = null;
    setDraft(null);
  }, []);
  const promote = useCallback((draftId) => {
    if (targets.current.has(draftId)) return targets.current.get(draftId);
    const current = draftRef.current;
    if (!current || current.id !== draftId) return null;
    const id = createNodeAt(current.type, undefined, current.data);
    targets.current.set(draftId, id);
    clear();
    onSelect(id);
    return id;
  }, [clear, createNodeAt, onSelect]);
  const draftCallbacks = useMemo(() => {
    const next = { ...callbacks };
    for (const key of ['onGenerate', 'onGenerateMedia', 'onProcessLocal', 'onPixelBuilding', 'onPixelFx', 'onCutout', 'onDepthEngine', 'onPromptReverse', 'onImportStoryboard', 'onGenerateStoryboardMedia']) {
      if (!callbacks[key]) continue;
      next[key] = async (draftId, ...args) => {
        const snapshot = draftRef.current?.data;
        const nodeId = promote(draftId);
        if (!nodeId) return;
        if (key === 'onGenerate') args[1] = { ...args[1], nodeSnapshot: snapshot };
        if (key === 'onGenerateMedia') args[2] = { ...args[2], nodeSnapshot: snapshot };
        // Let the real node render before tools that resolve it from canvas refs run.
        await new Promise((resolve) => requestAnimationFrame(resolve));
        return callbacks[key](nodeId, ...args);
      };
    }
    next.makeOnUpdate = (draftId) => (patch) => {
      const existing = targets.current.get(draftId);
      if (existing) return callbacks.makeOnUpdate(existing)(patch);
      const current = draftRef.current;
      if (!current || current.id !== draftId) return;
      const resolved = typeof patch === 'function' ? patch(current.data) : patch;
      const updated = { ...current, data: { ...current.data, ...resolved } };
      draftRef.current = updated;
      setDraft(updated);
      if (resolved?.status === 'running' || resolved?.status === 'done') promote(draftId);
    };
    next.onRunNode = (draftId) => {
      const nodeId = promote(draftId);
      if (nodeId) requestAnimationFrame(() => callbacks.onRunNode?.(nodeId));
    };
    // 通用输入源选择：草稿节点不在画布上，先 promote 成真实节点再建边（与 onRunNode 同先例）。
    // promote 后草稿清空，对话视图切回画布节点表单；边通过 canvas 的 onConnectFromNodeOutput 建立。
    next.onConnectFromNodeOutput = callbacks.onConnectFromNodeOutput
      ? (draftId, sourceNodeIds) => {
        const nodeId = promote(draftId);
        if (nodeId) callbacks.onConnectFromNodeOutput(nodeId, sourceNodeIds);
      }
      : undefined;
    next.onResetParams = () => {
      const current = draftRef.current;
      if (current) next.makeOnUpdate(current.id)({ params: initialData(current.type).params || {} });
    };
    next.onDeleteNode = clear;
    next.onAutoSize = undefined;
    next.onAutoSizeToContent = undefined;
    return next;
  }, [callbacks, clear, initialData, promote]);
  const draftNodes = useMemo(() => draft ? [draft] : [], [draft]);
  const { decoratedNodes } = useDecoratedNodes({ nodes: draftNodes, edges: [], settings, callbacks: draftCallbacks, storyboardCharacters: characters });
  return { node: decoratedNodes[0] || null, choose, clear, submit: () => draftRef.current && promote(draftRef.current.id) };
}

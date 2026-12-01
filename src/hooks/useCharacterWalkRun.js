import { useCallback, useEffect, useRef, useState } from 'react';
import { characterWalkMedia } from '../utils/character-walk-media';
import { characterWalkCheckpointKey, executeCharacterWalk, resolveCharacterWalkRun } from '../utils/character-walk-run';
import { NODE_TYPES, WORKFLOWS } from '../utils/constants';
import { normalizeImageUrls } from '../utils/workflow';

export default function useCharacterWalkRun({
  scope, nodesRef, edgesRef, runCanvasOperation, workflowId, generateMedia,
  getExecutionTarget, updateExecutionNodeData, updateNodeData,
}) {
  const active = useRef(null);
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const [state, setState] = useState(null);

  useEffect(() => () => {
    if (active.current?.scope === scope) active.current.controller.abort();
  }, [scope]);

  const run = useCallback((nodeId, restart = false) => {
    if (active.current) return;
    let plan;
    try {
      plan = resolveCharacterWalkRun(nodesRef.current, edgesRef.current, nodeId);
      if (!window.AgentSpaces?.uploadFile || !window.AgentSpaces?.callPluginTool || !window.AgentSpaces?.dataFileUrl) {
        throw new Error('宿主缺少文件上传、帧文件访问或工作流接口');
      }
    } catch (error) {
      setState({ scope, nodeId, error: error.message });
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const job = { scope, controller };
    active.current = job;
    const targets = new Map([plan.source, plan.preview, plan.table, plan.split, plan.frame]
      .map((node) => [node.id, getExecutionTarget(node.id)]));
    const update = (id, patch) => {
      if (currentScope.current !== scope) return;
      const target = targets.get(id);
      if (target) updateExecutionNodeData(target, patch);
      else updateNodeData(id, patch);
    };
    const key = characterWalkCheckpointKey(plan, workflowId || WORKFLOWS.video_generator);
    const saved = plan.source.data.walkCheckpoint;
    const checkpoint = !restart && saved?.key === key ? saved.completed : undefined;
    if (saved && !checkpoint) update(nodeId, { walkCheckpoint: null });

    let stage = '';
    const progress = (label) => {
      stage = label;
      setState({ scope, nodeId, stage, running: true });
    };
    return runCanvasOperation(async () => {
      try {
        const files = await executeCharacterWalk(plan, {
          media: characterWalkMedia, update, progress, checkpoint, signal,
          saveCheckpoint: (completed) => update(nodeId, { walkCheckpoint: { key, completed } }),
          generate: async (tableId, input) => {
            const result = await generateMedia(tableId, NODE_TYPES.videoGenerator, 'video', {
              workflowId: WORKFLOWS.video_generator, reportError: true, signal, from: 'preset:character-walk9',
              executionTarget: targets.get(tableId), updateNodePatch: (patch) => update(tableId, patch),
              input: { ...input, images: normalizeImageUrls(input.images), videos: normalizeImageUrls(input.videos) },
            });
            return result?.video;
          },
        });
        update(nodeId, { walkCheckpoint: null });
        setState({ scope, nodeId, stage: `已导出 ${files.length} 张透明精灵图` });
      } catch (error) {
        if (!signal.aborted && currentScope.current === scope) {
          console.error('[character-walk]', stage, error);
          setState({ scope, nodeId, error: `${stage}失败：${error?.message || error}` });
        }
      } finally {
        if (active.current === job) active.current = null;
      }
    });
  }, [scope, nodesRef, edgesRef, runCanvasOperation, workflowId, generateMedia, getExecutionTarget, updateExecutionNodeData, updateNodeData]);

  return { run, state: state?.scope === scope ? state : null };
}

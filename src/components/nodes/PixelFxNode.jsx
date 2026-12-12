import { useCallback, useState } from 'react';
import { Sparkles } from '@flow-spaces/ui';
import NodeShell from './NodeShell';
import FramePlayer from './FramePlayer';
import PixelFxDialog from '../PixelFxDialog';
import { NODE_TYPES } from '../../utils/constants';
import { PIXELFX_BY_ID } from '../../utils/pixelfx-catalog';
import { DEFAULT_PARAMS } from './pixelfx-params';

// 参数 schema 供 canvas-constants NODE_PARAMS_SCHEMA（agent get_node_params）挂载
export { PARAMS_SCHEMA } from './pixelfx-params';

/**
 * 像素特效节点（pixelfx-studio）：279 个代码驱动像素特效（火/奥术/爆炸/招式/UI…21 分类）。
 *
 * 节点本体不带表单：只显示当前特效摘要 +【打开编辑器】按钮（同 lpcCharacter 模式），
 * 特效浏览 / 参数调整 / 预览 / 导出都在 iframe 加载的 vendor 编辑器（PixelFxDialog），
 * 导出文件（GIF / 精灵表 / PNG 序列 / WebM / 预设）经宿主上传写 data.output，
 * 可连线下游。
 *
 * 另保留两条非 GUI 渲染路径（agent 自动化 / 节点快捷重渲）：
 * useNodeExecutions.handlePixelFx（data.onPixelFx(nodeId, params)，
 * utils/pixelfx-engine.js 本地渲染），参数托管在节点 data.params。
 */
export default function PixelFxNode({ id, nodeType, data, selected }) {
  const [open, setOpen] = useState(false);
  const params = { ...DEFAULT_PARAMS, ...(data?.params || {}) };
  const status = data?.status || 'idle';
  const running = status === 'running';
  const onUpdate = data?.onUpdate;
  const onCancelProcess = data?.onCancelProcess;
  const onPixelFx = data?.onPixelFx;

  const currentEffect = PIXELFX_BY_ID.get(params.effectId);
  const outputImages = Array.isArray(data?.output?.images) ? data.output.images : [];
  const playFps = Number(data?.fps) > 0 ? Number(data.fps) : (currentEffect?.fps || 30);

  // 工具栏快捷重渲染（参数已在编辑器调好时不必打开对话框；agent 执行同路径）
  const handleRun = useCallback(() => {
    onPixelFx?.(id, { ...params });
  }, [id, onPixelFx, params]);

  // 编辑器导出回传：直接写节点产出（不经执行管线，同 lpcCharacter / 建筑工坊）
  const handleSave = useCallback((urls, meta, resources) => {
    const nextParams = { ...params };
    if (meta?.effectId) {
      nextParams.effectId = meta.effectId;
      nextParams.category = meta.effectId.split('/')[0] || params.category;
    }
    onUpdate?.({
      status: 'done',
      output: {
        images: urls,
        ...(Array.isArray(resources) && resources.length ? { resources } : {}),
      },
      ...(meta?.fps ? { fps: meta.fps } : {}),
      params: nextParams,
      error: undefined,
      statusMsg: '',
    });
  }, [onUpdate, params]);

  return (
    <NodeShell
      id={id}
      nodeType={nodeType || NODE_TYPES.pixelFx}
      data={data}
      selected={selected}
      sourceHandle
      toolbarActions={running ? [] : [
        { label: '渲染', icon: <Sparkles className="h-3.5 w-3.5" />, title: '按当前参数本地重新渲染', onClick: handleRun },
      ]}
    >
      <p className="text-[10px] leading-snug text-muted-foreground">
        279 个像素特效（21 分类）编辑器导出：GIF / 精灵表 / PNG 帧序列写节点产出，可连线下游
      </p>

      {currentEffect && (
        <p className="truncate text-xs font-medium" title={`${currentEffect.id} — ${currentEffect.desc}`}>
          当前：{currentEffect.name}
          <span className="ml-1 text-muted-foreground">
            {currentEffect.w}×{currentEffect.h} · {currentEffect.duration}s
          </span>
        </p>
      )}

      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90"
      >
        ✨ 打开编辑器
      </button>

      {running && (
        <div className="flex items-center gap-2">
          <p className="flex-1 rounded-md bg-primary/10 px-2 py-1 text-[10px] text-primary">
            {data?.statusMsg || '渲染中…'}
          </p>
          <button
            type="button"
            onClick={() => onCancelProcess?.(id)}
            title="取消渲染"
            className="shrink-0 rounded-md border border-destructive bg-background px-2 py-1 text-[10px] font-medium text-destructive transition hover:bg-destructive hover:text-destructive-foreground"
          >
            取消
          </button>
        </div>
      )}

      {status === 'cancelled' && (
        <p className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">已取消</p>
      )}
      {data?.error && (
        <p className="rounded-md bg-red-500/10 px-2 py-1 text-xs text-red-500">{data.error}</p>
      )}

      {status === 'done' && outputImages.length > 1 && (
        <FramePlayer frames={outputImages} fps={playFps} className="mt-1" />
      )}

      {open && <PixelFxDialog
        open={open}
        effectId={params.effectId}
        onSave={handleSave}
        onClose={() => setOpen(false)}
      />}
    </NodeShell>
  );
}

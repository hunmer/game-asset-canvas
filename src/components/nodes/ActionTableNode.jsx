import { useMemo, useState } from 'react';
import { Button } from '@flow-spaces/ui';
import GridStitchStudioDialog from '../GridStitchStudioDialog';
import { ACTION_TEMPLATES, actionPromptToHtml, buildActionTablePrompt } from '../../utils/action-table';
import { NODE_TYPES } from '../../utils/constants';
import NodeShell from './NodeShell';

const EMPTY_ACTIONS = [];

export default function ActionTableNode({ id, data, selected }) {
  const [stitchOpen, setStitchOpen] = useState(false);
  const actions = data.actions || EMPTY_ACTIONS;
  const template = data.actionTemplate || '3x3';
  const grid = ACTION_TEMPLATES[template] || ACTION_TEMPLATES['3x3'];
  const videos = useMemo(() => actions.map((action) => action.video), [actions]);
  const reference = data.actionReference;
  const running = data.status === 'running';

  const updateAction = (index, field, value) => {
    data.onUpdate?.({ actions: actions.map((action, i) => (
      i === index ? { ...action, [field]: value } : action
    )) });
  };

  const generate = () => {
    if (!reference?.url) return;
    const uploadedImages = data.uploadedImages || [];
    const upstreamImage = uploadedImages.length ? undefined : data.images?.[0];
    data.onGenerateActionTableVideo?.({
      from: 'action-table:video',
      initialVideos: [reference.url],
      initialImages: upstreamImage ? [upstreamImage] : uploadedImages,
      onVideoImagesChange: (images) => data.onUpdate?.({
        uploadedImages: images.filter((url) => url !== upstreamImage),
      }),
      initialPromptHtml: actionPromptToHtml(buildActionTablePrompt(actions, reference.slots)),
      initialVideoParams: { aspect: '1:1', model: 'wanx3.0', plugin: 'libtv', mode: 'mixed2video' },
    });
  };

  return (
    <NodeShell id={id} nodeType={NODE_TYPES.actionTable} data={data} selected={selected} targetHandle sourceHandle>
      <label className="flex items-center justify-between gap-2 text-xs">
        动作模板
        <select
          className="nodrag rounded-md border border-border bg-background px-2 py-1"
          value={template}
          onChange={(event) => data.onUpdate?.({ actionTemplate: event.target.value, actionReference: null })}
        >
          {Object.entries(ACTION_TEMPLATES).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
        </select>
      </label>
      <div className="nodrag nowheel flex max-h-64 flex-col gap-2 overflow-y-auto">
        {actions.map((action, index) => (
          <div key={index} className="flex items-start gap-2 rounded-md border border-border p-2">
            <video
              aria-label={`动作视频 ${index + 1}`}
              className="w-28 shrink-0 rounded bg-black"
              src={action.video}
              preload="metadata"
              controls
              playsInline
            />
            <div className="grid min-w-0 flex-1 gap-1">
              <input
                aria-label={`动作 ${index + 1} 名称`}
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
                value={action.name}
                onChange={(event) => updateAction(index, 'name', event.target.value)}
              />
              <textarea
                aria-label={`动作 ${index + 1} 注释`}
                placeholder="动作注释"
                className="w-full resize-y rounded border border-border bg-background px-2 py-1 text-xs"
                rows={2}
                value={action.note}
                onChange={(event) => updateAction(index, 'note', event.target.value)}
              />
            </div>
          </div>
        ))}
      </div>
      <Button type="button" size="sm" variant="outline" disabled={!actions.length || running} onClick={() => setStitchOpen(true)}>
        渲染视频
      </Button>
      {reference?.url && (
        <video aria-label="拼接参考视频" className="nodrag max-h-32 w-full rounded bg-black" src={reference.url} controls preload="metadata" playsInline />
      )}
      <Button type="button" size="sm" disabled={!reference?.url || running} onClick={generate}>
        {running ? '正在生成视频…' : '生成视频'}
      </Button>
      {data.error && <p className="text-xs text-destructive">{data.error}</p>}
      {stitchOpen && (
        <GridStitchStudioDialog
          open
          inputVideos={videos}
          videoGrid={grid}
          onClose={() => setStitchOpen(false)}
          onSaveVideo={(actionReference) => {
            data.onUpdate?.({ actionReference });
            setStitchOpen(false);
          }}
        />
      )}
    </NodeShell>
  );
}

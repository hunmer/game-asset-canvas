import { useMemo, useState } from 'react';
import { Button } from '@flow-spaces/ui';
import GridStitchStudioDialog from '../GridStitchStudioDialog';
import { ACTION_TEMPLATES, actionPromptToHtml, buildActionTablePrompt } from '../../utils/action-table';
import { NODE_TYPES } from '../../utils/constants';
import NodeShell from './NodeShell';
import VideoResult from './VideoResult';

const EMPTY_ACTIONS = [];

// 派生动作行名称：优先 URL 文件名（去扩展名），失败回退序号
function videoUrlToActionName(url, index) {
  try {
    const base = decodeURIComponent(String(url).split('?')[0].split('/').pop() || '');
    const name = base.replace(/\.[a-z0-9]+$/i, '');
    if (name) return name;
  } catch { /* 非法 URL 时回退序号 */ }
  return `动作 ${index + 1}`;
}

export default function ActionTableNode({ id, data, selected }) {
  const [stitchInput, setStitchInput] = useState(null);
  // 动作行来源（手动优先，展示层派生）：data.actions 为空且无渲染产出时，
  // 连线上游动作视频（computeInputVideos 派生 data.videos，如 pixellabAnim「导入到画布」
  // 导出的动作视频）映射为动作行 {name, note, video}——不写真值；行内编辑任一字段
  // 会写入 data.actions 真值，此后手动表接管派生表。
  const manualActions = data.actions || EMPTY_ACTIONS;
  const derivedActions = manualActions.length ? EMPTY_ACTIONS
    : (Array.isArray(data.videos) ? data.videos : []).filter(Boolean)
      .map((video, index) => data.upstreamActions?.[index] || { name: videoUrlToActionName(video, index), note: '', video });
  const actions = manualActions.length ? manualActions : derivedActions;
  const template = data.actionTemplate || '3x3';
  const grid = ACTION_TEMPLATES[template] || ACTION_TEMPLATES['3x3'];
  const videos = useMemo(() => actions.map((action) => action.video), [actions]);
  const referenceIsCurrent = !data.actionReference?.sourceVideos
    || JSON.stringify(data.actionReference.sourceVideos) === JSON.stringify(videos);
  const reference = referenceIsCurrent ? data.actionReference : null;
  const hasCharacterImage = !!(data.uploadedImages?.length || data.images?.length);
  const running = data.status === 'running';

  const updateAction = (index, field, value) => {
    data.onUpdate?.({ actions: actions.map((action, i) => (
      i === index ? { ...action, [field]: value } : action
    )) });
  };

  const generate = () => {
    if (!reference?.url || (data.requireCharacterImage && !hasCharacterImage)) return;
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
        {!manualActions.length && derivedActions.length > 0 && (
          <p className="rounded-md bg-muted/50 px-2 py-1 text-[10px] leading-snug text-muted-foreground" data-testid="action-table-derived-note">
            {derivedActions.length} 个动作（连线派生，编辑后固定为手动表）
          </p>
        )}
        {actions.map((action, index) => (
          <div key={index} className="flex items-start gap-2 rounded-md border border-border p-2">
            <div className="w-28 shrink-0">
              <VideoResult compact videos={[action.video]} />
            </div>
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
      <Button type="button" size="sm" variant="outline" disabled={!actions.length || running} onClick={() => setStitchInput({ videos, grid })}>
        渲染视频
      </Button>
      {reference?.url && (
        <VideoResult videos={[reference.url]} />
      )}
      {data.requireCharacterImage && !hasCharacterImage && <p className="text-xs text-muted-foreground">请在输入源上传角色图。</p>}
      <Button type="button" size="sm" disabled={!reference?.url || running || (data.requireCharacterImage && !hasCharacterImage)} onClick={generate}>
        {running ? '正在生成视频…' : '生成视频'}
      </Button>
      {data.error && <p className="text-xs text-destructive">{data.error}</p>}
      {stitchInput && (
        <GridStitchStudioDialog
          open
          inputVideos={stitchInput.videos}
          videoGrid={stitchInput.grid}
          onClose={() => setStitchInput(null)}
          onSaveVideo={(actionReference) => {
            data.onUpdate?.({ actionReference: { ...actionReference, sourceVideos: stitchInput.videos } });
            setStitchInput(null);
          }}
        />
      )}
    </NodeShell>
  );
}

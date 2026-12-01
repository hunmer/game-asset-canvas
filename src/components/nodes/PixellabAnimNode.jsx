import { useEffect, useState } from 'react';
import NodeShell from './NodeShell';
import PixellabAnimDialog from '../PixellabAnimDialog';
import { NODE_TYPES } from '../../utils/constants';
import { ACTION_LISTS, buildActionQueue, parsePixellabInitJson } from '../../utils/pixellab-anim';

/**
 * 动作模板预览节点：iframe 加载 vendor/pixellab-anim 构建产物
 * （pixellab.ai "Template Motion" 复刻，见 utils/pixellab-anim.js）。
 *
 * 节点本体不带表单：提供「打开动作预览」按钮，在对话框里加载
 * 85 个 mannequin 骨骼动作 × 8 朝向的预览页。
 * 对话框内「导入到画布」会上传导出产物并写入节点产出：
 *   视频 → data.output.videos；序列帧/精灵图 → data.output.images。
 * NodeShell 自动渲染产出（NodeShell.jsx:134-136），下游节点可连线消费。
 * 播放器内当前选择（动作/朝向/旋转/相机高度）经 pixellab-anim:selection
 * 写入 data.animState；顶部队列独立存入 data.animQueue，重开时传回播放器。
 *
 * 文本连线（初始化参数）：上游文本节点（data.output.text）连线注入
 * textInputValues.initJson（computeInputTexts 派生，参数 schema 见
 * PARAMS_SCHEMA.initJson），JSON 解析（parsePixellabInitJson）后写入
 * data.animState / data.animQueue 作为播放器初始化参数；上游重新生成
 * 文本即重新初始化。手动值 params.initJson 作为无连线时的回退。
 *
 * 「九宫格动作生成」预设额外注入两条 text 连线：textInputValues.actionList
 * （动作列表 id，见 ACTION_LISTS）与 textInputValues.cameraTilt（游戏视角俯角），
 * 经 buildActionQueue 派生九宫格队列（data.animQueue）；列表或俯角变化时
 * 节点自动刷新队列并把当前列表 id 写回 data.animPreset（节点预设标记）。
 */

// 挂了「九宫格动作生成」预设的节点才显示的字段（animPreset 为当前动作列表 id 数组；
// 标记值经 connection-targets.js getConnectionTargets 过滤，见 154 行的数组支持）。
const ACTION_TABLE_PRESETS = Object.keys(ACTION_LISTS);
// 参数 schema（agent get_node_params 读取；text 连线目标解析也读它）。
export const PARAMS_SCHEMA = [
  {
    key: 'initJson',
    label: '初始化参数（JSON）',
    type: 'textarea',
    required: false,
    description: '连线上游文本节点自动注入，也可手动填写。平铺：{"animId":"walk_01","dir":"S","rotation":0,"cameraHeight":90}；'
      + '或嵌套：{"selection":{…同平铺…},"queue":{"items":[…]}}。解析为播放器初始选择与队列。',
  },
  {
    key: 'actionList',
    label: '动作列表',
    type: 'text',
    animPreset: ACTION_TABLE_PRESETS,
    description: '九宫格动作列表 id：walk9x9（9方向走路）/ jrpg9（JRPG常见动作）。连线上游 select 自动注入，缺省 walk9x9。',
  },
  { key: 'cameraTilt', label: '游戏视角（俯角）', type: 'text', animPreset: ACTION_TABLE_PRESETS, description: '九宫格的游戏镜头俯角（外圈 8 格），单位为度' },
];

export default function PixellabAnimNode({ id, nodeType, data, selected, sourceHandle }) {
  const [open, setOpen] = useState(false);
  const [initError, setInitError] = useState('');
  const initJson = data.textInputValues?.initJson || data.params?.initJson || '';
  // 动作列表 id：text 连线（输入源 actionList select）→ 手动参数 → 节点预设标记，逐级回退。
  const listId = data.textInputValues?.actionList || data.params?.actionList || data.animPreset;
  const walk = ACTION_LISTS[listId] && !initJson
    ? buildActionQueue(listId, data.textInputValues?.cameraTilt || data.params?.cameraTilt) : null;
  // tilt 或列表 id 变化（未重新初始化）时刷新预览队列；animPreset 同步写回当前列表 id。
  const freshWalk = walk && (data.animPreset !== listId || data.animPresetTilt !== walk.tilt
    || !data.animState || !data.animQueue);
  const animState = freshWalk ? walk.animState : data.animState;
  const animQueue = freshWalk ? walk.animQueue : data.animQueue;

  // 文本连线初始化：连线上游 JSON（textInputValues.initJson，派生展示层）
  // 优先，无连线回退手动 params.initJson。值变化（上游重新生成）即重新解析
  // 并写入 animState/animQueue；解析失败只在节点上提示，不碰 data.error（执行错误语义）。
  useEffect(() => {
    setInitError('');
    if (!initJson) return;
    const parsed = parsePixellabInitJson(initJson);
    if (parsed.error) {
      setInitError(parsed.error);
      return;
    }
    const patch = {};
    if (parsed.animState && JSON.stringify(parsed.animState) !== JSON.stringify(data?.animState || null)) {
      patch.animState = parsed.animState;
    }
    if (parsed.animQueue && JSON.stringify(parsed.animQueue) !== JSON.stringify(data?.animQueue || null)) {
      patch.animQueue = parsed.animQueue;
    }
    if (Object.keys(patch).length) data?.onUpdate?.(patch);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅在 JSON 文本变化时重新初始化；animState 比较保证幂等
  }, [initJson]);

  // { images?: string[], videos?: string[] }，与节点既有产出合并（各自字段以本次导出为准）
  const handleSave = ({ images, videos }) => {
    const prev = data?.output || {};
    data.onUpdate?.({
      status: 'done',
      output: {
        images: images ?? prev.images ?? [],
        videos: videos ?? prev.videos ?? [],
        ...(videos === undefined
          ? { actions: prev.actions, actionPresetTilt: prev.actionPresetTilt, actionPresetList: prev.actionPresetList }
          : { actionPresetTilt: walk?.tilt, actionPresetList: walk?.listId }),
      },
      error: undefined,
      statusMsg: '',
    });
  };

  return (
    <NodeShell
      id={id}
      nodeType={nodeType || NODE_TYPES.pixellabAnim}
      data={data}
      selected={selected}
      targetHandle
      sourceHandle
    >
      <p className="text-[10px] leading-snug text-muted-foreground">
        85 个 mannequin 骨骼动作 × 8 朝向（9700+ 帧），分类筛选 + 8fps 循环播放 + 帧滑块；单个/批量导出视频、帧序列、精灵表并导入为节点产出
      </p>

      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90"
      >
        🏃 打开动作模板预览
      </button>

      {initError && (
        <p className="rounded-md bg-red-500/10 px-2 py-1 text-[10px] leading-snug text-red-500" data-testid="pixellab-init-error">
          初始化参数：{initError}
        </p>
      )}

      {walk && <p className="text-xs text-muted-foreground">动作列表「{ACTION_LISTS[listId].label}」· 外圈俯角 {walk.tilt}°，中央正面平视。打开预览后，在队列中点击「导出动作表」。</p>}

      {data?.animState?.animId && (
        <p className="rounded-md bg-muted/50 px-2 py-1 text-[10px] leading-snug text-muted-foreground" data-testid="pixellab-anim-selection">
          已选动作：{data.animState.label || data.animState.animId}
          {data.animState.dir ? ` · ${data.animState.dir}` : ''}
          {data.animState.rotation ? ` · 旋转 ${Math.round(data.animState.rotation)}°` : ''}
        </p>
      )}

      {data?.error && (
        <p className="rounded-md bg-red-500/10 px-2 py-1 text-xs text-red-500">{data.error}</p>
      )}

      {open && <PixellabAnimDialog
        open={open}
        onClose={() => setOpen(false)}
        onSave={handleSave}
        onActionTable={(actions) => {
          data.onUpdate?.({
            status: 'done',
            output: { ...data.output, videos: actions.map(({ video }) => video), actions, actionPresetTilt: walk?.tilt, actionPresetList: walk?.listId },
            error: undefined,
          });
          data.onCreateActionTable?.(actions);
          setOpen(false);
        }}
        selection={animState}
        queue={animQueue}
        onStateChange={(patch) => data.onUpdate?.({
          ...(freshWalk ? { animState, animQueue, animPresetTilt: walk.tilt, animPreset: listId } : {}),
          ...patch,
        })}
      />}
    </NodeShell>
  );
}

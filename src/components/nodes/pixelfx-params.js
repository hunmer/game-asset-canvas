// 像素特效节点/编辑器共享的参数常量。
// 单独成模块：PixelFxNode（小卡片）与 PixelFxDialog（编辑器）都要用，
// 且 canvas-constants 的 NODE_PARAMS_SCHEMA 需要挂 PARAMS_SCHEMA，避免节点↔对话框循环 import。
import { PIXELFX_CATEGORIES, PIXELFX_CATEGORY_LABELS } from '../../utils/pixelfx-catalog';

export const BG_OPTIONS = [
  { value: 'none', label: '透明' },
  { value: 'dark', label: '深色' },
  { value: 'ground', label: '地面' },
  { value: 'sky', label: '天空' },
  { value: 'light', label: '浅色' },
  { value: 'black', label: '纯黑' },
];

export const ACTOR_OPTIONS = [
  { value: 'auto', label: '自动（有则带）' },
  { value: 'yes', label: '带示范角色' },
  { value: 'no', label: '纯特效' },
];

export const SCALE_OPTIONS = [
  { value: '1', label: '1x 原尺寸' },
  { value: '2', label: '2x' },
  { value: '3', label: '3x' },
  { value: '4', label: '4x' },
  { value: '6', label: '6x' },
  { value: '8', label: '8x' },
];

export const OUTPUT_MODE_OPTIONS = [
  { value: 'frames', label: '帧序列 PNG' },
  { value: 'sheet', label: 'Sprite Sheet' },
  { value: 'gif', label: 'GIF 动图' },
];

export const CATEGORY_OPTIONS = PIXELFX_CATEGORIES.map((c) => ({
  value: c.id,
  label: `${PIXELFX_CATEGORY_LABELS[c.id] || c.id}（${c.count}）`,
}));

export const DEFAULT_PARAMS = {
  category: 'fire',
  effectId: 'fire/torch',
  bg: 'none',
  actor: 'auto',
  scale: '2',
  seed: '',
  palette: '',
  maxFrames: 60,
  outputMode: 'frames',
};

// 参数 schema（agent 经 get_node_params 读取；effectId 完整清单见 utils/pixelfx-catalog.js）
export const PARAMS_SCHEMA = [
  { key: 'category', label: '分类', type: 'select', options: CATEGORY_OPTIONS, default: 'fire', description: '特效分类（21 类）。' },
  { key: 'effectId', label: '特效', type: 'text', default: 'fire/torch', description: '特效 id（category/name，如 ice/frost-nova、explosions/firework-rocket；完整 279 项见 utils/pixelfx-catalog.js 的 PIXELFX_EFFECTS）。' },
  { key: 'bg', label: '背景', type: 'select', options: BG_OPTIONS, default: 'none', description: '透明适合做游戏素材；带背景适合预览展示。' },
  { key: 'actor', label: '示范角色', type: 'select', options: ACTOR_OPTIONS, default: 'auto', description: '61 个特效带角色动作（actor），auto 时随特效画示范角色。' },
  { key: 'scale', label: '放大', type: 'select', options: SCALE_OPTIONS, default: '2', description: '最近邻整数倍放大（像素画标准放大）。' },
  { key: 'seed', label: '随机种子', type: 'number', default: '', description: '控制粒子形态；留空每次不同。' },
  { key: 'palette', label: '换色色带', type: 'text', default: '', description: '逗号分隔 hex 渐变（暗→亮），如 "#102,#215,#43a,#8cf,#fff"；留空用特效原生配色。' },
  { key: 'maxFrames', label: '帧数上限', type: 'number', default: 60, description: '长循环特效截断（最长 12s×30fps=360 帧）。' },
  { key: 'outputMode', label: '输出模式', type: 'select', options: OUTPUT_MODE_OPTIONS, default: 'frames', description: 'frames=逐帧透明 PNG（下游连线用）；sheet=单张网格图集；gif=动图。' },
];

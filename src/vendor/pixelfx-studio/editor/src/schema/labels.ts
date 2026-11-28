export interface LabelHint {
  label: string;
  group: string;
}

export const PARAM_LABELS: Record<string, LabelHint> = {
  // 颜色
  palette: { label: "主色板", group: "颜色" },
  sparks: { label: "火花色板", group: "颜色" },
  smoke: { label: "烟雾色板", group: "颜色" },
  color: { label: "颜色", group: "颜色" },
  glow: { label: "辉光颜色", group: "颜色" },
  stone: { label: "石块色板", group: "颜色" },
  metal: { label: "金属色板", group: "颜色" },
  outline: { label: "描边颜色", group: "颜色" },
  wood: { label: "木质色板", group: "颜色" },
  dust: { label: "尘土色板", group: "颜色" },
  bone: { label: "骨骼色板", group: "颜色" },
  iron: { label: "铁质色板", group: "颜色" },
  brass: { label: "黄铜色板", group: "颜色" },
  rock: { label: "岩石色板", group: "颜色" },
  leaves: { label: "叶片色板", group: "颜色" },
  body: { label: "主体色板", group: "颜色" },
  accent: { label: "点缀色", group: "颜色" },
  steel: { label: "钢铁色板", group: "颜色" },
  coins: { label: "金币色板", group: "颜色" },
  ash: { label: "灰烬色板", group: "颜色" },
  soil: { label: "泥土色板", group: "颜色" },
  ribbon: { label: "丝带色板", group: "颜色" },
  core: { label: "核心颜色", group: "颜色" },
  ember: { label: "余烬色板", group: "颜色" },
  // 粒子
  density: { label: "粒子密度", group: "粒子" },
  count: { label: "粒子数量", group: "粒子" },
  spread: { label: "扩散角度", group: "粒子" },
  life: { label: "粒子寿命", group: "粒子" },
  emberDensity: { label: "余烬密度", group: "粒子" },
  smokeDensity: { label: "烟雾密度", group: "粒子" },
  sparkDensity: { label: "火花密度", group: "粒子" },
  smokeChance: { label: "成烟概率", group: "粒子" },
  // 形态
  radius: { label: "半径", group: "形态" },
  size: { label: "尺寸倍率", group: "形态" },
  height: { label: "高度", group: "形态" },
  width: { label: "宽度", group: "形态" },
  length: { label: "长度", group: "形态" },
  reach: { label: "覆盖距离", group: "形态" },
  scale: { label: "缩放", group: "形态" },
  thickness: { label: "粗细", group: "形态" },
  split: { label: "分支数", group: "形态" },
  lines: { label: "线条数", group: "形态" },
  // 运动
  speed: { label: "运动速度", group: "运动" },
  gravity: { label: "重力", group: "运动" },
  wind: { label: "风力偏移", group: "运动" },
  turbulence: { label: "湍流扰动", group: "运动" },
  flicker: { label: "闪烁幅度", group: "运动" },
  swirl: { label: "旋转速度", group: "运动" },
  hover: { label: "悬浮高度", group: "运动" },
  aim: { label: "瞄准角度", group: "运动" },
  from: { label: "起始偏移", group: "运动" },
  // 文本
  text: { label: "显示文本", group: "文本" },
  label: { label: "标签文字", group: "文本" },
  // 基础
  seed: { label: "随机种子", group: "基础" },
};

export const GROUP_ORDER = ["颜色", "粒子", "形态", "运动", "文本", "基础", "其他"];

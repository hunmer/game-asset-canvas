/**
 * Pixellab 动作模板预览（Template Motion 复刻）加载器。
 *
 * vendor/pixellab-anim/ 复刻了 pixellab.ai "Template Motion" 区域：
 * 85 个 mannequin 骨骼动作 × 8 朝向（680 份骨架数据，9700+ 帧），
 * 8fps 循环播放 + 帧滑块 + 分类筛选，three.js 渲染紫色 stand-in 身体。
 *
 * template.html 是带 /*__DATA__*​/ 等占位符的源码模板（直接打开白屏），
 * build.js 将 data/*.json、mannequin.fbx、vendor/three.min.js 等注入后
 * 产出单文件 pixellab-anim-preview.html（零依赖、无需联网），因此 Dialog
 * 直接 iframe 加载构建产物（同源路径段形式，同 lpc-workshop 的加载方式）：
 *
 *   {origin}/api/mini-apps/{projectId}/src/file/vendor/pixellab-anim/pixellab-anim-preview.html
 */

export const PIXELLAB_ANIM_REL = 'vendor/pixellab-anim/pixellab-anim-preview.html';

/**
 * 构建预览页面的同源 URL。
 * 从 AS.srcFileUrl() 的返回值里提取 projectId（复用 buildLpcWorkshopUrl 的推导方式），
 * 再拼路径段形式路由。
 * @param {object} [selection] 上次持久化的选择（节点 data.animState），可选：
 *   { animId, dir, rotation?, cameraHeight? } —— 存在时以查询参数传给播放器，
 *   播放器 boot 时读取并恢复（见 vendor/pixellab-anim/app/14-boot.js）。
 * @returns {string} iframe 可直接加载的同源绝对 URL（带 ?anim=…&dir=… 恢复参数）
 */
export function buildPixellabAnimUrl(selection) {
  const AS = window.AgentSpaces;
  const origin = window.location.origin;
  const sample = AS?.srcFileUrl ? AS.srcFileUrl('x') : '';
  const m = /\/api\/mini-apps\/([^/]+)\/src\/file/.exec(sample);
  const projectId = m ? m[1] : '';
  if (!projectId) {
    throw new Error('无法从宿主 srcFileUrl 推导 mini-app projectId');
  }
  const base = `${origin}/api/mini-apps/${projectId}/src/file/${PIXELLAB_ANIM_REL}`;
  if (!selection?.animId) return base;
  const q = new URLSearchParams();
  q.set('anim', String(selection.animId));
  if (selection.dir) q.set('dir', String(selection.dir));
  if (selection.model) q.set('model', String(selection.model));
  if (selection.rotation) q.set('rot', String(Math.round(selection.rotation)));
  const height = selection.cameraHeight;
  if (height !== '' && height != null && Number.isFinite(Number(height))) q.set('cam', String(Number(height)));
  return `${base}?${q.toString()}`;
}

export const WALK_CAMERA_OPTIONS = [
  { label: '等距（35.26°）', value: '35.26' },
  { label: 'Top-down 3/4（30°–45°）', value: '37.5' },
  { label: '纯俯视（约 90°）', value: '89' },
  { label: '平视（0°）', value: '0' },
];

/**
 * 九宫格动作列表（「九宫格动作生成」预设的动作列表 select 与队列构建配置）。
 * 每项 motions 按行优先对应九宫格 9 格（上→下、左→右），全部正面朝向（dir south）；
 * 中央（第 5 格）cameraHeight -20（完全正面、平视特写），其余格随游戏视角俯角。
 */
export const ACTION_LISTS = {
  walk9x9: {
    label: '9方向走路',
    // 9 格同用 walk，rotation 按朝向罗盘布局：上北下南、左西右东
    // （0°=朝南面向镜头，90°=朝东即画面右侧，180°=朝北背对镜头，
    // 270°=朝西即画面左侧，与播放器 DIRECTIONS 索引×45° 的朝向体系一致）：
    //   上排 西北 225° / 北 180° / 东北 135°
    //   中排 西 270° / 正面 0°（平视）/ 东 90°
    //   下排 西南 315° / 南 0° / 东南 45°
    motions: [225, 180, 135, 270, 0, 90, 315, 0, 45].map((rotation) => ({ id: 'walk', label: 'Walk', rotation })),
  },
  jrpg9: {
    label: 'JRPG常见动作',
    // 经典 JRPG 战斗动作集（全部正面朝向，中央平视特写攻击）：
    //   上排 待机 / 防御 / 施法，中排 受击 / 攻击 / 胜利，下排 走路 / 跳跃 / 死亡。
    // label 与 vendor/pixellab-anim/motions-meta.json 保持一致（仅展示用，
    // 导出 actions 的 name/note 由播放器 batchMeta 提供）。
    motions: [
      { id: 'breathing-idle', label: 'Breathing Idle', rotation: 0 },
      { id: 'guard-hold', label: 'Guard Hold', rotation: 0 },
      { id: 'staff-spell-cast', label: 'Staff Spell Cast', rotation: 0 },
      { id: 'taking-punch', label: 'Taking Punch', rotation: 0 },
      { id: 'sword-three-combo', label: 'Sword 3-Hit Combo', rotation: 0 },
      { id: 'cheer-jump', label: 'Cheer Jump', rotation: 0 },
      { id: 'walk', label: 'Walk', rotation: 0 },
      { id: 'two-footed-jump', label: 'Two-Footed Jump', rotation: 0 },
      { id: 'falling-back-death', label: 'Falling Back Death', rotation: 0 },
    ],
  },
};

/** 「动作列表」select 选项（输入源/选择器共用）。 */
export const ACTION_LIST_OPTIONS = Object.entries(ACTION_LISTS).map(([value, { label }]) => ({ label, value }));

/**
 * 按动作列表 id 构建九宫格动画队列（3×3 动作表 9 格，行优先）。
 * @param {string} listId ACTION_LISTS 的键（walk9x9 / jrpg9）
 * @param {string|number} [cameraTilt] 游戏视角俯角（度），缺省 37.5
 * @returns {{ listId: string, tilt: number, animState: object, animQueue: object } | null}
 *   未知列表 id 返回 null（调用方负责校验提示）。
 */
export function buildActionQueue(listId, cameraTilt) {
  const list = ACTION_LISTS[listId];
  if (!list) return null;
  const numericTilt = cameraTilt == null || String(cameraTilt).trim() === '' ? NaN : Number(cameraTilt);
  const tilt = Number.isFinite(numericTilt) ? Math.max(0, Math.min(90, numericTilt)) : 37.5;
  // Walk 的原始镜头俯角是 20°，队列存的是偏移；中央保留完全正面、平视。
  const cameraHeight = Number((tilt - 20).toFixed(2));
  const items = list.motions.map((motion, index) => ({
    id: motion.id, dir: 'south', model: 'mannequin', light: 30, colors: false,
    rotation: motion.rotation ?? 0,
    cameraHeight: index === 4 ? -20 : cameraHeight,
  }));
  const center = list.motions[4];
  return {
    listId,
    tilt,
    animState: {
      animId: center.id, dir: 'south', model: 'mannequin', label: center.label,
      rotation: center.rotation ?? 0, cameraHeight,
    },
    animQueue: { items },
  };
}

// animState 白名单字段（pixellab-anim:selection 协议 + buildPixellabAnimUrl 查询参数）
const ANIM_STATE_FIELDS = ['animId', 'dir', 'label', 'model', 'rotation', 'cameraHeight'];

function pickAnimState(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
  const state = {};
  for (const key of ANIM_STATE_FIELDS) {
    const value = source[key];
    if (value === null || value === undefined) continue;
    if (key === 'rotation' || key === 'cameraHeight') {
      const num = Number(value);
      state[key] = Number.isFinite(num) ? num : value;
    } else {
      state[key] = String(value);
    }
  }
  return state.animId ? state : null;
}

function pickAnimQueue(source) {
  const items = Array.isArray(source?.queue)
    ? source.queue
    : (Array.isArray(source?.queue?.items) ? source.queue.items : null);
  return items ? { items } : null;
}

/**
 * 解析连线上游文本节点注入的「初始化参数」JSON，映射为节点初始化状态。
 *
 * 支持两种形态（字段过白名单，脏字段丢弃）：
 *   1. 平铺（初始化当前选择）：{ "animId": "walk_01", "dir": "S",
 *      "label": "步行", "model": "...", "rotation": 0, "cameraHeight": 90 }
 *      → { animState }，对话框打开时经 buildPixellabAnimUrl 恢复播放器选择。
 *   2. 嵌套（选择 + 队列）：{ "selection": {…同平铺…}, "queue": { "items": […] } }
 *      （queue 也接受裸数组）→ { animState?, animQueue }，
 *      animQueue 经 pixellab-anim:restore-queue 传回播放器顶部队列。
 *
 * @param {string} text 上游文本（textInputValues.initJson 派生文本或手动填写值）
 * @returns {{ animState?: object, animQueue?: object, error?: string }}
 *   解析失败/无有效字段时返回 { error }，绝不抛异常。
 */
export function parsePixellabInitJson(text) {
  if (typeof text !== 'string' || !text.trim()) return { error: '初始化参数为空' };
  let parsed;
  try {
    parsed = JSON.parse(text.trim());
  } catch {
    return { error: '初始化参数不是合法 JSON' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { error: '初始化参数必须是 JSON 对象' };
  }
  const hasNestedSelection = parsed.selection && typeof parsed.selection === 'object';
  const animState = pickAnimState(hasNestedSelection ? parsed.selection : parsed);
  if (hasNestedSelection && !animState) {
    return { error: 'selection 缺少 animId（未指定动作）' };
  }
  const result = {};
  if (animState) result.animState = animState;
  const animQueue = pickAnimQueue(parsed);
  if (animQueue) result.animQueue = animQueue;
  if (!result.animState && !result.animQueue) {
    return { error: 'JSON 缺少有效字段：需要 animId（或 selection / queue）' };
  }
  return result;
}

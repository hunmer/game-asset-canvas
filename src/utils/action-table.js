export const ACTION_TEMPLATES = {
  '3x3': { label: '3×3', columns: 3, rows: 3 },
};

export const ACTION_TABLE_VIDEO_PARAMS = { aspect: '1:1', model: 'wanx3.0', plugin: 'libtv', mode: 'mixed2video' };

const ROWS = ['第一行', '第二行', '第三行'];
const COLUMNS = ['第一格', '第二格', '第三格'];
const POSITIONS = ['左上', '中上', '右上', '左中', '正中', '右中', '左下', '中下', '右下'];

export function buildActionTablePrompt(actions, slots) {
  const lines = POSITIONS.map((position, index) => {
    const actionIndex = slots[index];
    const action = actionIndex == null ? null : actions[actionIndex];
    const label = `${ROWS[Math.floor(index / 3)]}${COLUMNS[index % 3]}（${position}）`;
    if (!action) return `${label}：留空，保持纯绿幕。`;
    const name = action.name.trim() || `动作 ${actionIndex + 1}`;
    const note = action.note.trim();
    const angles = [];
    if (Number.isFinite(action.facingDegrees)) angles.push(`角色朝向 ${action.facingDegrees}°`);
    if (Number.isFinite(action.cameraTiltDegrees)) {
      const tilt = Number(action.cameraTiltDegrees.toFixed(2));
      if (tilt === 0) angles.push('镜头平视 0°');
      else angles.push(`镜头${tilt < 0 ? '仰视' : '俯视'} ${Math.abs(tilt)}°`);
    }
    const angleNote = angles.length ? `，动作角度：${angles.join('、')}` : '';
    return `${label}：${name}${note ? `，${note}` : ''}${angleNote}；`;
  });

  return [
    '严格参考 @视频1 的 1:1 三乘三九宫格构图、统一人物比例、水平脚底基线，以及每格的角色朝向、固定机位和完整动作轨迹。将所有角色替换为 @图片1 中的角色，禁止出现 3D 小人。保持纯绿幕背景，用细浅灰网格线分隔 9 个独立方格。镜头完全静止，各角色在自己的方格内独立动作，互不越界。',
    '【人物固定尺寸与水平对齐要求】各格人物的体型比例与像素大小完全相同并水平居中。站立和着地时脚底对齐在方格纵向 85% 处，直立身高为方格高度的 60%。弯腰、屈膝、跳跃只因姿态改变垂直占用比例，角色本体大小始终一致。',
    '【严禁道具要求】全程保持空手。画面中禁止出现杯子、水瓶、武器、箱子、石头或其他道具，所有动作仅通过肢体演绎。',
    ...lines,
  ].join('\n');
}

export function actionPromptToHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .split('\n')
    .map((line) => `<p>${line}</p>`)
    .join('');
}

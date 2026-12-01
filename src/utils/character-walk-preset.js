import { NODE_TYPES } from './constants.js';
import { branchHandle, fieldHandle, OTHERWISE_OUTPUT, PREFERRED_INPUT } from './canvas-variables.js';
import { ACTION_LIST_OPTIONS, WALK_CAMERA_OPTIONS } from './pixellab-anim.js';

const description = '上传你的角色立绘，生成九宫格动作表（9 方向走路 / JRPG 常见动作）';

function node(type, x, y, width, height, data) {
  return { id: type, type, position: { x, y }, width, height, style: { width, height }, data };
}

function edge(source, target, inputType, inputTarget, handles = {}) {
  return { source, target, ...handles, data: { inputType, inputTarget, lineStyle: 'solid' } };
}

const { inputSource, selector, pixellabAnim, actionTable, gridCutStudio, frameEditor } = NODE_TYPES;

export const CHARACTER_WALK_PRESET = {
  id: 'builtin-character-walk9',
  name: '九宫格动作生成',
  description,
  builtin: true,
  createGroup: true,
  nodes: [
    node(inputSource, 0, 0, 340, 320, {
      instructions: description,
      inputFields: [
        { id: 'character', label: '角色图', type: 'image', value: '' },
        { id: 'view', label: '游戏视角', type: 'select', value: '', options: WALK_CAMERA_OPTIONS },
        { id: 'actionList', label: '动作列表', type: 'select', value: 'walk9x9', options: ACTION_LIST_OPTIONS },
      ],
    }),
    node(selector, 430, 0, 300, 230, {
      selectorField: { label: '覆盖游戏视角', type: 'select', value: '', options: WALK_CAMERA_OPTIONS },
    }),
    node(pixellabAnim, 830, 0, 300, 230, { animPreset: 'walk9x9', title: '动作模板预览 · walk9x9' }),
    node(actionTable, 830, 340, 410, 540, { actionTemplate: '3x3', requireCharacterImage: true }),
    node(gridCutStudio, 1330, 340, 300, 330, { editorState: { states: { f0: { rows: 3, cols: 3, cellInset: 4 } } } }),
    node(frameEditor, 1720, 340, 300, 320, { subtitle: '去绿幕并导出精灵图' }),
  ],
  edges: [
    edge(inputSource, selector, 'text', 'value', { sourceHandle: fieldHandle('view'), targetHandle: PREFERRED_INPUT }),
    edge(inputSource, actionTable, 'image', 'images', { sourceHandle: fieldHandle('character') }),
    edge(inputSource, pixellabAnim, 'text', 'actionList', { sourceHandle: fieldHandle('actionList'), targetHandle: PREFERRED_INPUT }),
    ...WALK_CAMERA_OPTIONS.map(({ value }) => edge(selector, pixellabAnim, 'text', 'cameraTilt', { sourceHandle: branchHandle(value) })),
    edge(selector, pixellabAnim, 'text', 'cameraTilt', { sourceHandle: OTHERWISE_OUTPUT }),
    edge(pixellabAnim, actionTable, 'video', 'videos', { sourceHandle: 'source-bottom', targetHandle: 'target-top' }),
    edge(actionTable, gridCutStudio, 'video', 'videos'),
    edge(gridCutStudio, frameEditor, 'video', 'videos'),
  ],
  groups: [],
};

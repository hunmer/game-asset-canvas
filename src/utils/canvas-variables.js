import { NODE_TYPES } from './constants.js';

export const VARIABLE_TYPES = {
  text: '文本', select: '下拉选项', image: '图片', video: '视频', audio: '音频',
};

export const PREFERRED_INPUT = 'preferred';
export const OTHERWISE_OUTPUT = 'otherwise';
export const fieldHandle = (id) => `variable-${id}`;
export const branchHandle = (value) => `case-${encodeURIComponent(value)}`;
export const variableInputType = (type) => type === 'select' ? 'text' : type || 'text';
export const isVariableNode = (node) => node?.type === NODE_TYPES.inputSource || node?.type === NODE_TYPES.selector;

export function getSourceVariable(node, handle) {
  const fields = node?.data?.inputFields || [];
  return handle ? fields.find((field) => fieldHandle(field.id) === handle) : fields.length === 1 ? fields[0] : undefined;
}

export function inputSourceGroupImage(data, field) {
  return field.type === 'image' ? data.groupAssetInputUrls?.[0] : undefined;
}

export function selectorBranch(field, text) {
  const match = field?.options?.find((option) => option.value === text);
  return match ? branchHandle(match.value) : OTHERWISE_OUTPUT;
}

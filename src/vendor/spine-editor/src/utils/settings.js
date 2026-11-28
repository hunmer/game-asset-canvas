/**
 * 设置常量（应用侧副本）——ReskinPanel 只需要 DEFAULT_EDIT_IMAGE_MODELS。
 * 宿主会在 spine:init 里传入实际 settings.editImageModels 覆盖此默认列表。
 */

const BUILTIN_MODEL_VALUES = [
  'gpt-image-2',
  'gpt-image-2.5',
  'gpt-image-2.5-sunburst',
  'gpt-image-2.5-flare',
  'gpt-image-2.6-sunburst',
  'gpt-image-2.6-flare',
  'dall-e-3',
  'dall-e-2',
  'jimeng-5.0',
  'jimeng-4.6',
  'jimeng-4.5',
  'jimeng-4.1',
  'qwen-image-2.0-pro',
  'qwen-image-2.0',
  'wanx2.1-t2i-turbo',
  'flux-pro',
  'kling-v2',
];

export const DEFAULT_EDIT_IMAGE_MODELS = [...BUILTIN_MODEL_VALUES];

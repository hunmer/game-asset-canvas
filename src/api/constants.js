export const VALID_NODE_TYPES = [
  'text', 'storyboard', 'textToImage', 'imageToImage', 'editImage', 'imageDisplay', 'imageProcess',
  'ipSpriteMerge', 'gridStitchStudio', 'gridCutStudio', 'ipPixelDownscale', 'tachiSnap',
  'ipEnhance', 'ipCompress', 'pixelEditor', 'imageSplitter',
  'promptReverse', 'textToVoice', 'videoGenerator', 'imageCompare',
  'depthExtract', 'pixelBuilding', 'pixelFx', 'lpcCharacter', 'characterStage', 'pixellabAnim', 'pixelAtlasSearch', 'directorDesk', 'photopea', 'liteCanvas', 'pixelLighter', 'spriteStack', 'workflowRunner', 'spineEditor',
  'imageDenoise',
  'pixelIconSearch',
  'videoDisplay', 'audioDisplay', 'frameEditor', 'maskPaint',
  'spriteTurntable',
  // 图库六库合并为 galleryLibrary（素材图库，data.library 选库）；旧 6 个单库类型已删除（不做存量迁移）
  'galleryLibrary', 'uiPrototype', 'note',
];

export const NODE_LABELS = {
  text: '文字', storyboard: '分镜创作', textToImage: '文字生成图片', imageToImage: '图生图', editImage: '图生图',
  imageDisplay: '图片展示', imageProcess: '图像处理',
  ipSpriteMerge: '网格拼接（旧版）', gridStitchStudio: '网格拼接', gridCutStudio: '网格拆分', ipPixelDownscale: '像素画降采样', tachiSnap: '完美像素',
  ipEnhance: '图片放大', ipCompress: '图片压缩', pixelEditor: '像素编辑器',
  imageSplitter: '图片拆分器', promptReverse: '反推提示词', textToVoice: '生成配音',
  videoGenerator: '生成视频', imageCompare: '图片对比', depthExtract: '提取深度图',
  pixelAtlasSearch: '像素工作室', pixelIconSearch: '像素图标搜索', imageDenoise: '图片去噪', pixelBuilding: '建筑素材生成', pixelFx: '像素特效', lpcCharacter: '角色素材生成', characterStage: '角色舞台', pixellabAnim: '动作模板预览',
  directorDesk: '3D导演台', photopea: '在线PS', liteCanvas: '图片编辑器', pixelLighter: '像素打光', spriteStack: '精灵堆叠', workflowRunner: '执行工作流', spineEditor: '骨骼编辑器',
  videoDisplay: '视频展示', audioDisplay: '音频展示', frameEditor: '帧编辑器',
  spriteTurntable: '立绘转台',
  maskPaint: '蒙版绘制', galleryLibrary: '素材图库', uiPrototype: 'UI原型绘制', note: '便签',
};

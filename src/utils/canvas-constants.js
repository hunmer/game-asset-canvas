/**
 * Canvas 专用常量与纯函数（从 Canvas.jsx 抽出）。
 *
 * 包括：节点类型→渲染组件映射、右键/落空菜单节点清单、默认尺寸、
 * 各节点初始 data、面板布局常量、tags 去重。
 *
 * 注意：NODE_COMPONENTS import 所有节点组件，本文件是 Canvas 的「依赖聚合点」。
 */
import {
  NODE_TYPES, NODE_TYPE_TO_PROCESSOR, defaultProcessorParams, isImageProcessNodeType,
  DEPTH_TASK_BY_TYPE, DEPTH_ENGINE_PARAMS, defaultDepthEngineParams,
} from './constants';
import { createClearedNodeData as buildClearedNodeData } from './node-state-clear.js';

import TextToImageNode, { PARAMS_SCHEMA as TEXT_TO_IMAGE_PARAMS } from '../components/nodes/TextToImageNode';
import EditImageNode, { PARAMS_SCHEMA as EDIT_IMAGE_PARAMS } from '../components/nodes/EditImageNode';
import ImageDisplayNode from '../components/nodes/ImageDisplayNode';
import ImageProcessNode from '../components/nodes/ImageProcessNode';
import CropNode from '../components/nodes/CropNode';
import PixelEditorNode from '../components/nodes/PixelEditorNode';
import ImageSplitterNode from '../components/nodes/ImageSplitterNode';
import SpriteStudioNode from '../components/nodes/SpriteStudioNode';
import PromptReverseNode from '../components/nodes/PromptReverseNode';
import TextToVoiceNode, { PARAMS_SCHEMA as TEXT_TO_VOICE_PARAMS } from '../components/nodes/TextToVoiceNode';
import VideoGeneratorNode, { PARAMS_SCHEMA as VIDEO_GENERATOR_PARAMS } from '../components/nodes/VideoGeneratorNode';
import ImageCompareNode from '../components/nodes/ImageCompareNode';
import DepthEngineNode from '../components/nodes/DepthEngineNode';
import PixelBuildingNode, { PARAMS_SCHEMA as PIXEL_BUILDING_PARAMS } from '../components/nodes/PixelBuildingNode';
import PixelFxNode, { PARAMS_SCHEMA as PIXEL_FX_PARAMS } from '../components/nodes/PixelFxNode';
import LpcCharacterNode from '../components/nodes/LpcCharacterNode';
import CharacterStageNode from '../components/nodes/CharacterStageNode';
import PixellabAnimNode, { PARAMS_SCHEMA as PIXELLAB_ANIM_PARAMS } from '../components/nodes/PixellabAnimNode';
import ActionTableNode from '../components/nodes/ActionTableNode';
import DirectorDeskNode from '../components/nodes/DirectorDeskNode';
import CampBuilderNode from '../components/nodes/CampBuilderNode';
import UiPrototypeNode from '../components/nodes/UiPrototypeNode';
import PhotopeaNode from '../components/nodes/PhotopeaNode';
import LiteCanvasNode from '../components/nodes/LiteCanvasNode';
import GridStitchStudioNode from '../components/nodes/GridStitchStudioNode';
import GridCutStudioNode from '../components/nodes/GridCutStudioNode';
import TachiSnapNode from '../components/nodes/TachiSnapNode';
import PixelLighterNode from '../components/nodes/PixelLighterNode';
import SpriteStackNode from '../components/nodes/SpriteStackNode';
import WorkflowRunnerNode, { PARAMS_SCHEMA as WORKFLOW_RUNNER_PARAMS } from '../components/nodes/WorkflowRunnerNode';
import SpineEditorNode from '../components/nodes/SpineEditorNode';
import VideoDisplayNode from '../components/nodes/VideoDisplayNode';
import FrameEditorNode from '../components/nodes/FrameEditorNode';
import SpriteTurntableNode from '../components/nodes/SpriteTurntableNode';
import MaskPaintNode from '../components/nodes/MaskPaintNode';
import NoteNode from '../components/nodes/NoteNode';
import TextNode from '../components/nodes/TextNode';
import { InputSourceNode, SelectorNode } from '../components/nodes/VariableNodes';
import StoryboardNode from '../components/nodes/StoryboardNode';
import AudioDisplayNode from '../components/nodes/AudioDisplayNode';
import TesseraStudioNode from '../components/nodes/TesseraStudioNode';
import PixelAtlasSearchNode from '../components/nodes/PixelAtlasSearchNode';
import ImageDenoiseNode from '../components/nodes/ImageDenoiseNode';
import GalleryLibraryNode from '../components/nodes/GalleryLibraryNode';

// 节点类型 -> 渲染组件
export const NODE_COMPONENTS = {
  [NODE_TYPES.text]: TextNode,
  [NODE_TYPES.inputSource]: InputSourceNode,
  [NODE_TYPES.selector]: SelectorNode,
  [NODE_TYPES.storyboard]: StoryboardNode,
  [NODE_TYPES.textToImage]: TextToImageNode,
  [NODE_TYPES.editImage]: EditImageNode,
  [NODE_TYPES.imageDisplay]: ImageDisplayNode,
  [NODE_TYPES.imageProcess]: ImageProcessNode,
  // 拆分后的图像处理节点全部复用 ImageProcessNode（按 nodeType 反查 processorId）
  // （ipGifSplit/ipGifMerge/ipChromaKey 已下线，GIF 拆帧并入帧编辑器，抠图用 cutout；
  //   ipSpriteSplit/Sheet 拆分已下线，并入图片拆分器的精灵图模式；
  //   ipPixelDownscale/像素画降采样已下线）
  [NODE_TYPES.ipSpriteMerge]: ImageProcessNode,
  // Depth Anything Web 节点：iframe 本地引擎三合一（深度图/放大/压缩）。
  // 三个独立引擎节点（共用 vendor/depth-anything-web iframe：ipEnhance=upscale / ipCompress=compress / depthExtract=depth）
  [NODE_TYPES.ipEnhance]: DepthEngineNode,
  [NODE_TYPES.ipCompress]: DepthEngineNode,
  [NODE_TYPES.depthExtract]: DepthEngineNode,
  // 裁切节点用按钮式 CropNode：点按钮打开可视化裁切对话框（不在节点面板摆参数表）
  [NODE_TYPES.ipCrop]: CropNode,
  [NODE_TYPES.pixelEditor]: PixelEditorNode,
  [NODE_TYPES.imageSplitter]: ImageSplitterNode,
  [NODE_TYPES.spriteStudio]: SpriteStudioNode,
  [NODE_TYPES.promptReverse]: PromptReverseNode,
  [NODE_TYPES.textToVoice]: TextToVoiceNode,
  [NODE_TYPES.videoGenerator]: VideoGeneratorNode,
  [NODE_TYPES.imageCompare]: ImageCompareNode,
  [NODE_TYPES.pixelAtlasSearch]: TesseraStudioNode,
  [NODE_TYPES.pixelIconSearch]: PixelAtlasSearchNode,
  [NODE_TYPES.imageDenoise]: ImageDenoiseNode,
  [NODE_TYPES.pixelBuilding]: PixelBuildingNode,
  [NODE_TYPES.pixelFx]: PixelFxNode,
  [NODE_TYPES.lpcCharacter]: LpcCharacterNode,
  [NODE_TYPES.characterStage]: CharacterStageNode,
  [NODE_TYPES.pixellabAnim]: PixellabAnimNode,
  [NODE_TYPES.actionTable]: ActionTableNode,
  [NODE_TYPES.directorDesk]: DirectorDeskNode,
  [NODE_TYPES.campBuilder]: CampBuilderNode,
  [NODE_TYPES.photopea]: PhotopeaNode,
  [NODE_TYPES.liteCanvas]: LiteCanvasNode,
  [NODE_TYPES.gridStitchStudio]: GridStitchStudioNode,
  [NODE_TYPES.gridCutStudio]: GridCutStudioNode,
  [NODE_TYPES.tachiSnap]: TachiSnapNode,
  [NODE_TYPES.pixelLighter]: PixelLighterNode,
  [NODE_TYPES.spriteStack]: SpriteStackNode,
  [NODE_TYPES.workflowRunner]: WorkflowRunnerNode,
  [NODE_TYPES.spineEditor]: SpineEditorNode,
  [NODE_TYPES.videoDisplay]: VideoDisplayNode,
  [NODE_TYPES.audioDisplay]: AudioDisplayNode,
  // 图库节点：合并类型 galleryLibrary（六库合一，弹窗内切库；旧 6 单库类型已删除）
  [NODE_TYPES.galleryLibrary]: GalleryLibraryNode,
  [NODE_TYPES.uiPrototype]: UiPrototypeNode,
  // 视频编辑器节点已彻底移除（无迁移兼容；旧画布残留 videoEditor 按未知类型渲染 ReactFlow 默认节点）
  [NODE_TYPES.frameEditor]: FrameEditorNode,
  // 立绘转台：参考图→360°环绕视频→帧编辑器抠绿幕→转台角色列表→输出转身帧
  [NODE_TYPES.spriteTurntable]: SpriteTurntableNode,
  [NODE_TYPES.maskPaint]: MaskPaintNode,
  [NODE_TYPES.note]: NoteNode,
};

// 节点类型 -> 参数 schema 映射（agent 通过 get_node_params 读取；text 连线目标解析也读它）。
// 大多数条目是「agent 可调枚举参数」的生成类节点；其余节点不在此映射，get_node_params 返回空 + 说明。
// schema 定义在各节点组件的 PARAMS_SCHEMA export，options 直接引用 constants 的 OPTIONS（单一数据源）。
export const NODE_PARAMS_SCHEMA = {
  [NODE_TYPES.textToImage]: TEXT_TO_IMAGE_PARAMS,
  [NODE_TYPES.editImage]: EDIT_IMAGE_PARAMS,
  [NODE_TYPES.textToVoice]: TEXT_TO_VOICE_PARAMS,
  [NODE_TYPES.videoGenerator]: VIDEO_GENERATOR_PARAMS,
  [NODE_TYPES.workflowRunner]: WORKFLOW_RUNNER_PARAMS,
  [NODE_TYPES.pixelBuilding]: PIXEL_BUILDING_PARAMS,
  [NODE_TYPES.pixelFx]: PIXEL_FX_PARAMS,
  // 引擎三节点：参数表按各自任务取 DEPTH_ENGINE_PARAMS（agent get_node_params 单一数据源）
  [NODE_TYPES.ipEnhance]: DEPTH_ENGINE_PARAMS.upscale,
  [NODE_TYPES.ipCompress]: DEPTH_ENGINE_PARAMS.compress,
  [NODE_TYPES.depthExtract]: DEPTH_ENGINE_PARAMS.depth,
  // 动作模板预览：initJson 文本参数（上游 text 节点连线注入 / agent 手动写入，
  // 解析为播放器初始选择与队列，见 utils/pixellab-anim.js parsePixellabInitJson）
  [NODE_TYPES.pixellabAnim]: PIXELLAB_ANIM_PARAMS,
};

// 右键菜单 / 落空菜单的节点类型列表（唯一手工清单：right-panel ADD_ITEMS 由此派生，
// 新增节点只需在此加一项 + NODE_META/NODE_COMPONENTS 等常规注册，无需再改面板清单）。
// category 取值见 right-panel/constants.js 的 NODE_CATEGORIES（generate/image-process/edit/media/util）。
export const ADD_NODE_ITEMS = [
  { type: NODE_TYPES.text, category: 'util' },
  { type: NODE_TYPES.inputSource, category: 'util' },
  { type: NODE_TYPES.selector, category: 'util' },
  { type: NODE_TYPES.storyboard, category: 'generate' },
  { type: NODE_TYPES.textToImage, category: 'generate' },
  { type: NODE_TYPES.editImage, category: 'generate' },
  { type: NODE_TYPES.pixelAtlasSearch, category: 'util' },
  { type: NODE_TYPES.pixelIconSearch, category: 'util' },
  { type: NODE_TYPES.imageDenoise, category: 'image-process' },
  { type: NODE_TYPES.imageDisplay, category: 'util' },
  { type: NODE_TYPES.galleryLibrary, category: 'util' },
  { type: NODE_TYPES.audioDisplay, category: 'media' },
  // 图像处理节点（旧 ipSpriteMerge 已由 gridStitchStudio 网格拼接工作台取代）
  { type: NODE_TYPES.gridStitchStudio, category: 'image-process' },
  { type: NODE_TYPES.gridCutStudio, category: 'image-process' },
  { type: NODE_TYPES.tachiSnap, category: 'image-process' },
  { type: NODE_TYPES.ipEnhance, category: 'image-process' },
  { type: NODE_TYPES.ipCompress, category: 'image-process' },
  { type: NODE_TYPES.depthExtract, category: 'image-process' },
  { type: NODE_TYPES.ipCrop, category: 'image-process' },
  { type: NODE_TYPES.pixelEditor, category: 'edit' },
  { type: NODE_TYPES.imageSplitter, category: 'util' },
  { type: NODE_TYPES.promptReverse, category: 'edit' },
  { type: NODE_TYPES.textToVoice, category: 'media' },
  { type: NODE_TYPES.videoGenerator, category: 'media' },
  { type: NODE_TYPES.imageCompare, category: 'util' },
  { type: NODE_TYPES.pixelBuilding, category: 'generate' },
  { type: NODE_TYPES.pixelFx, category: 'generate' },
  { type: NODE_TYPES.lpcCharacter, category: 'generate' },
  { type: NODE_TYPES.characterStage, category: 'util' },
  { type: NODE_TYPES.spriteStudio, category: 'generate' },
  { type: NODE_TYPES.pixellabAnim, category: 'generate' },
  { type: NODE_TYPES.directorDesk, category: 'edit' },
  { type: NODE_TYPES.campBuilder, category: 'edit' },
  { type: NODE_TYPES.uiPrototype, category: 'edit' },
  { type: NODE_TYPES.photopea, category: 'edit' },
  { type: NODE_TYPES.liteCanvas, category: 'edit' },
  { type: NODE_TYPES.pixelLighter, category: 'edit' },
  { type: NODE_TYPES.spriteStack, category: 'edit' },
  { type: NODE_TYPES.maskPaint, category: 'edit' },
  { type: NODE_TYPES.workflowRunner, category: 'util' },
  { type: NODE_TYPES.spineEditor, category: 'edit' },
  { type: NODE_TYPES.videoDisplay, category: 'media' },
  { type: NODE_TYPES.frameEditor, category: 'media' },
  { type: NODE_TYPES.spriteTurntable, category: 'media' },
  { type: NODE_TYPES.note, category: 'util' },
];

// 各节点默认尺寸（NodeResizer 需要节点有显式 width/height）
export const DEFAULT_SIZE = {
  [NODE_TYPES.text]: { w: 420, h: 360 },
  [NODE_TYPES.inputSource]: { w: 340, h: 300 },
  [NODE_TYPES.selector]: { w: 300, h: 270 },
  [NODE_TYPES.storyboard]: { w: 520, h: 720 },
  [NODE_TYPES.note]: { w: 200, h: 120 },
  [NODE_TYPES.imageDisplay]: { w: 260, h: 240 },
  [NODE_TYPES.pixelEditor]: { w: 300, h: 260 },
  [NODE_TYPES.imageSplitter]: { w: 290, h: 240 },
  [NODE_TYPES.spriteStudio]: { w: 300, h: 330 },
  [NODE_TYPES.promptReverse]: { w: 320, h: 280 },
  [NODE_TYPES.videoGenerator]: { w: 300, h: 320 },
  [NODE_TYPES.ipEnhance]: { w: 300, h: 460 },
  [NODE_TYPES.ipCompress]: { w: 300, h: 460 },
  [NODE_TYPES.depthExtract]: { w: 300, h: 460 },
  [NODE_TYPES.pixelAtlasSearch]: { w: 320, h: 520 },
  [NODE_TYPES.pixelIconSearch]: { w: 360, h: 420 },
  [NODE_TYPES.imageDenoise]: { w: 380, h: 640 },
  [NODE_TYPES.pixelBuilding]: { w: 290, h: 190 },
  [NODE_TYPES.pixelFx]: { w: 290, h: 190 },
  [NODE_TYPES.lpcCharacter]: { w: 290, h: 190 },
  [NODE_TYPES.characterStage]: { w: 290, h: 190 },
  [NODE_TYPES.pixellabAnim]: { w: 290, h: 190 },
  [NODE_TYPES.actionTable]: { w: 410, h: 570 },
  [NODE_TYPES.directorDesk]: { w: 300, h: 260 },
  [NODE_TYPES.campBuilder]: { w: 300, h: 260 },
  [NODE_TYPES.uiPrototype]: { w: 300, h: 240 },
  [NODE_TYPES.photopea]: { w: 300, h: 260 },
  [NODE_TYPES.liteCanvas]: { w: 300, h: 260 },
  [NODE_TYPES.gridStitchStudio]: { w: 300, h: 260 },
  [NODE_TYPES.gridCutStudio]: { w: 300, h: 220 },
  [NODE_TYPES.tachiSnap]: { w: 300, h: 220 },
  [NODE_TYPES.pixelLighter]: { w: 300, h: 260 },
  [NODE_TYPES.spriteStack]: { w: 320, h: 560 },
  [NODE_TYPES.workflowRunner]: { w: 320, h: 340 },
  [NODE_TYPES.spineEditor]: { w: 300, h: 260 },
  [NODE_TYPES.videoDisplay]: { w: 320, h: 240 },
  [NODE_TYPES.audioDisplay]: { w: 320, h: 160 },
  [NODE_TYPES.frameEditor]: { w: 300, h: 320 },
  [NODE_TYPES.spriteTurntable]: { w: 300, h: 330 },
  [NODE_TYPES.maskPaint]: { w: 300, h: 240 },
  [NODE_TYPES.galleryLibrary]: { w: 300, h: 340 },
  default: { w: 290, h: 240 },
};

// 默认面板布局（react-resizable-panels@4: Layout = { [panelId]: percentage }）
export const PANEL_ID_MAIN = 'canvas-main';
export const PANEL_ID_RIGHT = 'canvas-right';
export const DEFAULT_PANEL_LAYOUT = { [PANEL_ID_MAIN]: 72, [PANEL_ID_RIGHT]: 28 };

// 画布图片拖拽协议：历史记录/素材库的图片缩略图拖到画布时写入此 MIME（payload 为 {urls:string[]} JSON）。
// 画布 handleDrop 识别后，在落点按图片 URL 批量创建 imageDisplay 节点。
// 与素材库内部移动协议（AssetLibrary 内的 'application/x-asset-move'）互不干扰。
export const CANVAS_DROP_MIME = 'application/x-canvas-drop-images';

// 节点内/弹窗内图片列表「拖拽排序」互斥标记：写入此 MIME 表示当前在列表内排序，
// 画布 handleDrop 见此标记直接 return，不创建节点（防止松手落画布误建 imageDisplay）。
// 与 CANVAS_DROP_MIME（建节点）方向相反——本标记是「抑制建节点」。
export const IMAGE_REORDER_MIME = 'application/x-image-reorder';

// 节点预设拖拽协议：右侧「节点预设库」tab 的卡片拖到画布时写入此 MIME，
// payload 为预设 id 字符串。画布 handleDrop 识别后实例化整个预设（多节点+连线+分组）。
export const NODE_PRESET_MIME = 'application/x-node-preset';

// tags 去重保序（图片展示节点 data.tags 用）
export function dedupeTags(tags) {
  const seen = new Set();
  const out = [];
  for (const t of tags || []) {
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

// 每种节点的初始 data
export function initialData(type) {
  if (type === NODE_TYPES.text) return { output: { text: '' } };
  if (type === NODE_TYPES.storyboard) return {
    status: 'idle',
    sourceText: '',
    scenes: [],
    params: {
      textToImage: { model: 'gpt-image-2', aspect: '16:9', size: '1k', count: 1, concurrency: 1 },
      editImage: { model: 'gpt-image-2', aspect: '16:9', size: '1k', count: 1, concurrency: 1 },
      video: { model: 'jimeng-video-3.0', aspect: '16:9', quality: '720', duration: '5', count: 1, concurrency: 1 },
      voice: { model: 'fish-audio', voiceId: '', count: 1, concurrency: 1 },
    },
  };
  if (type === NODE_TYPES.note) return { text: '' };
  if (type === NODE_TYPES.inputSource) return { inputFields: [] };
  if (type === NODE_TYPES.selector) return { selectorField: { type: 'text', value: '' } };
  if (type === NODE_TYPES.imageDisplay) return { images: [], source: '' };
  if (type === NODE_TYPES.videoDisplay) return { videos: [], source: '' };
  if (type === NODE_TYPES.audioDisplay) return { audios: [], source: '' };
  if (type === NODE_TYPES.frameEditor) {
    // 帧编辑器（FrameStudio）：对话框入口 + 导出到节点产出
    // （图片 → output.images，视频 → output.videos，归档等其它文件 → exportFiles）
    return { status: 'idle', output: { images: [], videos: [] }, exportFiles: [] };
  }
  if (type === NODE_TYPES.spriteTurntable) {
    // 立绘转台：参考图（连线派生 + uploadedImages）→ 360° 环绕视频（弹表单调视频生成）
    // → 帧编辑器抠绿幕 → 透明帧注入转台角色列表 → 输出单角色转身帧
    // editorState：{ characters, frameStates, settings }（关闭编辑器时回写，重开恢复）
    return { status: 'idle', output: { images: [] }, uploadedImages: [], upstreamOrder: [], editorState: undefined };
  }
  if (type === NODE_TYPES.imageProcess) {
    return {
      status: 'idle',
      output: { images: [] },
      uploadedImages: [],
      params: { processor: 'crop', processorParams: defaultProcessorParams('crop') },
    };
  }
  // 引擎节点（ipEnhance/ipCompress/depthExtract）：vendor/depth-anything-web iframe 本地推理。
  // 必须先于 isImageProcessNodeType 判断——三个类型已不再走 processor 路径。
  const engineTask = DEPTH_TASK_BY_TYPE[type];
  if (engineTask) {
    // params 直接平铺 DEPTH_ENGINE_PARAMS[task] 定义的键（无 mode 字段——任务由节点类型固定）
    return {
      status: 'idle',
      output: { images: [] },
      uploadedImages: [],
      upstreamOrder: [],
      params: defaultDepthEngineParams(engineTask),
    };
  }
  // 拆分后的图像处理节点：按 nodeType 反查 processorId 生成初始 params
  if (isImageProcessNodeType(type)) {
    const processorId = NODE_TYPE_TO_PROCESSOR[type];
    return {
      status: 'idle',
      output: { images: [] },
      uploadedImages: [],
      upstreamOrder: [],
      params: { processor: processorId, processorParams: defaultProcessorParams(processorId) },
    };
  }
  if (type === NODE_TYPES.pixelEditor) {
    return { status: 'idle', output: { images: [] }, uploadedImages: [] };
  }
  if (type === NODE_TYPES.imageSplitter) {
    return { status: 'idle', output: { images: [] }, uploadedImages: [] };
  }
  if (type === NODE_TYPES.spriteStudio) {
    // 精灵工作台：编辑器草稿 editorState 随节点持久化，产出由编辑器「应用到画布」写入
    return { status: 'idle', output: { images: [] }, uploadedImages: [] };
  }
  if (type === NODE_TYPES.promptReverse) {
    // 反推提示词：多图输入，产出是文本（output.text）
    return {
      status: 'idle',
      output: { text: '' },
      uploadedImages: [],
      upstreamOrder: [],
      statusMsg: '',
    };
  }
  if (type === NODE_TYPES.imageCompare) {
    // 双槽位：first/second 各自独立支持上传 + 连线首张；连线图统一进 data.images（按序分槽位）
    return { status: 'idle', first: { uploadedImages: [] }, second: { uploadedImages: [] } };
  }
  if (type === NODE_TYPES.pixelAtlasSearch) {
    // 像素工作室（Tessera）：无表单，产出由编辑器 iframe 导出追加
    return { status: 'idle', output: { images: [] } };
  }
  if (type === NODE_TYPES.pixelIconSearch) {
    // 像素图标搜索：无表单，图标库对话框内浏览/搜索/多选导出
    return { status: 'idle', output: { images: [] } };
  }
  if (type === NODE_TYPES.imageDenoise) {
    // 图片去噪节点：uploadedImages 持久化用户上传；images/upstreamOrder 由上游派生
    return { status: 'idle', output: { images: [] }, uploadedImages: [], upstreamOrder: [], params: { preset: 'recommended', down: 60, l0: 0.001 } };
  }
  if (type === NODE_TYPES.pixelBuilding) {
    // 建筑素材生成节点：本地参数化像素建筑（风格/类型/种子/视角），产出多方向俯视图
    return {
      status: 'idle',
      output: { images: [] },
      params: {
        styleId: 'jiangnan',
        typeId: 'house',
        look: '0',
        floors: '',
        shapeSeed: 60421,
        detailSeed: 101,
        appearanceSeed: 101,
        directionCount: '4',
        pitch: 45,
        size: '512',
        outline: '0',
        transparent: true,
      },
    };
  }
  if (type === NODE_TYPES.pixelFx) {
    // 像素特效节点：本地代码驱动特效渲染（vendor pixelfx-studio 279 特效），产出帧序列/图集/GIF
    return {
      status: 'idle',
      output: { images: [] },
      params: {
        category: 'fire',
        effectId: 'fire/torch',
        bg: 'none',
        actor: 'auto',
        scale: '2',
        seed: '',
        palette: '',
        maxFrames: 60,
        outputMode: 'frames',
      },
    };
  }
  if (type === NODE_TYPES.lpcCharacter) {
    // 角色素材生成：LPC 精灵表工坊（纯对话框节点，部件选择在工坊内完成）
    return { status: 'idle', output: { images: [] } };
  }
  if (type === NODE_TYPES.characterStage) {
    // 角色舞台：SpriteStage 测试台（vendor/spritestage iframe 壳节点），
    // 上传/上游精灵表载入舞台实测动作；编辑草稿（网格/动作/舞台配置/素材身份/背景）存 editorState，重开恢复
    return { status: 'idle', output: { images: [] }, uploadedImages: [], upstreamOrder: [] };
  }
  if (type === NODE_TYPES.actionTable) {
    return { status: 'idle', actionTemplate: '3x3', actions: [], output: { videos: [] } };
  }
  if (type === NODE_TYPES.pixellabAnim) {
    // 动作模板预览：纯对话框节点（预览在对话框内完成，「导入到画布」写入 images/videos 产出）。
    // params.initJson 是文本连线初始化参数（无连线时手动回退值，旧节点容错 params?.initJson ?? ''）
    return { status: 'idle', output: { images: [], videos: [] }, params: { initJson: '' } };
  }
  if (type === NODE_TYPES.textToVoice) {
    return { status: 'idle', output: { audio: null }, params: { prompt: '', model: 'fish-audio', voiceId: '' } };
  }
  if (type === NODE_TYPES.directorDesk) {
    // 3D导演台：可选全景图输入 + 截图产出
    return { status: 'idle', output: { images: [] }, uploadedImages: [], upstreamOrder: [] };
  }
  if (type === NODE_TYPES.campBuilder) {
    // 场景搭建器：可选参考图输入 + 多工作区文档持久化（campLayout v2）+ 场景 PNG 导出产出
    return { status: 'idle', output: { images: [] }, uploadedImages: [], upstreamOrder: [], campLayout: null };
  }
  if (type === NODE_TYPES.uiPrototype) {
    // UI原型绘制：多页面原型工程（protoData 持久化）+ 每页 PNG 导出产出
    return { status: 'idle', output: { images: [] }, protoData: null };
  }
  if (type === NODE_TYPES.photopea) {
    // 在线PS（Photopea）：可选图输入 + 导出图产出
    return { status: 'idle', output: { images: [] }, uploadedImages: [], upstreamOrder: [] };
  }
  if (type === NODE_TYPES.liteCanvas) {
    // 图片编辑器（LiteCanvas）：多图输入标签页编辑 + 多图导出产出
    return { status: 'idle', output: { images: [] }, uploadedImages: [], upstreamOrder: [] };
  }
  if (type === NODE_TYPES.gridStitchStudio) {
    // 网格拼接工作台（GridStitchStudio）：多图输入整批载入为拼接帧 + 拼接图集导出产出
    return { status: 'idle', output: { images: [] }, uploadedImages: [], upstreamOrder: [] };
  }
  if (type === NODE_TYPES.gridCutStudio) {
    // 网格拆分（GridCutStudio）：多文件标签页独立编辑 + 全部切片导出产出
    // editorState：编辑器内每文件独立编辑态（关闭时回写，重开恢复）
    return { status: 'idle', output: { images: [] }, uploadedMedia: [], upstreamOrder: [], editorState: undefined };
  }
  if (type === NODE_TYPES.tachiSnap) {
    // 完美像素（TachiSnapStudio）：上游图注入编辑器 + WASM 批量处理导出产出
    // 节点本体无上传表单（素材在编辑器内上传，不持久化）；
    // editorState：模式/参数/素材身份快照（关闭时回写，重开恢复参数）
    return { status: 'idle', output: { images: [] }, upstreamOrder: [], editorState: undefined };
  }
  if (type === NODE_TYPES.pixelLighter) {
    // 像素打光（Pixel Art Lighter）：输入图作 albedo，生成法线/Light Mask 贴图导出
    return { status: 'idle', output: { images: [] }, uploadedImages: [], upstreamOrder: [] };
  }
  if (type === NODE_TYPES.spriteStack) {
    // 精灵堆叠（sprite-stacking）：四视图 → 切片 → 透明旋转 WebM（output.videos）+ 切片条/检查图
    return { status: 'idle', output: { videos: [], images: [] }, uploadedImages: [], upstreamOrder: [] };
  }
  if (type === NODE_TYPES.maskPaint) {
    // 蒙版绘制：fabric 画笔/套索/矩形选区，产出黑白蒙版图供 edit_image 等消费
    // paintData 持久化每图蒙版笔触快照（遵守 handoff 约束 #15：业务数据存节点 data）
    return {
      status: 'idle',
      output: { images: [] },
      uploadedImages: [],
      upstreamOrder: [],
      paintData: null,
    };
  }
  if (type === NODE_TYPES.workflowRunner) {
    // 执行工作流（通用）：选工作流 + JSON 参数 → 执行 → 提取 URL 展示
    return {
      status: 'idle',
      output: { images: [] },
      params: {
        workflowId: '',
        workflowName: '',
        inputText: '{}',
        inputFields: [],
        lastTemplate: '',
        urlFieldPath: '',
        count: 1,
        concurrency: 1,
      },
    };
  }
  if (type === NODE_TYPES.spineEditor) {
    // 骨骼编辑器：上传 .skel/.atlas/.png 三件套（持久化为 http URL），
    // 打开 iframe 编辑器注入资源，导出姿势 JSON / 截图回传。
    return {
      status: 'idle',
      output: { images: [] },
      // 上传的 Spine 资源（http URL）：{ skel, atlas, png, name }
      uploadedAssets: null,
      // 导出的姿势 JSON（文本，供下游或查看）
      exportedPose: null,
    };
  }
  if (type === NODE_TYPES.videoGenerator) {
    return {
      status: 'idle',
      output: { video: null },
      uploadedImages: [],
      upstreamOrder: [],
      params: { prompt: '', model: '', aspect: '16:9', quality: '720', duration: '5' },
    };
  }
  if (type === NODE_TYPES.galleryLibrary) {
    // 合并图库节点（六库合一）：library=当前激活库 key（''=未选择），
    // browsing=每库独立浏览/选择状态 { [libraryKey]: {category,keyword,selectedIds} }，
    // output.images=跨库已选并集（应用为输出时写入）
    return { status: 'idle', library: '', browsing: {}, output: { images: [] } };
  }
  const base = { status: 'idle', output: { images: [] }, uploadedImages: [] };
  return { ...base, params: { prompt: '', model: 'gpt-image-2', aspect: '1:1', size: '1k' } };
}

// 「清空节点状态」：清运行态/编辑器恢复数据，保留用户配置（纯逻辑在 node-state-clear.js，
// 此处包装注入该类型的 initialData；入口见 useNodeCrud.handleClearNodeState / 节点更多菜单）
export function createClearedNodeData(type, data) {
  return buildClearedNodeData(data, initialData(type));
}

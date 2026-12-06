export type ActionBinding =
  | 'idle'
  | 'move_up'
  | 'move_down'
  | 'move_left'
  | 'move_right'
  | 'move_up_left'
  | 'move_up_right'
  | 'move_down_left'
  | 'move_down_right'
  | 'jump'
  | 'skill';

export type StageBackground =
  | 'grid'
  | 'checker'
  | 'solid'
  | 'arena'
  | 'studio'
  | 'image';

export type BackgroundFit = 'cover' | 'contain' | 'tile';

export interface CustomBackgroundSource {
  name: string;
  src: string;
}

export interface AtlasFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  name?: string;
}

export interface SpriteAction {
  id: string;
  name: string;
  binding: ActionBinding;
  hotkey?: string;
  startFrame: number;
  endFrame: number;
  fps?: number;
  loop: boolean;
  flipX: boolean;
}

export interface GridConfig {
  cols: number;
  rows: number;
}

export interface StageConfig {
  fps: number;
  moveSpeed: number;
  scale: number;
  background: StageBackground;
  backgroundFit: BackgroundFit;
  pixelated: boolean;
  autoFlipX: boolean;
  showGridOverlay: boolean;
  showOrigin: boolean;
  /** 是否绘制人物脚底阴影（旧快照缺省视为 true，与旧版一致） */
  showFootShadow: boolean;
  /** 脚底水平线：脚底在帧内的相对高度 0(顶)–1(底)；旧快照缺省 0.92 对齐旧版固定阴影位置 */
  footLineY: number;
}

export interface SpriteSheetSource {
  name: string;
  src: string;
  width: number;
  height: number;
  presetUrl?: string;
  /** Optional explicit frame rectangles from Godot .tres / Unity .meta / Atlas JSON */
  atlasFrames?: AtlasFrame[];
  sourceFormat?: 'image' | 'godot' | 'unity' | 'atlas' | 'builtin';
}

export interface StageRuntimeState {
  x: number;
  y: number;
  z: number;
  vz: number;
  currentActionId: string | null;
  activeSkillId: string | null;
  frameIndex: number;
  frameTimerMs: number;
  flipX: boolean;
  facing: 'down' | 'up' | 'left' | 'right';
  isMoving: boolean;
  manualPreviewFrame: number | null;
  /** Click-to-walk target on the stage (CSS pixels, same space as x/y). Keyboard input cancels it. */
  moveTarget: { x: number; y: number } | null;
  /** 试播循环目标动作（侧边动作列表 / 底部播放按钮触发）：以最高优先级钉住该动作循环播放，末帧驻留 2s 后重播；键盘/点击等交互置回 null */
  previewLoopActionId: string | null;
}

export interface ParsedAssetPack {
  format: 'godot' | 'unity' | 'atlas';
  name: string;
  atlasFrames: AtlasFrame[];
  actions: SpriteAction[];
  inferredGrid?: GridConfig;
  referencedTextureName?: string;
}

export interface StagePreset {
  id: string;
  name: string;
  grid: GridConfig;
  actions: SpriteAction[];
  config: StageConfig;
  updatedAt: number;
}

export interface PersistedWorkspaceState {
  grid: GridConfig;
  actions: SpriteAction[];
  config: StageConfig;
}

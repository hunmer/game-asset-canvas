import type { FxMeta, FxModule } from "@fx/core/index.js";

export interface FxEntry {
  id: string;
  cat: string;
  name: string;
  mod: FxModule & { meta: FxMeta };
  meta: FxMeta;
  isScreen: boolean;
  hasAct: boolean;
  source?: "local" | "store" | "external";
  sourceId?: string;
  sourceName?: string;
  sourceUrl?: string;
  rawCode?: string;
  author?: string;
}

export interface EffectGroup {
  id: string;
  name: string;
  label: string;
  blurb?: string;
  list: FxEntry[];
}

export interface GlobalParams {
  hue: number;      // -180..180 deg
  sat: number;      // -1..1
  light: number;    // -1..1
  contrast: number; // -1..1
  angle: number;    // -180..180 deg
  flip: boolean;
  offsetX: number;  // px
  offsetY: number;  // px
  lightK: number;   // 0..3 glow strength
  fps: number;      // 0 = use effect's meta.fps
}

export const DEFAULT_GLOBAL: GlobalParams = {
  hue: 0,
  sat: 0,
  light: 0,
  contrast: 0,
  angle: 0,
  flip: false,
  offsetX: 0,
  offsetY: 0,
  lightK: 1,
  fps: 0,
};

export interface StageConfig {
  bg: string; // "dark" | "ground" | "sky" | "light" | "black" | "none" | "custom"
  customBg: string;
  actor: boolean;
  acted: boolean;
  pad: number; // extra margin in pixels around effect canvas (0..48)
  showGrid: boolean;
  showOrigin: boolean;
}

export const DEFAULT_STAGE: StageConfig = {
  bg: "dark",
  customBg: "#15131d",
  actor: true,
  acted: true,
  pad: 12,
  showGrid: false,
  showOrigin: false,
};

export type LoopMode = "once" | "loop" | "ab";

export interface PlaybackState {
  playing: boolean;
  frame: number;
  speed: number;
  loopMode: LoopMode;
  aFrame: number | null;
  bFrame: number | null;
}

export interface Preset {
  id: string;
  name: string;
  desc?: string;
  version: 1;
  base: string;
  params: Record<string, unknown>;
  global: GlobalParams;
  stage: StageConfig;
  playback?: {
    loopMode: LoopMode;
    aFrame: number | null;
    bFrame: number | null;
    speed?: number;
  };
  updatedAt: number;
}

export interface RenderedFrame {
  index: number;
  t: number;
  rgba: Uint8ClampedArray;
  clear: Uint8ClampedArray;
  canvas: HTMLCanvasElement;
}

export interface RenderSequence {
  fxId: string;
  w: number;
  h: number;
  fps: number;
  n: number;
  pivot: [number, number];
  acted: boolean;
  frames: RenderedFrame[];
  complete: boolean;
  renderMs: number;
}

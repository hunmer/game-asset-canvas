declare module "@fx/core/index.js" {
  export interface FxFrame {
    w: number;
    h: number;
    ox: number;
    oy: number;
    color: Uint32Array;
    light: Uint32Array;
  }

  export interface ColorAdjust {
    hue?: number;
    sat?: number;
    light?: number;
    contrast?: number;
  }

  export interface ParamSchemaItem {
    label?: string;
    group?: string;
    type?: "number" | "integer" | "color" | "ramp" | "boolean" | "string" | "select";
    min?: number;
    max?: number;
    step?: number;
    unit?: string;
    options?: Array<string | number>;
    desc?: string;
  }

  export interface FxMeta {
    name: string;
    desc: string;
    tags: string[];
    size: [number, number];
    origin: [number, number];
    duration: number;
    loop: boolean;
    fps: number;
    bg: string;
    actor?: number | boolean;
    options: Record<string, unknown>;
    schema?: Record<string, ParamSchemaItem>;
  }

  export interface FxAct {
    poses: Array<[number, Record<string, unknown>, string?]>;
    hits?: Array<{ t: number; stop?: number; [k: string]: unknown }>;
    target?: unknown;
    targets?: unknown;
  }

  export interface FxModule {
    meta: Partial<FxMeta>;
    draw?: (p: unknown, t: number, opts: Record<string, unknown>) => void;
    drawBack?: (p: unknown, t: number, opts: Record<string, unknown>) => void;
    create?: (opts: Record<string, unknown>) => {
      update?: (dt: number, opts: Record<string, unknown>) => void;
      draw: (p: unknown, t: number, opts: Record<string, unknown>) => void;
      drawBack?: (p: unknown, t: number, opts: Record<string, unknown>) => void;
    };
    act?: FxAct;
  }

  export interface FxInstance {
    meta: FxMeta;
    options: Record<string, unknown>;
    readonly t: number;
    update(dt: number): void;
    draw(frame: FxFrame, layer?: "back" | "front"): void;
    stop(): void;
    done(): boolean;
  }

  export interface ActInstance {
    readonly t: number;
    readonly frozen: boolean;
    readonly shake: [number, number];
    update(dt: number): void;
    draw(frame: FxFrame, opts?: { body?: boolean; target?: boolean }): void;
    done(): boolean;
  }

  export interface Bounds {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  }

  export const PAL: Record<string, string[]>;
  export const BACKDROPS: string[];

  export function createFrame(w: number, h: number, ox?: number, oy?: number): FxFrame;
  export function clearFrame(f: FxFrame): FxFrame;
  export function painterFor(frame: FxFrame): { place(x: number, y: number, flip?: boolean, angle?: number): unknown };
  export function resolveOptions(meta: Partial<FxMeta>, o?: Record<string, unknown>): Record<string, unknown>;
  export function createFx(mod: FxModule, o?: Record<string, unknown>): FxInstance;
  export function createAct(mod: FxModule, o?: Record<string, unknown>): ActInstance;
  export function actBounds(mod: FxModule): Bounds;
  export function actTiming(mod: FxModule): Record<string, unknown>;
  export function composite(f: FxFrame, out: Uint8ClampedArray, bg?: number | Uint32Array | null, lightK?: number): Uint8ClampedArray;
  export function backdrop(kind: string, w: number, h: number, groundY: number): Uint32Array;
  export function stockActor(n?: number): unknown;
  export function drawActor(p: unknown, actor: unknown, alpha?: number): void;
  export function actorAlphaOf(mod: FxModule, t: number, opts: Record<string, unknown>): number;
  export function hex(h: string | number): number;
  export function toHex(c: number): string;
  export function adjustColor(c: string | number, adj?: ColorAdjust): string | number;
}

declare module "@fx/fx/index.js" {
  import type { FxModule } from "@fx/core/index.js";
  export interface FxCategory {
    id: string;
    name: string;
    blurb: string;
  }
  export const effects: Record<string, FxModule>;
  export const categories: FxCategory[];
}

declare module "gifenc" {
  export function GIFEncoder(): {
    writeFrame(index: Uint8Array, width: number, height: number, opts?: {
      palette?: number[][];
      delay?: number;
      transparent?: boolean;
      transparentIndex?: number;
      dispose?: number;
      repeat?: number;
    }): void;
    finish(): void;
    bytes(): Uint8Array;
  };
  export function quantize(rgba: Uint8ClampedArray | Uint8Array, maxColors: number, opts?: { format?: string; oneBitAlpha?: boolean | number }): number[][];
  export function applyPalette(rgba: Uint8ClampedArray | Uint8Array, palette: number[][], format?: string): Uint8Array;
}

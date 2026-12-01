/* tslint:disable */
/* eslint-disable */

export class Config {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    forced_pixel_size: number;
    k_colors: number;
    upscale_factor: number;
}

export function detect_pixel_size(input_bytes: Uint8Array | number[]): number;

/**
 * Detect the sprite grid layout of a sprite sheet.
 * Returns JSON: {"cols":4,"rows":2,"frame_w":32,"frame_h":32,"pixel_size":4,"sheet_w":128,"sheet_h":64}
 */
export function detect_sprite_grid(input_bytes: Uint8Array | number[]): string;

/**
 * Pack already-rendered frames (from a canvas sprite sheet) into an animated GIF.
 * The sheet is split into cols×rows cells and each cell becomes one frame.
 */
export function encode_gif_from_sheet(input_bytes: Uint8Array | number[], cols: number, rows: number, fps: number, frame_off_x?: number | null, frame_off_y?: number | null): Uint8Array;

/**
 * Process image with full options.
 * remove_bg: auto-detect and remove background before snapping
 * bg_tolerance: color distance tolerance for BG removal (0–80, default 20)
 */
export function process_image(input_bytes: Uint8Array | number[], k_colors?: number | null, forced_pixel_size?: number | null, upscale_factor?: number | null, remove_bg?: boolean | null, bg_tolerance?: number | null, bg_color_rgb?: number | null, bg_global?: boolean | null): Uint8Array;

/**
 * Remove background from an image by flood-filling transparent from edges.
 * Returns PNG bytes with background pixels set to alpha=0.
 */
export function remove_background(input_bytes: Uint8Array | number[], tolerance?: number | null): Uint8Array;

/**
 * Snap each frame of an animated GIF and return a new snapped GIF.
 */
export function snap_gif(input_bytes: Uint8Array | number[], k_colors?: number | null, forced_pixel_size?: number | null, upscale_factor?: number | null, remove_bg?: boolean | null, bg_tolerance?: number | null, bg_color_rgb?: number | null, bg_global?: boolean | null): Uint8Array;

/**
 * Convert a sprite sheet to an animated GIF.
 * Snaps each frame through the full pipeline, then encodes as animated GIF.
 */
export function spritesheet_to_gif(input_bytes: Uint8Array | number[], cols: number, rows: number, fps: number, k_colors?: number | null, forced_pixel_size?: number | null, upscale_factor?: number | null, remove_bg?: boolean | null, bg_tolerance?: number | null, bg_color_rgb?: number | null, frame_off_x?: number | null, frame_off_y?: number | null, bg_global?: boolean | null): Uint8Array;

/**
 * Returns the library version string.
 */
export function version(): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_config_free: (a: number, b: number) => void;
    readonly __wbg_get_config_forced_pixel_size: (a: number) => number;
    readonly __wbg_get_config_k_colors: (a: number) => number;
    readonly __wbg_get_config_upscale_factor: (a: number) => number;
    readonly __wbg_set_config_forced_pixel_size: (a: number, b: number) => void;
    readonly __wbg_set_config_k_colors: (a: number, b: number) => void;
    readonly __wbg_set_config_upscale_factor: (a: number, b: number) => void;
    readonly detect_pixel_size: (a: number, b: number) => [number, number, number];
    readonly detect_sprite_grid: (a: number, b: number) => [number, number, number, number];
    readonly encode_gif_from_sheet: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly process_image: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number, number];
    readonly remove_background: (a: number, b: number, c: number) => [number, number, number, number];
    readonly snap_gif: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number, number];
    readonly spritesheet_to_gif: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number, number, number];
    readonly version: () => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;

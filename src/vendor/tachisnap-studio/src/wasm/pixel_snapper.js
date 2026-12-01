/* @ts-self-types="./pixel_snapper.d.ts" */

export class Config {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ConfigFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_config_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get forced_pixel_size() {
        const ret = wasm.__wbg_get_config_forced_pixel_size(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    get k_colors() {
        const ret = wasm.__wbg_get_config_k_colors(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    get upscale_factor() {
        const ret = wasm.__wbg_get_config_upscale_factor(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} arg0
     */
    set forced_pixel_size(arg0) {
        wasm.__wbg_set_config_forced_pixel_size(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set k_colors(arg0) {
        wasm.__wbg_set_config_k_colors(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set upscale_factor(arg0) {
        wasm.__wbg_set_config_upscale_factor(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) Config.prototype[Symbol.dispose] = Config.prototype.free;

/**
 * @param {Uint8Array | number[]} input_bytes
 * @returns {number}
 */
export function detect_pixel_size(input_bytes) {
    const ptr0 = passArray8ToWasm0(input_bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.detect_pixel_size(ptr0, len0);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return ret[0] >>> 0;
}

/**
 * Detect the sprite grid layout of a sprite sheet.
 * Returns JSON: {"cols":4,"rows":2,"frame_w":32,"frame_h":32,"pixel_size":4,"sheet_w":128,"sheet_h":64}
 * @param {Uint8Array | number[]} input_bytes
 * @returns {string}
 */
export function detect_sprite_grid(input_bytes) {
    let deferred3_0;
    let deferred3_1;
    try {
        const ptr0 = passArray8ToWasm0(input_bytes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.detect_sprite_grid(ptr0, len0);
        var ptr2 = ret[0];
        var len2 = ret[1];
        if (ret[3]) {
            ptr2 = 0; len2 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred3_0 = ptr2;
        deferred3_1 = len2;
        return getStringFromWasm0(ptr2, len2);
    } finally {
        wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
    }
}

/**
 * Pack already-rendered frames (from a canvas sprite sheet) into an animated GIF.
 * The sheet is split into cols×rows cells and each cell becomes one frame.
 * @param {Uint8Array | number[]} input_bytes
 * @param {number} cols
 * @param {number} rows
 * @param {number} fps
 * @param {number | null} [frame_off_x]
 * @param {number | null} [frame_off_y]
 * @returns {Uint8Array}
 */
export function encode_gif_from_sheet(input_bytes, cols, rows, fps, frame_off_x, frame_off_y) {
    const val2 = +cols;
    const val3 = +rows;
    const val4 = +fps;
    const val5 = +(isLikeNone(frame_off_x) ? Number.MAX_SAFE_INTEGER : (frame_off_x) >>> 0);
    const val6 = +(isLikeNone(frame_off_y) ? Number.MAX_SAFE_INTEGER : (frame_off_y) >>> 0);
    const ptr0 = passArray8ToWasm0(input_bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.encode_gif_from_sheet(ptr0, len0, val2, val3, val4, val5, val6);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v7 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v7;
}

/**
 * Process image with full options.
 * remove_bg: auto-detect and remove background before snapping
 * bg_tolerance: color distance tolerance for BG removal (0–80, default 20)
 * @param {Uint8Array | number[]} input_bytes
 * @param {number | null} [k_colors]
 * @param {number | null} [forced_pixel_size]
 * @param {number | null} [upscale_factor]
 * @param {boolean | null} [remove_bg]
 * @param {number | null} [bg_tolerance]
 * @param {number | null} [bg_color_rgb]
 * @param {boolean | null} [bg_global]
 * @returns {Uint8Array}
 */
export function process_image(input_bytes, k_colors, forced_pixel_size, upscale_factor, remove_bg, bg_tolerance, bg_color_rgb, bg_global) {
    const val2 = +(isLikeNone(k_colors) ? Number.MAX_SAFE_INTEGER : (k_colors) >>> 0);
    const val3 = +(isLikeNone(forced_pixel_size) ? Number.MAX_SAFE_INTEGER : (forced_pixel_size) >>> 0);
    const val4 = +(isLikeNone(upscale_factor) ? Number.MAX_SAFE_INTEGER : (upscale_factor) >>> 0);
    const val5 = +(isLikeNone(bg_tolerance) ? 0xFFFFFF : bg_tolerance);
    const val6 = +(isLikeNone(bg_color_rgb) ? Number.MAX_SAFE_INTEGER : (bg_color_rgb) >>> 0);
    const ptr0 = passArray8ToWasm0(input_bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.process_image(ptr0, len0, val2, val3, val4, isLikeNone(remove_bg) ? 0xFFFFFF : remove_bg ? 1 : 0, val5, val6, isLikeNone(bg_global) ? 0xFFFFFF : bg_global ? 1 : 0);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v7 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v7;
}

/**
 * Remove background from an image by flood-filling transparent from edges.
 * Returns PNG bytes with background pixels set to alpha=0.
 * @param {Uint8Array | number[]} input_bytes
 * @param {number | null} [tolerance]
 * @returns {Uint8Array}
 */
export function remove_background(input_bytes, tolerance) {
    const val2 = +(isLikeNone(tolerance) ? 0xFFFFFF : tolerance);
    const ptr0 = passArray8ToWasm0(input_bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.remove_background(ptr0, len0, val2);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v3;
}

/**
 * Snap each frame of an animated GIF and return a new snapped GIF.
 * @param {Uint8Array | number[]} input_bytes
 * @param {number | null} [k_colors]
 * @param {number | null} [forced_pixel_size]
 * @param {number | null} [upscale_factor]
 * @param {boolean | null} [remove_bg]
 * @param {number | null} [bg_tolerance]
 * @param {number | null} [bg_color_rgb]
 * @param {boolean | null} [bg_global]
 * @returns {Uint8Array}
 */
export function snap_gif(input_bytes, k_colors, forced_pixel_size, upscale_factor, remove_bg, bg_tolerance, bg_color_rgb, bg_global) {
    const val2 = +(isLikeNone(k_colors) ? Number.MAX_SAFE_INTEGER : (k_colors) >>> 0);
    const val3 = +(isLikeNone(forced_pixel_size) ? Number.MAX_SAFE_INTEGER : (forced_pixel_size) >>> 0);
    const val4 = +(isLikeNone(upscale_factor) ? Number.MAX_SAFE_INTEGER : (upscale_factor) >>> 0);
    const val5 = +(isLikeNone(bg_tolerance) ? 0xFFFFFF : bg_tolerance);
    const val6 = +(isLikeNone(bg_color_rgb) ? Number.MAX_SAFE_INTEGER : (bg_color_rgb) >>> 0);
    const ptr0 = passArray8ToWasm0(input_bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.snap_gif(ptr0, len0, val2, val3, val4, isLikeNone(remove_bg) ? 0xFFFFFF : remove_bg ? 1 : 0, val5, val6, isLikeNone(bg_global) ? 0xFFFFFF : bg_global ? 1 : 0);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v7 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v7;
}

/**
 * Convert a sprite sheet to an animated GIF.
 * Snaps each frame through the full pipeline, then encodes as animated GIF.
 * @param {Uint8Array | number[]} input_bytes
 * @param {number} cols
 * @param {number} rows
 * @param {number} fps
 * @param {number | null} [k_colors]
 * @param {number | null} [forced_pixel_size]
 * @param {number | null} [upscale_factor]
 * @param {boolean | null} [remove_bg]
 * @param {number | null} [bg_tolerance]
 * @param {number | null} [bg_color_rgb]
 * @param {number | null} [frame_off_x]
 * @param {number | null} [frame_off_y]
 * @param {boolean | null} [bg_global]
 * @returns {Uint8Array}
 */
export function spritesheet_to_gif(input_bytes, cols, rows, fps, k_colors, forced_pixel_size, upscale_factor, remove_bg, bg_tolerance, bg_color_rgb, frame_off_x, frame_off_y, bg_global) {
    const val2 = +cols;
    const val3 = +rows;
    const val4 = +fps;
    const val5 = +(isLikeNone(k_colors) ? Number.MAX_SAFE_INTEGER : (k_colors) >>> 0);
    const val6 = +(isLikeNone(forced_pixel_size) ? Number.MAX_SAFE_INTEGER : (forced_pixel_size) >>> 0);
    const val7 = +(isLikeNone(upscale_factor) ? Number.MAX_SAFE_INTEGER : (upscale_factor) >>> 0);
    const val8 = +(isLikeNone(bg_tolerance) ? 0xFFFFFF : bg_tolerance);
    const val9 = +(isLikeNone(bg_color_rgb) ? Number.MAX_SAFE_INTEGER : (bg_color_rgb) >>> 0);
    const val10 = +(isLikeNone(frame_off_x) ? Number.MAX_SAFE_INTEGER : (frame_off_x) >>> 0);
    const val11 = +(isLikeNone(frame_off_y) ? Number.MAX_SAFE_INTEGER : (frame_off_y) >>> 0);
    const ptr0 = passArray8ToWasm0(input_bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.spritesheet_to_gif(ptr0, len0, val2, val3, val4, val5, val6, val7, isLikeNone(remove_bg) ? 0xFFFFFF : remove_bg ? 1 : 0, val8, val9, val10, val11, isLikeNone(bg_global) ? 0xFFFFFF : bg_global ? 1 : 0);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v12 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v12;
}

/**
 * Returns the library version string.
 * @returns {string}
 */
export function version() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.version();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_throw_4c88d8bf264fd984: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbindgen_generic_0000000000000001: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return ret;
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            table.set(0, undefined);
            table.set(1024, undefined);
            table.set(1025, null);
            table.set(1026, true);
            table.set(1027, false);
        },
    };
    return {
        __proto__: null,
        "./pixel_snapper_bg.js": import0,
    };
}

const ConfigFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_config_free(ptr, 1));

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function isLikeNone(x) {
    return x === undefined || x === null;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__externref_table_dealloc(idx);
    return value;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
        cachedTextDecoder.decode();
        numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

let __wbg_init_promise;
async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;
    if (__wbg_init_promise === undefined) {
        __wbg_init_promise = __wbg_init_once(module_or_path);
        __wbg_init_promise.catch(() => { __wbg_init_promise = undefined; });
    }
    return __wbg_init_promise;
}

async function __wbg_init_once(module_or_path) {

    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('pixel_snapper_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };

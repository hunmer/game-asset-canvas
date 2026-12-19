/**
 * pixelfx-studio 浏览器端渲染引擎（vendor/pixelfx-studio，MIT (c) patch.gg / Hugo Duprez 方法）。
 *
 * pixelfx 是纯 ESM 零依赖库（src/core + src/fx/<category>/<name>.js，meta 导出驱动），
 * 本模块把它接到画布节点上：
 *   loadCore / loadEffect  —— 模块加载（首选宿主 srcFileUrl 的 http URL 原生 dynamic import，
 *                             fx 模块内 `../../core/index.js` 相对说明符由浏览器 ESM loader
 *                             按 URL 解析；失败时回退 fetch + 依赖图重写 + Blob URL loader）
 *   renderPixelFxFrames    —— 渲染循环复刻 vendor tools/lib/fxlib.mjs renderFrames：
 *                             update(1/fps) → draw back/front（可选角色）→ edgeFade → composite
 *   帧编码工具            —— 最近邻放大 / sprite sheet 拼贴 / GIF 编码（image-ops/cdn getGifEnc）
 *
 * 加载方式与 utils/pixel-building.js / image-ops/cdn.js 同族：vendor 是运行时资源，
 * 不经 babel/webpack（`new Function('u','return import(u)')` 防静态改写）。
 */

import { getGifEnc } from './image-ops/cdn';
import { PIXELFX_BY_ID } from './pixelfx-catalog';

const VENDOR_BASE = 'vendor/pixelfx-studio/';
const CORE_PATH = 'src/core/index.js';

// 模块缓存：相对路径（vendor 根起）→ module namespace
const moduleCache = new Map();
// 回退 loader：相对路径 → blob URL（http import 失败时才启用）
const blobUrlCache = new Map();
let fallbackMode = false;

/** 宿主 srcFileUrl（无则抛错，与 pixel-building 一致）。 */
function vendorUrl(relPath) {
  const AS = window.AgentSpaces;
  if (!AS?.srcFileUrl) throw new Error('宿主未提供 srcFileUrl 能力（需更新 web 服务）');
  return AS.srcFileUrl(VENDOR_BASE + relPath);
}

const dynImport = new Function('u', 'return import(u)');

/** 相对 import 说明符（./x 或 ../x）出现在 import/export 语句里的两种形态。 */
const FROM_RE = /\bfrom\s*(['"])(\.{1,2}\/[^'"]+)\1/g;
const SIDE_IMPORT_RE = /\bimport\s*(['"])(\.{1,2}\/[^'"]+)\1/g;

/** 把 base（vendor 根相对路径）与说明符（./x、../x）合成新的 vendor 根相对路径。 */
function resolveSpec(fromPath, spec) {
  const parts = fromPath.split('/');
  const segs = spec.split('/');
  if (spec.startsWith('./')) segs.shift();
  else if (spec.startsWith('../')) {
    // 去掉一个文件名段后逐个回退
    parts.pop();
    while (segs[0] === '..') {
      segs.shift();
      parts.pop();
    }
  } else {
    return spec; // 裸说明符（pixelfx 不使用，防御）
  }
  return [...parts, ...segs].join('/');
}

/**
 * 回退 loader：fetch 源码 → 递归解析相对 import → 重写为 Blob URL → 顶层 import。
 * 用于宿主 http URL dynamic import 失败（如 .js MIME 不是 text/javascript）的场景。
 */
async function loadViaBlob(relPath) {
  if (blobUrlCache.has(relPath)) return dynImport(blobUrlCache.get(relPath));
  const resp = await fetch(vendorUrl(relPath));
  if (!resp.ok) throw new Error(`vendor 加载失败(${resp.status}): ${relPath}`);
  let code = await resp.text();
  // 收集本模块的全部相对依赖（from/import 两种语句）
  const deps = new Set();
  for (const m of code.matchAll(FROM_RE)) deps.add(m[2]);
  for (const m of code.matchAll(SIDE_IMPORT_RE)) deps.add(m[2]);
  // 递归加载依赖（拿到 blob URL 后重写说明符）
  const rewrite = [];
  for (const spec of deps) {
    const depPath = resolveSpec(relPath, spec);
    const depBlob = await ensureBlobUrl(depPath);
    const esc = spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    rewrite.push({ re: new RegExp(`(\\bfrom\\s*|\\bimport\\s*)(['"])${esc}\\2`, 'g'), url: depBlob, spec });
  }
  for (const { re, url, spec } of rewrite) code = code.replace(re, (_full, head, quote) => `${head}${quote}${url}${quote}`);
  const blob = new Blob([code], { type: 'text/javascript' });
  const blobUrl = URL.createObjectURL(blob);
  blobUrlCache.set(relPath, blobUrl);
  return dynImport(blobUrl);
}

async function ensureBlobUrl(relPath) {
  if (blobUrlCache.has(relPath)) return blobUrlCache.get(relPath);
  await loadViaBlob(relPath); // loadViaBlob 内部会写 blobUrlCache
  return blobUrlCache.get(relPath);
}

/** 加载一个 vendor ESM 模块（http URL 原生 import 优先，失败回退 Blob loader）。 */
async function loadModule(relPath) {
  if (moduleCache.has(relPath)) return moduleCache.get(relPath);
  let mod = null;
  if (!fallbackMode) {
    try {
      mod = await dynImport(vendorUrl(relPath));
    } catch (err) {
      console.warn(`[pixelfx] http URL import 失败（${relPath}），回退 Blob loader：`, err?.message || err);
      fallbackMode = true;
    }
  }
  if (!mod) mod = await loadViaBlob(relPath);
  moduleCache.set(relPath, mod);
  return mod;
}

/** pixelfx core（createFrame/clearFrame/createFx/composite/painterFor/drawActor/actorAlphaOf/backdrop…）。 */
export function loadPixelFxCore() {
  return loadModule(CORE_PATH);
}

/**
 * 加载特效模块。id 形如 "ice/frost-nova"（PIXELFX_BY_ID 之外的合法路径也放行，
 * 方便 catalog 过期时手输新特效）。
 */
export async function loadPixelFxEffect(id) {
  if (typeof id !== 'string' || !/^[a-z0-9-]+\/[a-z0-9-]+$/i.test(id)) {
    throw new Error(`特效 id 不合法：${id}（格式 category/name）`);
  }
  return loadModule(`src/fx/${id}.js`);
}

// —— 渲染循环（对齐 vendor tools/lib/fxlib.mjs renderFrames） ——

/** 8px 边缘光晕渐隐（避免光被画布边缘切成方框）。就地修改 light 层。 */
function edgeFade(f, E = 8) {
  const { w, h, light: L } = f;
  for (let y = 0; y < h; y++) {
    const ey = Math.min(y, h - 1 - y);
    for (let x = 0; x < w; x++) {
      const e = Math.min(ey, x, w - 1 - x);
      if (e >= E) { x = w - 1 - E; continue; }
      const i = y * w + x, l = L[i];
      if (!(l & 0xffffff)) continue;
      const u = (e + 0.5) / E, k = u * u * (3 - 2 * u);
      L[i] = (l & 0xff000000) | Math.round((l & 255) * k) | (Math.round(((l >>> 8) & 255) * k) << 8) | (Math.round(((l >>> 16) & 255) * k) << 16);
    }
  }
}

/** 全屏特效（转场/天气/定格）：320 宽起且约 16:9。edgeFade 关闭（本来就铺满屏）。 */
function isScreen(meta) {
  return meta.size[0] >= 320 && Math.abs(meta.size[0] / meta.size[1] - 16 / 9) < 0.05;
}

/**
 * 渲染特效帧序列（浏览器版 fxlib.renderFrames）。
 *
 * @param {string} effectId 形如 "ice/frost-nova"
 * @param {object} opts
 *   seed      随机种子（数值；缺省不传 seed，每次渲染不同）
 *   bg        背景：'none' 透明（默认，素材用途）| 'dark' | 'ground' | 'sky' | 'light' | 'black'
 *   actor     是否画示范角色：'auto'（默认，meta.actor 存在时画）| 'yes' | 'no'
 *   palette   换色 ramp（hex 数组，长度任意，pixelfx resolveOptions 会重采样）
 *   light     光晕强度倍率（默认 1）
 *   flip      水平翻转
 *   direction 施法方向（度，从右顺时针，适用于支持该参数的特效）
 *   maxFrames 帧数上限（默认 60，防长循环特效帧数爆炸；0 = 不限制）
 *   onProgress (done, total) 进度回调
 *   signal    AbortSignal
 * @returns {Promise<{id, meta, w, h, fps, n, frames: ImageData[]}>}
 */
export async function renderPixelFxFrames(effectId, opts = {}) {
  const info = PIXELFX_BY_ID.get(effectId) || null;
  const mod = await loadPixelFxEffect(effectId);
  const core = await loadPixelFxCore();
  const {
    createFrame, clearFrame, createFx, composite, painterFor, drawActor, actorAlphaOf, backdrop, stockActor,
  } = core;
  if (!mod.meta && !info) throw new Error(`${effectId}: 缺少 meta`);
  const meta = { fps: 30, bg: 'dark', loop: false, duration: 1, ...(mod.meta || {}), ...(info ? { size: info.w ? [info.w, info.h] : undefined, origin: [info.ox, info.oy] } : {}) };
  if (!meta.size || !meta.origin) throw new Error(`${effectId}: meta 缺 size/origin`);

  const { signal, onProgress } = opts;
  const throwIfAborted = () => { if (signal?.aborted) throw Object.assign(new Error('已取消'), { name: 'AbortError' }); };

  const [W, H] = meta.size;
  const [OX, OY] = meta.origin;
  const fps = Math.max(1, Math.round(meta.fps || 30));
  const wantActor = opts.actor === 'yes' || (opts.actor !== 'no' && !!meta.actor);
  const move = effectId.startsWith('moves/') && mod.act?.poses?.length && !meta.loop;
  const acted = move && wantActor;
  const span = acted ? core.actSpan(mod) : null;
  const stops = acted ? (mod.act.hits ?? []).reduce((sum, hit) => sum + Math.ceil((hit.stop ?? 0) * fps), 0) : 0;
  const steps = Math.round((acted ? span.to - span.from : meta.duration) * fps) + stops;
  let n = Math.max(1, steps + (meta.loop ? 0 : 1));
  const maxFrames = Number(opts.maxFrames) > 0 ? Number(opts.maxFrames) : 60;
  if (maxFrames > 0 && n > maxFrames) n = maxFrames; // 长循环特效截断（循环素材取前段即可）

  const bgKind = opts.bg && opts.bg !== 'meta' ? opts.bg : 'none';
  const bg = bgKind === 'none' ? null : backdrop(bgKind, W, H, OY);
  const fade = !isScreen(meta);

  const fxOptions = { x: OX, y: OY, ...(opts.seed !== undefined && opts.seed !== '' ? { seed: Number(opts.seed) } : {}) };
  if (Array.isArray(opts.palette) && opts.palette.length) fxOptions.palette = opts.palette;
  else if (typeof opts.palette === 'string' && opts.palette.trim()) {
    const ramp = opts.palette.split(/[,，\s]+/).map((s) => s.trim()).filter((s) => /^#[0-9a-f]{3,8}$/i.test(s));
    if (ramp.length) fxOptions.palette = ramp;
  }
  if (opts.light !== undefined && opts.light !== '') fxOptions.light = Number(opts.light);
  if (opts.flip) fxOptions.flip = true;
  if (!wantActor && meta.options?.partner !== undefined) fxOptions.partner = 0;
  if (meta.options?.direction !== undefined && opts.direction != null && opts.direction !== '' && Number.isFinite(Number(opts.direction))) {
    fxOptions.direction = Number(opts.direction);
  }

  const inst = (acted ? core.createAct : createFx)({ ...mod, meta }, fxOptions);
  const actor = wantActor && !acted ? (inst.options.actor ?? stockActor()) : null;
  // 动作按原帧率推进命中停顿，再均匀取帧，避免帧数上限截掉收招。
  const stride = move && n > 1 ? steps / (n - 1) : 1;
  let tick = 0;

  const frame = createFrame(W, H);
  const frames = [];
  for (let i = 0; i < n; i++) {
    throwIfAborted();
    while (tick < Math.round(i * stride)) {
      inst.update(1 / fps);
      tick++;
    }
    clearFrame(frame);
    if (acted) {
      inst.draw(frame, { target: false });
    } else {
      inst.draw(frame, 'back');
      if (actor) {
        const t = meta.loop ? inst.t % meta.duration : Math.min(inst.t, meta.duration);
        drawActor(painterFor(frame).place(OX, OY, !!opts.flip), actor, actorAlphaOf({ ...mod, meta }, t, inst.options));
      }
      inst.draw(frame, 'front');
    }
    if (fade && bgKind === 'none') edgeFade(frame); // 透明素材渐隐边缘光晕；带背景时背景本就铺满
    const rgba = composite(frame, new Uint8ClampedArray(W * H * 4), bg);
    frames.push(new ImageData(rgba, W, H));
    if (onProgress && (i % 5 === 0 || i === n - 1)) onProgress(i + 1, n);
  }
  const outputFps = stride > 1 ? fps / stride : fps;
  return { id: effectId, meta: { ...meta, fps: outputFps }, w: W, h: H, fps: outputFps, n, frames };
}

// —— 帧编码工具 ——

/** 最近邻整数倍放大（像素画标准放大，imageSmoothing 关闭）。scale=1 原样返回。 */
export function upscaleImageData(imageData, scale) {
  const k = Math.max(1, Math.round(Number(scale) || 1));
  if (k === 1) return imageData;
  const small = document.createElement('canvas');
  small.width = imageData.width;
  small.height = imageData.height;
  small.getContext('2d').putImageData(imageData, 0, 0);
  const big = document.createElement('canvas');
  big.width = imageData.width * k;
  big.height = imageData.height * k;
  const ctx = big.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, big.width, big.height);
  return ctx.getImageData(0, 0, big.width, big.height);
}

/** 帧序列拼 sprite sheet（列数自动 ceil(sqrt(n))，Aseprite 式网格）。返回整张 ImageData。 */
export function framesToSheet(frames, cols) {
  if (!frames.length) throw new Error('无帧可拼接');
  const fw = frames[0].width;
  const fh = frames[0].height;
  const c = Math.max(1, Math.round(Number(cols) || 0)) || Math.ceil(Math.sqrt(frames.length));
  const rows = Math.ceil(frames.length / c);
  const canvas = document.createElement('canvas');
  canvas.width = fw * c;
  canvas.height = fh * rows;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  frames.forEach((f, i) => {
    const tmp = document.createElement('canvas');
    tmp.width = f.width;
    tmp.height = f.height;
    tmp.getContext('2d').putImageData(f, 0, 0);
    ctx.drawImage(tmp, (i % c) * fw, Math.floor(i / c) * fh);
  });
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** 帧序列编码 GIF（image-ops/cdn getGifEnc：GIFEncoder + quantize + applyPalette）。 */
export async function framesToGifBlob(frames, fps) {
  const { GIFEncoder, quantize, applyPalette } = await getGifEnc();
  const gif = GIFEncoder();
  const delay = Math.max(20, Math.round(1000 / Math.max(1, fps)));
  for (const f of frames) {
    const rgba = f.data;
    const palette = quantize(rgba, 256);
    const index = applyPalette(rgba, palette);
    gif.writeFrame(index, f.width, f.height, { palette, delay });
  }
  gif.finish();
  return new Blob([gif.bytes()], { type: 'image/gif' });
}

/**
 * 渲染并按输出模式编码。
 * @param {string} effectId
 * @param {object} opts renderPixelFxFrames 的 opts + outputMode('frames'|'sheet'|'gif') + scale
 * @returns {Promise<{mode, fps, w, h, n, files: {name, blob|imageData, kind}[], sheetMeta?}>}
 *   files 元素：kind 'png'（blob）| 'gif'（blob）；name 含扩展名
 */
export async function renderPixelFxOutput(effectId, opts = {}) {
  const { outputMode = 'frames', scale = 1 } = opts;
  const r = await renderPixelFxFrames(effectId, opts);
  const files = [];
  const base = effectId.split('/')[1] || 'effect';

  if (outputMode === 'gif') {
    const scaled = scale !== 1 ? r.frames.map((f) => upscaleImageData(f, scale)) : r.frames;
    const blob = await framesToGifBlob(scaled, r.fps);
    files.push({ name: `${base}.gif`, blob, kind: 'gif' });
  } else if (outputMode === 'sheet') {
    const scaled = scale !== 1 ? r.frames.map((f) => upscaleImageData(f, scale)) : r.frames;
    const sheet = framesToSheet(scaled);
    files.push({ name: `${base}-sheet.png`, blob: await imageDataToPngBlob(sheet), kind: 'png' });
  } else {
    for (let i = 0; i < r.frames.length; i++) {
      const f = scale !== 1 ? upscaleImageData(r.frames[i], scale) : r.frames[i];
      files.push({ name: `${base}-f${String(i + 1).padStart(3, '0')}.png`, blob: await imageDataToPngBlob(f), kind: 'png' });
    }
  }
  return {
    mode: outputMode,
    id: effectId,
    fps: r.fps,
    w: r.w, h: r.h, n: r.n,
    ...(outputMode === 'sheet' ? { sheetMeta: { fps: r.fps, frames: r.n, frameW: r.w * scale, frameH: r.h * scale, pivot: [0, 0] } } : {}),
    files,
  };
}

/** ImageData → PNG Blob。 */
async function imageDataToPngBlob(imageData) {
  const canvas = document.createElement('canvas');
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  canvas.getContext('2d').putImageData(imageData, 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG 编码失败'))), 'image/png');
  });
}

/** 自适应放大倍数（对齐 vendor tools：floor(480/max(w,h))，clamp 1-8）。 */
export function autoScale(w, h) {
  return Math.max(1, Math.min(8, Math.floor(480 / Math.max(1, w, h))));
}

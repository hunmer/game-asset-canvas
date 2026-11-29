/* ===== app/00-context.js · 全局数据与常量（DATA/LABELS/FBX_B64） · 拼接片段：由 build.cjs 按文件名顺序拼入同一 IIFE，不可独立运行 ===== */
/* Pixellab Template Motion 复刻 —— 应用代码
 * 渲染算法照搬 pixellab bundle 2515 (模块 33765) + 1609 (ez 预览组件)
 * 数据: window.__ANIM_DATA (build 时注入), window.__FBX_B64
 */
(function () {
  "use strict";

  var DATA = window.__ANIM_DATA;           // {labels, models: { mannequin, chibi }}
  var LABELS = DATA.labels;                 // 18 个关节 label
  var MODELS_DATA = DATA.models || { mannequin: { meta: DATA.meta, anims: DATA.anims, thumbs: DATA.thumbs } };
  if (!DATA.meta && MODELS_DATA.mannequin) {
    DATA.meta = MODELS_DATA.mannequin.meta;
    DATA.anims = MODELS_DATA.mannequin.anims;
    DATA.thumbs = MODELS_DATA.mannequin.thumbs;
  }
  var FBX_B64 = window.__FBX_B64;
  var FBX_MODELS = window.__FBX_MODELS || { mannequin: FBX_B64 };
  var AVAILABLE_MODELS = Object.keys(FBX_MODELS);
  var HEAD_LABELS = ["NOSE", "LEFT EYE", "RIGHT EYE", "LEFT EAR", "RIGHT EAR"];
  var MAT_COLOR = 0xb6a9ff;


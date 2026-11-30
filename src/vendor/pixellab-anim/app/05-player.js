/* ===== app/05-player.js · 状态机与播放循环（照搬 ez 预览组件：125ms/帧） · 拼接片段：由 build.cjs 按文件名顺序拼入同一 IIFE，不可独立运行 ===== */
  // ---------- 状态与播放（照搬 ez 预览组件：125ms/帧）----------
  var state = {
    animId: null, dir: "south", model: "mannequin", exclusiveOnly: false, rotation: 0, cameraHeight: 0,
    frame: 0, playing: true, standing: false, timer: null, speed: 1, stageRatio: 1, showGround: false,
    editJoints: null, draggingJoint: null,
    anim: null // 当前动画数据 {t, r, f}
  };
  function animKey(id, dir) { return id + "|" + dir; }
  function getModelData(modelId) {
    var m = modelId || state.model || "mannequin";
    return MODELS_DATA[m] || MODELS_DATA.mannequin;
  }
  function getExclusiveMeta(modelId) {
    var m = modelId || state.model || "mannequin";
    if (m === "mannequin") return [];
    return (MODELS_DATA[m] && MODELS_DATA[m].meta) || [];
  }
  function getMeta(modelId, ignoreFilter) {
    var m = modelId || state.model || "mannequin";
    var base = (MODELS_DATA.mannequin && MODELS_DATA.mannequin.meta) || [];
    if (m === "mannequin") return base;
    var own = (MODELS_DATA[m] && MODELS_DATA[m].meta) || [];
    if (!ignoreFilter && state.exclusiveOnly) return own;
    // 默认列表展示：专属动作 + 默认 85 动作（按 value 去重，专属优先）
    var seen = {}, out = [];
    own.forEach(function (x) { seen[x.value] = 1; out.push(x); });
    base.forEach(function (x) { if (!seen[x.value]) out.push(x); });
    return out;
  }
  function getAnims(modelId) { return getModelData(modelId).anims || {}; }
  function getThumbs(modelId) { return getModelData(modelId).thumbs || {}; }
  function getThumb(id, modelId) {
    var m = modelId || state.model || "mannequin";
    var own = MODELS_DATA[m] && MODELS_DATA[m].thumbs && MODELS_DATA[m].thumbs[id];
    if (own) return own;
    return (MODELS_DATA.mannequin && MODELS_DATA.mannequin.thumbs && MODELS_DATA.mannequin.thumbs[id]) || null;
  }
  function getAnim(id, dir, modelId) {
    var m = modelId || state.model || "mannequin";
    var key = animKey(id, dir);
    if (MODELS_DATA[m] && MODELS_DATA[m].anims && MODELS_DATA[m].anims[key]) return MODELS_DATA[m].anims[key];
    return (MODELS_DATA.mannequin && MODELS_DATA.mannequin.anims && MODELS_DATA.mannequin.anims[key]) || null;
  }
  function loadAnim(id, dir, rotation) {
    state.editJoints = null; // 换动画丢弃未保存的姿势编辑
    var animDir = dir;
    if (!getAnim(id, animDir)) { // 该方向缺失时回退任意可用方向（如导入动画仅 south）
      for (var i = 0; i < DIRECTIONS.length; i++) {
        if (getAnim(id, DIRECTIONS[i][0])) { animDir = DIRECTIONS[i][0]; break; }
      }
      if (!getAnim(id, animDir)) return false;
    }
    var a = getAnim(id, animDir);
    if (!a) return false;
    state.animId = id; state.dir = animDir; state.anim = a;
    if (rotation !== undefined) state.rotation = rotation;
    if (!batchActive && activeBatchItem && (activeBatchItem.id !== id || activeBatchItem.model !== state.model)) {
      activeBatchItem = null;
    }
    state.frame = 0;
    frameCamera(a);
    renderFrame();
    restartTimer();
    updateAnimDesc(); // 右侧预览区同步当前动作描述（09-list.js 定义，同 IIFE 内提升）
    renderBatchBar(); // header 队列高亮同步当前动作（13-export.js 定义，同 IIFE 内提升；列表不存在时自守卫）
    syncActiveClasses(); // 左侧动作列表 / 方向按钮高亮同步（队列点击、URL 恢复等非列表点击路径也会走到这里）
    notifySelection(); // 嵌入宿主时上报当前选择（父页面持久化到节点，重开对话框恢复）
    return true;
  }

  // ---------- 选择上报与高亮同步（宿主持久化协议：pixellab-anim:selection）----------
  function notifySelection() {
    if (window.parent === window) return; // 独立预览（file:// 或本地打开）无父页面，不发
    if (typeof batchActive !== "undefined" && batchActive) return; // 批量导出逐动作切换期间不上报（var 在 13-export.js，IIFE 内提升可见）
    try {
      var m = getMeta().filter(function (x) { return x.value === state.animId; })[0];
      window.parent.postMessage({
        type: "pixellab-anim:selection",
        payload: {
          animId: state.animId, dir: state.dir, model: state.model || "mannequin",
          label: m ? m.label : state.animId,
          rotation: state.rotation || 0, cameraHeight: state.cameraHeight || 0
        }
      }, "*");
    } catch (e) { /* 上报失败不影响播放 */ }
  }

  function syncActiveClasses() {
    if (!state.animId) return;
    var selector = ".motion-btn[data-testid=" + CSS.escape("anim-type-" + state.animId) + "]";
    var btn = document.querySelector(selector);
    if (!btn) { // 当前分类页看不到该动作（如队列点击/URL 恢复切换了动作）：切到所属分类页再高亮
      var m = getMeta().filter(function (x) { return x.value === state.animId; })[0];
      var cat = m && CAT_TABS.indexOf(m.category) >= 0 ? m.category : "All";
      if (typeof activeCat !== "undefined" && activeCat !== cat) { activeCat = cat; buildTabs(); buildList(); }
      btn = document.querySelector(selector);
    }
    document.querySelectorAll(".motion-btn.active").forEach(function (el) { el.classList.remove("active"); });
    if (btn) btn.classList.add("active");
    syncRotationControls();
  }
  function renderFrame(omitGround) {
    if (!state.anim || !rig) return;
    var joints = state.editJoints || toMap(state.standing ? state.anim.r : state.anim.f[state.frame]);
    rig.group.rotation.y = 0;
    rig.group.updateMatrixWorld(true);
    applyPose(rig, joints, toMap(state.anim.r));
    updateJointPanel(joints);
    rig.group.rotation.y = THREE.MathUtils.degToRad(state.rotation || 0); // 附加旋转：任何方向下生效
    rig.group.updateMatrixWorld(true);
    previewGround.visible = state.showGround && !omitGround && !exporting && !batchActive;
    renderer.render(scene, camera);
    if (ui.slider) {
      if (ui.slider.max !== String(state.anim.f.length)) ui.slider.max = String(state.anim.f.length);
      ui.slider.value = String(state.frame + 1);
    }
    if (ui.frameLabel) ui.frameLabel.textContent = (state.frame + 1) + " / " + state.anim.f.length;
  }
  function restartTimer() {
    if (state.timer) clearInterval(state.timer);
    state.timer = null;
    if (state.playing && !state.standing && state.anim) {
      state.timer = setInterval(function () {
        if (!state.anim) return;
        state.frame = (state.frame + 1) % state.anim.f.length;
        renderFrame();
      }, 125 / (state.speed || 1));
    }
  }
  function resize() {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    if (state.anim) frameCamera(state.anim);
    renderFrame();
  }
  // 舞台比例：在 stage-box 可用空间内按 state.stageRatio 给 canvas 显式宽高（居中、不溢出）
  function applyStageRatio() {
    var box = document.getElementById("stage-box");
    if (!box) { resize(); return; }
    var bw = box.clientWidth, bh = Math.max(box.clientHeight, 1);
    if (!bw) { resize(); return; }
    var p = state.stageRatio || 1;
    var w = Math.min(bw, bh * p);
    var h = w / p;
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    resize();
  }
  window.addEventListener("resize", applyStageRatio);


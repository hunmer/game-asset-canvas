/* ===== app/14-boot.js · 启动流程与调试钩子 · 拼接片段：由 build.cjs 按文件名顺序拼入同一 IIFE，不可独立运行 ===== */
  // ---------- 启动 ----------
  function start() {
    var bootModel = "mannequin";
    try {
      var qm = new URLSearchParams(location.search).get("model");
      if (qm && FBX_MODELS[qm]) bootModel = qm;
      else {
        var savedModel = localStorage.getItem(MODEL_KEY) || "";
        if (savedModel && FBX_MODELS[savedModel]) bootModel = savedModel;
      }
      state.exclusiveOnly = localStorage.getItem(EXCLUSIVE_KEY) === "1";
    } catch (e) {}
    try {
      switchModel(bootModel, { skipReload: true, silentPersist: true, silentNotify: true });
    } catch (e) {
      document.getElementById("boot-err").textContent = "FBX load error: " + e.message;
      throw e;
    }
    syncExclusiveRow();
    buildTabs(); buildDirs(); buildList(); buildControls(); buildHeader(); applyLang();
    // 恢复持久化的舞台比例（选项存在才生效，默认 1:1）
    var savedRatio = "";
    try { savedRatio = localStorage.getItem(RATIO_KEY) || ""; } catch (e) {}
    var ratioSelect = document.getElementById("ratio-select");
    if (savedRatio && ratioSelect) {
      var hasOpt = Array.prototype.some.call(ratioSelect.options, function (o) { return o.value === savedRatio; });
      if (hasOpt) { ratioSelect.value = savedRatio; state.stageRatio = parseFloat(savedRatio) || 1; }
    }
    var bootMeta = getMeta();
    var first = bootMeta[0];
    // URL 参数恢复上次选择（宿主重开对话框时经 buildPixellabAnimUrl(selection) 传入）：
    // anim=动作id dir=朝向 rot=自由旋转(0-359) cam=相机高度(-45..45)；非法值静默回退默认
    var boot = { anim: first ? first.value : "", dir: "south", rot: 0, cam: 0 };
    var bootRawAnim = "";
    try {
      var q = new URLSearchParams(location.search);
      bootRawAnim = q.get("anim") || "";
      var qa = q.get("anim"), qd = q.get("dir"), qr = q.get("rot"), qc = q.get("cam");
      if (qa && bootMeta.some(function (m) { return m.value === qa; })) boot.anim = qa;
      if (qd && DIRECTIONS.some(function (d) { return d[0] === qd; })) boot.dir = qd;
      if (qr !== null && qr !== "" && isFinite(parseFloat(qr))) boot.rot = Math.max(0, Math.min(359, Math.round(parseFloat(qr))));
      if (qc !== null && qc !== "" && isFinite(parseFloat(qc))) boot.cam = Math.max(-45, Math.min(45, Math.round(parseFloat(qc))));
      // URL 指定了商店动作：此刻 IndexedDB 恢复尚未落地（restoreStoreMotions 异步），bootMeta 里必然没有它，
      // loadAnim 会回退首项——先登记待恢复目标，恢复完成且 getAnim 命中时由 10a-bvh-store 补加载
      if (bootRawAnim && bootRawAnim.indexOf("store:") === 0 &&
          !bootMeta.some(function (m) { return m.value === bootRawAnim; })) {
        storeNotifyBootMiss(bootRawAnim, boot.dir);
      }
    } catch (e) { /* URLSearchParams 不可用时用默认值 */ }
    state.rotation = boot.rot; state.cameraHeight = boot.cam; // 先置视图参数，loadAnim 的 frameCamera/renderFrame 即按此取景
    if (ui.rotationSlider) ui.rotationSlider.value = String(boot.rot);
    if (ui.cameraHeightSlider) ui.cameraHeightSlider.value = String(boot.cam);
    var _fa = document.getElementById("free-rotation-angle"); if (_fa) _fa.textContent = boot.rot + "°";
    var _cv = document.getElementById("camera-height-value"); if (_cv) _cv.textContent = boot.cam + "°";
    if (!loadAnim(boot.anim, boot.dir)) {
      // 商店动作此时尚未从 IndexedDB 恢复（restoreStoreMotions 异步在 start() 之后落地）：
      // 登记待恢复目标，恢复完成且 getAnim 命中时由 10a-bvh-store 补加载
      if (bootRawAnim && bootRawAnim.indexOf("store:") === 0) storeNotifyBootMiss(bootRawAnim, boot.dir);
      loadAnim(first.value, "south"); // loadAnim 内部已同步列表/方向/队列高亮
    }
    applyStageRatio();
    requestAnimationFrame(applyStageRatio); // 布局稳定后二次校正
    // 调试钩子：外部验证用
    window.__appState = state;
    window.__rig = rig;
    window.__renderer = renderer; window.__scene = scene; window.__appCamera = camera;
    window.__checkPose = function () {
      var j = toMap(state.anim.f[state.frame]);
      var M = rig.map;
      var hipErr = worldPos(rig.bones[M.root]).distanceTo(mid(j["LEFT HIP"], j["RIGHT HIP"]));
      var headErr = worldPos(rig.bones[M.neck]).distanceTo(j.NECK);
      var kneeLErr = worldPos(rig.bones[M.thighL]).distanceTo(j["LEFT HIP"]);
      return { model: state.model, frame: state.frame, hipErr: hipErr, headErr: headErr, kneeLErr: kneeLErr, frames: state.anim.f.length };
    };
    window.__switchAnim = function (id, dir) { return loadAnim(id, dir || state.dir); };
    window.__switchModel = function (id) { return switchModel(id); };
    // 缩略图截取钩子（供 gen-thumbs.cjs 无头批量生成用，也可手动调试）：
    // __captureThumb(id, frameIdx?, size?) → dataURL；frameIdx 省略时取中间帧；
    // 取景只按当前帧包围球收紧（不按整段动画），保证缩略图主体大小一致。
    window.__captureThumb = function (id, frameIdx, size, modelId) {
      var S = size || 128;
      var saved = {
        model: state.model, animId: state.animId, dir: state.dir, anim: state.anim, frame: state.frame,
        playing: state.playing, standing: state.standing, rotation: state.rotation,
        cameraHeight: state.cameraHeight, editJoints: state.editJoints
      };
      var savedCamera = camera.clone();
      var savedStyle = canvas.getAttribute("style");
      var savedRatio = renderer.getPixelRatio();
      var savedSize = renderer.getSize(new THREE.Vector2());
      if (state.timer) { clearInterval(state.timer); state.timer = null; }
      try {
        if (modelId && modelId !== state.model) switchModel(modelId, { skipReload: true, silentPersist: true, silentNotify: true });
        state.playing = false; state.standing = false; state.rotation = 0; state.cameraHeight = 0;
        if (!loadAnim(id, "south")) return null; // loadAnim 内部含 frameCamera+renderFrame
        canvas.style.width = S + "px"; canvas.style.height = S + "px";
        renderer.setPixelRatio(1);
        renderer.setSize(S, S, false);
        var n = state.anim.f.length;
        state.frame = (frameIdx != null) ? Math.max(0, Math.min(frameIdx, n - 1)) : Math.floor((n - 1) / 2); // 中间时间点
        frameCamera({ t: state.anim.t, f: [state.anim.f[state.frame]] }); // 仅按当前帧取景
        renderFrame();
        return renderer.domElement.toDataURL("image/png");
      } finally {
        if (saved.model && saved.model !== state.model) switchModel(saved.model, { skipReload: true, silentPersist: true, silentNotify: true });
        canvas.setAttribute("style", savedStyle || "");
        renderer.setPixelRatio(savedRatio);
        renderer.setSize(savedSize.x, savedSize.y, false);
        state.animId = saved.animId; state.dir = saved.dir; state.anim = saved.anim;
        state.frame = saved.frame; state.playing = saved.playing; state.standing = saved.standing;
        state.rotation = saved.rotation; state.cameraHeight = saved.cameraHeight; state.editJoints = saved.editJoints;
        camera.copy(savedCamera);
        if (state.anim) { frameCamera(state.anim); renderFrame(); }
        restartTimer();
      }
    };
  }
  start();
})();

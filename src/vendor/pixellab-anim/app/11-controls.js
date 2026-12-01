/* ===== app/11-controls.js · 播放控制条事件绑定 · 拼接片段：由 build.cjs 按文件名顺序拼入同一 IIFE，不可独立运行 ===== */
  // 双击数值原地编辑：Enter/失焦提交，Esc 或空值取消恢复
  function makeNumEditable(el, opts) {
    if (!el || el.dataset.numEditable) return;
    el.dataset.numEditable = "1";
    el.style.cursor = "text";
    el.addEventListener("dblclick", function () {
      if (el.querySelector("input")) return;
      var cur = parseFloat(el.textContent);
      if (isNaN(cur)) cur = 0;
      var input = document.createElement("input");
      input.type = "number";
      input.min = String(opts.min); input.max = String(opts.max); input.step = String(opts.step || 1);
      input.value = String(cur);
      input.className = "num-edit";
      el.textContent = "";
      el.appendChild(input);
      input.focus();
      input.select();
      var done = false;
      function finish(commit) {
        if (done) return;
        done = true;
        var v = parseFloat(input.value);
        el.textContent = "";
        if (commit && !isNaN(v)) {
          v = Math.max(opts.min, Math.min(opts.max, opts.step ? v : Math.round(v)));
          el.textContent = v + (opts.suffix || "°");
          opts.apply(v);
        } else {
          el.textContent = cur + (opts.suffix || "°");
        }
      }
      input.addEventListener("keydown", function (e) {
        e.stopPropagation();
        if (e.key === "Enter") { e.preventDefault(); finish(true); }
        else if (e.key === "Escape") { e.preventDefault(); finish(false); }
      });
      input.addEventListener("blur", function () { finish(true); });
    });
  }
  function setRotationAngle(angle) {
    state.rotation = normalizeRotation(angle - directionAngle(state.dir));
    syncRotationControls();
    if (state.anim) frameCamera(state.anim);
    renderFrame();
    saveActiveBatchItem();
    notifySelection();
  }

  function syncCameraHeightControl() {
    if (ui.cameraHeightSlider) ui.cameraHeightSlider.value = String(state.cameraHeight);
    var value = document.getElementById("camera-height-value");
    if (value) value.textContent = state.cameraHeight + "°";
  }

  function setCameraHeight(angle) {
    state.cameraHeight = clampCameraHeight(angle);
    syncCameraHeightControl();
    if (state.anim) frameCamera(state.anim);
    renderFrame();
    saveActiveBatchItem();
    notifySelection();
  }

  function applyLightLevel(percent) {
    hemiLight.intensity = 1.6 * percent / 100;
    dirLight.intensity = 2.2 * percent / 100;
    ui.lightSlider.value = String(percent);
    document.getElementById("light-value").textContent = percent + "%";
  }

  function setLightLevel(percent) {
    applyLightLevel(percent);
    renderFrame();
    saveActiveBatchItem();
  }

  function buildControls() {
    ui.playBtn = document.getElementById("play-btn");
    ui.slider = document.getElementById("frame-slider");
    ui.frameLabel = document.getElementById("frame-label");
    ui.colorsToggle = document.getElementById("body-colors-toggle");
    ui.colorsToggle.addEventListener("change", function () {
      setBodyPartColors(ui.colorsToggle.checked);
      renderFrame();
      saveActiveBatchItem();
    });
    var groundToggle = document.getElementById("ground-toggle");
    var groundKey = "pixellab-anim-show-ground";
    try { state.showGround = localStorage.getItem(groundKey) === "1"; } catch (e) {}
    groundToggle.checked = state.showGround;
    groundToggle.addEventListener("change", function () {
      state.showGround = groundToggle.checked;
      try { localStorage.setItem(groundKey, state.showGround ? "1" : "0"); } catch (e) {}
      renderFrame();
    });
    ui.rotationSlider = document.getElementById("free-rotation-slider");
    if (ui.rotationSlider) ui.rotationSlider.addEventListener("input", function () {
      setRotationAngle(parseInt(ui.rotationSlider.value, 10));
    });
    makeNumEditable(document.getElementById("free-rotation-angle"), {
      min: 0, max: 359,
      apply: setRotationAngle
    });
    ui.cameraHeightSlider = document.getElementById("camera-height-slider");
    if (ui.cameraHeightSlider) ui.cameraHeightSlider.addEventListener("input", function () {
      setCameraHeight(parseFloat(ui.cameraHeightSlider.value));
    });
    makeNumEditable(document.getElementById("camera-height-value"), {
      min: CAMERA_HEIGHT_MIN, max: CAMERA_HEIGHT_MAX, step: 0.01,
      apply: setCameraHeight
    });
    ui.lightSlider = document.getElementById("light-slider");
    ui.lightSlider.addEventListener("input", function () {
      setLightLevel(parseInt(ui.lightSlider.value, 10));
    });
    makeNumEditable(document.getElementById("light-value"), {
      min: 0, max: 100, suffix: "%",
      apply: setLightLevel
    });
    var exclusiveToggle = document.getElementById("exclusive-toggle");
    if (exclusiveToggle) exclusiveToggle.addEventListener("change", function () {
      state.exclusiveOnly = !!exclusiveToggle.checked;
      try { localStorage.setItem(EXCLUSIVE_KEY, state.exclusiveOnly ? "1" : "0"); } catch (e) {}
      var metaList = getMeta();
      if (activeCat !== "All" && activeCat !== "Favorites" && !metaList.some(function (m) { return m.category === activeCat; })) {
        activeCat = "All";
      }
      buildTabs();
      buildList();
      if (state.animId && !metaList.some(function (m) { return m.value === state.animId; })) {
        if (metaList[0]) loadAnim(metaList[0].value, state.dir);
      } else {
        syncActiveClasses();
      }
    });
    var modelSelect = document.getElementById("model-select");
    if (modelSelect) {
      if (AVAILABLE_MODELS.length < 2) {
        modelSelect.hidden = true;
      } else {
        modelSelect.addEventListener("change", function () {
          switchModel(modelSelect.value);
        });
      }
    }
    var ratioSelect = document.getElementById("ratio-select");
    if (ratioSelect) ratioSelect.addEventListener("change", function () {
      var v = parseFloat(ratioSelect.value);
      state.stageRatio = isNaN(v) ? 1 : v;
      try { localStorage.setItem(RATIO_KEY, ratioSelect.value); } catch (e) {}
      applyStageRatio();
    });
    var speedSelect = document.getElementById("speed-select");
    if (speedSelect) speedSelect.addEventListener("change", function () {
      state.speed = parseFloat(speedSelect.value) || 1;
      restartTimer(); // 播放中变速立即生效；暂停时仅更新 state，恢复播放时生效
    });
    ui.playBtn.addEventListener("click", function () {
      state.playing = !state.playing;
      if (state.playing) { state.standing = false; state.editJoints = null; }
      ui.playBtn.classList.toggle("paused", !state.playing);
      restartTimer();
      renderFrame();
    });
    ui.standBtn = document.getElementById("stand-btn");
    if (ui.standBtn) ui.standBtn.addEventListener("click", function () {
      state.standing = true;
      state.playing = false;
      ui.playBtn.classList.add("paused");
      restartTimer();
      renderFrame();
    });
    ui.slider.addEventListener("input", function () {
      if (!state.anim) return;
      state.standing = false;
      state.editJoints = null; // 换帧丢弃未保存的编辑
      state.frame = Math.max(0, Math.min(state.anim.f.length - 1, parseInt(ui.slider.value, 10) - 1));
      renderFrame();
    });
    var resetEditBtn = document.getElementById("reset-edit-btn");
    if (resetEditBtn) resetEditBtn.addEventListener("click", resetEdit);
    var importBtn = document.getElementById("import-btn");
    var importFile = document.getElementById("import-file");
    if (importBtn && importFile) {
      importBtn.addEventListener("click", function () { importFile.value = ""; importFile.click(); });
      importFile.addEventListener("change", function () {
        if (importFile.files && importFile.files[0]) importMotionFile(importFile.files[0]);
      });
    }
  }


/* ===== app/10-import.js · 导入外部动作文件（临时播放） · 拼接片段：由 build.cjs 按文件名顺序拼入同一 IIFE，不可独立运行 ===== */
  // ---------- 导入外部动作文件（临时播放：仅内存，刷新即失） ----------
  function jointsToFlat(arr) { // [{x,y,z,label}] → 54 长扁平（按内置 LABELS 顺序）；缺关节 throw 缺失的 label
    var byLabel = {};
    arr.forEach(function (j) { byLabel[j.label] = j; });
    var out = [];
    for (var i = 0; i < LABELS.length; i++) {
      var jt = byLabel[LABELS[i]];
      if (!jt) throw LABELS[i];
      out.push(jt.x, jt.y, jt.z);
    }
    return out;
  }
  function normalizeImportedAnim(j) {
    var expect = LABELS.length * 3;
    // 格式1：Pixellab 导出（rest + frames + camera_tilt），与 data/ 目录同款
    if (Array.isArray(j.rest) && Array.isArray(j.frames) && j.frames.length) {
      var flat = j.frames.map(function (fr) { return jointsToFlat(fr.joints || fr); });
      return { t: typeof j.camera_tilt === "number" ? j.camera_tilt : 30, r: jointsToFlat(j.rest), f: flat };
    }
    // 格式2：内建格式 {t, r, f}
    if (typeof j.t === "number" && Array.isArray(j.r) && Array.isArray(j.f) && j.f.length) {
      if (j.r.length !== expect) throw "__joints__rest:" + j.r.length;
      for (var i = 0; i < j.f.length; i++) if (j.f[i].length !== expect) throw "__joints__frame" + (i + 1) + ":" + j.f[i].length;
      return { t: j.t, r: j.r, f: j.f };
    }
    return null;
  }
  function registerImportedMotion(id, anim, model) {
    var data = getModelData(model);
    var legLength = averageLegLength(toMap(anim.r));
    if (Number.isFinite(legLength) && legLength > 0 && Math.abs(legLength - REFERENCE_LEG_LENGTH) > 1e-6) {
      // 把外部动作的坐标单位对齐到内置动作，队列恢复时无需再次缩放。
      var scale = REFERENCE_LEG_LENGTH / legLength;
      function scaleFrame(frame) { return frame.map(function (value) { return value * scale; }); }
      anim = { t: anim.t, r: scaleFrame(anim.r), f: anim.f.map(scaleFrame) };
    }
    data.anims[animKey(id, "south")] = anim;
    var entry = { value: id, label: id.slice("import:".length) + T().importedSuffix, category: "Custom" };
    var at = data.meta.findIndex(function (m) { return m.value === id; });
    if (at >= 0) data.meta[at] = entry;
    else data.meta.unshift(entry);
  }

  function importMotionFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var anim = null;
      try {
        anim = normalizeImportedAnim(JSON.parse(reader.result));
        if (!anim) { alert(T().errImportFmt); return; }
      } catch (e) {
        var msg = String(e && e.message || e);
        if (msg.indexOf("__joints__") === 0 || LABELS.indexOf(msg) >= 0) {
          alert(T().errImportJoints + " " + msg.replace("__joints__", ""));
        } else {
          alert(T().errImportFmt + "\n" + msg);
        }
        return;
      }
      var name = file.name.replace(/\.json$/i, "");
      var id = "import:" + name;
      registerImportedMotion(id, anim, state.model);
      loadAnim(id, "south"); // 先载入（state 变化），再重建列表以带上 active 高亮
      activeCat = "Custom";
      buildTabs(); buildList();
    };
    reader.readAsText(file);
  }


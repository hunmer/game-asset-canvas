/* ===== app/13-export.js · 导出（视频/序列帧/精灵图/方向图）与导出对话框 · 拼接片段：由 build.cjs 按文件名顺序拼入同一 IIFE，不可独立运行 ===== */
  // ---------- 导出 ----------
  var exporting = false;
  function downloadBlob(blob, name) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  function modalEl() { return document.getElementById("export-modal"); }
  function showProgress(txt) {
    var p = document.getElementById("export-progress");
    p.classList.add("show");
    document.getElementById("export-progress-txt").textContent = txt;
  }
  function setProgress(txt) { document.getElementById("export-progress-txt").textContent = txt; }
  function hideProgress() { document.getElementById("export-progress").classList.remove("show"); }
  function pauseForExport() {
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
    var was = state.playing;
    state.playing = false;
    if (ui.playBtn) ui.playBtn.classList.toggle("paused", true);
    return was;
  }
  function resumeAfterExport(was) {
    if (was) {
      state.playing = true;
      if (ui.playBtn) ui.playBtn.classList.toggle("paused", false);
      restartTimer();
    }
  }
  function currentLabel() {
    var m = getMeta().filter(function (x) { return x.value === state.animId; })[0];
    return (m ? m.label : state.animId) + " · " + tDir(state.dir) + (state.rotation ? " " + state.rotation + "°" : "");
  }
  // ---------- 视图角度文件名段：非默认视角导出时把旋转角/相机高度写进精灵图文件名 ----------
  // rot = 绝对朝向角（基准方向角 + 旋转偏移，与自由旋转滑杆、批量缩略图标题显示一致）；
  // cam = 相机高度滑杆值（1 位小数）。两者为 0（默认视角）时整段省略，标准视角导出保持既有文件名不变。
  function facingAngle(rotation, baseDir) {
    return Math.round(normalizeRotation(directionAngle(baseDir) + (Number(rotation) || 0))) % 360;
  }
  function camAngleTag(cameraHeight) {
    var cam = Math.round((Number(cameraHeight) || 0) * 10) / 10;
    return cam ? ".cam" + cam : "";
  }
  function viewAngleTag(rotation, cameraHeight, baseDir) {
    var facing = facingAngle(rotation, baseDir);
    return (facing ? ".rot" + facing : "") + camAngleTag(cameraHeight);
  }
  // ---------- 批量导出循环的续接钩子：单个导出完成（含异步收尾）后调用 notifyExportDone ----------
  var exportDoneCb = null;
  function notifyExportDone() {
    if (!exportDoneCb) return;
    var cb = exportDoneCb;
    exportDoneCb = null;
    cb();
  }
  function videoMime() {
    var mimes = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    return (window.MediaRecorder && mimes.filter(function (m) { return MediaRecorder.isTypeSupported(m); }))[0] || null;
  }
  function openExport() {
    if (!state.anim || exporting || batchActive) return;
    dialogBatch = false;
    updateExportDialogTexts();
    document.getElementById("dlg-sub").textContent = currentLabel();
    hideProgress();
    modalEl().classList.add("show");
  }
  function closeExport() { if (!exporting && !batchActive) modalEl().classList.remove("show"); }

  function finishExport(was) {
    exporting = false;
    state.frame = 0; renderFrame();
    if (!batchActive) { // 批量模式下不关对话框、不恢复播放，交给循环继续下一项
      hideProgress();
      modalEl().classList.remove("show");
      resumeAfterExport(was);
    }
    notifyExportDone();
  }
  function downloadDataUrl(dataUrl, name) {
    var a = document.createElement("a");
    a.href = dataUrl;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  function blobToDataUrl(blob, cb) {
    var fr = new FileReader();
    fr.onload = function () { cb(fr.result); };
    fr.readAsDataURL(blob);
  }
  function dataUrlToU8(dataUrl) {
    var b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    var bin = atob(b64);
    var u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  // 批量收尾：下载 → 全部文件打成一个 zip（绕开浏览器多文件下载拦截）；导入 → 合并成一条 postMessage（画布端一次拿到全部产物）
  function deliverBatch() {
    var c = batchCollect;
    batchCollect = null;
    if (!c) return;
    if (c.mode === "action-table") {
      parent.postMessage({ type: "pixellab-anim:export", payload: {
        kind: "action-table", loops: c.loops, files: c.files.length === c.count ? c.files : []
      } }, "*");
      return;
    }
    if (!c.files.length) return;
    if (c.mode === "import") {
      parent.postMessage({ type: "pixellab-anim:export", payload: {
        kind: c.kind, label: batchSummary(), batch: true, motions: c.count, files: c.files
      } }, "*");
      return;
    }
    try {
      if (!window.fflate || !window.fflate.zipSync) throw new Error("fflate unavailable");
      var zip = {};
      for (var i = 0; i < c.files.length; i++) zip[c.files[i].name] = dataUrlToU8(c.files[i].dataUrl);
      var blob = new Blob([window.fflate.zipSync(zip)], { type: "application/zip" });
      downloadBlob(blob, "pixellab-anim-batch-" + c.count + ".zip");
    } catch (e) {
      console.error("[PixellabBatchZip]", e);
      alert(T().exportError + e.message);
    }
  }
  function postExport(kind, files, extra) {
    var payload = {
      kind: kind,
      animId: state.animId, dir: state.dir, label: currentLabel(),
      rotationDegrees: state.rotation || null,
      cameraHeightDegrees: state.cameraHeight,
      files: files
    };
    if (extra) for (var k in extra) payload[k] = extra[k];
    parent.postMessage({ type: "pixellab-anim:export", payload: payload }, "*");
  }

  function exportVideo(mode, loops) {
    if (exporting || !state.anim) return;
    var mime = videoMime();
    if (!mime) { alert(T().errNoRecorder); return; }
    exporting = true;
    var was = pauseForExport();
    state.frame = 0;
    renderFrame(); // 开始捕获前先绘制不带预览地面的画面
    var stream = renderer.domElement.captureStream(60);
    var rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8000000 });
    var chunks = [];
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = function () {
      var blob = new Blob(chunks, { type: "video/webm" });
      var name = state.animId + "." + state.dir + ".webm";
      if (batchCollect) {
        blobToDataUrl(blob, function (dataUrl) {
          var file = { name: name, dataUrl: dataUrl, mime: "video/webm" };
          if (batchCollect.mode === "action-table") {
            var meta = batchMeta(state.animId, state.model);
            file.label = meta ? meta.label : state.animId;
            file.description = meta && meta.description || "";
            file.facingDegrees = normalizeRotation(directionAngle(state.dir) + state.rotation);
            file.cameraTiltDegrees = state.anim.t + state.cameraHeight;
            file.loops = loops;
            file.durationMs = state.anim.f.length * loops * 125;
          }
          batchCollect.files.push(file);
          finishExport(was);
        });
      } else if (mode === "import") {
        blobToDataUrl(blob, function (dataUrl) {
          postExport("video", [{ name: name, dataUrl: dataUrl, mime: "video/webm" }], { loops: loops, durationMs: state.anim.f.length * loops * 125 });
          finishExport(was);
        });
      } else {
        downloadBlob(blob, name);
        finishExport(was);
      }
    };
    loops = clampLoops(loops);
    var frames = state.anim.f, total = frames.length * loops, i = 0;
    showProgress(T().exporting + " 0%");
    rec.start();
    (function tick() {
      state.frame = i % frames.length;
      renderFrame();
      i++;
      setProgress(T().exporting + " " + Math.min(100, Math.round(100 * i / total)) + "%");
      if (i <= total) setTimeout(tick, 125);
      else setTimeout(function () { rec.stop(); stream.getTracks().forEach(function (tr) { tr.stop(); }); }, 250);
    })();
  }

  function exportFrames(mode) {
    if (exporting || !state.anim) return;
    exporting = true;
    var was = pauseForExport();
    var frames = state.anim.f, files = [], i = 0;
    var prefix = state.animId + "." + state.dir;
    showProgress(T().exporting + " 0 / " + frames.length);
    (function step() {
      var end = Math.min(i + 4, frames.length);
      for (; i < end; i++) {
        state.frame = i;
        renderFrame();
        var dataUrl = renderer.domElement.toDataURL("image/png");
        files.push({ name: prefix + ".frame_" + String(i + 1).padStart(3, "0") + ".png", dataUrl: dataUrl, mime: "image/png" });
      }
      setProgress(T().exporting + " " + i + " / " + frames.length);
      if (i < frames.length) { setTimeout(step, 0); return; }
      if (batchCollect) { // 批量：全部帧并入收集器，末尾统一交付
        for (var j = 0; j < files.length; j++) batchCollect.files.push(files[j]);
        finishExport(was);
        return;
      }
      if (mode === "import") {
        postExport("frames", files, { frameCount: frames.length });
      } else {
        // 逐张下载（不打包 zip）：间隔触发，避免浏览器拦截多文件下载
        (function dl(j) {
          if (j >= files.length) { finishExport(was); return; }
          downloadDataUrl(files[j].dataUrl, files[j].name);
          setTimeout(function () { dl(j + 1); }, 120);
        })(0);
        return;
      }
      finishExport(was);
    })();
  }

  function exportSpriteSheet(mode) {
    if (exporting || !state.anim) return;
    exporting = true;
    var was = pauseForExport();
    var frames = state.anim.f;
    var cols = Math.min(8, frames.length);
    var rows = Math.ceil(frames.length / cols);
    var src = renderer.domElement;
    var W = src.width, H = src.height;
    var sheet = document.createElement("canvas");
    sheet.width = W * cols; sheet.height = H * rows;
    var ctx = sheet.getContext("2d");
    var meta = {
      animation: state.animId, direction: state.dir,
      facingDegrees: facingAngle(state.rotation, state.dir), // 与文件名 rot 一致的绝对朝向角
      rotationDegrees: state.rotation || 0,                  // 相对基准方向的旋转偏移（与 URL rot= 同义）
      cameraHeightDegrees: state.cameraHeight,               // 与文件名 cam 一致的相机高度角
      frames: frames.length, fps: 8,
      columns: cols, rows: rows,
      frameWidth: W, frameHeight: H,
      framesList: []
    };
    var i = 0;
    showProgress(T().exporting + " 0 / " + frames.length);
    (function step() {
      var end = Math.min(i + 2, frames.length);
      for (; i < end; i++) {
        state.frame = i;
        renderFrame();
        var col = i % cols, row = Math.floor(i / cols);
        ctx.drawImage(src, col * W, row * H);
        meta.framesList.push({ name: "frame_" + String(i + 1).padStart(3, "0"), x: col * W, y: row * H, w: W, h: H });
      }
      setProgress(T().exporting + " " + i + " / " + frames.length);
      if (i < frames.length) { setTimeout(step, 0); return; }
      var prefix = state.animId + "." + state.dir + viewAngleTag(state.rotation, state.cameraHeight, state.dir);
      var pngUrl = sheet.toDataURL("image/png");
      var jsonUrl = "data:application/json;base64," + btoa(unescape(encodeURIComponent(JSON.stringify(meta, null, 2))));
      if (batchCollect) { // 批量：并入收集器（png+json），末尾统一交付
        batchCollect.files.push(
          { name: prefix + ".spritesheet.png", dataUrl: pngUrl, mime: "image/png" },
          { name: prefix + ".spritesheet.json", dataUrl: jsonUrl, mime: "application/json" }
        );
      } else if (mode === "import") {
        var grid = { columns: cols, rows: rows, frameWidth: W, frameHeight: H, frames: frames.length, fps: 8 };
        postExport("sheet", [
          { name: prefix + ".spritesheet.png", dataUrl: pngUrl, mime: "image/png" },
          { name: prefix + ".spritesheet.json", dataUrl: jsonUrl, mime: "application/json" }
        ], { grid: grid, meta: meta });
      } else {
        downloadDataUrl(pngUrl, prefix + ".spritesheet.png");
        setTimeout(function () { downloadDataUrl(jsonUrl, prefix + ".spritesheet.json"); }, 200);
      }
      finishExport(was);
    })();
  }

  function exportDirectionSheet(count, mode) {
    if (exporting || !state.anim) return;
    var dirs = count === 4 ? ["south", "east", "north", "west"] :
      ["north-west", "north", "north-east", "west", "east", "south-west", "south", "south-east"];
    var missing = dirs.filter(function (dir) { return !getAnim(state.animId, dir); });
    if (missing.length) { alert(T().missingDirections + missing.map(tDir).join(", ")); return; }
    var saved = { anim: state.anim, dir: state.dir, frame: state.frame, rotation: state.rotation };
    state.rotation = 0; // 方向图取标准朝向，附加旋转导出后恢复
    var savedCamera = camera.clone();
    var size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio();
    var was = pauseForExport();
    exporting = true;
    try {
      var cell = 512, columns = count === 4 ? 2 : 3;
      var sheet = document.createElement("canvas");
      sheet.width = sheet.height = columns * cell;
      var ctx = sheet.getContext("2d");
      if (!ctx) throw new Error("Canvas 2D unavailable");
      renderer.setPixelRatio(1);
      renderer.setSize(cell, cell, false);
      // 所有方向共用取景范围，避免逐格缩放导致角色大小跳变。
      var allFrames = [];
      dirs.forEach(function (dir) { allFrames = allFrames.concat(getAnim(state.animId, dir).f); });
      frameCamera({ t: saved.anim.t, f: allFrames }, 1);
      var meta = { animation: state.animId, model: state.model || "mannequin", frame: saved.frame + 1, directions: dirs,
        cameraHeightDegrees: state.cameraHeight, columns: columns, rows: columns,
        frameWidth: cell, frameHeight: cell, frames: count, framesList: [] };
      dirs.forEach(function (dir, i) {
        state.anim = getAnim(state.animId, dir);
        state.dir = dir;
        state.frame = Math.min(saved.frame, state.anim.f.length - 1);
        state.rotation = 0; // 逐方向渲染前重置旋转，避免上一方向的自由旋转泄漏进后续方向格
        renderFrame();
        var slot = count === 8 && i >= 4 ? i + 1 : i;
        var x = (slot % columns) * cell, y = Math.floor(slot / columns) * cell;
        ctx.drawImage(renderer.domElement, x, y);
        meta.framesList.push({ direction: dir, frame: state.frame + 1, x: x, y: y, w: cell, h: cell });
      });
      var prefix = state.animId + "." + count + "-directions" + camAngleTag(state.cameraHeight) + ".frame_" + (saved.frame + 1);
      var png = sheet.toDataURL("image/png");
      var json = "data:application/json;base64," + btoa(unescape(encodeURIComponent(JSON.stringify(meta, null, 2))));
      if (batchCollect) { // 批量：并入收集器（png+json），末尾统一交付
        batchCollect.files.push(
          { name: prefix + ".png", dataUrl: png, mime: "image/png" },
          { name: prefix + ".json", dataUrl: json, mime: "application/json" }
        );
      } else if (mode === "import") {
        // 复用 kind "sheet"：画布端同样取 png 建 image 产出；grid 附带网格信息。
        postExport("sheet", [
          { name: prefix + ".png", dataUrl: png, mime: "image/png" },
          { name: prefix + ".json", dataUrl: json, mime: "application/json" }
        ], { grid: { columns: columns, rows: columns, frameWidth: cell, frameHeight: cell, frames: count, directions: count } });
      } else {
        downloadDataUrl(png, prefix + ".png");
        setTimeout(function () { downloadDataUrl(json, prefix + ".json"); }, 200);
      }
      if (!batchActive) modalEl().classList.remove("show");
    } catch (e) {
      console.error("[PixellabDirectionExport]", e);
      alert(T().exportError + e.message);
    } finally {
      state.anim = saved.anim; state.dir = saved.dir; state.frame = saved.frame; state.rotation = saved.rotation;
      renderer.setPixelRatio(ratio);
      renderer.setSize(size.x, size.y, false);
      camera.copy(savedCamera);
      exporting = false;
      renderFrame();
      if (!batchActive) resumeAfterExport(was);
      notifyExportDone();
    }
  }

  // 全帧方向精灵图：所有方向 × 全部帧，一个方向一行。pack "zip"=每方向一张独立 PNG（1×N 行图）打包 zip；
  // "merged"=所有方向合并单张 PNG（行=方向，列=帧）。帧多时格子自适应缩小，保证最长边 ≤ 8192px。
  function exportDirectionSpriteSheet(count, pack, mode) {
    if (exporting || !state.anim) return;
    var dirs = count === 4 ? ["south", "east", "north", "west"] :
      ["north-west", "north", "north-east", "west", "east", "south-west", "south", "south-east"];
    var missing = dirs.filter(function (dir) { return !getAnim(state.animId, dir); });
    if (missing.length) { alert(T().missingDirections + missing.map(tDir).join(", ")); return; }
    var anims = dirs.map(function (dir) { return getAnim(state.animId, dir); });
    var maxFrames = 1, total = 0;
    anims.forEach(function (a) { maxFrames = Math.max(maxFrames, a.f.length); total += a.f.length; });
    var cell = Math.max(64, Math.min(512, Math.floor(8192 / maxFrames)));
    cell -= cell % 2;
    var saved = { anim: state.anim, dir: state.dir, frame: state.frame, rotation: state.rotation };
    var savedCamera = camera.clone();
    var size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio();
    var was = pauseForExport();
    exporting = true;
    var merged = null, mctx = null, rowCtxs = null;
    try {
      state.rotation = 0; // 精灵图取标准朝向，附加旋转导出后恢复
      // 所有方向所有帧共用取景范围，避免角色大小跳变。
      var allFrames = [];
      anims.forEach(function (a) { allFrames = allFrames.concat(a.f); });
      frameCamera({ t: saved.anim.t, f: allFrames }, 1);
      renderer.setPixelRatio(1);
      renderer.setSize(cell, cell, false);
      if (pack === "merged") {
        merged = document.createElement("canvas");
        merged.width = maxFrames * cell; merged.height = count * cell;
        mctx = merged.getContext("2d");
        if (!mctx) throw new Error("Canvas 2D unavailable");
      } else {
        rowCtxs = anims.map(function (a) {
          var c = document.createElement("canvas");
          c.width = a.f.length * cell; c.height = cell;
          var cx = c.getContext("2d");
          if (!cx) throw new Error("Canvas 2D unavailable");
          return cx;
        });
      }
    } catch (e) { // 初始化失败：恢复状态并结束（batchCollect 场景下也必须回调，避免批量循环卡住）
      console.error("[PixellabSpriteExport]", e);
      alert(T().exportError + e.message);
      state.anim = saved.anim; state.dir = saved.dir; state.frame = saved.frame; state.rotation = saved.rotation;
      renderer.setPixelRatio(ratio);
      renderer.setSize(size.x, size.y, false);
      camera.copy(savedCamera);
      exporting = false;
      renderFrame();
      if (!batchActive) {
        hideProgress();
        modalEl().classList.remove("show");
        resumeAfterExport(was);
      }
      notifyExportDone();
      return;
    }
    var meta = {
      animation: state.animId, model: state.model || "mannequin",
      pack: pack, layout: "one-direction-per-row",
      cameraHeightDegrees: state.cameraHeight, // 与文件名 cam 一致的相机高度角
      directions: dirs, fps: 8,
      frameWidth: cell, frameHeight: cell,
      columns: maxFrames, rows: count, frames: total,
      perDirection: []
    };
    anims.forEach(function (a, i) {
      meta.perDirection.push({ direction: dirs[i], row: i, frames: a.f.length, frameList: [] });
    });
    var di = 0, fi = 0, done = 0;
    showProgress(T().exporting + " 0 / " + total);
    (function step() {
      var budget = 2; // 每批渲染 2 帧，保持进度条刷新与页面响应
      while (budget-- > 0 && di < dirs.length) {
        var anim = anims[di];
        state.anim = anim; state.dir = dirs[di]; state.frame = fi;
        renderFrame();
        if (merged) mctx.drawImage(renderer.domElement, fi * cell, di * cell);
        else rowCtxs[di].drawImage(renderer.domElement, fi * cell, 0);
        meta.perDirection[di].frameList.push({ frame: fi + 1, x: fi * cell, y: merged ? di * cell : 0, w: cell, h: cell });
        fi++; done++;
        if (fi >= anim.f.length) { di++; fi = 0; }
      }
      setProgress(T().exporting + " " + done + " / " + total);
      if (di < dirs.length) { setTimeout(step, 0); return; }
      // 渲染完成：组装产物（png + 坐标 JSON）并交付
      var prefix = state.animId + "." + count + "dir" + camAngleTag(state.cameraHeight);
      var files = [];
      if (merged) {
        files.push({ name: prefix + ".spritesheet.png", dataUrl: merged.toDataURL("image/png"), mime: "image/png" });
      } else {
        for (var r = 0; r < anims.length; r++) {
          files.push({ name: state.animId + "." + dirs[r] + camAngleTag(state.cameraHeight) + ".spritesheet.png", dataUrl: rowCtxs[r].canvas.toDataURL("image/png"), mime: "image/png" });
        }
      }
      files.push({ name: prefix + ".spritesheet.json", dataUrl: "data:application/json;base64," + btoa(unescape(encodeURIComponent(JSON.stringify(meta, null, 2)))), mime: "application/json" });
      if (batchCollect) { // 批量：并入收集器，末尾统一交付
        for (var j = 0; j < files.length; j++) batchCollect.files.push(files[j]);
      } else if (mode === "import") {
        // 复用 kind "sheet"：画布端取全部 png 建图片产出，json 留作网格信息展示
        postExport("sheet", files, { grid: { columns: maxFrames, rows: count, frameWidth: cell, frameHeight: cell, frames: total, directions: count, pack: pack } });
      } else if (pack === "zip") {
        try {
          if (!window.fflate || !window.fflate.zipSync) throw new Error("fflate unavailable");
          var zip = {};
          for (var z = 0; z < files.length; z++) zip[files[z].name] = dataUrlToU8(files[z].dataUrl);
          downloadBlob(new Blob([window.fflate.zipSync(zip)], { type: "application/zip" }), prefix + ".spritesheet.zip");
        } catch (e) {
          console.error("[PixellabSpriteZip]", e);
          alert(T().exportError + e.message);
        }
      } else {
        downloadDataUrl(files[0].dataUrl, files[0].name);
        setTimeout(function () { downloadDataUrl(files[1].dataUrl, files[1].name); }, 200);
      }
      // 收尾：恢复导出前状态（异步渲染循环无法用 try/finally，等价逻辑放在完成回调）
      exporting = false;
      state.anim = saved.anim; state.dir = saved.dir; state.frame = saved.frame; state.rotation = saved.rotation;
      renderer.setPixelRatio(ratio);
      renderer.setSize(size.x, size.y, false);
      camera.copy(savedCamera);
      renderFrame();
      if (!batchActive) {
        hideProgress();
        modalEl().classList.remove("show");
        resumeAfterExport(was);
      }
      notifyExportDone();
    })();
  }

  // ---------- 批量导出（header 左侧缩略图队列：+ 添加当前动作，hover 右上角×删除，>1 时显示「导出全部」）----------
  var batchList = [];
  var activeBatchItem = null; // 通过队列缩略图选中后，参数修改只写入这个条目
  var batchActive = false;   // 批量导出执行中（对话框不可关、队列按钮禁用）
  var dialogBatch = false;   // 导出对话框当前是否处于批量模式（操作作用于整个队列）
  var batchCollect = null;   // 批量执行中的收集器 {kind, mode, count, files:[{name,dataUrl,mime}]}：单项不再直接下载/发消息，末尾统一交付（zip 或一条合并消息）
  function readBatchQueue() {
    var imports = new Map();
    batchList.forEach(function (item) {
      if (!item.id.startsWith("import:")) return;
      var motion = getAnim(item.id, item.dir, item.model);
      if (motion) imports.set(item.model + "|" + item.id, { id: item.id, model: item.model, motion: motion });
    });
    return {
      items: batchList.map(function (item) { return Object.assign({}, item); }),
      imports: Array.from(imports.values())
    };
  }
  function notifyBatchQueue() {
    if (window.parent === window) return;
    window.parent.postMessage({
      type: "pixellab-anim:queue",
      payload: readBatchQueue()
    }, window.location.origin);
  }
  function restoreBatchQueue(queue) {
    if (!queue || !Array.isArray(queue.items)) return;
    activeBatchItem = null;
    batchList = queue.items.filter(function (item) {
      return item && typeof item.id === "string" && item.id && AVAILABLE_MODELS.includes(item.model) && directionAngle(item.dir) >= 0;
    }).map(function (item) {
      return {
        id: item.id, model: item.model, dir: item.dir,
        rotation: Number.isFinite(item.rotation) ? normalizeRotation(item.rotation) : 0,
        cameraHeight: Number.isFinite(item.cameraHeight) ? clampCameraHeight(item.cameraHeight) : 0,
        light: Number.isFinite(item.light) ? Math.max(0, Math.min(100, item.light)) : 30,
        colors: item.colors === true,
        thumb: typeof item.thumb === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(item.thumb) ? item.thumb : ""
      };
    });
    if (Array.isArray(queue.imports)) {
      queue.imports.forEach(function (entry) {
        if (!entry || typeof entry.id !== "string" || !entry.id.startsWith("import:") ||
            !batchList.some(function (item) { return item.id === entry.id && item.model === entry.model; })) return;
        try {
          var anim = normalizeImportedAnim(entry.motion);
          if (anim && anim.f.length) registerImportedMotion(entry.id, anim, entry.model);
        } catch (e) { /* 损坏的外部动作数据不影响队列中其他条目 */ }
      });
      buildTabs();
      buildList();
    }
    renderBatchBar();
  }
  function connectBatchQueue() {
    if (window.parent === window) return;
    function receiveQueue(event) {
      if (event.source !== window.parent || event.origin !== window.location.origin ||
          !event.data) return;
      var type = event.data.type;
      if (type !== "pixellab-anim:restore-queue" && type !== "pixellab-anim:export-action-table") return;
      window.removeEventListener("message", receiveQueue);
      if (type === "pixellab-anim:restore-queue") {
        restoreBatchQueue(event.data.payload);
        return;
      }
      try {
        var options = event.data.payload || {};
        if (!videoMime()) throw new Error(T().errNoRecorder);
        restoreBatchQueue(options.queue);
        if (batchList.length !== 9 || !batchList.every(function (item) { return !!getAnim(item.id, item.dir, item.model); })) {
          throw new Error("动作表需要 9 个有效动作");
        }
        state.stageRatio = 1;
        applyStageRatio();
        runBatch("video", "action-table", batchList, options.loops);
      } catch (error) {
        parent.postMessage({ type: "pixellab-anim:export", payload: {
          kind: "action-table", files: [], error: String(error.message || error)
        } }, event.origin);
      }
    }
    window.addEventListener("message", receiveQueue);
    window.parent.postMessage({ type: "pixellab-anim:ready" }, window.location.origin);
  }
  function batchMeta(id, modelId) {
    var list = getMeta(modelId, true);
    for (var i = 0; i < list.length; i++) if (list[i].value === id) return list[i];
    return null;
  }
  function readBatchItem() {
    return {
      id: state.animId, dir: state.dir, model: state.model, rotation: state.rotation,
      cameraHeight: state.cameraHeight, light: Number(ui.lightSlider.value), colors: ui.colorsToggle.checked
    };
  }
  function loadBatchItem(item) {
    state.cameraHeight = item.cameraHeight;
    syncCameraHeightControl();
    applyLightLevel(item.light);
    ui.colorsToggle.checked = item.colors;
    setBodyPartColors(item.colors);
    return loadAnim(item.id, item.dir, item.rotation);
  }
  function batchItemTitle(item) {
    var m = batchMeta(item.id, item.model);
    var angle = normalizeRotation(directionAngle(item.dir) + item.rotation);
    return (m ? m.label : item.id) + " · " + angle + "° · " + T().batchClickTip;
  }
  function captureBatchThumb() {
    // 与 renderFrame 在同一事件中复制，避免 WebGL 在浏览器合成后清空缓冲区。
    var source = renderer.domElement;
    if (!source.width || !source.height || renderer.getContext().isContextLost()) return "";
    try {
      var thumb = document.createElement("canvas");
      var scale = 96 / Math.max(source.width, source.height);
      thumb.width = Math.max(1, Math.round(source.width * scale));
      thumb.height = Math.max(1, Math.round(source.height * scale));
      thumb.getContext("2d").drawImage(source, 0, 0, thumb.width, thumb.height);
      return thumb.toDataURL("image/png");
    } catch (e) {
      return "";
    }
  }
  function saveActiveBatchItem() {
    if (!activeBatchItem || batchActive || exporting) return;
    Object.assign(activeBatchItem, readBatchItem());
    var el = document.querySelector("#batch-list .batch-item.on");
    if (el) el.title = batchItemTitle(activeBatchItem);
    var thumb = captureBatchThumb();
    if (thumb) {
      activeBatchItem.thumb = thumb;
      var img = el && el.querySelector("img");
      if (img) img.src = thumb;
      else if (el) renderBatchBar();
    }
    notifyBatchQueue();
  }
  function batchSummary() {
    var names = batchList.map(function (it) { var m = batchMeta(it.id, it.model); return m ? m.label : it.id; });
    var txt = names.join("、");
    if (txt.length > 42) txt = txt.slice(0, 42) + "…";
    return batchList.length + " " + T().batchCountUnit + "：" + txt;
  }
  function renderBatchBar() {
    var listEl = document.getElementById("batch-list");
    if (!listEl) return;
    listEl.innerHTML = "";
    batchList.forEach(function (item, i) {
      var el = document.createElement("div");
      el.className = "batch-item" + (item === activeBatchItem ? " on" : "");
      el.dataset.testid = "batch-item";
      el.title = batchItemTitle(item);
      var thumb = item.thumb || getThumb(item.id, item.model);
      el.innerHTML = (thumb
        ? '<img src="' + thumb + '" alt="" draggable="false">'
        : '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="5.5" r="2.6"/><path d="M12 8.5v6.5M12 10.5l-5-2.5M12 10.5l5-2.5M12 15l-3.5 6M12 15l3.5 6"/></svg>') +
        '<button class="batch-x" type="button" data-testid="batch-remove" aria-label="' + escapeHtml(T().batchRemove) + '" title="' + escapeHtml(T().batchRemove) + '"><svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M1 1l8 8M9 1l-8 8"/></svg></button>';
      el.addEventListener("click", function () {
        if (batchActive || !getAnim(item.id, item.dir, item.model)) return;
        var itemModel = item.model || "mannequin";
        if (itemModel !== state.model) {
          switchModel(itemModel, { skipReload: true });
          buildTabs(); buildDirs(); buildList();
        }
        activeBatchItem = item;
        loadBatchItem(item);
      });
      el.querySelector(".batch-x").addEventListener("click", function (e) {
        e.stopPropagation();
        if (batchActive) return;
        if (activeBatchItem === item) activeBatchItem = null;
        batchList.splice(i, 1);
        renderBatchBar();
        notifyBatchQueue();
      });
      listEl.appendChild(el);
    });
    // 列表最后一项固定是加号占位：点击把当前动作加入队列
    var add = document.createElement("button");
    add.className = "batch-item batch-add";
    add.type = "button";
    add.dataset.testid = "batch-add";
    add.title = T().batchAddTip;
    add.setAttribute("aria-label", T().batchAddTip);
    add.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 3.2v9.6M3.2 8h9.6"/></svg>';
    add.addEventListener("click", function () {
      if (batchActive || exporting || !state.anim) return;
      var item = readBatchItem();
      for (var j = 0; j < batchList.length; j++) {
        var queued = batchList[j];
        if (Object.keys(item).every(function (key) { return queued[key] === item[key]; })) {
          var exist = listEl.children[j];
          if (exist) { exist.classList.remove("flash"); void exist.offsetWidth; exist.classList.add("flash"); }
          return;
        }
      }
      renderFrame();
      item.thumb = captureBatchThumb();
      batchList.push(item);
      renderBatchBar();
      notifyBatchQueue();
    });
    listEl.appendChild(add);
    var be = document.getElementById("batch-export-btn");
    if (be) { be.hidden = batchList.length <= 1; be.disabled = batchActive; }
    document.getElementById("action-table-export-btn").disabled = batchActive; // 数量超 1 才显示
    document.getElementById("batch-preset-add").disabled = batchActive || !batchList.length;
  }
  // ---------- 循环设置对话框（导出视频/动作表前选循环遍数并预览总秒数）----------
  var LOOP_PRESETS = [1, 2, 3, 5, 10];
  var LOOP_MAX = 20, LOOP_FPS = 8; // 8 帧/秒（125ms/帧），与 exportVideo 录制节奏一致
  var loopCtx = null; // { table, items, onConfirm, onceFrames, known }
  function clampLoops(v) {
    var n = Math.round(Number(v));
    if (!isFinite(n) || n <= 0) n = 2; // 非法输入回默认 2 遍
    return Math.min(LOOP_MAX, Math.max(1, n));
  }
  function loopItemsSummary(items) { // 对话框副标题：单动作显示当前标签，多项显示队列摘要
    if (!items || items.length < 2) return currentLabel();
    var names = items.map(function (it) { var m = batchMeta(it.id, it.model); return m ? m.label : it.id; });
    var txt = names.join("、");
    if (txt.length > 42) txt = txt.slice(0, 42) + "…";
    return items.length + " " + T().batchCountUnit + "：" + txt;
  }
  function loopOnceInfo(items) { // 帧数信息：批量/动作表返回逐动作帧数列表（单个视频长度用），未知项标记为不可预览
    var total = 0, known = true, lens = null;
    if (items && items.length) {
      lens = [];
      for (var i = 0; i < items.length; i++) {
        var anim = getAnim(items[i].id, items[i].dir, items[i].model);
        var n = anim && anim.f && anim.f.length ? anim.f.length : 0;
        if (n) { total += n; lens.push(n); } else known = false;
      }
    } else if (state.anim && state.anim.f && state.anim.f.length) total = state.anim.f.length;
    else known = false;
    return { frames: total, known: known, lens: lens };
  }
  function openLoopDialog(opts) {
    opts = opts || {};
    if (exporting || batchActive) return;
    if (!(opts.items && opts.items.length) && !state.anim) return;
    if (!videoMime()) { alert(T().errNoRecorder); return; }
    var info = loopOnceInfo(opts.items);
    loopCtx = { table: !!opts.table, items: opts.items || null, onConfirm: opts.onConfirm || null, onceFrames: info.frames, videoFrames: info.lens, known: info.known };
    document.getElementById("loop-title").textContent = opts.table ? T().loopTitleTable : T().loopTitle;
    document.getElementById("loop-sub").textContent = loopItemsSummary(opts.items);
    var input = document.getElementById("loop-input");
    input.value = clampLoops(input.value);
    renderLoopPresets();
    updateLoopPreview();
    document.getElementById("loop-modal").classList.add("show");
  }
  function closeLoopDialog() {
    document.getElementById("loop-modal").classList.remove("show");
    loopCtx = null;
  }
  function confirmLoopDialog() {
    if (!loopCtx) return;
    var loops = clampLoops(document.getElementById("loop-input").value);
    var fn = loopCtx.onConfirm;
    closeLoopDialog();
    if (fn) fn(loops);
  }
  function renderLoopPresets() {
    var box = document.getElementById("loop-presets");
    if (!box) return;
    while (box.children.length > 1) box.removeChild(box.lastChild); // 第一个孩子是「快捷」label
    var current = clampLoops(document.getElementById("loop-input").value);
    LOOP_PRESETS.forEach(function (n) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "loop-preset-btn" + (n === current ? " active" : "");
      b.textContent = n + "×";
      b.addEventListener("click", function () {
        var input = document.getElementById("loop-input");
        input.value = n;
        renderLoopPresets();
        updateLoopPreview();
      });
      box.appendChild(b);
    });
  }
  function updateLoopPreview() {
    if (!loopCtx) return;
    var t = T();
    var loops = clampLoops(document.getElementById("loop-input").value);
    var multi = !!(loopCtx.items && loopCtx.items.length > 1);
    if (multi) { // 动作表/批量：每个动作导出一个独立视频——展示单个视频长度（随遍数变化）与视频数量
      var lens = loopCtx.videoFrames || [], lo = Infinity, hi = 0, same = true;
      for (var i = 0; i < lens.length; i++) {
        if (i && lens[i] !== lens[i - 1]) same = false;
        if (lens[i] < lo) lo = lens[i];
        if (lens[i] > hi) hi = lens[i];
      }
      document.getElementById("loop-once-label").textContent = t.loopPerVideoLbl;
      document.getElementById("loop-total-label").textContent = t.loopVideosLbl;
      if (!loopCtx.known || !lens.length) document.getElementById("loop-once").textContent = "–";
      else if (same) document.getElementById("loop-once").textContent = lens[0] * loops + " " + t.loopFramesUnit + " · " + (lens[0] * loops / LOOP_FPS).toFixed(1) + " " + t.loopSecondsUnit;
      else document.getElementById("loop-once").textContent = lo + "–" + hi + " " + t.loopFramesUnit + " · " + (lo * loops / LOOP_FPS).toFixed(1) + "–" + (hi * loops / LOOP_FPS).toFixed(1) + " " + t.loopSecondsUnit;
      document.getElementById("loop-total").textContent = loopCtx.items.length + (t.loopVideosUnit ? " " + t.loopVideosUnit : "");
      return;
    }
    var frames = loopCtx.onceFrames * loops;
    document.getElementById("loop-once-label").textContent = t.loopOnceLbl;
    document.getElementById("loop-total-label").textContent = t.loopTotalLbl;
    document.getElementById("loop-once").textContent = loopCtx.known ? loopCtx.onceFrames + " " + t.loopFramesUnit + " · " + (loopCtx.onceFrames / LOOP_FPS).toFixed(1) + " " + t.loopSecondsUnit : "–";
    document.getElementById("loop-total").textContent = loopCtx.known ? frames + " " + t.loopFramesUnit + " · " + (frames / LOOP_FPS).toFixed(1) + " " + t.loopSecondsUnit : "–";
  }
  function buildLoopDialog() {
    var input = document.getElementById("loop-input");
    function commit() { // 失焦/确认时归位到合法值
      input.value = clampLoops(input.value);
      renderLoopPresets();
      updateLoopPreview();
    }
    function bump(d) {
      input.value = clampLoops(clampLoops(input.value) + d);
      renderLoopPresets();
      updateLoopPreview();
    }
    document.getElementById("loop-minus").addEventListener("click", function () { bump(-1); });
    document.getElementById("loop-plus").addEventListener("click", function () { bump(1); });
    input.addEventListener("input", updateLoopPreview); // 输入中仅刷新预览，不打断打字
    input.addEventListener("change", commit);
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); confirmLoopDialog(); } });
    document.getElementById("loop-cancel").addEventListener("click", closeLoopDialog);
    document.getElementById("loop-start").addEventListener("click", confirmLoopDialog);
  }
  function updateLoopDialogTexts() {
    var t = T();
    document.getElementById("loop-count-label").textContent = t.loopCountLbl;
    document.getElementById("loop-unit").textContent = t.loopUnit;
    document.getElementById("loop-presets-label").textContent = t.loopPresetsLbl;
    document.getElementById("loop-once-label").textContent = t.loopOnceLbl;
    document.getElementById("loop-total-label").textContent = t.loopTotalLbl;
    document.getElementById("loop-fps-hint").textContent = t.loopFpsHint;
    document.getElementById("loop-cancel").textContent = t.dlgClose;
    document.getElementById("loop-start").textContent = t.loopStartBtn;
    document.getElementById("loop-minus").setAttribute("aria-label", t.loopStepDown);
    document.getElementById("loop-plus").setAttribute("aria-label", t.loopStepUp);
    updateLoopPreview(); // 语言切换时按当前模式刷新预览行文案
  }
  function updateExportDialogTexts() {
    var t = T();
    document.getElementById("dlg-title").textContent = dialogBatch ? t.dlgTitleBatch : t.dlgTitle;
    document.getElementById("opt-video-dsc").textContent = dialogBatch ? t.videoDscB : t.videoDsc;
    document.getElementById("opt-frames-dsc").textContent = dialogBatch ? t.framesDscB : t.framesDsc;
    document.getElementById("opt-sheet-dsc").textContent = dialogBatch ? t.sheetDscB : t.sheetDsc;
    document.getElementById("opt-four-dsc").textContent = dialogBatch ? t.fourDscB : t.fourDsc;
    document.getElementById("opt-eight-dsc").textContent = dialogBatch ? t.eightDscB : t.eightDsc;
    document.getElementById("opt-sprite-four-dsc").textContent = dialogBatch ? t.spriteFourDscB : t.spriteFourDsc;
    document.getElementById("opt-sprite-eight-dsc").textContent = dialogBatch ? t.spriteEightDscB : t.spriteEightDsc;
  }
  function openBatchExport() {
    if (exporting || batchActive || !batchList.length) return;
    dialogBatch = true;
    updateExportDialogTexts();
    document.getElementById("dlg-sub").textContent = batchSummary();
    hideProgress();
    modalEl().classList.add("show");
  }
  function runBatch(kind, mode, items, loops, pack) {
    if (exporting || batchActive || !(items || batchList).length) return;
    var was = pauseForExport();
    // 方向图需要全方向数据：先过滤缺失项（批量中逐个 alert 太吵，汇总一次）
    var needDirs = null;
    if (kind === "four" || kind === "sprite4") needDirs = ["south", "east", "north", "west"];
    else if (kind === "eight" || kind === "sprite8") needDirs = ["north-west", "north", "north-east", "west", "east", "south-west", "south", "south-east"];
    var list = (items || batchList).slice(), skipped = [];
    if (needDirs) {
      list = list.filter(function (it) {
        var ok = true;
        for (var d = 0; d < needDirs.length; d++) if (!getAnim(it.id, needDirs[d], it.model)) { ok = false; break; }
        if (!ok) { var m = batchMeta(it.id, it.model); skipped.push(m ? m.label : it.id); }
        return ok;
      });
    }
    if (kind === "video" && !videoMime()) { alert(T().errNoRecorder); resumeAfterExport(was); return; }
    if (!list.length) { alert(T().missingDirections + skipped.join("、")); resumeAfterExport(was); return; }
    if (skipped.length) alert(T().batchSkipAlert.replace("{n}", skipped.length) + skipped.join("、"));
    batchActive = true;
    loops = clampLoops(loops);
    batchCollect = { kind: kind, mode: mode, count: list.length, files: [], loops: loops }; // 收集全部产物，末尾统一交付（loops 记录进交付信息）
    renderBatchBar(); // 禁用队列按钮
    var saved = Object.assign(readBatchItem(), {
      frame: state.frame,
      playing: was, standing: state.standing, editJoints: state.editJoints
    });
    var sub = document.getElementById("dlg-sub");
    var i = 0;
    modalEl().classList.add("show");
    (function next() {
      if (i >= list.length) { // 全部完成：恢复导出前状态
        batchActive = false;
        dialogBatch = false;
        if (saved.model && saved.model !== state.model) {
          switchModel(saved.model, { skipReload: true, silentPersist: true, silentNotify: true });
          buildTabs(); buildDirs(); buildList();
        }
        state.playing = saved.playing; state.standing = saved.standing;
        loadBatchItem(saved);
        state.frame = saved.frame;
        state.editJoints = saved.editJoints;
        renderFrame();
        if (ui.playBtn) ui.playBtn.classList.toggle("paused", !state.playing);
        hideProgress();
        modalEl().classList.remove("show");
        deliverBatch(); // 统一交付：下载→一个 zip；导入→合并一条消息（全部 N 个动作的产物）
        renderBatchBar();
        return;
      }
      var item = list[i]; i++;
      var itemModel = item.model || "mannequin";
      if (itemModel !== state.model) switchModel(itemModel, { skipReload: true, silentPersist: true, silentNotify: true });
      if (!loadBatchItem(item)) { next(); return; }
      pauseForExport(); // loadAnim 内部 restartTimer，这里再次停播
      if (sub) sub.textContent = (mode === "action-table" ? T().actionTableExport : batchSummary()) + " · " + i + " / " + list.length;
      if (kind === "four" || kind === "eight") {
        var n = state.anim.f.length;
        state.frame = Math.floor((n - 1) / 2); // 批量方向图取中间帧（与缩略图一致）
      }
      var firstFile = batchCollect.files.length;
      exportDoneCb = function () {
        // 同动作、同基准朝向的条目可能产出同名文件，按队列顺序加前缀。
        var prefix = String(i).padStart(2, "0") + ".";
        for (var j = firstFile; j < batchCollect.files.length; j++) {
          batchCollect.files[j].name = prefix + batchCollect.files[j].name;
        }
        next();
      };
      if (kind === "video") exportVideo(mode, loops);
      else if (kind === "frames") exportFrames(mode);
      else if (kind === "sheet") exportSpriteSheet(mode);
      else if (kind === "four") exportDirectionSheet(4, mode);
      else if (kind === "sprite4") exportDirectionSpriteSheet(4, pack || "merged", mode);
      else if (kind === "sprite8") exportDirectionSpriteSheet(8, pack || "merged", mode);
      else exportDirectionSheet(8, mode);
    })();
  }

  // ---------- 动作表预设（同浏览器、同源的节点共享）----------
  async function withBatchPresetStore(mode, operation) {
    var db = await new Promise(function (resolve, reject) {
      var request = window.indexedDB.open("pixellab-anim-presets", 1);
      request.onupgradeneeded = function () {
        request.result.createObjectStore("presets", { keyPath: "id", autoIncrement: true });
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error); };
    });
    try {
      return await new Promise(function (resolve, reject) {
        var tx = db.transaction("presets", mode);
        var request = operation(tx.objectStore("presets"));
        tx.oncomplete = function () { resolve(request.result); };
        tx.onabort = function () { reject(tx.error); };
      });
    } finally {
      db.close();
    }
  }
  function updateBatchPresetLabels() {
    var t = T().batchPresets;
    document.getElementById("batch-preset-label").textContent = t.title;
    document.getElementById("batch-preset-add").textContent = t.add;
    document.getElementById("batch-preset-submit").textContent = t.save;
    document.getElementById("batch-preset-cancel").textContent = T().dlgClose;
    var input = document.getElementById("batch-preset-input");
    input.setAttribute("aria-label", t.name);
    input.placeholder = t.name;
  }
  function buildBatchPresets() {
    var details = document.getElementById("batch-presets");
    var trigger = details.querySelector("summary");
    var add = document.getElementById("batch-preset-add");
    var form = document.getElementById("batch-preset-form");
    var input = document.getElementById("batch-preset-input");
    var submit = document.getElementById("batch-preset-submit");
    var cancel = document.getElementById("batch-preset-cancel");
    var list = document.getElementById("batch-preset-list");
    var status = document.getElementById("batch-preset-status");
    var editing = null;

    function editName(preset) {
      editing = preset;
      input.value = preset ? preset.name : "";
      status.textContent = "";
      form.hidden = false;
      input.focus();
      input.select();
    }
    function presetButton(name, click) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "hdr-btn";
      button.textContent = name;
      button.addEventListener("click", click);
      return button;
    }
    async function refresh() {
      status.textContent = "";
      try {
        var presets = await withBatchPresetStore("readonly", function (store) { return store.getAll(); });
        list.replaceChildren();
        var t = T().batchPresets;
        if (!presets.length) {
          var empty = document.createElement("p");
          empty.id = "batch-preset-empty";
          empty.textContent = t.empty;
          list.appendChild(empty);
        }
        presets.reverse().forEach(function (preset) {
          var row = document.createElement("div");
          row.className = "batch-preset-row";
          var apply = presetButton(preset.name, function () {
            if (batchActive || exporting) return;
            restoreBatchQueue(preset.queue);
            notifyBatchQueue();
            details.open = false;
            trigger.focus();
          });
          apply.classList.add("batch-preset-name");
          apply.title = preset.name + " · " + t.apply;
          var rename = presetButton(t.rename, function () { editName(preset); });
          var remove = presetButton(t.remove, async function () {
            if (!window.confirm(t.confirmRemove.replace("{name}", function () { return preset.name; }))) return;
            remove.disabled = true;
            try {
              await withBatchPresetStore("readwrite", function (store) { return store.delete(preset.id); });
              if (editing === preset) form.hidden = true;
              await refresh();
            } catch (e) {
              status.textContent = T().batchPresets.error;
              remove.disabled = false;
            }
          });
          row.append(apply, rename, remove);
          list.appendChild(row);
        });
      } catch (e) {
        status.textContent = T().batchPresets.error;
      }
    }

    details.addEventListener("toggle", function () {
      form.hidden = true;
      if (details.open) refresh();
    });
    document.addEventListener("click", function (event) {
      if (details.open && !details.contains(event.target)) details.open = false;
    });
    details.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (!form.hidden) { form.hidden = true; trigger.focus(); }
      else { details.open = false; trigger.focus(); }
    });
    add.addEventListener("click", function () { editName(null); });
    cancel.addEventListener("click", function () { form.hidden = true; trigger.focus(); });
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      var name = input.value.trim();
      if (!name || submit.disabled || (!editing && !batchList.length)) return;
      var preset = editing;
      var queue = preset ? null : readBatchQueue();
      submit.disabled = true;
      try {
        await withBatchPresetStore("readwrite", function (store) {
          if (!preset) return store.add({ name: name, queue: queue });
          var request = store.get(preset.id);
          request.onsuccess = function () {
            if (request.result) store.put(Object.assign({}, request.result, { name: name }));
          };
          return request;
        });
        form.hidden = true;
        if (details.open) trigger.focus();
        await refresh();
      } catch (e) {
        status.textContent = T().batchPresets.error;
      } finally {
        submit.disabled = false;
      }
    });
  }

  function buildHeader() {
    buildBatchPresets();
    buildLoopDialog();
    document.getElementById("lang-btn").addEventListener("click", function () {
      lang = lang === "zh" ? "en" : "zh";
      applyLang();
    });
    document.getElementById("export-btn").addEventListener("click", openExport);
    document.getElementById("batch-export-btn").addEventListener("click", openBatchExport);
    renderBatchBar(); // 初始渲染（空队列也显示加号占位）
    document.getElementById("dlg-close").addEventListener("click", closeExport);
    modalEl().addEventListener("click", function (e) { if (e.target === modalEl()) closeExport(); });
    // 非嵌入环境（独立打开）隐藏「导入到画布」按钮
    var embedded = window.parent && window.parent !== window;
    var tableButton = document.getElementById("action-table-export-btn");
    tableButton.hidden = !embedded;
    tableButton.addEventListener("click", function () {
      if (!state.animId) return;
      if (batchList.length > 9) { alert(T().actionTableLimit); return; }
      var items = batchList.length ? batchList : [readBatchItem()];
      document.getElementById("dlg-title").textContent = T().actionTableExport;
      // 动作表导出前先弹循环设置（选遍数 + 预览总秒数），确认后才开始录制
      openLoopDialog({ table: true, items: items, onConfirm: function (loops) { runBatch("video", "action-table", items, loops); } });
    });
    ["video", "frames", "sheet", "four", "eight", "sprite-four", "sprite-eight"].forEach(function (k) {
      var imBtn = document.getElementById("opt-" + k + "-im");
      if (imBtn && !embedded) imBtn.style.display = "none";
    });
    // 整行点击 = 下载（保留原交互）；行内按钮各自处理。对话框处于批量模式时操作作用于整个队列
    function doExport(k, mode, count, pack) {
      if (dialogBatch) {
        if (k === "video") { // 批量视频：先选循环遍数（含秒数预览），确认后执行
          openLoopDialog({ items: batchList, onConfirm: function (loops) { runBatch("video", mode, null, loops); } });
          return;
        }
        runBatch(k, mode, null, null, pack);
        return;
      }
      if (k === "video") { // 单动作视频：先选循环遍数（含秒数预览），确认后执行
        openLoopDialog({ onConfirm: function (loops) { exportVideo(mode, loops); } });
        return;
      }
      if (k === "frames") exportFrames(mode);
      else if (k === "sheet") exportSpriteSheet(mode);
      else if (k === "sprite4" || k === "sprite8") exportDirectionSpriteSheet(count, pack, mode);
      else exportDirectionSheet(count, mode);
    }
    document.getElementById("opt-video").addEventListener("click", function () { doExport("video", "download", 0); });
    document.getElementById("opt-frames").addEventListener("click", function () { doExport("frames", "download", 0); });
    document.getElementById("opt-sheet").addEventListener("click", function () { doExport("sheet", "download", 0); });
    document.getElementById("opt-four").addEventListener("click", function () { doExport("four", "download", 4); });
    document.getElementById("opt-eight").addEventListener("click", function () { doExport("eight", "download", 8); });
    // 全帧方向精灵图：整行点击 = 合并单张 PNG 导出
    document.getElementById("opt-sprite-four").addEventListener("click", function () { doExport("sprite4", "download", 4, "merged"); });
    document.getElementById("opt-sprite-eight").addEventListener("click", function () { doExport("sprite8", "download", 8, "merged"); });
    [["video", 0], ["frames", 0], ["sheet", 0], ["four", 4], ["eight", 8]].forEach(function (pair) {
      var k = pair[0], count = pair[1];
      var dl = document.getElementById("opt-" + k + "-dl");
      var im = document.getElementById("opt-" + k + "-im");
      if (dl) dl.addEventListener("click", function (e) { e.stopPropagation(); doExport(k, "download", count); });
      if (im) im.addEventListener("click", function (e) { e.stopPropagation(); doExport(k, "import", count); });
    });
    // 全帧方向精灵图行内按钮：ZIP = 每方向一张独立 PNG 打包，PNG = 合并单张，导入 = 合并单张进画布
    [["sprite-four", 4], ["sprite-eight", 8]].forEach(function (pair) {
      var sk = pair[0], sn = pair[1];
      var zipBtn = document.getElementById("opt-" + sk + "-zip");
      var pngBtn = document.getElementById("opt-" + sk + "-png");
      var imBtn = document.getElementById("opt-" + sk + "-im");
      if (zipBtn) zipBtn.addEventListener("click", function (e) { e.stopPropagation(); doExport("sprite" + sn, "download", sn, "zip"); });
      if (pngBtn) pngBtn.addEventListener("click", function (e) { e.stopPropagation(); doExport("sprite" + sn, "download", sn, "merged"); });
      if (imBtn) imBtn.addEventListener("click", function (e) { e.stopPropagation(); doExport("sprite" + sn, "import", sn, "merged"); });
    });
  }


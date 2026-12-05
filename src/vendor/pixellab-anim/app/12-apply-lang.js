/* ===== app/12-apply-lang.js · 语言切换应用到 DOM · 拼接片段：由 build.cjs 按文件名顺序拼入同一 IIFE，不可独立运行 ===== */
  // ---------- 语言切换 ----------
  function applyLang() {
    document.getElementById("lang-btn").textContent = T().langBtn;
    document.getElementById("export-btn-label").textContent = T().exportBtn;
    var batchLbl = document.getElementById("batch-export-btn-label");
    if (batchLbl) batchLbl.textContent = T().batchExportBtn;
    document.getElementById("action-table-export-btn").textContent = T().actionTableExport;
    renderBatchBar(); // 队列缩略图 title/删除提示随语言刷新
    updateBatchPresetLabels();
    var impLbl = document.getElementById("import-btn-label");
    if (impLbl) impLbl.textContent = T().importFileBtn;
    var exLbl = document.getElementById("exclusive-label");
    if (exLbl) exLbl.textContent = T().exclusiveOnly;
    document.getElementById("dir-lbl").textContent = T().dirLbl;
    document.getElementById("note").textContent = T().note;
    document.getElementById("dlg-title").textContent = T().dlgTitle;
    document.getElementById("dlg-close").textContent = T().dlgClose;
    document.getElementById("opt-video-ttl").textContent = T().videoTtl;
    document.getElementById("opt-frames-ttl").textContent = T().framesTtl;
    document.getElementById("opt-sheet-ttl").textContent = T().sheetTtl;
    updateExportDialogTexts(); // 标题与描述按 单个/批量 模式取文案
    updateLoopDialogTexts(); // 循环设置对话框文案
    document.querySelectorAll(".opt-act-btn .dl-lbl").forEach(function (el) { el.textContent = T().downloadBtn; });
    document.querySelectorAll(".opt-act-btn .im-lbl").forEach(function (el) { el.textContent = T().importBtn; });
    var camLbl = document.getElementById("camera-height-label");
    if (camLbl) camLbl.textContent = T().cameraHeight;
    var bodyLbl = document.getElementById("body-colors-label");
    if (bodyLbl) bodyLbl.textContent = T().bodyColors;
    document.getElementById("ground-label").textContent = T().showGround;
    var standBtn = document.getElementById("stand-btn");
    if (standBtn) { standBtn.title = T().standBtn; standBtn.setAttribute("aria-label", T().standBtn); }
    var jointTitle = document.getElementById("joint-panel-title");
    if (jointTitle) jointTitle.textContent = T().jointPanelTitle;
    var lightLbl = document.getElementById("light-label");
    if (lightLbl) lightLbl.textContent = T().lightLbl;
    var freeRotLbl = document.getElementById("free-rotation-label");
    if (freeRotLbl) freeRotLbl.textContent = T().rotationLbl;
    var speedLbl = document.getElementById("speed-label");
    if (speedLbl) speedLbl.textContent = T().speedLbl;
    var ratioSelect = document.getElementById("ratio-select");
    if (ratioSelect) ratioSelect.title = T().ratioTitle;
    var modelSelect = document.getElementById("model-select");
    if (modelSelect) {
      modelSelect.title = T().modelTitle;
      Array.prototype.forEach.call(modelSelect.options, function (opt) {
        if (T().models && T().models[opt.value]) opt.textContent = T().models[opt.value];
      });
    }
    var resetEditBtnL = document.getElementById("reset-edit-btn");
    if (resetEditBtnL) resetEditBtnL.textContent = T().resetEditBtn;
    var spTitle = document.getElementById("special-export-title");
    if (spTitle) spTitle.textContent = T().specialTitle;
    var fourTtl = document.getElementById("opt-four-ttl");
    if (fourTtl) fourTtl.textContent = T().fourTtl;
    var eightTtl = document.getElementById("opt-eight-ttl");
    if (eightTtl) eightTtl.textContent = T().eightTtl;
    var spSpriteTitle = document.getElementById("sprite-export-title");
    if (spSpriteTitle) spSpriteTitle.textContent = T().spriteTitle;
    var spriteFourTtl = document.getElementById("opt-sprite-four-ttl");
    if (spriteFourTtl) spriteFourTtl.textContent = T().spriteFourTtl;
    var spriteEightTtl = document.getElementById("opt-sprite-eight-ttl");
    if (spriteEightTtl) spriteEightTtl.textContent = T().spriteEightTtl;
    buildJointPanel();
    updateStoreLang(); // BVH 商店文案+已导入 meta 语言重写（须在 buildList 之前，重写后列表立即用新语言）
    buildTabs(); buildDirs(); buildList();
  }


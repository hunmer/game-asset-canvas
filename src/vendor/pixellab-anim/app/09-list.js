/* ===== app/09-list.js · 动作列表/方向/分类标签构建 · 拼接片段：由 build.cjs 按文件名顺序拼入同一 IIFE，不可独立运行 ===== */
  // ---------- 收藏（localStorage 持久化）----------
  var FAV_KEY = "pixellab-anim-favs";
  var favs = (function () {
    try { return JSON.parse(localStorage.getItem(FAV_KEY)) || {}; } catch (e) { return {}; }
  })();
  function saveFavs() { try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch (e) {} }
  function toggleFav(id) {
    if (favs[id]) delete favs[id]; else favs[id] = 1;
    saveFavs();
  }
  var STAR_SVG = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M8 1.6l1.9 3.9 4.2.6-3.1 3 .8 4.2L8 11.3 4.2 13.3l.8-4.2-3.1-3 4.2-.6z"/></svg>';

  function syncExclusiveRow() {
    var row = document.getElementById("exclusive-row");
    var toggle = document.getElementById("exclusive-toggle");
    var countEl = document.getElementById("exclusive-count");
    if (!row) return;
    var own = getExclusiveMeta();
    row.hidden = !own.length;
    if (toggle) toggle.checked = !!state.exclusiveOnly;
    if (countEl) countEl.textContent = own.length ? String(own.length) : "";
  }

  function availableDirs() {
    var metaList = getMeta();
    var probe = (state.animId && metaList.some(function (m) { return m.value === state.animId; }))
      ? state.animId
      : (metaList[0] ? metaList[0].value : "walk");
    var dirs = DIRECTIONS.filter(function (d) { return !!getAnim(probe, d[0]); }).map(function (d) { return d[0]; });
    return dirs.length ? dirs : ["south"];
  }

  function buildList() {
    var root = document.getElementById("motion-list");
    root.innerHTML = "";
    var avail = availableDirs();
    var metaList = getMeta();
    var visible = metaList.filter(function (m) {
      if (activeCat === "Favorites") return !!favs[m.value];
      return activeCat === "All" || m.category === activeCat;
    });
    if (activeCat === "Favorites" && !visible.length) {
      var empty = document.createElement("div");
      empty.className = "fav-empty";
      empty.textContent = T().favEmpty;
      root.appendChild(empty);
      return;
    }

    function makeMotionBtn(m) {
      var has = avail.some(function (d) { return !!getAnim(m.value, d); });
      var b = document.createElement("button");
      b.className = "motion-btn" + (state.animId === m.value ? " active" : "");
      b.dataset.testid = "anim-type-" + m.value;
      b.disabled = !has;
      var thumbSrc = getThumb(m.value);
      var thumbHtml = thumbSrc
        ? '<span class="motion-thumb"><img src="' + thumbSrc + '" alt="" draggable="false"></span>'
        : '<span class="motion-thumb thumb-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="5.5" r="2.6"/><path d="M12 8.5v6.5M12 10.5l-5-2.5M12 10.5l5-2.5M12 15l-3.5 6M12 15l3.5 6"/></svg></span>';
      var descHtml = m.description
        ? '<span class="motion-desc">' + escapeHtml(m.description) + '</span>'
        : '<span class="motion-desc motion-desc-empty"></span>';
      b.innerHTML = thumbHtml +
        '<span class="motion-info">' +
          '<span class="motion-name">' + escapeHtml(m.label) + '</span>' +
          descHtml +
        '</span>' +
        '<span class="fav-star' + (favs[m.value] ? " on" : "") + '" role="button" tabindex="0" aria-label="' + escapeHtml(T().favAria) + '">' + STAR_SVG + '</span>';
      if (has) b.addEventListener("click", function () {
        activeBatchItem = null; // 从动作库打开预览，可以继续添加新的队列条目
        loadAnim(m.value, state.dir);
        document.querySelectorAll(".motion-btn.active").forEach(function (el) { el.classList.remove("active"); });
        b.classList.add("active");
      });
      var star = b.querySelector(".fav-star");
      if (star) {
        star.addEventListener("click", function (e) {
          e.stopPropagation();
          e.preventDefault();
          toggleFav(m.value);
          if (activeCat === "Favorites" && !favs[m.value]) { buildList(); return; } // 在收藏页取消：重渲染移除该项
          star.classList.toggle("on", !!favs[m.value]);
        });
        star.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); star.click(); }
        });
      }
      return b;
    }

    CATEGORIES.forEach(function (cat) {
      var catItems = visible.filter(function (m) { return m.category === cat; });
      if (!catItems.length) return;
      var groups = {};
      var loose = [];
      catItems.forEach(function (m) {
        if (m.group) { (groups[m.group] = groups[m.group] || []).push(m); } else { loose.push(m); }
      });
      Object.keys(groups).sort().forEach(function (g) {
        var items = groups[g];
        var isOpen = expanded[g] !== false;
        var wrap = document.createElement("div");
        wrap.className = "group" + (isOpen ? " open" : "");
        var head = document.createElement("button");
        head.className = "group-head";
        head.innerHTML = "<svg class='chev' viewBox='0 0 16 16'><path d='M6 4l4 4-4 4' fill='none' stroke='currentColor' stroke-width='2'/></svg>" +
          escapeHtml(tGroup(g)) + " <span class='count'>" + items.length + "</span>";
        head.addEventListener("click", function () {
          expanded[g] = !(expanded[g] !== false);
          buildList();
        });
        var body = document.createElement("div");
        body.className = "group-body";
        if (isOpen) {
          items.forEach(function (m) { body.appendChild(makeMotionBtn(m)); });
        }
        wrap.appendChild(head); wrap.appendChild(body);
        root.appendChild(wrap);
      });
      if (loose.length) { // 无分组按钮同样包 group-body，获得行间距
        var looseBody = document.createElement("div");
        looseBody.className = "group-body";
        loose.forEach(function (m) { looseBody.appendChild(makeMotionBtn(m)); });
        root.appendChild(looseBody);
      }
    });
  }

  function directionAngle(dir) {
    return DIRECTIONS.findIndex(function (d) { return d[0] === dir; }) * 45;
  }

  function normalizeRotation(angle) {
    return ((angle % 360) + 360) % 360;
  }

  function syncRotationControls() {
    // 动画数据已经包含基准朝向，state.rotation 保存相对该朝向的偏移。
    var angle = normalizeRotation(directionAngle(state.dir) + state.rotation);
    if (ui.rotationSlider) ui.rotationSlider.value = String(angle);
    var value = document.getElementById("free-rotation-angle");
    if (value) value.textContent = angle + "°";
    var avail = availableDirs();
    document.querySelectorAll("#dir-group .dir-btn").forEach(function (b) {
      b.disabled = avail.indexOf(b.dataset.dir) < 0;
      var active = !b.disabled && angle === directionAngle(b.dataset.dir);
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });
  }

  function buildDirs() {
    var root = document.getElementById("dir-group");
    root.innerHTML = "";
    DIRECTIONS.forEach(function (d) {
      var b = document.createElement("button");
      b.className = "dir-btn";
      b.dataset.dir = d[0];
      b.textContent = tDir(d[0]);
      b.addEventListener("click", function () {
        if (state.animId) {
          if (loadAnim(state.animId, d[0], 0)) saveActiveBatchItem();
        } else {
          state.dir = d[0];
          state.rotation = 0;
          syncRotationControls();
        }
      });
      root.appendChild(b);
    });
    syncRotationControls();
  }

  function buildTabs() {
    var root = document.getElementById("cat-tabs");
    root.innerHTML = "";
    var metaList = getMeta();
    CAT_TABS.forEach(function (c) {
      if (c !== "All" && c !== "Favorites" && !metaList.some(function (m) { return m.category === c; })) return;
      var b = document.createElement("button");
      b.className = "tab-btn" + (activeCat === c ? " active" : "");
      b.textContent = tCat(c);
      b.addEventListener("click", function () { activeCat = c; buildTabs(); buildList(); });
      root.appendChild(b);
    });
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // ---------- 右侧预览区：当前动作描述（loadAnim 末尾调用，函数声明在同 IIFE 内提升可用）----------
  function updateAnimDesc() {
    var box = document.getElementById("anim-desc");
    if (!box) return;
    var m = getMeta().filter(function (x) { return x.value === state.animId; })[0];
    if (!m || !m.description) { box.hidden = true; box.textContent = ""; return; }
    box.hidden = false;
    box.innerHTML = '<div class="anim-desc-name">' + escapeHtml(m.label) + '</div>' +
      '<div class="anim-desc-text">' + escapeHtml(m.description) + '</div>';
  }


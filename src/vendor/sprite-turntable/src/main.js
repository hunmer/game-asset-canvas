/**
 * 立绘转台（sprite-turntable）vendor 应用。
 *
 * 交互转台移植自 sprite-turntable-demo：透明帧序列按角度查表绘制（高 DPI canvas）、
 * 左侧角色列表 / 参考图列表、拖拽旋转 / 滚轮缩放 / 空格自动旋转 / 方向键 ±5° / R 重置、
 * 旋转方向归一（direction ±1）、原始环绕视频对比模式、4 套舞台背景。
 *
 * 与宿主（src/components/SpriteTurntableDialog.jsx）经同源 postMessage 通信，
 * 协议前缀 `turntable:`，消息体 { type, payload }：
 *   iframe→父  turntable:ready {}                                挂载完成
 *   iframe→父  turntable:generate-video { reference }            请求生成 360° 环绕视频
 *   iframe→父  turntable:export-character { character }          输出角色转身帧到节点
 *   iframe→父  turntable:request-add-references {}               请求上传参考图
 *   iframe→父  turntable:collected-state { characters, settings } 关闭前状态回传（settings 含 bgTheme/uiTheme）
 *   父→iframe  turntable:init { references, characters, settings } 初始化全量状态（settings 恢复 bgTheme/uiTheme）
 *   父→iframe  turntable:references { references }               参考图列表更新
 *   父→iframe  turntable:progress { busy, message, referenceId }  生成流程进度
 *   父→iframe  turntable:character-added { character }           新角色加入
 *   父→iframe  turntable:collect-state {}                        请求状态回传
 */

const ORIGIN = window.location.origin;
const AUTO_SPIN_DEG_PER_SEC = 62;
const ZOOM_MIN = 1;
const ZOOM_MAX = 2.5;
const HINT_FADE_MS = 6000;

/* ---------------- 宿主桥 ---------------- */

function postToHost(type, payload = {}) {
  try {
    window.parent.postMessage({ type, payload }, ORIGIN);
  } catch (err) {
    console.error('[turntable] postToHost failed:', err);
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ---------------- 状态 ---------------- */

const state = {
  references: [], // [{ id, url, name }]
  characters: [], // [{ id, name, thumb, frames: string[], direction: 1|-1, sourceVideo: string|null }]
  activeIndex: -1,
  busy: { active: false, message: '', referenceId: null },
};

const view = {
  mode: 'cutout', // 'cutout' | 'video'
  bgTheme: 'dark',
  uiTheme: 'light', // 'light' | 'dark'（UI 主题；舞台背景 bgTheme 独立）
  yaw: 0,
  zoom: 1,
  panY: 0,
  autoSpin: false,
  lastSpinTs: 0,
  rafId: null,
  dragging: false,
  lastX: 0,
  lastY: 0,
  isSeeking: false,
  desiredTime: null,
  videoWarmedUp: false,
  videoReadyFor: '',
};

const frameCache = new Map(); // charId -> { images: (Image|null)[], loaded, failed, ready, queue, active }

/* ---------------- DOM ---------------- */

const $ = (id) => document.getElementById(id);
const stageEl = $('stage');
const canvasEl = $('cutout-canvas');
const ctx = canvasEl.getContext('2d');
const videoWrapEl = $('video-wrap');
const videoEl = $('turntable-video');
const yawInput = $('yaw');
const zoomInput = $('zoom');
const angleOut = $('angle');
const scaleOut = $('scale');
const modeBtn = $('mode-btn');
const spinBtn = $('spin-btn');
const resetBtn = $('reset-btn');
const addRefBtn = $('add-ref-btn');
const exportBtn = $('export-btn');
const hintEl = $('hint');
const charListEl = $('char-list');
const charEmptyEl = $('char-empty');
const refWidgetEl = $('ref-widget');
const badgeTitleEl = $('badge-title');
const stageGuideEl = $('stage-guide');
const themeBtn = $('theme-btn');
const swatches = Array.from(document.querySelectorAll('.swatch'));

/* ---------------- 几何 / 角度 ---------------- */

function normalizeAngle(deg) {
  let d = ((deg % 360) + 360) % 360;
  if (d > 180) d -= 360;
  return d;
}

function yawToFrameIndex(deg, char) {
  const n = (char.frames || []).length;
  if (!n) return 0;
  const signed = -deg * (char.direction || 1);
  const norm = ((signed % 360) + 360) % 360;
  return Math.round((norm / 360) * n) % n;
}

function yawToTime(yaw) {
  const dur = getLoopDuration();
  if (!dur) return 0;
  return ((((-yaw % 360) + 360) % 360) / 360) * dur;
}

function timeToYaw(t) {
  const dur = getLoopDuration();
  if (!dur) return 0;
  const progress = (t % dur) / dur;
  return normalizeAngle(-progress * 360);
}

function getLoopDuration() {
  if (Number.isFinite(videoEl.duration) && videoEl.duration > 0.2) return videoEl.duration;
  return 0;
}

/* ---------------- 透明帧加载（优先正面、向两侧环状扩散） ---------------- */

function ensureCutoutLoaded(char) {
  const frames = (char.frames || []).filter(Boolean);
  let entry = frameCache.get(char.id);
  if (entry) return entry;
  entry = { images: new Array(frames.length), loaded: 0, failed: 0, ready: false, queue: [], active: 0 };
  frameCache.set(char.id, entry);
  if (!frames.length) {
    entry.ready = true;
    return entry;
  }
  const order = [0];
  const seen = new Set([0]);
  for (let d = 1; d < frames.length; d++) {
    for (const idx of [d, frames.length - d]) {
      if (idx >= 0 && idx < frames.length && !seen.has(idx)) {
        seen.add(idx);
        order.push(idx);
      }
    }
  }
  entry.queue = order;
  pumpQueue(entry, frames, char);
  return entry;
}

function pumpQueue(entry, frames, char) {
  while (entry.active < 4 && entry.queue.length) {
    const idx = entry.queue.shift();
    if (entry.images[idx]) continue;
    entry.active++;
    const img = new Image();
    img.decoding = 'async';
    const onDone = (ok) => {
      if (ok) {
        entry.images[idx] = img;
        entry.loaded++;
      } else {
        entry.failed++;
      }
      entry.active--;
      if (entry.loaded + entry.failed >= frames.length) entry.ready = true;
      if (state.activeIndex >= 0 && state.characters[state.activeIndex]?.id === char.id && view.mode === 'cutout') {
        drawCanvas();
      }
      pumpQueue(entry, frames, char);
    };
    img.onload = () => onDone(true);
    img.onerror = () => onDone(false);
    img.src = frames[idx];
  }
}

/* ---------------- 画布绘制 ---------------- */

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = stageEl.clientWidth;
  const h = stageEl.clientHeight;
  if (w > 0 && h > 0) {
    canvasEl.width = Math.round(w * dpr);
    canvasEl.height = Math.round(h * dpr);
    drawCanvas();
  }
}

function drawCanvas() {
  if (view.mode !== 'cutout') return;
  const w = canvasEl.width;
  const h = canvasEl.height;
  ctx.clearRect(0, 0, w, h);
  const char = state.characters[state.activeIndex];
  if (!char) return;
  const entry = frameCache.get(char.id);
  if (!entry || !entry.images.length) return;
  const idx = yawToFrameIndex(view.yaw, char);
  let img = entry.images[idx];
  if (!img) {
    const n = entry.images.length;
    for (let d = 1; d < n; d++) {
      img = entry.images[(idx + d) % n] || entry.images[(idx - d + n) % n];
      if (img) break;
    }
  }
  if (!img) return;
  const dpr = w / Math.max(stageEl.clientWidth, 1);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const baseScale = (h - 104 * dpr) / img.naturalHeight;
  const scale = baseScale * view.zoom;
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  const maxPan = (view.zoom - 1) * (stageEl.clientHeight - 96) * 0.42;
  view.panY = Math.max(-maxPan, Math.min(maxPan, view.panY));
  const x = (w - drawW) / 2;
  const y = (h - 76 * dpr - drawH) / 2 + (1 - view.zoom) * (-drawH * 0.08) + view.panY * dpr;
  ctx.drawImage(img, x, y, drawW, drawH);
}

/* ---------------- 视频对比模式 ---------------- */

function updateVideoSrc(char) {
  const src = char?.sourceVideo || '';
  if (view.videoReadyFor === (char?.id || '')) return;
  view.videoReadyFor = char?.id || '';
  view.videoWarmedUp = false;
  view.isSeeking = false;
  view.desiredTime = null;
  if (src) {
    videoEl.src = src;
    videoEl.load();
  } else {
    videoEl.removeAttribute('src');
    videoEl.load();
  }
}

function warmUpVideo() {
  if (view.videoWarmedUp) return;
  view.videoWarmedUp = true;
  videoEl.currentTime = 0;
  const p = videoEl.play();
  if (p && typeof p.then === 'function') {
    p.then(() => {
      videoEl.pause();
      videoEl.currentTime = view.desiredTime ?? yawToTime(view.yaw);
    }).catch(() => {});
  }
}

function commitSeek() {
  view.isSeeking = false;
  if (view.desiredTime == null) return;
  const dur = getLoopDuration();
  if (!dur) return;
  const t = view.desiredTime;
  view.yaw = timeToYaw(t);
  videoEl.currentTime = t;
  renderHUD();
  drawCanvas();
}

function requestSeek(newTime) {
  const dur = getLoopDuration();
  if (!dur) return;
  view.isSeeking = true;
  view.desiredTime = Math.max(0, Math.min(dur - 0.01, newTime));
  if (videoEl.readyState < 2) return; // 等待 canplay 后的 loadedmetadata/seeked 路径
  videoEl.currentTime = view.desiredTime;
}

videoEl.addEventListener('loadedmetadata', () => {
  if (view.desiredTime != null) requestSeek(view.desiredTime);
});
videoEl.addEventListener('canplay', () => {
  if (view.mode === 'video') warmUpVideo();
});
videoEl.addEventListener('seeked', () => {
  commitSeek();
});

function setMode(next) {
  if (next === view.mode) return;
  if (next === 'video') {
    const char = state.characters[state.activeIndex];
    if (!char || !char.sourceVideo) {
      showTransientHint('当前角色没有原始环绕视频');
      return;
    }
  }
  view.mode = next;
  document.body.classList.toggle('mode-video', view.mode === 'video');
  modeBtn.textContent = view.mode === 'video' ? '原始视频' : '透明抠图';
  modeBtn.classList.toggle('active', view.mode === 'cutout');
  if (view.mode === 'video') {
    videoEl.play().catch(() => {});
    warmUpVideo();
  } else {
    videoEl.pause();
    drawCanvas();
  }
  updateBadge();
  updateStageGuide();
}

/* ---------------- 自动旋转 / 渲染循环 ---------------- */

function setAutoSpin(on) {
  view.autoSpin = !!on;
  spinBtn.classList.toggle('active', view.autoSpin);
  if (view.autoSpin) {
    view.lastSpinTs = performance.now();
    if (view.rafId == null) view.rafId = requestAnimationFrame(spinLoop);
  }
}

function spinLoop(ts) {
  view.rafId = requestAnimationFrame(spinLoop);
  if (!view.autoSpin) return;
  const dt = Math.min((ts - view.lastSpinTs) / 1000, 0.1);
  view.lastSpinTs = ts;
  if (view.mode === 'cutout') {
    view.yaw = normalizeAngle(view.yaw - AUTO_SPIN_DEG_PER_SEC * dt);
    drawCanvas();
  } else if (!videoEl.paused && !view.isSeeking) {
    view.yaw = timeToYaw(videoEl.currentTime);
  } else if (view.isSeeking) {
    view.yaw = timeToYaw(view.desiredTime || 0);
  }
  renderHUD();
}

function resetView() {
  view.yaw = 0;
  view.zoom = 1;
  view.panY = 0;
  if (view.mode === 'video') requestSeek(0);
  renderHUD();
  drawCanvas();
  showTransientHint('视角已重置');
}

function renderHUD() {
  view.yaw = normalizeAngle(view.yaw);
  yawInput.value = String(Math.round(view.yaw));
  const yawFill = ((view.yaw + 180) / 360) * 100;
  yawInput.style.setProperty('--fill', `${yawFill}%`);
  const deg = Math.round(view.yaw);
  angleOut.textContent = deg === 0 ? '正面' : `${deg > 0 ? '+' : ''}${deg}°`;
  zoomInput.value = view.zoom.toFixed(2);
  const zoomFill = ((view.zoom - ZOOM_MIN) / (ZOOM_MAX - ZOOM_MIN)) * 100;
  zoomInput.style.setProperty('--fill', `${zoomFill}%`);
  scaleOut.textContent = `${view.zoom.toFixed(2)}×`;
}

/* ---------------- 列表渲染 ---------------- */

function renderRefList() {
  refWidgetEl.classList.toggle('processing', state.busy.active);
  if (!state.references.length) {
    refWidgetEl.innerHTML = `
      <div class="ref-drop" role="button" tabindex="0" title="上传人物参考图">
        <span class="drop-icon">＋</span>
        <span>上传人物参考图</span>
        <span class="drop-sub">点击选择 · 正面立绘、纯色背景更佳</span>
      </div>
    `;
    const drop = refWidgetEl.querySelector('.ref-drop');
    const pick = () => postToHost('turntable:request-add-references', {});
    drop.addEventListener('click', pick);
    drop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pick();
      }
    });
    return;
  }
  // 单一上传组件：只展示最新一张参考图（不展示历史列表）
  const ref = state.references[state.references.length - 1];
  const total = state.references.length;
  const busyAny = state.busy.active;
  refWidgetEl.innerHTML = `
    <div class="ref-current">
      <div class="ref-thumb"><img src="${escapeHtml(ref.url)}" alt="" loading="lazy" draggable="false"></div>
      <div class="ref-meta">
        <span class="ref-name" title="${escapeHtml(ref.name)}">${escapeHtml(ref.name)}</span>
        ${total > 1 ? `<span class="ref-count">共 ${total} 张 · 使用最新</span>` : ''}
      </div>
    </div>
    <div class="ref-actions">
      <button class="btn primary small" type="button" ${busyAny ? 'disabled' : ''}>${busyAny ? '⏳ 生成中…' : '🎬 生成视频'}</button>
      <button class="btn small" type="button" ${busyAny ? 'disabled' : ''}>更换</button>
    </div>
  `;
  const [genBtn, changeBtn] = refWidgetEl.querySelectorAll('.ref-actions .btn');
  genBtn.addEventListener('click', () => {
    if (state.busy.active) return;
    postToHost('turntable:generate-video', {
      reference: { id: ref.id, url: ref.url, name: ref.name },
    });
  });
  changeBtn.addEventListener('click', () => {
    if (state.busy.active) return;
    postToHost('turntable:request-add-references', {});
  });
}

function renderCharList() {
  charListEl.innerHTML = '';
  charEmptyEl.style.display = state.characters.length ? 'none' : '';
  state.characters.forEach((char, index) => {
    const card = document.createElement('div');
    card.className = 'char-card' + (index === state.activeIndex ? ' active' : '');
    card.dataset.index = String(index);
    const n = (char.frames || []).length;
    card.innerHTML = `
      <div class="char-thumb"><img src="${escapeHtml(char.thumb || (char.frames || [])[0] || '')}" alt="" draggable="false"></div>
      <div class="char-meta">
        <span class="char-name" title="双击重命名">${escapeHtml(char.name)}</span>
        <span class="char-tag">${n} 帧 · ${char.direction === -1 ? '↺ 逆向' : '↻ 正向'}${char.sourceVideo ? ' · 有原视频' : ''}</span>
        <span class="char-index">#${String(index + 1).padStart(2, '0')}</span>
      </div>
      <div class="char-actions">
        <button class="icon-btn" data-act="export" type="button" title="输出该角色转身动作到节点">⤓</button>
        <button class="icon-btn" data-act="flip" type="button" title="反转旋转方向">⇄</button>
        <button class="icon-btn danger" data-act="remove" type="button" title="移除角色">✕</button>
      </div>
    `;
    card.addEventListener('click', (e) => {
      const actBtn = e.target.closest('[data-act]');
      if (actBtn) {
        e.stopPropagation();
        const act = actBtn.dataset.act;
        if (act === 'export') exportCharacter(char);
        else if (act === 'flip') flipCharacter(char);
        else if (act === 'remove') removeCharacter(index);
        return;
      }
      selectCharacter(index);
    });
    const nameEl = card.querySelector('.char-name');
    nameEl.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      startRename(nameEl, char);
    });
    charListEl.appendChild(card);
  });
  updateExportBtnState();
  updateStageGuide();
}

function startRename(nameEl, char) {
  if (nameEl.querySelector('input')) return;
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'rename-input';
  input.value = char.name;
  nameEl.textContent = '';
  nameEl.appendChild(input);
  input.focus();
  input.select();
  const commit = () => {
    const v = input.value.trim();
    if (v) char.name = v;
    nameEl.textContent = char.name;
    updateBadge();
  };
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') input.blur();
    else if (e.key === 'Escape') {
      input.value = char.name;
      input.blur();
    }
  });
}

/* ---------------- 角色操作 ---------------- */

function selectCharacter(index) {
  if (index < 0 || index >= state.characters.length) return;
  state.activeIndex = index;
  const char = state.characters[index];
  ensureCutoutLoaded(char);
  updateVideoSrc(char);
  if (view.mode === 'video' && !char.sourceVideo) {
    view.mode = 'cutout';
    document.body.classList.remove('mode-video');
    modeBtn.textContent = '透明抠图';
    modeBtn.classList.add('active');
  }
  renderCharList();
  updateBadge();
  drawCanvas();
  if (view.mode === 'video') warmUpVideo();
}

function exportCharacter(char) {
  if (!char || !(char.frames || []).length) return;
  postToHost('turntable:export-character', {
    character: {
      id: char.id,
      name: char.name,
      thumb: char.thumb || char.frames[0] || '',
      frames: char.frames,
      direction: char.direction || 1,
      sourceVideo: char.sourceVideo || null,
    },
  });
  showTransientHint(`已请求输出「${char.name}」的 ${char.frames.length} 帧转身动作`);
}

function flipCharacter(char) {
  if (!char) return;
  char.direction = (char.direction || 1) === 1 ? -1 : 1;
  renderCharList();
  drawCanvas();
  showTransientHint(`「${char.name}」旋转方向已${char.direction === 1 ? '恢复正向' : '反转为逆向'}`);
}

function removeCharacter(index) {
  const char = state.characters[index];
  if (!char) return;
  state.characters.splice(index, 1);
  frameCache.delete(char.id);
  if (state.activeIndex >= state.characters.length) {
    state.activeIndex = state.characters.length - 1;
  }
  const active = state.characters[state.activeIndex];
  if (active) {
    ensureCutoutLoaded(active);
    updateVideoSrc(active);
  } else {
    updateVideoSrc(null);
    if (view.mode === 'video') setMode('cutout');
  }
  renderCharList();
  updateBadge();
  drawCanvas();
  showTransientHint(`已移除「${char.name}」`);
}

function addCharacter(payload) {
  const character = normalizeCharacter(payload?.character);
  if (!character || !character.frames.length) return;
  const i = state.characters.findIndex((c) => c.id === character.id);
  if (i >= 0) state.characters[i] = character;
  else state.characters.push(character);
  renderCharList();
  selectCharacter(i >= 0 ? i : state.characters.length - 1);
  showTransientHint(`角色「${character.name}」已加入转台`);
}

/* ---------------- 状态归一 / 父消息 ---------------- */

function normalizeReferences(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((r) => r && typeof r.url === 'string' && r.url)
    .map((r, i) => ({
      id: typeof r.id === 'string' && r.id ? r.id : `ref-${i}`,
      url: r.url,
      name: typeof r.name === 'string' && r.name ? r.name : `参考图 ${i + 1}`,
    }));
}

function normalizeCharacter(c) {
  if (!c || typeof c !== 'object') return null;
  const frames = Array.isArray(c.frames) ? c.frames.filter((f) => typeof f === 'string' && f) : [];
  if (!frames.length) return null;
  return {
    id: typeof c.id === 'string' && c.id ? c.id : `char-${Date.now()}-${Math.floor(Math.random() * 1e4)}`,
    name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : '未命名角色',
    thumb: (typeof c.thumb === 'string' && c.thumb) || frames[0],
    frames,
    direction: c.direction === -1 ? -1 : 1,
    sourceVideo: (typeof c.sourceVideo === 'string' && c.sourceVideo) || null,
  };
}

function applyInit(payload) {
  state.references = normalizeReferences(payload?.references);
  state.characters = (Array.isArray(payload?.characters) ? payload.characters : [])
    .map(normalizeCharacter)
    .filter(Boolean);
  frameCache.clear();
  state.activeIndex = state.characters.length ? 0 : -1;
  if (payload?.settings?.bgTheme) setBgTheme(payload.settings.bgTheme);
  setUiTheme(payload?.settings?.uiTheme);
  const char = state.characters[state.activeIndex];
  if (char) {
    ensureCutoutLoaded(char);
    updateVideoSrc(char);
  }
  view.mode = 'cutout';
  document.body.classList.remove('mode-video');
  modeBtn.textContent = '透明抠图';
  modeBtn.classList.add('active');
  state.busy = { active: false, message: '', referenceId: null };
  renderRefList();
  renderCharList();
  updateBadge();
  resetView();
}

function applyReferences(payload) {
  state.references = normalizeReferences(payload?.references);
  renderRefList();
}

function applyProgress(payload) {
  state.busy = {
    active: !!payload?.busy,
    message: typeof payload?.message === 'string' ? payload.message : '',
    referenceId: payload?.referenceId || null,
  };
  updateBadge();
  renderRefList();
}

function setBgTheme(theme) {
  view.bgTheme = theme;
  document.body.classList.remove('bg-dark', 'bg-light', 'bg-aurora', 'bg-checker');
  document.body.classList.add(`bg-${theme}`);
  swatches.forEach((s) => s.classList.toggle('active', s.dataset.bg === theme));
}

function setUiTheme(theme) {
  view.uiTheme = theme === 'dark' ? 'dark' : 'light';
  document.body.dataset.uiTheme = view.uiTheme;
  themeBtn.textContent = view.uiTheme === 'dark' ? '☀️' : '🌙';
  themeBtn.title = view.uiTheme === 'dark' ? '切换亮色主题' : '切换暗色主题';
}

/* ---------------- 视图杂项 ---------------- */

function updateBadge() {
  if (state.busy.active && state.busy.message) {
    badgeTitleEl.textContent = state.busy.message;
    return;
  }
  const char = state.characters[state.activeIndex];
  if (!char) {
    badgeTitleEl.textContent = '立绘转台';
    return;
  }
  const n = (char.frames || []).length;
  badgeTitleEl.textContent = `${view.mode === 'video' ? '原始视频' : '透明转台'} · ${char.name}（${n} 帧）`;
}

function updateStageGuide() {
  stageGuideEl.classList.toggle('hidden', state.characters.length > 0);
}

function updateExportBtnState() {
  const char = state.characters[state.activeIndex];
  exportBtn.disabled = !char || !(char.frames || []).length;
}

let hintTimer = null;
function showTransientHint(text) {
  if (!text) return;
  hintEl.textContent = text;
  hintEl.classList.remove('fading');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => hintEl.classList.add('fading'), HINT_FADE_MS);
}

/* ---------------- 交互事件 ---------------- */

stageEl.addEventListener('pointerdown', (e) => {
  view.dragging = true;
  view.lastX = e.clientX;
  view.lastY = e.clientY;
  if (view.autoSpin) setAutoSpin(false);
  stageEl.setPointerCapture(e.pointerId);
});

stageEl.addEventListener('pointermove', (e) => {
  if (!view.dragging) return;
  const dx = e.clientX - view.lastX;
  const dy = e.clientY - view.lastY;
  view.lastX = e.clientX;
  view.lastY = e.clientY;
  if (view.mode === 'cutout') {
    const sensitivity = 320 / Math.max(stageEl.clientWidth, 480);
    view.yaw = normalizeAngle(view.yaw + dx * sensitivity);
    if (view.zoom > 1.01) view.panY += dy;
    drawCanvas();
    renderHUD();
  } else {
    const dur = getLoopDuration();
    if (dur) {
      requestSeek((view.desiredTime ?? videoEl.currentTime) - (dx / Math.max(stageEl.clientWidth, 480)) * dur * 1.2);
      view.yaw = timeToYaw(view.desiredTime || 0);
      renderHUD();
    }
  }
});

stageEl.addEventListener('pointerup', (e) => {
  view.dragging = false;
  try { stageEl.releasePointerCapture(e.pointerId); } catch (_) { /* 已释放 */ }
});
stageEl.addEventListener('pointercancel', () => {
  view.dragging = false;
});

stageEl.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (view.mode !== 'cutout') return;
  view.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, view.zoom * Math.exp(-0.0015 * e.deltaY)));
  renderHUD();
  drawCanvas();
}, { passive: false });

window.addEventListener('keydown', (e) => {
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
  if (e.code === 'Space') {
    e.preventDefault();
    setAutoSpin(!view.autoSpin);
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    if (view.autoSpin) setAutoSpin(false);
    view.yaw = normalizeAngle(view.yaw - 5);
    if (view.mode === 'video') requestSeek(yawToTime(view.yaw));
    renderHUD();
    drawCanvas();
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    if (view.autoSpin) setAutoSpin(false);
    view.yaw = normalizeAngle(view.yaw + 5);
    if (view.mode === 'video') requestSeek(yawToTime(view.yaw));
    renderHUD();
    drawCanvas();
  } else if (e.key === 'r' || e.key === 'R') {
    resetView();
  } else if (e.key >= '1' && e.key <= '9') {
    const i = Number(e.key) - 1;
    if (i < state.characters.length) selectCharacter(i);
  }
});

/* HUD 滑条 */

yawInput.addEventListener('input', () => {
  if (view.autoSpin) setAutoSpin(false);
  view.yaw = Number(yawInput.value);
  if (view.mode === 'video') requestSeek(yawToTime(view.yaw));
  renderHUD();
  drawCanvas();
});

zoomInput.addEventListener('input', () => {
  view.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number(zoomInput.value)));
  renderHUD();
  drawCanvas();
});

/* 顶栏按钮 */

modeBtn.addEventListener('click', () => setMode(view.mode === 'cutout' ? 'video' : 'cutout'));
spinBtn.addEventListener('click', () => setAutoSpin(!view.autoSpin));
resetBtn.addEventListener('click', () => resetView());
addRefBtn.addEventListener('click', () => postToHost('turntable:request-add-references', {}));
exportBtn.addEventListener('click', () => exportCharacter(state.characters[state.activeIndex]));

swatches.forEach((s) => {
  s.addEventListener('click', () => setBgTheme(s.dataset.bg));
});

themeBtn.addEventListener('click', () => setUiTheme(view.uiTheme === 'dark' ? 'light' : 'dark'));

window.addEventListener('resize', () => {
  resizeCanvas();
});

/* ---------------- 宿主消息 ---------------- */

window.addEventListener('message', (event) => {
  if (event.origin !== ORIGIN || event.source !== window.parent) return;
  const msg = event.data;
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
  if (!msg.type.startsWith('turntable:')) return;
  const payload = msg.payload || {};
  switch (msg.type) {
    case 'turntable:init':
      applyInit(payload);
      break;
    case 'turntable:references':
      applyReferences(payload);
      break;
    case 'turntable:progress':
      applyProgress(payload);
      break;
    case 'turntable:character-added':
      addCharacter(payload);
      break;
    case 'turntable:collect-state': {
      postToHost('turntable:collected-state', {
        characters: state.characters.map((c) => ({
          id: c.id,
          name: c.name,
          thumb: c.thumb,
          frames: c.frames,
          direction: c.direction || 1,
          sourceVideo: c.sourceVideo || null,
        })),
        settings: { bgTheme: view.bgTheme, uiTheme: view.uiTheme },
      });
      break;
    }
    default:
      break;
  }
});

/* ---------------- 启动 ---------------- */

resizeCanvas();
renderHUD();
renderRefList();
renderCharList();
updateBadge();
updateStageGuide();
setUiTheme(view.uiTheme);
modeBtn.classList.add('active');
postToHost('turntable:ready', {});

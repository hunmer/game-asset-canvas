import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@flow-spaces/ui';

/**
 * 角色舞台对话框：iframe 加载本地 SpriteStage 构建产物
 * （vendor/spritestage/dist/index.html），在浏览器内实测精灵图序列帧动作。
 *
 * 通信协议（spritestage/src/utils/hostBridge.ts 已实现，前缀 spritestage:）：
 *   - iframe→父 `spritestage:ready`：测试台就绪（随后注入素材与草稿）
 *   - 父→iframe `spritestage:load-media`：payload = { sheet?, background?, state? }
 *       sheet = { dataUrl, fileName, url, origin: 'input'|'preset'|'editor',
 *                 atlasFrames?, sourceFormat? }
 *   - 父→iframe `spritestage:export`：请求舞台截图
 *   - iframe→父 `spritestage:exported`：payload = { images: [{ dataUrl, fileName }] } / { error }
 *       每张 dataUrl 经宿主 uploadFile 转 http URL 后 onSave(urls) 写节点产出
 *   - iframe→父 `spritestage:state`（应用网格时立即发送）：payload = { grid, actions, config, gridSetupPending, gridApplied,
 *       sheet: { origin, url?, fileName?, dataUrl?, atlasFrames?, sourceFormat? },
 *       background: { present, url?, fileName?, dataUrl? } }
 *       应用网格或关窗时把编辑器内导入的素材上传落地并 onPersistState 快照
 *
 * 素材来源（单表应用，一次载入一张）：
 * 1. 编辑器内导入（origin=editor，保存草稿时上传并记录 URL）
 * 2. 节点输入：上传图 + 上游连线（多张时载入第一张，可在此切换）
 * 3. 免费合集预设（assets/character-presets/free-character-pack，6 列×13 行）
 * 4. 内置默认骑士表（在应用内「恢复默认」）
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {string[]} props.inputs 输入精灵表 URL（上传 + 上游连线，已排序去重）
 * @param {object} [props.editorState] 上次保存的编辑草稿（data.editorState）
 * @param {(urls: string[]) => void} props.onSave 舞台截图导出完成回调
 * @param {(snapshot: object) => void} props.onPersistState 应用网格或关窗时草稿回写回调
 * @param {() => void} props.onClose
 */

// ===== 免费角色合集（剑与魔法角色包）=====
const PACK_DIR = 'assets/character-presets/free-character-pack';
const PACK_FILES = [
  '002-1787672205983-frames64.png',
  '003-1787672287986-frames64.png',
  '004-1787672375727-frames64.png',
  '005-1787672452862-frames64.png',
  '006-1787672535551-frames64.png',
  '007-1787672619449-frames64.png',
  '008-1787672703578-frames64.png',
  '009-1787672780572-frames64.png',
  '010-1787672861551-frames64.png',
  '011-1787672949440-frames64.png',
  '012-1787673021553-frames64.png',
  '013-1787673104598-frames64.png',
  '014-1787673211741-frames64.png',
  '015-1787673275621-frames64.png',
  '016-1787673359677-frames64.png',
  '017-1787673701973-frames64.png',
  '018-1787673865116-frames64.png',
  '019-1787673946547-frames64.png',
  '020-1787674028085-frames64.png',
  '021-1787674109386-frames64.png',
];
const PACK_COLS = 6;
const PACK_ROWS = 13;

const packRowFrames = (row, from = 0, to = PACK_COLS - 1) => ({
  startFrame: row * PACK_COLS + from,
  endFrame: row * PACK_COLS + to,
});

/**
 * 6×13 剑与魔法包的默认动作映射（数据驱动，不与热键语义硬编码绑定）：
 * - 包 README 官方只定义移动行：第 8/9/10 行（0-based 7/8/9）= 跑·下/左/上，向右 = 向左镜像。
 * - 其余行无官方命名，按行号给通用「动作 N」标签；第 4+5 行、第 6+7 行
 *   按旧舞台观察各为一个 9 帧连续动画（跨行段）。
 * - 待机 = 跑·向下行第 0 帧的静态站姿（对齐包内 Godot 示例 player.gd 的 pause+frame=0），
 *   不用施法行动作充当待机。
 * - 技能热键按动作清单顺序从 SKILL_KEYS 依次分配（j k l u i o p n），
 *   调整清单顺序热键自动跟随，未把 j/k/l 固定在某个语义上。
 * - 行尾空白帧由测试台引擎播放时自动跳过（spritestage 空白帧检测），此处帧数按整行给。
 */
const PACK_SKILL_KEYS = ['j', 'k', 'l', 'u', 'i', 'o', 'p', 'n'];
const PACK_SKILL_SEGMENTS = [
  { name: '动作 1', segments: [{ row: 0, count: 6 }] },
  { name: '动作 2', segments: [{ row: 1, count: 6 }] },
  { name: '动作 3', segments: [{ row: 2, count: 6 }] },
  { name: '动作 4', segments: [{ row: 3, count: 6 }, { row: 4, count: 3 }] },
  { name: '动作 5', segments: [{ row: 5, count: 6 }, { row: 6, count: 3 }] },
  { name: '动作 6', segments: [{ row: 10, count: 6 }] },
  { name: '动作 7', segments: [{ row: 11, count: 6 }] },
  { name: '动作 8', segments: [{ row: 12, count: 6 }] },
];

function buildPackActions() {
  const actions = [
    { id: 'pack_idle', name: '待机', binding: 'idle', ...packRowFrames(7, 0, 0), fps: 4, loop: true, flipX: false },
    { id: 'pack_jump', name: '跳跃', binding: 'jump', ...packRowFrames(1, 0, 3), fps: 8, loop: false, flipX: false },
    { id: 'pack_run_down', name: '跑·向下', binding: 'move_down', ...packRowFrames(7), fps: 10, loop: true, flipX: false },
    { id: 'pack_run_left', name: '跑·向左', binding: 'move_left', ...packRowFrames(8), fps: 10, loop: true, flipX: false },
    { id: 'pack_run_right', name: '跑·向右', binding: 'move_right', ...packRowFrames(8), fps: 10, loop: true, flipX: true },
    { id: 'pack_run_up', name: '跑·向上', binding: 'move_up', ...packRowFrames(9), fps: 10, loop: true, flipX: false },
  ];
  PACK_SKILL_SEGMENTS.forEach((entry, i) => {
    const first = entry.segments[0];
    const last = entry.segments[entry.segments.length - 1];
    actions.push({
      id: `pack_skill_${i + 1}`,
      name: entry.name,
      binding: 'skill',
      hotkey: PACK_SKILL_KEYS[i],
      startFrame: first.row * PACK_COLS,
      endFrame: last.row * PACK_COLS + last.count - 1,
      fps: 10,
      loop: false,
      flipX: false,
    });
  });
  return actions;
}

const PACK_ACTIONS = buildPackActions();

const PACK_GRID = { cols: PACK_COLS, rows: PACK_ROWS };
const FREE_PRESETS = PACK_FILES.map((file, i) => ({
  key: `preset:${i}`, file, label: `角色 ${file.slice(0, 3)}`, dir: PACK_DIR,
}));

function srcAssetUrl(path) {
  return window.AgentSpaces?.srcFileUrl?.(path) ?? path;
}

const presetUrl = ({ dir, file }) => srcAssetUrl(`${dir}/${file}`);

const UUID_SUFFIX_RE = /-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.[^./\\]+)?$/i;

/** 从 URL 提取可读文件名（剥 UUID 后缀，剔除非文件名参数段） */
function extractReadableFileName(url) {
  try {
    const u = new URL(url, window.location.origin);
    const pathParam = u.searchParams.get('path') || u.searchParams.get('url');
    let last = '';
    if (pathParam) {
      const segs = pathParam.split('/').filter(Boolean);
      last = segs[segs.length - 1] || '';
    } else {
      last = u.pathname.split('/').filter(Boolean).pop() || '';
    }
    if (!last) return null;
    const name = decodeURIComponent(last);
    if (/^(file|local-file|proxy-image|src|data)$/i.test(name)) return null;
    return name.replace(UUID_SUFFIX_RE, '$1') || null;
  } catch {
    return null;
  }
}

const toAbsoluteUrl = (url) => {
  try {
    return new URL(url, window.location.origin).href;
  } catch {
    return url;
  }
};

export default function SpriteStageDialog({ open, inputs, editorState, onSave, onPersistState, onClose }) {
  const iframeRef = useRef(null);
  const readyRef = useRef(false);          // 测试台是否就绪
  const injectedRef = useRef(false);       // 本轮初始素材是否已注入
  const stateRef = useRef(null);           // 最新 iframe 状态快照
  const editorSheetRef = useRef(null);     // 编辑器内导入的精灵表（含 dataUrl）
  const editorBgRef = useRef(null);        // 编辑器内导入的背景（dataUrl 或已落地 url）
  const exportingRef = useRef(false);
  const closingRef = useRef(false);
  const gridSaveRef = useRef(null);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const onPersistStateRef = useRef(onPersistState);
  onPersistStateRef.current = onPersistState;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const editorStateRef = useRef(editorState);
  editorStateRef.current = editorState;

  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [exporting, setExporting] = useState(false);
  const [sending, setSending] = useState(false);
  const [selectedKey, setSelectedKey] = useState('');

  const inputList = Array.isArray(inputs) ? inputs : [];

  // 构造测试台 index.html 的同源 URL（参考 GridCutStudioDialog 的 projectId 解析）
  const stageUrl = (() => {
    const AS = window.AgentSpaces;
    let projectId = 'game-asset-canvas';
    if (AS?.srcFileUrl) {
      const sample = AS.srcFileUrl('x');
      const m = sample.match(/\/api\/mini-apps\/([^/]+)\/src\/file/);
      if (m) projectId = m[1];
    }
    return `${window.location.origin}/api/mini-apps/${projectId}/src/file/vendor/spritestage/dist/index.html`;
  })();

  // postMessage 到 iframe（同源，可直访 contentWindow；try/catch 兜底）
  const postToIframe = useCallback((type, payload = {}) => {
    try {
      const w = iframeRef.current?.contentWindow;
      if (!w) return false;
      w.postMessage({ type, payload }, window.location.origin);
      return true;
    } catch (err) {
      console.error('[sprite-stage-parent] postToIframe failed:', err);
      return false;
    }
  }, []);

  // 把一张图 URL 转成 dataUrl（fetch 同源 / proxyImageUrl），附带像素尺寸
  const urlToImageDataUrl = useCallback(async (url) => {
    const AS = window.AgentSpaces;
    const proxied = AS?.proxyImageUrl ? AS.proxyImageUrl(url) : url;
    const resp = await fetch(toAbsoluteUrl(proxied));
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const blob = await resp.blob();
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('精灵表转 base64 失败'));
      reader.readAsDataURL(blob);
    });
    let width = 0;
    let height = 0;
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = dataUrl;
      });
      width = img.naturalWidth;
      height = img.naturalHeight;
    } catch {
      // 尺寸可选，失败不阻断
    }
    return { dataUrl, width, height };
  }, []);

  // dataUrl 经宿主 uploadFile 落地为 http URL
  const uploadDataUrl = useCallback(async (dataUrl, fileName) => {
    const AS = window.AgentSpaces;
    if (!AS?.uploadFile) throw new Error('宿主 uploadFile 不可用');
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], fileName, { type: blob.type || 'image/png' });
    const uploaded = await AS.uploadFile(file);
    const httpUrl = uploaded?.url || uploaded?.httpPath;
    if (!httpUrl) throw new Error('上传未返回 URL');
    return httpUrl;
  }, []);

  // 上次草稿里与本 URL 同身份的网格/动作（素材身份匹配才恢复，避免错配）
  const savedSheetState = (url, origin) => {
    const es = editorStateRef.current || {};
    if (es.sheet?.origin !== origin || !es.sheet?.url) return null;
    if (toAbsoluteUrl(es.sheet.url) !== toAbsoluteUrl(url)) return null;
    if (!es.grid && !es.actions) return null;
    return { grid: es.grid, actions: es.actions };
  };

  // 就绪后注入初始素材（仅一次）：编辑器素材 > 当前输入 > 上次预设 > 默认骑士
  const injectInitialMedia = useCallback(async () => {
    if (!readyRef.current || injectedRef.current) return;
    injectedRef.current = true;
    const es = editorStateRef.current || {};
    try {
      const payload = {};
      let key = '';
      let statusName = '默认骑士';

      if (es.sheet?.origin === 'editor' && es.sheet.url) {
        const fileName = es.sheet.fileName || 'editor-sheet.png';
        const { dataUrl } = await urlToImageDataUrl(es.sheet.url);
        payload.sheet = {
          dataUrl,
          fileName,
          url: es.sheet.url,
          origin: 'editor',
          atlasFrames: es.sheet.atlasFrames,
          sourceFormat: es.sheet.sourceFormat,
        };
        key = 'editor';
        statusName = fileName;
        const saved = savedSheetState(es.sheet.url, 'editor');
        if (saved) payload.state = saved;
      } else if (inputList.length) {
        const savedIndex = es.sheet?.origin === 'input' && es.sheet.url
          ? inputList.findIndex((url) => toAbsoluteUrl(url) === toAbsoluteUrl(es.sheet.url))
          : -1;
        const index = Math.max(0, savedIndex);
        const url = inputList[index];
        const fileName = extractReadableFileName(url) || `sprite-stage-input-${index + 1}.png`;
        const { dataUrl } = await urlToImageDataUrl(url);
        payload.sheet = { dataUrl, fileName, url, origin: 'input' };
        key = `input:${index}`;
        statusName = fileName;
        const saved = savedSheetState(url, 'input');
        if (saved) payload.state = { ...saved };
      } else if (es.sheet?.origin === 'preset' && es.sheet.url) {
        const url = es.sheet.url;
        const fileName = es.sheet.fileName || 'preset.png';
        const image = await urlToImageDataUrl(url);
        payload.sheet = { dataUrl: image.dataUrl, fileName, url, origin: 'preset' };
        const preset = FREE_PRESETS.find((entry) => toAbsoluteUrl(presetUrl(entry)) === toAbsoluteUrl(url));
        key = preset?.key ?? '';
        statusName = preset?.label ?? fileName;
        const saved = savedSheetState(url, 'preset');
        if (saved) payload.state = saved;
        else if (preset) payload.state = { grid: PACK_GRID, actions: PACK_ACTIONS };
      } else if (es.sheet?.origin === 'default' && es.grid) {
        payload.state = { grid: es.grid, actions: es.actions };
      }

      if (!payload.state && es.config) {
        payload.state = { config: es.config };
      } else if (payload.state && es.config) {
        payload.state = { ...payload.state, config: { ...payload.state.config, ...es.config } };
      }

      // 上次保存的舞台背景
      if (es.background?.url) {
        const { dataUrl } = await urlToImageDataUrl(es.background.url);
        payload.background = {
          dataUrl,
          fileName: es.background.fileName || 'stage-background.png',
          url: es.background.url,
        };
      }

      // 草稿要求图片背景但没有背景可注入 → 归一为网格，避免空白舞台
      if (payload.state?.config?.background === 'image' && !payload.background) {
        payload.state = { ...payload.state, config: { ...payload.state.config, background: 'grid' } };
      }

      if (payload.sheet || payload.state) {
        const ok = postToIframe('spritestage:load-media', payload);
        if (!ok) throw new Error('postMessage 到 iframe 失败');
      }
      setSelectedKey(key);
      setStatusMsg(payload.sheet ? `已载入 ${statusName}` : '未载入素材（可上传精灵表或选预设）');
    } catch (err) {
      console.error('[sprite-stage-parent] inject initial media failed:', err);
      setLoadError(`素材注入失败：${err?.message || String(err)}`);
    }
  }, [inputList, urlToImageDataUrl, postToIframe]);

  // 切换素材（select）：输入图 / 预设 / 编辑器素材
  const handlePick = useCallback(async (value) => {
    if (!value || !readyRef.current) return;
    setSending(true);
    try {
      let payload = null;
      if (value === 'editor') {
        const es = editorStateRef.current || {};
        if (!es.sheet?.url) return;
        const fileName = es.sheet.fileName || 'editor-sheet.png';
        const { dataUrl } = await urlToImageDataUrl(es.sheet.url);
        payload = {
          sheet: { dataUrl, fileName, url: es.sheet.url, origin: 'editor', atlasFrames: es.sheet.atlasFrames, sourceFormat: es.sheet.sourceFormat },
          state: savedSheetState(es.sheet.url, 'editor') ?? undefined,
        };
      } else if (value.startsWith('input:')) {
        const idx = Number(value.slice(6)) || 0;
        const url = inputList[idx];
        if (!url) return;
        const fileName = extractReadableFileName(url) || `sprite-stage-input-${idx + 1}.png`;
        const { dataUrl } = await urlToImageDataUrl(url);
        payload = { sheet: { dataUrl, fileName, url, origin: 'input' } };
        const saved = savedSheetState(url, 'input');
        if (saved) payload.state = saved;
      } else {
        const preset = FREE_PRESETS.find((entry) => entry.key === value);
        if (!preset) return;
        const url = presetUrl(preset);
        const image = await urlToImageDataUrl(url);
        const saved = savedSheetState(url, 'preset');
        payload = {
          sheet: { dataUrl: image.dataUrl, fileName: preset.file, url, origin: 'preset' },
          state: saved ? { ...saved, config: editorStateRef.current?.config } : { grid: PACK_GRID, actions: PACK_ACTIONS },
        };
      }
      if (!payload) return;
      const ok = postToIframe('spritestage:load-media', payload);
      if (!ok) throw new Error('postMessage 到 iframe 失败');
      setSelectedKey(value);
      setStatusMsg(`已载入 ${payload.sheet?.fileName || ''}`);
    } catch (err) {
      console.error('[sprite-stage-parent] pick sheet failed:', err);
      setLoadError(`素材载入失败：${err?.message || String(err)}`);
    } finally {
      setSending(false);
    }
  }, [inputList, urlToImageDataUrl, postToIframe]);

  // 导出舞台截图
  const handleExport = useCallback(() => {
    if (!readyRef.current || exportingRef.current) return;
    exportingRef.current = true;
    setExporting(true);
    setStatusMsg('正在截取舞台画面…');
    postToIframe('spritestage:export', {});
  }, [postToIframe]);

  // 应用网格和关闭共用同一保存路径，先把编辑器本地素材落地。
  const persistSnapshot = useCallback(async (snapshot, localSheet, localBg) => {
    if (!snapshot || snapshot.gridSetupPending) return;
    let sheet = snapshot.sheet;
    if (sheet?.origin === 'editor' && !sheet.url) {
      if (!localSheet?.url && !localSheet?.dataUrl) return;
      if (!localSheet.url) {
        localSheet.url = await uploadDataUrl(localSheet.dataUrl, localSheet.fileName);
      }
      sheet = {
        origin: 'editor',
        url: localSheet.url,
        fileName: localSheet.fileName,
        atlasFrames: localSheet.atlasFrames,
        sourceFormat: localSheet.sourceFormat,
      };
    }

    let background;
    if (snapshot.background?.present) {
      if (!snapshot.background.url && localBg?.dataUrl && !localBg.url) {
        try {
          localBg.url = await uploadDataUrl(localBg.dataUrl, localBg.fileName);
        } catch (err) {
          console.error('[sprite-stage-parent] upload background failed:', err);
          background = editorStateRef.current?.background;
        }
      }
      const url = snapshot.background.url || localBg?.url;
      if (url) background = { url, fileName: snapshot.background.fileName || localBg?.fileName };
    }

    const config = snapshot.config?.background === 'image' && !background
      ? { ...snapshot.config, background: 'grid' }
      : snapshot.config;
    onPersistStateRef.current?.({ grid: snapshot.grid, actions: snapshot.actions, config, sheet, background });
  }, [uploadDataUrl]);

  const reportSaveError = useCallback((err) => {
    console.error('[sprite-stage-parent] save state failed:', err);
    setLoadError(`舞台草稿保存失败：${err?.message || String(err)}`);
  }, []);

  const handleClose = useCallback(async () => {
    if (closingRef.current) return;
    closingRef.current = true;
    try {
      if (gridSaveRef.current) await gridSaveRef.current;
      await persistSnapshot(stateRef.current, editorSheetRef.current, editorBgRef.current);
      onCloseRef.current?.();
    } catch (err) {
      reportSaveError(err);
    } finally {
      closingRef.current = false;
    }
  }, [persistSnapshot, reportSaveError]);

  // 全局 message 监听
  useEffect(() => {
    if (!open) return;
    const onMsg = async (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== iframeRef.current?.contentWindow) return;
      const msg = event.data || {};
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

      if (msg.type === 'spritestage:ready') {
        readyRef.current = true;
        setReady(true);
        setStatusMsg('测试台已就绪，准备注入素材…');
        injectInitialMedia();
      } else if (msg.type === 'spritestage:state') {
        const snapshot = msg.payload || {};
        stateRef.current = snapshot;
        const sheetInfo = snapshot.sheet;
        if (sheetInfo?.origin === 'editor') {
          if (sheetInfo.dataUrl) {
            editorSheetRef.current = {
              dataUrl: sheetInfo.dataUrl,
              fileName: sheetInfo.fileName || 'editor-sheet.png',
              atlasFrames: sheetInfo.atlasFrames,
              sourceFormat: sheetInfo.sourceFormat,
            };
            setStatusMsg('编辑器内导入了新的精灵表');
          } else if (sheetInfo.url) {
            editorSheetRef.current = null;
          }
        } else {
          // 切回注入/默认素材 → 清编辑器素材
          editorSheetRef.current = null;
        }
        const bgInfo = snapshot.background;
        if (bgInfo?.present && bgInfo.dataUrl) {
          editorBgRef.current = { dataUrl: bgInfo.dataUrl, fileName: bgInfo.fileName || 'stage-background.png' };
        } else if (bgInfo?.present && bgInfo.url) {
          editorBgRef.current = { url: bgInfo.url, fileName: bgInfo.fileName || 'stage-background.png' };
        } else if (!bgInfo?.present) {
          editorBgRef.current = null;
        }
        if (snapshot.gridApplied) {
          const localSheet = editorSheetRef.current;
          const localBg = editorBgRef.current;
          const save = () => persistSnapshot(snapshot, localSheet, localBg);
          const previous = gridSaveRef.current;
          const pending = (previous ? previous.then(save) : save()).catch(reportSaveError);
          gridSaveRef.current = pending;
          void pending.then(() => {
            if (gridSaveRef.current === pending) gridSaveRef.current = null;
          });
        }
      } else if (msg.type === 'spritestage:exported') {
        const payload = msg.payload || {};
        if (payload.error) {
          exportingRef.current = false;
          setExporting(false);
          setStatusMsg(`截图失败：${payload.error}`);
          return;
        }
        const images = Array.isArray(payload.images) ? payload.images : [];
        if (!images.length) {
          exportingRef.current = false;
          setExporting(false);
          setStatusMsg('测试台没有发送截图');
          return;
        }
        try {
          const AS = window.AgentSpaces;
          if (!AS?.uploadFile) throw new Error('宿主 uploadFile 不可用');
          const urls = [];
          for (let i = 0; i < images.length; i++) {
            const fileName = images[i].fileName || `sprite-stage-${i + 1}.png`;
            const blob = await (await fetch(images[i].dataUrl)).blob();
            const file = new File([blob], fileName, { type: blob.type || 'image/png' });
            const uploaded = await AS.uploadFile(file);
            const httpUrl = uploaded?.url || uploaded?.httpPath;
            if (httpUrl) urls.push(httpUrl);
            setStatusMsg(`导出中 ${i + 1}/${images.length}…`);
          }
          if (urls.length) {
            setStatusMsg(`已导出 ${urls.length} 张舞台截图`);
            onSaveRef.current?.(urls);
          } else {
            setStatusMsg('截图上传失败');
          }
        } catch (err) {
          console.error('[sprite-stage-parent] exported upload failed:', err);
          setLoadError(err?.message || String(err));
        } finally {
          exportingRef.current = false;
          setExporting(false);
        }
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [open, injectInitialMedia, persistSnapshot, reportSaveError]);

  // 打开时重置状态
  useEffect(() => {
    if (open) {
      readyRef.current = false;
      injectedRef.current = false;
      stateRef.current = null;
      editorSheetRef.current = null;
      editorBgRef.current = null;
      exportingRef.current = false;
      setReady(false);
      setLoadError('');
      setStatusMsg('正在加载精灵图动作测试台…');
      setExporting(false);
      setSending(false);
      setSelectedKey('');
    }
  }, [open]);

  const editorOption = editorState?.sheet?.origin === 'editor' && editorState.sheet.url
    ? editorState.sheet.fileName || '编辑器素材'
    : '';

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <DialogContent
        className="gap-0 p-0 overflow-hidden flex flex-col w-[92vw] max-w-[92vw] sm:max-w-none"
        style={{ width: '92vw', maxWidth: '92vw', maxHeight: '94vh', height: '94vh' }}
      >
        <DialogHeader className="px-4 py-3 pr-12 border-b border-border !gap-0">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle>🎭 角色舞台</DialogTitle>
            <div className="flex items-center gap-2">
              <select
                value={selectedKey}
                onChange={(e) => handlePick(e.target.value)}
                disabled={!ready || sending || exporting}
                title="选择载入测试台的精灵表"
                className="max-w-[220px] truncate rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="">当前精灵表</option>
                {inputList.length > 0 && (
                  <optgroup label="输入素材">
                    {inputList.map((url, i) => (
                      <option key={`input:${i}:${url}`} value={`input:${i}`}>
                        {`输入图 ${i + 1}`}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="免费合集（6×13）">
                  {FREE_PRESETS.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
                </optgroup>
                {editorOption && (
                  <optgroup label="编辑器">
                    <option value="editor">{editorOption}</option>
                  </optgroup>
                )}
              </select>
              <button
                type="button"
                onClick={handleExport}
                disabled={!ready || exporting || sending}
                className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                {exporting ? '导出中…' : '📷 导出舞台截图'}
              </button>
            </div>
          </div>
          {statusMsg && <div className="mt-1 text-[11px] text-muted-foreground">{statusMsg}</div>}
        </DialogHeader>

        {loadError && (
          <p className="px-4 py-2 text-xs text-red-500 bg-red-500/10 whitespace-pre-wrap">
            {loadError}
          </p>
        )}

        {/* 测试台 iframe 主体 */}
        <div className="relative flex min-h-0 flex-1 bg-black">
          <iframe
            ref={iframeRef}
            src={stageUrl}
            title="角色舞台"
            allow="autoplay; fullscreen"
            className="h-full w-full border-0"
          />
        </div>

        <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
          WASD / 方向键移动 · 空格跳跃 · 技能热键（见动作列表）触发动作 · 右侧检查器调网格/动作/舞台 ·
          「导出舞台截图」回传节点产出可连线下游
        </div>
      </DialogContent>
    </Dialog>
  );
}

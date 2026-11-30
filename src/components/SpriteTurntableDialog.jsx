import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@flow-spaces/ui';
import FrameEditorDialog from './FrameEditorDialog';
import NodeExecuteDialog from './NodeExecuteDialog';
import { extractReadableFileName } from './GridCutStudioDialog';
import { DEFAULT_VIDEO_MODEL, NODE_TYPES, WORKFLOWS } from '../utils/constants';
import { generateVideo } from '../utils/workflow';
import useSettings from '../hooks/useSettings';

/**
 * 立绘转台对话框：iframe 加载本地 sprite-turntable 构建产物
 * （vendor/sprite-turntable/dist/index.html）。
 *
 * 三段流水线（全部在本对话框内编排，节点本体无表单）：
 * 1. 参考图（上游连线 data.images + 节点上传 uploadedImages）→ turntable:references 注入 iframe；
 *    iframe 内点「生成视频」→ turntable:generate-video → 复用 NodeExecuteDialog 的
 *    视频生成表单（nodeType=videoGenerator + targetNodeId 走 onGenerateVideo 分支，
 *    与动作表节点同款接入；from='sprite-turntable:video' 记忆参数）。
 * 2. 表单提交 → onGenerateVideo 直调 utils/workflow.js generateVideo（video_generator 工作流）
 *    生成 360° 环绕视频 → 产物 http URL 暂存（不写 data.output，避免下游拿到绿幕视频）。
 * 3. 打开嵌套 FrameEditorDialog（inputVideos=[环绕视频]）做抠绿幕 → onExport 透明帧序列
 *    → 组装 character（frames=透明帧、thumb=参考图、sourceVideo=环绕视频）
 *    → turntable:character-added 注入 iframe 角色列表，用户可点击旋转、
 *    「⤓ 输出」把单角色转身动作写 data.output.images（可连线给下游）。
 *
 * 与 iframe 的完整协议见 vendor/sprite-turntable/src/main.js 文件头注释。
 *
 * 持久化：
 * - data.editorState = { characters, frameStates, settings }（characters 含每角色透明帧 URL 序列；
 *   frameStates 按角色 id 存帧编辑器快照，重开时恢复「抠绿幕」上下文；settings 存舞台主题等）
 * - data.output.images = 最后一次输出的角色转身帧（NodeShell 渲染 + 下游连线）
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {string} [props.nodeId] 节点 id（作为 NodeExecuteDialog 的 targetNodeId，仅用于路由提交）
 * @param {string[]} props.inputImages 参考图 URL（上游连线派生 + 节点上传合并去重）
 * @param {object} [props.editorState] 节点持久化编辑态
 * @param {(patch: object) => void} props.onUpdate 节点 data 局部更新
 * @param {(from: string) => object|null} [props.getLastParams] 读取上次参数（useLastParams）
 * @param {(nodeType: string, params: object) => void} [props.saveLastParams] 记住本次参数
 * @param {() => void} props.onClose
 */

/** 默认环绕提示词：demo 验证过的「瞬间冻结 + 相机环绕」策略（首尾同帧 360°） */
const DEFAULT_ORBIT_PROMPT = [
  '环绕镜头 360°：人物保持完全静止，只有镜头绕人物匀速旋转一周，首帧与尾帧是同一个正面画面。',
  '全程使用均匀的纯绿幕背景（chroma key green #00FF00），绿幕平整无褶皱、无暗角，人物不与绿幕边缘相交。',
  '绿幕必须铺满整个画幅：每一帧从上到下、从左到右所有边缘都是纯绿色，不允许黑边、白边或任何画幅留白（letterbox/pillarbox），画幅比例按设定比例完整输出。',
  '人物姿态、服装、配色、光照全程保持完全一致，无镜头推拉，无运动模糊。',
  '人物全身无投影：脚底无接触阴影，绿幕上无人物影子，无地面反射，人物底部完整悬浮于纯绿幕中，便于抠像。',
  'One frozen instant. Only the camera moves. Chroma green fills the entire frame edge to edge — no black bars, no letterbox, no shadows.',
].join('\n');

/** 环绕提示词的 HTML 形态（TextVariableEditor 按 HTML 解析，换行需转 <br>） */
const DEFAULT_ORBIT_PROMPT_HTML = DEFAULT_ORBIT_PROMPT.replace(/\n/g, '<br>');

/** NodeExecuteDialog 的参数记忆来源（与 'action-table:video' 同款约定） */
const TURNTABLE_FROM = 'sprite-turntable:video';

/** 视频表单预填参数（from 记忆存在时同名字段被覆盖） */
const INITIAL_VIDEO_PARAMS = { model: DEFAULT_VIDEO_MODEL, aspect: '1:1', quality: '720', duration: '5', mode: '' };

/** targetNodeId 路由下 executions 不会被触碰（onGenerateVideo 分支），占位即可 */
const EMPTY_EXECUTIONS = {};

/** 从参考图文件名推导角色名（去扩展名；重名追加序号） */
function deriveCharacterName(reference, existingNames) {
  const base = String(reference?.name || '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[-_]\s*$/g, '')
    .trim();
  let name = base || `角色 ${existingNames.length + 1}`;
  const used = new Set(existingNames);
  if (!used.has(name)) return name;
  let n = 2;
  while (used.has(`${name} ${n}`)) n++;
  return `${name} ${n}`;
}

export default function SpriteTurntableDialog({
  open, nodeId, inputImages = [], editorState, onUpdate, onAddReferences, getLastParams, saveLastParams, onClose,
}) {
  const { settings } = useSettings();

  const iframeRef = useRef(null);
  const readyRef = useRef(false);          // iframe 是否挂载就绪
  const inputFingerprintRef = useRef('');  // 已注入 iframe 的参考图指纹
  const editorStateRef = useRef(editorState);
  editorStateRef.current = editorState;
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;
  const onAddReferencesRef = useRef(onAddReferences);
  onAddReferencesRef.current = onAddReferences;
  const getLastParamsRef = useRef(getLastParams);
  getLastParamsRef.current = getLastParams;
  const saveLastParamsRef = useRef(saveLastParams);
  saveLastParamsRef.current = saveLastParams;
  const collectResolveRef = useRef(null);  // 关闭时收集状态的 Promise resolver
  const fileInputRef = useRef(null);       // 隐藏上传 input（「＋参考图」）
  const pipelineRef = useRef(null);        // 进行中的流水线 { charId, reference, videoUrl }
  const generatingRef = useRef(false);     // 生成中禁止关闭
  const exportCharacterRef = useRef(null); // 消息处理安全调用（避免闭包陈旧）

  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  /** idle | params（NodeExecuteDialog 视频表单打开/提交中）| matting（帧编辑器抠绿幕） */
  const [phase, setPhase] = useState('idle');
  const [pendingReference, setPendingReference] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [frameEditorOpen, setFrameEditorOpen] = useState(false);

  // ---------------- iframe URL ----------------

  const editorUrl = (() => {
    const AS = window.AgentSpaces;
    let projectId = 'game-asset-canvas';
    if (AS?.srcFileUrl) {
      const sample = AS.srcFileUrl('x');
      const m = sample.match(/\/api\/mini-apps\/([^/]+)\/src\/file/);
      if (m) projectId = m[1];
    }
    return `${window.location.origin}/api/mini-apps/${projectId}/src/file/vendor/sprite-turntable/dist/index.html`;
  })();

  const postToIframe = useCallback((type, payload = {}) => {
    try {
      const w = iframeRef.current?.contentWindow;
      if (!w) return false;
      w.postMessage({ type, payload }, window.location.origin);
      return true;
    } catch (err) {
      console.error('[turntable-parent] postToIframe failed:', err);
      return false;
    }
  }, []);

  // ---------------- 参考图（上游连线 + 上传） ----------------

  const references = useMemo(
    () => (Array.isArray(inputImages) ? inputImages : []).map((url, i) => ({
      id: `ref-${i}`,
      url,
      name: extractReadableFileName(url) || `参考图 ${i + 1}`,
    })),
    [inputImages],
  );
  const referencesRef = useRef(references);
  referencesRef.current = references;

  // ---------------- 状态收集（关闭时回写） ----------------

  /** 请求 iframe 回传 { characters, settings }（8s 超时兜底返回 null） */
  const requestCollectedState = useCallback(() => {
    if (!readyRef.current) return Promise.resolve(null);
    return new Promise((resolve) => {
      let settled = false;
      const finish = (payload) => {
        if (settled) return;
        settled = true;
        collectResolveRef.current = null;
        clearTimeout(timer);
        resolve(payload || null);
      };
      const timer = setTimeout(() => finish(null), 8000);
      collectResolveRef.current = finish;
      postToIframe('turntable:collect-state', {});
    });
  }, [postToIframe]);

  // ---------------- 消息处理 ----------------

  useEffect(() => {
    if (!open) return undefined;
    const onMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== iframeRef.current?.contentWindow) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
      const payload = msg.payload || {};
      switch (msg.type) {
        case 'turntable:ready': {
          readyRef.current = true;
          setReady(true);
          setLoadError('');
          const refs = referencesRef.current;
          inputFingerprintRef.current = refs.map((r) => r.url).join('|');
          postToIframe('turntable:init', {
            references: refs,
            characters: editorStateRef.current?.characters || [],
            settings: editorStateRef.current?.settings || {},
          });
          break;
        }
        case 'turntable:generate-video': {
          // 进入视频生成表单：为本次流水线生成角色 id（表单参数由 NodeExecuteDialog
          // 按 from='sprite-turntable:video' 记忆自动回填，首次打开用默认环绕提示词）
          const reference = payload.reference || null;
          if (!reference || !reference.url) break;
          const charId = `char-${Date.now()}-${Math.floor(Math.random() * 1e4)}`;
          pipelineRef.current = { charId, reference, videoUrl: null };
          setPendingReference(reference);
          setErrorMsg('');
          setPhase('params');
          break;
        }
        case 'turntable:export-character': {
          exportCharacterRef.current?.(payload.character);
          break;
        }
        case 'turntable:request-add-references': {
          fileInputRef.current?.click();
          break;
        }
        case 'turntable:collected-state': {
          collectResolveRef.current?.(payload);
          break;
        }
        default:
          break;
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // 打开重置 / 关闭清理
  useEffect(() => {
    if (open) {
      readyRef.current = false;
      setReady(false);
      setLoadError('');
      setPhase('idle');
      setPendingReference(null);
      setErrorMsg('');
      setFrameEditorOpen(false);
      inputFingerprintRef.current = '';
      generatingRef.current = false;
    }
  }, [open]);

  // 参考图变化注入（打开期间上游连线/上传变化都会同步）
  useEffect(() => {
    if (!open || !readyRef.current) return;
    const fp = references.map((r) => r.url).join('|');
    if (!fp || fp === inputFingerprintRef.current) return;
    inputFingerprintRef.current = fp;
    postToIframe('turntable:references', { references });
  }, [open, references, postToIframe]);

  // 阶段进度同步给 iframe（左侧参考卡处理中态 + 顶栏文案）
  useEffect(() => {
    if (!open) return;
    const progressByPhase = {
      idle: { busy: false, message: '', referenceId: null },
      params: { busy: true, message: '视频参数选择 / 环绕视频生成中…', referenceId: pipelineRef.current?.reference?.id || null },
      matting: { busy: true, message: '帧编辑器抠绿幕中…', referenceId: pipelineRef.current?.reference?.id || null },
    };
    postToIframe('turntable:progress', progressByPhase[phase] || progressByPhase.idle);
  }, [open, phase, postToIframe]);

  // ---------------- 参考图上传（iframe 内「＋ 参考图」） ----------------

  const handleFilesChange = useCallback(async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const AS = window.AgentSpaces;
    if (!AS?.uploadFile) {
      setErrorMsg('宿主 uploadFile 不可用，无法上传参考图');
      return;
    }
    try {
      const urls = [];
      for (const f of files) {
        if (!String(f.type || '').startsWith('image/')) continue;
        const uploaded = await AS.uploadFile(f);
        const httpUrl = uploaded?.url || uploaded?.httpPath;
        if (httpUrl) urls.push(httpUrl);
      }
      if (urls.length) {
        // 节点侧合并进 data.uploadedImages → inputImages 派生 → references 注入 iframe
        onAddReferencesRef.current?.(urls);
      }
    } catch (err) {
      console.error('[turntable-parent] 上传参考图失败:', err);
      setErrorMsg(`上传参考图失败：${err?.message || err}`);
    }
  }, []);

  // ---------------- 生成流水线（复用 NodeExecuteDialog 视频表单） ----------------

  /** 视频表单预填参考图（稳定数组标识，避免 NodeExecuteDialog 重置 effect 抖动） */
  const formImages = useMemo(
    () => (pendingReference?.url ? [pendingReference.url] : []),
    [pendingReference?.url],
  );

  /**
   * NodeExecuteDialog 的提交路由（targetNodeId 分支，与动作表 onGenerateVideo 同款契约）：
   * 直调 generateVideo 生成环绕视频 → 打开帧编辑器抠绿幕（产物不写 data.output）。
   * 抛错时表单留在原地展示错误（NodeExecuteDialog 的 catch），可改参数重试。
   */
  const handleTurntableGenerateVideo = useCallback(async (targetId, nodeType, kind, task) => {
    const { workflowId, input, from } = task || {};
    const pipeline = pipelineRef.current;
    if (!pipeline?.reference?.url) throw new Error('参考图缺失，请重新在左侧点「生成视频」');
    // 记忆参数：与 handleGenerateMedia 的 from 分支一致（剥离 prompt/附件/并发）
    try {
      const { prompt, images, videos, count, concurrency, ...options } = input || {};
      await saveLastParamsRef.current?.(from || TURNTABLE_FROM, options);
    } catch (e) {
      console.error('[turntable-parent] saveLastParams failed:', e);
    }
    generatingRef.current = true;
    setErrorMsg('');
    onUpdateRef.current?.({ status: 'running', error: undefined });
    try {
      const finalWorkflowId = settings?.videoGeneratorWorkflowId || workflowId || WORKFLOWS.video_generator;
      const { url: videoUrl } = await generateVideo(finalWorkflowId, input);
      if (!videoUrl) throw new Error('工作流未返回视频地址');
      pipeline.videoUrl = videoUrl;
      // 进入抠绿幕：嵌套帧编辑器（同 charId remount，恢复对应 frameState 快照）
      generatingRef.current = false;
      setPhase('matting');
      setFrameEditorOpen(true);
    } catch (err) {
      console.error('[turntable-parent] 生成环绕视频失败:', err);
      generatingRef.current = false;
      const msg = err?.message || String(err || '生成失败');
      setErrorMsg(`视频生成失败：${msg}`);
      onUpdateRef.current?.({ status: 'error', error: `视频生成失败：${msg}` });
      postToIframe('turntable:progress', { busy: false, message: '', referenceId: null });
      throw err;
    }
  }, [settings, postToIframe]);

  /**
   * 视频表单关闭。两个触发源要区分（闭包里的 phase 可能还是提交前的 'params'，
   * 不能用它判断——setPhase('matting') 是排队中的异步更新）：
   * - 提交成功后 NodeExecuteDialog 自动 onClose：pipeline 已有 videoUrl（或生成仍在途
   *   generatingRef），保留流水线让它进入抠绿幕；函数式 setPhase 不覆盖已排队的 'matting'
   * - 用户主动取消（未产出视频）：终止流水线回 idle
   */
  const closeParamsForm = useCallback(() => {
    setPhase((p) => (p === 'matting' ? p : 'idle'));
    const pipeline = pipelineRef.current;
    if (pipeline && !pipeline.videoUrl && !generatingRef.current) {
      pipelineRef.current = null;
      setPendingReference(null);
    }
    setErrorMsg('');
  }, []);

  // ---------------- 帧编辑器（抠绿幕）回传 ----------------

  /** 透明帧导出 → 组装角色 → 注入 iframe + 增量持久化 editorState */
  const handleFrameExport = useCallback(({ images = [], videos = [] } = {}) => {
    const pipeline = pipelineRef.current;
    if (!pipeline) return;
    const transparentFrames = images.filter(Boolean);
    if (!transparentFrames.length) {
      setErrorMsg('帧编辑器没有导出透明帧：请在导出前完成抠绿幕并至少导出一帧');
      return;
    }
    const existingChars = editorStateRef.current?.characters || [];
    const character = {
      id: pipeline.charId,
      name: deriveCharacterName(pipeline.reference, existingChars.map((c) => c.name)),
      thumb: pipeline.reference.url,
      frames: transparentFrames,
      direction: 1,
      sourceVideo: pipeline.videoUrl || (videos[0] || null),
    };
    postToIframe('turntable:character-added', { character });
    const nextEditorState = {
      ...(editorStateRef.current || {}),
      characters: [...existingChars, character],
      frameStates: editorStateRef.current?.frameStates || {},
      settings: editorStateRef.current?.settings || {},
    };
    onUpdateRef.current?.({
      editorState: nextEditorState,
      // 生成/抠绿幕阶段结束：清 running 徽标（节点真正 done 在角色「⤓ 输出」时置）
      status: 'idle',
      error: undefined,
    });
    // 立即同步本地引用（onUpdate 落盘 + 重渲染有延迟，期间再触发导出/关闭要读到新值）
    editorStateRef.current = nextEditorState;
    setFrameEditorOpen(false);
    setPhase('idle');
    setErrorMsg('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postToIframe]);

  /** 帧编辑器快照按角色 id 持久化（重开时恢复该角色的抠绿幕上下文） */
  const handleFramePersistState = useCallback((snapshot) => {
    const pipeline = pipelineRef.current;
    if (!pipeline) return;
    const prev = editorStateRef.current || {};
    onUpdateRef.current?.({
      editorState: {
        ...prev,
        characters: prev.characters || [],
        frameStates: { ...(prev.frameStates || {}), [pipeline.charId]: snapshot },
        settings: prev.settings || {},
      },
    });
    // editorStateRef 立即同步（onUpdate 是异步落盘，但下次 render 前后读到的是旧引用）
    editorStateRef.current = {
      ...prev,
      characters: prev.characters || [],
      frameStates: { ...(prev.frameStates || {}), [pipeline.charId]: snapshot },
      settings: prev.settings || {},
    };
  }, []);

  /** 用户中途关掉帧编辑器（未导出）→ 流水线终止，角色不加入（帧编辑器 onClose 在其快照持久化之后触发） */
  const handleFrameEditorClose = useCallback(() => {
    if (phase === 'matting') {
      pipelineRef.current = null;
      setFrameEditorOpen(false);
      setPhase('idle');
    }
  }, [phase]);

  // ---------------- 角色输出 → data.output ----------------

  const handleExportCharacter = useCallback((character) => {
    const frames = Array.isArray(character?.frames) ? character.frames.filter(Boolean) : [];
    if (!frames.length) return;
    const name = String(character?.name || '角色');
    const resources = frames.map((url, i) => ({
      url,
      label: `${name} ${String(Math.round((i / Math.max(frames.length, 1)) * 360))}°`,
    }));
    onUpdateRef.current?.({
      status: 'done',
      output: { images: frames, videos: [], resources },
      error: undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  exportCharacterRef.current = handleExportCharacter;

  // ---------------- 关闭（状态收集 → 回写 → onClose） ----------------

  const handleCloseRequest = useCallback(async () => {
    if (generatingRef.current) {
      // 生成中禁止关闭（对话框保持打开，状态栏提示生成进度）
      setErrorMsg('视频生成中，请等待完成后再关闭');
      return;
    }
    if (phase === 'params') {
      closeParamsForm();
      return;
    }
    const collected = await requestCollectedState();
    const prev = editorStateRef.current || {};
    const characters = collected?.characters || prev.characters || [];
    // 清理已移除角色的帧编辑器快照（防泄漏：只保留仍在角色列表里的）
    const charIds = new Set(characters.map((c) => c.id));
    const prunedFrameStates = Object.fromEntries(
      Object.entries(prev.frameStates || {}).filter(([id]) => charIds.has(id)),
    );
    onUpdateRef.current?.({
      editorState: {
        characters,
        frameStates: prunedFrameStates,
        settings: collected?.settings || prev.settings || {},
      },
    });
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, requestCollectedState, closeParamsForm, onClose]);

  // ---------------- 渲染 ----------------

  const charactersCount = (editorState?.characters || []).length;
  const statusText = phase === 'matting'
    ? '🟩 帧编辑器抠绿幕中：抠除背景后「导出到节点」'
    : phase === 'params'
      ? '⚙️ 视频生成表单：提交后自动进入抠绿幕'
      : charactersCount > 0
        ? `${charactersCount} 个角色 · ${references.length} 张参考图`
        : '等待参考图：连线上游或点「＋ 参考图」';

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (!o) handleCloseRequest();
        }}
      >
        <DialogContent
          className="gap-0 p-0 overflow-hidden flex flex-col w-[80vw] max-w-[80vw] sm:max-w-none"
          style={{ width: '80vw', maxWidth: '80vw', maxHeight: '80vh', height: '80vh' }}
        >
          <DialogHeader className="flex-row items-center justify-between gap-3 border-b px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <DialogTitle className="text-base">🎡 立绘转台</DialogTitle>
              <span className="truncate text-xs text-muted-foreground">{statusText}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {errorMsg && (
                <span className="max-w-[380px] truncate text-red-500" title={errorMsg}>{errorMsg}</span>
              )}
              <span className="whitespace-nowrap">拖动旋转 · 空格自动转 · 双击重命名</span>
            </div>
          </DialogHeader>
          <div className="relative min-h-0 flex-1">
            <iframe
              ref={iframeRef}
              src={editorUrl}
              title="立绘转台"
              className="h-full w-full border-0"
              onError={() => setLoadError('转台加载失败：请先构建 vendor/sprite-turntable（node scripts/build-vendor.mjs --filter sprite-turntable）')}
            />
            {(!ready && !loadError) && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/60 text-sm text-muted-foreground">
                转台加载中…
              </div>
            )}
            {loadError && (
              <div className="absolute inset-0 flex items-center justify-center bg-background/80 p-6 text-center text-sm text-red-500">
                {loadError}
              </div>
            )}
          </div>
          <div className="border-t px-4 py-2 text-[11px] text-muted-foreground">
            参考图 → 生成 360° 环绕视频 → 帧编辑器抠绿幕 → 角色加入转台 →「⤓ 输出」把转身动作写回节点输出（output.images）
          </div>
        </DialogContent>
      </Dialog>

      {/* 隐藏上传入口：iframe「＋ 参考图」→ 宿主文件选择 → uploadFile → inputImages 派生 */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleFilesChange}
      />

      {/* 嵌套一：视频生成参数表单 —— 复用 NodeExecuteDialog（视频分支），
          targetNodeId 路由到 onGenerateVideo（与动作表节点同款接入）；
          from='sprite-turntable:video' 记忆上次参数，initialImages 预填本次参考图 */}
      <NodeExecuteDialog
        open={open && phase === 'params'}
        nodeType={NODE_TYPES.videoGenerator}
        targetNodeId={nodeId || 'sprite-turntable'}
        initialImages={formImages}
        initialPromptHtml={DEFAULT_ORBIT_PROMPT_HTML}
        initialVideoParams={INITIAL_VIDEO_PARAMS}
        from={TURNTABLE_FROM}
        getSavedParams={getLastParams}
        onGenerateVideo={handleTurntableGenerateVideo}
        executions={EMPTY_EXECUTIONS}
        settings={settings}
        onClose={closeParamsForm}
      />

      {/* 嵌套二：帧编辑器（抠绿幕）——key 绑 charId，同角色恢复快照 */}
      {pipelineRef.current?.charId && (
        <FrameEditorDialog
          key={pipelineRef.current.charId}
          open={open && frameEditorOpen}
          onExport={handleFrameExport}
          onClose={handleFrameEditorClose}
          onPersistState={handleFramePersistState}
          editorState={editorState?.frameStates?.[pipelineRef.current.charId]}
          inputImages={[]}
          inputVideos={pipelineRef.current?.videoUrl ? [pipelineRef.current.videoUrl] : []}
          presetParams={{
            // 转台按「总帧数均分 360°」查表：72 帧 = 每 5° 一帧；帧率由视频时长换算
            frameCount: 72,
            format: 'png-zip',
            lockFps: true,
            lockFormat: true,
          }}
        />
      )}
    </>
  );
}

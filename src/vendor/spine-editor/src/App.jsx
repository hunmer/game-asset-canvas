import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Bone, Camera, CircleStop, Download, Loader, Maximize2, MoreVertical, Move,
  Play, Redo2, RotateCw, Undo2, Upload, Video, X,
} from 'lucide-react';
import {
  Badge, Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  ResizableHandle, ResizablePanel, ResizablePanelGroup,
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
  Tabs, TabsContent, TabsList, TabsTrigger,
} from './ui/kit.jsx';
import ReskinPanel, { ReskinLogsPanel, reskinStepLabel } from './components/ReskinPanel';
import {
  SpineAssetLibrary, SpineBoneTree, SpineTransformPanel,
} from './components/SpinePanels';
import { SpineEditorApp } from './core/SpineEditorApp';
import { RecordManager } from './core/RecordManager';
import { SpineJsonExporter } from './exporters/SpineJsonExporter';
import { BoneVisibility, getAnimations, getSkins, loadSpine } from './loaders/SpineLoader';
import { loadSpineRuntime } from './runtime';
import {
  getSpineAssetsSignature, restoreReskinLogs, serializeReskinLogs,
} from './reskin/reskinEditorData';
import { repaintRegionMask } from './reskin/maskRepaint';
import urlToDataUrl from './utils/spine-url';
import { DEFAULT_EDIT_IMAGE_MODELS } from './utils/settings';
import { bridgeUploadFile, invokeHost, isEmbedded, notifyHost } from './bridge';
import RecordingPreviewDialog from './RecordingPreviewDialog.jsx';

const PLAYBACK_SPEEDS = ['0.25', '0.5', '1', '1.5', '2'];

/**
 * 骨骼编辑器（独立 Vite+React 应用）。
 * 嵌宿主：通过 spine: 桥接（上传/导出/换肤/蒙版绘制等走 RPC）；独立打开：本地文件 + 下载。
 */
export default function App({ initPayload = null, initError = '' }) {
  const embedded = isEmbedded();
  const assets = initPayload?.assets || null;
  const initialReskinData = initPayload?.reskinEditorData || null;
  const initialReskinLogs = initPayload?.reskinLogs || null;
  const canvasSettings = {
    editImageWorkflowId: initPayload?.settings?.editImageWorkflowId || '',
    imageEnchanterWorkflowId: initPayload?.settings?.imageEnchanterWorkflowId || '',
    editImageModels: initPayload?.settings?.editImageModels || DEFAULT_EDIT_IMAGE_MODELS,
  };

  const editorRef = useRef(null);
  const recorderRef = useRef(null);
  const visibilityRef = useRef(null);
  const loadedRawRef = useRef(null);
  const pendingAssetsRef = useRef(null);
  const initialReskinDataRef = useRef(initialReskinData);
  initialReskinDataRef.current = initialReskinData;
  const recordingGizmoVisibleRef = useRef(true);
  const boneActionsRef = useRef(null);
  const assetsRef = useRef(assets);
  assetsRef.current = assets;
  const boneDragEnabledRef = useRef(false);
  const boneManipulationModeRef = useRef('move');
  const assetsSignature = getSpineAssetsSignature(assets);

  const [canvasElement, setCanvasElement] = useState(null); // 承载 PIXI canvas 的容器 div
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('正在加载本地 Spine 运行时');
  const [error, setError] = useState(initError);
  const [spine, setSpine] = useState(null);
  const [currentAssets, setCurrentAssets] = useState(assets || initialReskinData?.assets || null);
  const [animations, setAnimations] = useState([]);
  const [skins, setSkins] = useState([]);
  const [mode, setMode] = useState('pose');
  const [boneDragEnabled, setBoneDragEnabled] = useState(false);
  const [boneManipulationMode, setBoneManipulationMode] = useState('move');
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [animation, setAnimation] = useState('');
  const [skin, setSkin] = useState('');
  const [selectedBone, setSelectedBone] = useState(null);
  const [modified, setModified] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordPreview, setRecordPreview] = useState(null);
  const [revision, setRevision] = useState(0);
  const [rightTab, setRightTab] = useState('transform');
  const [leftTab, setLeftTab] = useState('library');
  const [reskinLogs, setReskinLogs] = useState(() => (
    restoreReskinLogs(initialReskinLogs, assetsSignature)
  ));
  const [maskPaintRequest, setMaskPaintRequest] = useState(null);
  const [applyingMask, setApplyingMask] = useState(false);
  const [loadedRawRevision, setLoadedRawRevision] = useState(0);
  const persistedLogsRef = useRef(JSON.stringify(serializeReskinLogs(reskinLogs, assetsSignature)));

  // 换肤日志 / 编辑状态持久化：单向通知宿主写入节点数据
  useEffect(() => {
    const persisted = serializeReskinLogs(reskinLogs, assetsSignature);
    const signature = JSON.stringify(persisted);
    if (signature === persistedLogsRef.current) return;
    persistedLogsRef.current = signature;
    notifyHost('save-state', { reskinLogs: persisted });
  }, [assetsSignature, reskinLogs]);

  const handleReskinDataChange = useCallback((data) => {
    notifyHost('save-state', { reskinEditorData: data });
  }, []);

  const handleReskinComplete = useCallback(async (value) => {
    if (!isEmbedded()) return null;
    try {
      return await invokeHost('reskinComplete', { assets: value });
    } catch (err) {
      setError(err?.message || String(err));
      return null;
    }
  }, []);

  const touchRevision = useCallback(() => setRevision((value) => value + 1), []);
  const handleCanvasRef = useCallback((element) => {
    // element 是承载 PIXI canvas 的容器 div（PIXI 自建 canvas 并 append 进去）
    setCanvasElement(element);
    console.debug('[SpineEditor] canvas container', element ? 'attached' : 'detached');
  }, []);

  const loadAssets = useCallback(async (source) => {
    if (!source?.skel || !source?.atlas || !source?.png) {
      setError('Spine 资源不完整：需要 .skel/.json、.atlas 和贴图');
      setStatus('加载失败');
      return;
    }
    const editor = editorRef.current;
    if (!editor) {
      pendingAssetsRef.current = source;
      console.debug('[SpineEditor] queued assets until editor is ready:', source.name || 'Spine');
      setStatus(`编辑器初始化完成后加载 ${source.name || 'Spine'}...`);
      return;
    }
    pendingAssetsRef.current = null;
    setLoading(true);
    setError('');
    setStatus(`正在加载 ${source.name || 'Spine'}...`);
    try {
      const [skelDataUrl, atlasDataUrl, pngDataUrl] = await Promise.all([
        urlToDataUrl(source.skel),
        urlToDataUrl(source.atlas),
        urlToDataUrl(source.png),
      ]);
      const loaded = await loadSpine({
        skel: skelDataUrl,
        atlas: atlasDataUrl,
        png: pngDataUrl,
        name: source.name || 'spine',
      });
      editor.setSpine(loaded);
      visibilityRef.current?.reset(loaded);
      const nextAnimations = getAnimations(loaded);
      const nextSkins = getSkins(loaded);
      const nextAnimation = editor.currentAnimation || nextAnimations[0] || '';
      const nextSkin = nextSkins[0] || '';
      if (nextSkin) editor.setSkin(nextSkin);
      loadedRawRef.current = {
        name: source.name || 'spine',
        skelDataUrl,
        atlasDataUrl,
        pngDataUrl,
      };
      setLoadedRawRevision((value) => value + 1);
      setSpine(loaded);
      setCurrentAssets(source);
      setAnimations(nextAnimations);
      setSkins(nextSkins);
      setAnimation(nextAnimation);
      setSkin(nextSkin);
      setSelectedBone(null);
      setModified(false);
      setStatus(`已加载 ${loaded.name} · Spine ${loaded._spineVersion}`);
      touchRevision();
    } catch (err) {
      console.error('[SpineEditor] load failed:', err);
      setError(err?.message || String(err));
      setStatus('加载失败');
    } finally {
      setLoading(false);
    }
  }, [touchRevision]);

  useEffect(() => {
    if (!canvasElement) return undefined;
    let disposed = false;
    let editor = null;

    const initialize = async () => {
      console.debug('[SpineEditor] initializing runtime');
      setReady(false);
      setError('');
      setStatus('正在加载本地 Spine 运行时');
      try {
        await loadSpineRuntime();
        if (disposed) return;
        editor = new SpineEditorApp(canvasElement);
        await editor.init();
        if (disposed) {
          editor.destroy();
          return;
        }
        editorRef.current = editor;
        editor.setBoneManipulationMode(boneManipulationModeRef.current);
        editor.setBoneDragEnabled(boneDragEnabledRef.current);
        visibilityRef.current = new BoneVisibility();
        recorderRef.current = new RecordManager(editor.canvasElement);
        editor.setCallbacks({
          onSelect: (boneValue) => {
            setSelectedBone(boneValue);
            if (boneValue) setLeftTab('bones');
            touchRevision();
          },
          onLiveTransform: (boneValue) => {
            setSelectedBone(boneValue);
            touchRevision();
          },
          onModified: setModified,
        });
        console.debug('[SpineEditor] editor ready');
        setReady(true);
        setStatus('编辑器已就绪');
        const initialAssets = pendingAssetsRef.current || assetsRef.current || initialReskinDataRef.current?.assets;
        if (initialAssets) console.debug('[SpineEditor] loading initial assets:', initialAssets.name || 'Spine');
        if (initialAssets) await loadAssets(initialAssets);
      } catch (err) {
        console.error('[SpineEditor] init failed:', err);
        setError(err?.message || String(err));
        setStatus('编辑器初始化失败');
      }
    };

    initialize();
    return () => {
      disposed = true;
      if (recorderRef.current?.isRecording) recorderRef.current.stop().catch(() => {});
      recorderRef.current = null;
      visibilityRef.current = null;
      editorRef.current = null;
      editor?.destroy();
    };
  }, [canvasElement, loadAssets, touchRevision]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      const target = event.target;
      const editing = target?.matches?.('input, textarea, select, [contenteditable="true"]');
      if (editing || !(event.ctrlKey || event.metaKey)) return;
      const editor = editorRef.current;
      if (!editor?.spine) return;
      if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault();
        editor.undo();
        touchRevision();
      } else if (event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey)) {
        event.preventDefault();
        editor.redo();
        touchRevision();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [touchRevision]);

  useEffect(() => {
    const element = boneActionsRef.current;
    if (!element || !selectedBone || !spine || recording) {
      if (element) element.style.display = 'none';
      return undefined;
    }
    let frame;
    const updatePosition = () => {
      const point = editorRef.current?.getBoneScreenPosition(selectedBone);
      if (point) {
        const x = Math.max(4, Math.min(point.width - 72, point.x + 14));
        const y = Math.max(4, Math.min(point.height - 34, point.y - 38));
        element.style.display = 'flex';
        element.style.transform = `translate(${x}px, ${y}px)`;
      } else {
        element.style.display = 'none';
      }
      frame = requestAnimationFrame(updatePosition);
    };
    updatePosition();
    return () => cancelAnimationFrame(frame);
  }, [recording, selectedBone, spine]);

  const handleMode = (value) => {
    setMode(value);
    editorRef.current?.setMode(value);
    editorRef.current?.setBoneDragEnabled(boneDragEnabledRef.current && value === 'pose');
  };

  const toggleBoneDrag = () => {
    const enabled = !boneDragEnabledRef.current;
    boneDragEnabledRef.current = enabled;
    setBoneDragEnabled(enabled);
    editorRef.current?.setBoneDragEnabled(enabled && mode === 'pose');
  };

  const activateBoneManipulationMode = (nextMode) => {
    if (!selectedBone) return;
    setMode('pose');
    editorRef.current?.setMode('pose');
    boneDragEnabledRef.current = true;
    setBoneDragEnabled(true);
    setBoneManipulationMode(nextMode);
    boneManipulationModeRef.current = nextMode;
    editorRef.current?.setBoneManipulationMode(nextMode);
    editorRef.current?.setBoneDragEnabled(true);
  };

  const handleAnimation = (value) => {
    setAnimation(value);
    editorRef.current?.setAnimation(value);
  };

  const handlePlaybackSpeed = (value) => {
    const speed = Number(value);
    setPlaybackSpeed(speed);
    editorRef.current?.setPlaybackSpeed(speed);
  };

  const handleSkin = (value) => {
    setSkin(value);
    editorRef.current?.setSkin(value);
  };

  const requestSnapshot = useCallback(async () => editorRef.current?.exportScreenshot() || null, []);
  const requestSpineJson = useCallback(async () => SpineJsonExporter.export(editorRef.current?.spine), []);
  const replaceAtlas = useCallback(async (pngDataUrl, name) => {
    await editorRef.current?.replaceAtlasTexture(pngDataUrl);
    setStatus(`已应用皮肤 ${name || ''}`);
  }, []);

  /* ------------------------------------------------ 蒙版重绘：转发宿主 MaskPaintDialog */

  const openMaskPaint = useCallback((log, image) => {
    setMaskPaintRequest({ log, image });
  }, []);

  const applyPaintedMask = useCallback(async (urls) => {
    const maskUrl = urls?.[0];
    const log = maskPaintRequest?.log;
    const context = log?.data?.editContext;
    const inputImage = log?.data?.imageFlow?.inputs?.find((image) => !String(image?.label).includes('蒙版'));
    if (!maskUrl || !context || !inputImage?.src) throw new Error('部件蒙版重绘上下文不完整');
    setApplyingMask(true);
    try {
      const result = await repaintRegionMask({
        inputSrc: inputImage.src,
        maskSrc: maskUrl,
        previewAtlasCanvas: context.previewAtlasCanvas,
        region: context.region,
      });
      const outputUrl = result.partCanvas.toDataURL('image/png');
      const previewUrl = result.previewAtlasCanvas.toDataURL('image/png');
      await replaceAtlas(previewUrl, log.data?.skinName || '蒙版重绘');
      if (context.spineAssets) {
        await handleReskinComplete({
          ...context.spineAssets,
          png: previewUrl,
        });
      }
      setReskinLogs((current) => current.map((entry) => {
        if (entry.data?.editContext?.runId !== context.runId) return entry;
        const nextContext = {
          ...entry.data.editContext,
          previewAtlasCanvas: result.previewAtlasCanvas,
        };
        if (entry.data?.regionName !== log.data?.regionName) {
          return { ...entry, data: { ...entry.data, editContext: nextContext } };
        }
        const inputs = (entry.data?.imageFlow?.inputs || []).map((image) => (
          String(image?.label).includes('蒙版') ? { ...image, src: maskUrl } : image
        ));
        return {
          ...entry,
          msg: `已重绘并应用部件蒙版：${entry.data?.regionName || ''}`,
          ts: Date.now(),
          data: {
            ...entry.data,
            editContext: nextContext,
            imageFlow: {
              ...entry.data.imageFlow,
              inputs,
              outputs: [{ label: '输出', src: outputUrl }],
            },
          },
        };
      }));
      setMaskPaintRequest(null);
    } finally {
      setApplyingMask(false);
    }
  }, [handleReskinComplete, maskPaintRequest, replaceAtlas]);

  // 蒙版绘制 RPC：请求宿主打开 MaskPaintDialog，拿到蒙版图后应用
  useEffect(() => {
    if (!maskPaintRequest) return undefined;
    let cancelled = false;
    (async () => {
      setApplyingMask(true);
      try {
        const urls = await invokeHost('maskPaint', { imageSrc: maskPaintRequest.image?.src || '' });
        if (cancelled) return;
        if (urls && urls.length) await applyPaintedMask(urls);
      } catch (err) {
        if (!cancelled) setError(err?.message || String(err));
      } finally {
        if (!cancelled) setMaskPaintRequest(null);
      }
    })();
    return () => { cancelled = true; };
  }, [maskPaintRequest, applyPaintedMask]);

  /* ---------------------------------------------------------------- 导出 / 下载 */

  const uploadDataUrl = useCallback(async (dataUrl, fileName, fallbackType) => {
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], fileName, { type: blob.type || fallbackType });
    const uploaded = await bridgeUploadFile(file);
    return uploaded?.url || uploaded?.httpPath;
  }, []);

  const downloadDataUrl = async (dataUrl, fileName) => {
    const blob = await (await fetch(dataUrl)).blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`已下载 ${fileName}`);
  };

  const exportScreenshot = async () => {
    const dataUrl = editorRef.current?.exportScreenshot();
    if (!dataUrl) return;
    const fileName = `${editorRef.current?.spine?.name || 'spine'}-${Date.now()}.png`;
    if (!isEmbedded()) {
      await downloadDataUrl(dataUrl, fileName);
      return;
    }
    setLoading(true);
    try {
      const url = await uploadDataUrl(dataUrl, fileName, 'image/png');
      if (url) notifyHost('save-image', { url, fileName });
      setStatus(`已导出截图 ${fileName}`);
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setLoading(false);
    }
  };

  const toggleRecord = async () => {
    const recorder = recorderRef.current;
    const editor = editorRef.current;
    if (!recorder || !editor?.spine) return;
    try {
      if (!recorder.isRecording) {
        setRecordPreview(null);
        handleMode('play');
        editor.fitView();
        editor.setViewInteractionEnabled(false);
        recordingGizmoVisibleRef.current = editor.gizmo?.visible !== false;
        editor.gizmo?.setVisible(false);
        editor.app?.render();
        recorder.start({ fps: 30, crop: editor.getRecordingBounds() });
        setRecording(true);
        setStatus('录制中');
        return;
      }
      setLoading(true);
      const dataUrl = await recorder.stop();
      editor.setViewInteractionEnabled(true);
      editor.gizmo?.setVisible(recordingGizmoVisibleRef.current);
      setRecording(false);
      if (!dataUrl) throw new Error('录制结果为空');
      const fileName = `${editor.spine.name || 'spine'}-${Date.now()}.webm`;
      setRecordPreview({ dataUrl, fileName });
      setStatus(`录制完成 ${fileName}`);
    } catch (err) {
      editor.setViewInteractionEnabled(true);
      editor.gizmo?.setVisible(recordingGizmoVisibleRef.current);
      setError(err?.message || String(err));
      setRecording(false);
    } finally {
      setLoading(false);
    }
  };

  const exportRecordingToCanvas = async () => {
    if (!recordPreview) return;
    if (!isEmbedded()) {
      await downloadRecording();
      return;
    }
    setLoading(true);
    try {
      const url = await uploadDataUrl(recordPreview.dataUrl, recordPreview.fileName, 'video/webm');
      if (!url) throw new Error('视频上传失败');
      notifyHost('save-video', { url, fileName: recordPreview.fileName });
      setStatus(`已导出视频 ${recordPreview.fileName}`);
      setRecordPreview(null);
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setLoading(false);
    }
  };

  const downloadRecording = async () => {
    if (!recordPreview) return;
    try {
      await downloadDataUrl(recordPreview.dataUrl, recordPreview.fileName);
    } catch (err) {
      setError(err?.message || String(err));
    }
  };

  const skelSuffixOf = (skelDataUrl) => (
    /^data:(?:application|text)\/json/i.test(skelDataUrl || '') ? 'json' : 'skel'
  );

  const downloadSpine = async () => {
    const raw = loadedRawRef.current;
    if (!raw) return;
    setLoading(true);
    try {
      const zip = new JSZip();
      const suffix = skelSuffixOf(raw.skelDataUrl);
      for (const [fileSuffix, dataUrl] of [
        [suffix, raw.skelDataUrl],
        ['atlas', raw.atlasDataUrl],
        ['png', raw.pngDataUrl],
      ]) {
        const blob = await (await fetch(dataUrl)).blob();
        zip.file(`${raw.name}.${fileSuffix}`, blob);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${raw.name}.zip`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(`已下载 ${raw.name}.zip`);
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setLoading(false);
    }
  };

  // 导出三件套到画布（上传 skel/atlas/png → 宿主写入节点 spineAssets + output.images）
  const exportSpineToCanvas = async () => {
    const raw = loadedRawRef.current;
    if (!raw || !isEmbedded()) return;
    setLoading(true);
    try {
      const suffix = skelSuffixOf(raw.skelDataUrl);
      const uploadOne = async (dataUrl, fileName, fallbackType) => {
        const url = await uploadDataUrl(dataUrl, fileName, fallbackType);
        if (!url) throw new Error(`Spine 文件上传失败: ${fileName}`);
        return url;
      };
      const [skelUrl, atlasUrl, pngUrl] = await Promise.all([
        uploadOne(raw.skelDataUrl, `${raw.name}.${suffix}`, 'application/octet-stream'),
        uploadOne(raw.atlasDataUrl, `${raw.name}.atlas`, 'text/plain'),
        uploadOne(raw.pngDataUrl, `${raw.name}.png`, 'image/png'),
      ]);
      notifyHost('save-spine', { name: raw.name, skel: skelUrl, atlas: atlasUrl, png: pngUrl });
      setStatus(`已导出 Spine 三件套 ${raw.name}`);
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setLoading(false);
    }
  };

  /* ---------------------------------------------------------------- 独立模式：本地文件 */

  const openLocalFiles = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.skel,.json,.atlas,.png';
    input.onchange = async () => {
      const files = [...(input.files || [])];
      const skelFile = files.find((file) => /\.(skel|json)$/i.test(file.name));
      const atlasFile = files.find((file) => /\.atlas$/i.test(file.name));
      const pngFile = files.find((file) => /\.png$/i.test(file.name));
      if (!skelFile || !atlasFile || !pngFile) {
        setError('请同时选择 .skel/.json、.atlas 和 .png 三件套文件');
        return;
      }
      const toDataUrl = (file) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = () => reject(new Error(`文件读取失败: ${file.name}`));
        reader.readAsDataURL(file);
      });
      try {
        const [skel, atlas, png] = await Promise.all([toDataUrl(skelFile), toDataUrl(atlasFile), toDataUrl(pngFile)]);
        await loadAssets({
          skel,
          atlas,
          png,
          name: skelFile.name.replace(/\.(skel|json)$/i, ''),
        });
      } catch (err) {
        setError(err?.message || String(err));
      }
    };
    input.click();
  }, [loadAssets]);

  const editor = editorRef.current;
  const hasLoadedRaw = !!loadedRawRef.current || loadedRawRevision > 0;
  const canUndo = !!(editor?.spine && editor.canUndo());
  const canRedo = !!(editor?.spine && editor.canRedo());

  if (initError && !canvasElement) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center text-sm text-destructive">
        {initError}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-0 overflow-hidden bg-background">
      <div className="flex flex-col gap-1 border-b border-border bg-card px-4 py-3">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <Bone className="h-5 w-5 shrink-0 text-primary" />
            <span className="truncate text-sm font-semibold">骨骼编辑器</span>
          </div>
          <div className="flex min-w-0 items-center gap-1.5">
            <Tabs value={mode} onValueChange={handleMode}>
              <TabsList>
                <TabsTrigger value="pose" disabled={!spine}>姿势</TabsTrigger>
                <TabsTrigger value="play" disabled={!spine}><Play className="h-3.5 w-3.5" />播放</TabsTrigger>
              </TabsList>
            </Tabs>
            <CompactSelect value={animation} onValueChange={handleAnimation} options={animations} placeholder="动画" disabled={!spine || mode !== 'play'} />
            <CompactSelect
              value={String(playbackSpeed)}
              onValueChange={handlePlaybackSpeed}
              options={PLAYBACK_SPEEDS}
              placeholder="速度"
              disabled={!spine || mode !== 'play'}
              formatOption={(value) => `${value}x`}
            />
            <CompactSelect value={skin} onValueChange={handleSkin} options={skins} placeholder="皮肤" disabled={!spine} />
            <Button
              type="button"
              variant={boneDragEnabled ? 'secondary' : 'ghost'}
              size="icon-sm"
              title={boneDragEnabled ? '关闭骨骼拖拽' : '开启骨骼拖拽'}
              aria-label={boneDragEnabled ? '关闭骨骼拖拽' : '开启骨骼拖拽'}
              aria-pressed={boneDragEnabled}
              disabled={!spine || mode !== 'pose' || recording}
              onClick={toggleBoneDrag}
            >
              <Bone className="h-4 w-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" title="撤销" disabled={!canUndo} onClick={() => { editor?.undo(); touchRevision(); }}><Undo2 className="h-4 w-4" /></Button>
            <Button type="button" variant="ghost" size="icon-sm" title="重做" disabled={!canRedo} onClick={() => { editor?.redo(); touchRevision(); }}><Redo2 className="h-4 w-4" /></Button>
            <Button type="button" variant="ghost" size="icon-sm" title="适应视图" disabled={!spine || recording} onClick={() => editor?.fitView()}><Maximize2 className="h-4 w-4" /></Button>
            <Button type="button" variant={recording ? 'destructive' : 'ghost'} size="icon-sm" title={recording ? '停止录制' : '录制'} disabled={!spine || !RecordManager.isSupported()} onClick={toggleRecord}>
              {recording ? <CircleStop className="h-4 w-4" /> : <Video className="h-4 w-4" />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    title="导出 / 下载"
                    disabled={!spine && !hasLoadedRaw}
                  />
                }
              >
                <MoreVertical className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={exportScreenshot} disabled={!spine || loading}>
                  <Camera className="h-4 w-4" /> 导出截图
                </DropdownMenuItem>
                <DropdownMenuItem onClick={exportSpineToCanvas} disabled={!hasLoadedRaw || loading || !embedded}>
                  <Upload className="h-4 w-4" /> 导出三件套到画布
                </DropdownMenuItem>
                <DropdownMenuItem onClick={downloadSpine} disabled={!hasLoadedRaw || loading}>
                  <Download className="h-4 w-4" /> 下载 Spine
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {!embedded ? (
              <Button type="button" variant="outline" size="sm" onClick={openLocalFiles}>
                打开本地文件
              </Button>
            ) : null}
            {embedded ? (
              <Button type="button" variant="ghost" size="icon-sm" title="关闭" onClick={() => notifyHost('close', {})}>
                <X className="h-4 w-4" />
              </Button>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {loading ? <Loader className="h-3.5 w-3.5" /> : null}
          <span className="truncate">{status}</span>
        </div>
      </div>

      {error ? <div className="border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive">{error}</div> : null}

      <div className="flex min-h-0 flex-1">
        <Tabs value={leftTab} onValueChange={setLeftTab} className="flex w-60 shrink-0 flex-col border-r border-border bg-card">
          <TabsList className="w-full rounded-none border-b border-border">
            <TabsTrigger value="library" className="flex-1">角色库</TabsTrigger>
            <TabsTrigger value="bones" className="flex-1">骨骼</TabsTrigger>
          </TabsList>
          <TabsContent value="library" className="mt-0 min-h-0 flex-1">
            <SpineAssetLibrary disabled={loading} onSelect={loadAssets} />
          </TabsContent>
          <TabsContent value="bones" className="mt-0 min-h-0 flex-1">
            <SpineBoneTree
              spine={spine}
              visibility={visibilityRef.current}
              selectedBone={selectedBone}
              onSelect={(boneValue) => {
                editor?.gizmo.selectBone(boneValue);
                editor?.gizmo.flashBoneGroup(boneValue);
                setSelectedBone(boneValue);
                touchRevision();
              }}
              onVisibilityChange={() => editor?.gizmo.redraw()}
            />
          </TabsContent>
        </Tabs>

        <ResizablePanelGroup direction="horizontal" className="min-w-0 flex-1">
          <ResizablePanel id="spine-viewer" order={1} minSize="35%">
            <div className="relative h-full min-w-0 bg-muted">
              <div ref={handleCanvasRef} className="block h-full w-full" />
              <div ref={boneActionsRef} className="absolute left-0 top-0 z-10 hidden items-center gap-1 rounded-md border border-border bg-background p-1 shadow-sm">
                <Button type="button" variant={boneDragEnabled && boneManipulationMode === 'move' ? 'secondary' : 'ghost'} size="icon-sm" title="切换移动骨骼模式" aria-label="切换移动骨骼模式" aria-pressed={boneDragEnabled && boneManipulationMode === 'move'} onClick={() => activateBoneManipulationMode('move')}>
                  <Move className="h-4 w-4" />
                </Button>
                <Button type="button" variant={boneDragEnabled && boneManipulationMode === 'rotate' ? 'secondary' : 'ghost'} size="icon-sm" title="切换自由旋转模式" aria-label="切换自由旋转模式" aria-pressed={boneDragEnabled && boneManipulationMode === 'rotate'} onClick={() => activateBoneManipulationMode('rotate')}>
                  <RotateCw className="h-4 w-4" />
                </Button>
              </div>
              {!spine && ready && !loading ? (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 text-center text-sm text-muted-foreground">
                  <span>{embedded ? '从左侧选择角色或在节点中上传 Spine 三件套' : '从左侧选择角色，或点击右上角「打开本地文件」'}</span>
                </div>
              ) : null}
            </div>
          </ResizablePanel>

          <ResizableHandle withHandle />

          <ResizablePanel id="spine-right-panel" order={2} minSize="18%" maxSize="65%" defaultSize="28%">
            <Tabs
              value={rightTab}
              onValueChange={setRightTab}
              className="flex h-full min-w-0 flex-col border-l border-border bg-background"
            >
              <TabsList className="w-full rounded-none border-b border-border">
                <TabsTrigger value="transform" className="flex-1">变换</TabsTrigger>
                <TabsTrigger value="reskin" className="flex-1">换肤</TabsTrigger>
                <TabsTrigger value="logs" className="flex-1">
                  日志
                  {reskinLogs.length > 0 && <Badge variant="secondary" className="h-4 px-1 text-[9px]">{reskinLogs.length}</Badge>}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="transform" className="mt-0 min-h-0 flex-1">
                <SpineTransformPanel bone={selectedBone} editor={editor} revision={revision} onChanged={touchRevision} />
              </TabsContent>
              <TabsContent forceMount value="reskin" className="mt-0 min-h-0 flex-1 data-[state=inactive]:hidden">
                <ReskinPanel
                  assets={currentAssets}
                  workflowId={canvasSettings.editImageWorkflowId}
                  cutoutWorkflowId={canvasSettings.imageEnchanterWorkflowId}
                  editImageModels={canvasSettings.editImageModels}
                  replaceAtlas={replaceAtlas}
                  requestSnapshot={requestSnapshot}
                  requestSpineJson={requestSpineJson}
                  onReskinComplete={handleReskinComplete}
                  initialData={initialReskinData}
                  onDataChange={handleReskinDataChange}
                  logs={reskinLogs}
                  setLogs={setReskinLogs}
                  currentAnimation={animation}
                />
              </TabsContent>
              <TabsContent value="logs" className="mt-0 min-h-0 flex-1">
                <ReskinLogsPanel
                  logs={reskinLogs}
                  onClear={() => setReskinLogs([])}
                  onRepaintMask={embedded ? openMaskPaint : undefined}
                  applyingMask={applyingMask}
                  stepLabel={reskinStepLabel}
                />
              </TabsContent>
            </Tabs>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>

      <RecordingPreviewDialog
        preview={recordPreview}
        exporting={loading}
        onExport={exportRecordingToCanvas}
        onDownload={downloadRecording}
        onClose={() => setRecordPreview(null)}
      />
    </div>
  );
}

function CompactSelect({ value, onValueChange, options, placeholder, disabled, formatOption = (option) => option }) {
  return (
    <Select value={value || null} onValueChange={onValueChange} disabled={disabled} aria-label={placeholder || '选项'}>
      <SelectTrigger size="sm" className="max-w-36">
        <SelectValue>{value ? formatOption(value) : placeholder}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => <SelectItem key={option} value={option}>{formatOption(option)}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

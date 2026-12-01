const DATA_FILE_LIMIT = 32 * 1024 * 1024;
const DATA_MEDIA_EXTENSION = /\.(png|jpe?g|gif|webp|svg|bmp|ico|mp4|webm|mov|m4v)$/i;
const SNAPSHOT_INLINE_LIMIT = 64 * 1024;
const SNAPSHOT_FALLBACK_LIMIT = 16 * 1024;
const utf8 = new TextEncoder();

function relativeDataPath(path) {
  return path && !/^[\\/]|[\\:]|(?:^|\/)\.\.(?:\/|$)/.test(path) ? path : null;
}

function projectDataPath(host, url) {
  if (!url || !host?.dataFileUrl) return null;
  const file = new URL(url, window.location.origin);
  const endpoint = new URL(host.dataFileUrl(''), window.location.origin);
  if (file.origin !== endpoint.origin || file.pathname !== endpoint.pathname) return null;
  return relativeDataPath(file.searchParams.get('path'));
}

export async function saveFrameEditorBlob(host, blob, name) {
  const safeName = name.replace(/[^\w.-]/g, '_');
  if (blob.size <= DATA_FILE_LIMIT && DATA_MEDIA_EXTENSION.test(safeName)
    && host?.saveDataFile && host?.dataFileUrl) {
    const dataPath = `frame-editor/${crypto.randomUUID()}-${safeName}`;
    const result = await host.saveDataFile(dataPath, blob);
    if (!result?.ok) throw new Error(result?.error || `保存失败：${name}`);
    return { dataPath };
  }
  const result = await host?.uploadFile?.(new File([blob], safeName, { type: blob.type }));
  const httpUrl = result?.url || result?.httpPath;
  if (!httpUrl) throw new Error(`保存失败：${name}`);
  return { httpUrl };
}

export function resolveFrameEditorRef(host, ref) {
  if (ref?.dataPath) {
    const dataPath = relativeDataPath(ref.dataPath);
    const httpUrl = dataPath && host?.dataFileUrl?.(dataPath);
    if (!httpUrl) throw new Error(`无法访问帧编辑器文件：${ref.dataPath}`);
    return { ...ref, httpUrl };
  }
  return ref;
}

async function mapWorkspaceRefs(snapshot, map) {
  return {
    ...snapshot,
    assets: await Promise.all(snapshot.assets.map(async (asset) => ({
      ...asset,
      source: asset.source && {
        name: asset.source.name,
        size: asset.source.size,
        mimeType: asset.source.mimeType,
        width: asset.source.width,
        height: asset.source.height,
        duration: asset.source.duration,
        ...await map(asset.source, asset.source.name),
      },
      frames: await Promise.all(asset.frames.map(async (frame) => {
        const { editBrushMaskUrl, grayscaleSig, ...metadata } = frame;
        return {
          ...metadata,
          original: await map(frame.original, `${frame.uid}-original.png`),
          edited: await map(frame.edited, `${frame.uid}-edited.png`),
          brushMask: await map(frame.brushMask ?? (editBrushMaskUrl ? { httpUrl: editBrushMaskUrl } : null),
            `${frame.uid}-mask.png`),
        };
      })),
    }))),
  };
}

export async function resolveFrameEditorSnapshot(host, snapshot) {
  return mapWorkspaceRefs(snapshot, resolveFrameEditorRef.bind(null, host));
}

export async function persistFrameEditorSnapshot(host, snapshot, onSave) {
  const savedFiles = new Map();
  let pendingSave = Promise.resolve();
  return mapWorkspaceRefs(snapshot, async (ref, name) => {
    if (!ref) return null;
    const { httpUrl, dataPath, dataUrl, blob } = ref;
    const legacyData = dataUrl || (httpUrl?.startsWith('data:') ? httpUrl : null);
    const stablePath = dataPath || (!legacyData && projectDataPath(host, httpUrl));
    if (stablePath) return { dataPath: stablePath };
    if (blob || legacyData) {
      const key = blob || legacyData;
      if (!savedFiles.has(key)) {
        pendingSave = pendingSave.then(async () => {
          if (blob) return onSave(blob, name);
          const res = await fetch(legacyData);
          if (!res.ok) throw new Error(`无法读取旧快照文件：${name}`);
          return onSave(await res.blob(), name);
        });
        savedFiles.set(key, pendingSave);
      }
      return savedFiles.get(key);
    }
    return httpUrl ? { httpUrl } : {};
  });
}

function snapshotContentUrl(host, dataPath) {
  if (!host?.dataFileUrl) return null;
  const url = new URL(host.dataFileUrl(dataPath), window.location.origin);
  url.pathname = url.pathname.replace(/\/data\/file$/, '/data/content');
  return url;
}

function snapshotFallback(snapshot, snapshotUrl) {
  const fallback = {
    version: snapshot.version,
    activeAssetId: snapshot.activeAssetId,
    importedInputs: [],
    assets: [],
    snapshotUrl,
  };
  let remaining = SNAPSHOT_FALLBACK_LIMIT - utf8.encode(JSON.stringify(fallback)).length;
  for (const asset of snapshot.assets) {
    const entry = { ...asset, frames: [] };
    const metadataSize = utf8.encode(JSON.stringify(entry)).length + 1;
    if (metadataSize > remaining) continue;
    let assetBudget = remaining - metadataSize;
    for (const frame of asset.frames) {
      const frameSize = utf8.encode(JSON.stringify(frame)).length + 1;
      if (frameSize > assetBudget) break;
      assetBudget -= frameSize;
      entry.frames.push(frame);
    }
    if (asset.frames.length && !entry.frames.length) continue;
    remaining = assetBudget;
    fallback.assets.push(entry);
  }
  return fallback;
}

export async function storeFrameEditorState(host, snapshot, previousState, previousSnapshot) {
  const json = JSON.stringify(snapshot);
  if (utf8.encode(json).length <= SNAPSHOT_INLINE_LIMIT) return snapshot;
  if (previousState?.snapshotUrl && previousSnapshot && json === JSON.stringify(previousSnapshot)) {
    return previousState;
  }

  const path = `frame-editor/snapshots/${crypto.randomUUID()}.json`;
  const url = snapshotContentUrl(host, path);
  if (!url || !host.saveDataFile) throw new Error('宿主快照存储不可用');
  const result = await host.saveDataFile(path, json);
  if (!result?.ok) throw new Error(result?.error || '保存帧编辑器快照失败');
  url.searchParams.delete('token');
  return snapshotFallback(snapshot, url.pathname + url.search);
}

export async function loadFrameEditorState(host, state) {
  if (!state?.snapshotUrl) return { snapshot: state, usedFallback: false };
  const { snapshotUrl, ...inline } = state;
  try {
    const content = snapshotContentUrl(host, '');
    const url = new URL(snapshotUrl, content?.origin ?? window.location.origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('快照链接无效');
    const projectFile = content && url.origin === content.origin && url.pathname === content.pathname;
    const token = projectFile ? content.searchParams.get('token') : null;
    const response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`读取快照失败（HTTP ${response.status}）`);
    const data = await response.json();
    const snapshot = projectFile && typeof data?.content === 'string' ? JSON.parse(data.content) : data;
    if (snapshot?.version !== 1 || !Array.isArray(snapshot.assets)
      || !snapshot.assets.every((asset) => Array.isArray(asset?.frames))) {
      throw new Error('快照格式无效');
    }
    return { snapshot, usedFallback: false };
  } catch (error) {
    if (!Array.isArray(inline.assets)) throw error;
    return { snapshot: inline, usedFallback: true };
  }
}

export async function extractFrameEditorVideo(host, { source, name, start, end, count, fps }, signal) {
  const sourceRef = source.httpUrl ? source : await saveFrameEditorBlob(host, source.blob, name);
  signal.throwIfAborted();
  const resolvedSource = resolveFrameEditorRef(host, sourceRef).httpUrl;
  const inputDataPath = sourceRef.dataPath || projectDataPath(host, resolvedSource);
  const result = await host.callPluginTool('workflow.ffmpeg', 'ffmpeg_extract_frames', {
    inputPath: inputDataPath || resolvedSource,
    inputIsDataPath: Boolean(inputDataPath),
    mode: fps === undefined ? 'count' : 'fps',
    count,
    fps,
    startTime: start,
    endTime: end,
    outputFormat: 'png',
  }, { signal });
  const output = result?.data;
  if (!result?.success) throw new Error(result?.message || result?.error || 'FFmpeg 抽帧失败');
  if (output?.outputFormat !== 'png' || output.frames?.length !== count) {
    throw new Error('FFmpeg 未返回所需数量的 PNG 帧');
  }
  const frames = output.frames.map((file) => {
    const dataPath = projectDataPath(host, file)
      || (file.startsWith('video-frames/') && relativeDataPath(file));
    if (!dataPath) throw new Error('FFmpeg 帧文件路径无效');
    return resolveFrameEditorRef(host, { dataPath }).httpUrl;
  });
  return { frames, sourceUrl: resolvedSource };
}

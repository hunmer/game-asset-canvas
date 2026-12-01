import { normalizeImageUrl } from './workflow';

export function buildGridStitchStudioUrl() {
  const sample = window.AgentSpaces?.srcFileUrl?.('x');
  const projectId = /\/api\/mini-apps\/([^/]+)\/src\/file/.exec(sample || '')?.[1] || 'game-asset-canvas';
  return `${window.location.origin}/api/mini-apps/${projectId}/src/file/vendor/gridstitch-studio/dist/index.html`;
}

export async function readGridStitchVideos(urls, signal) {
  return Promise.all(urls.map(async (url, index) => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`动作 ${index + 1} 读取失败（${response.status}）`);
    const blob = await response.blob();
    return { blob: blob.slice(0, blob.size, 'video/webm'), fileName: `动作-${index + 1}.webm` };
  }));
}

export async function uploadEditorMedia(host, blob, name, type) {
  if (!host?.uploadFile) throw new Error('宿主 uploadFile 不可用');
  if (!blob?.size) throw new Error(`${name} 没有可上传的内容`);
  const uploaded = await host.uploadFile(new File([blob], name, { type: blob.type || type }));
  const url = uploaded?.url || uploaded?.httpPath;
  if (!url) throw new Error(`${name} 上传未返回地址`);
  return url;
}

export async function uploadPixellabActions(files, { host, signal, progress }) {
  const actions = [];
  for (const file of files) {
    signal?.throwIfAborted();
    progress?.(actions.length + 1, files.length);
    const response = await fetch(file.dataUrl, { signal });
    if (!response.ok) throw new Error(`动作文件读取失败（${response.status}）`);
    const video = await uploadEditorMedia(host, await response.blob(), file.name, file.mime);
    actions.push({
      video, name: file.label || file.name, note: file.description || '',
      facingDegrees: file.facingDegrees, cameraTiltDegrees: file.cameraTiltDegrees,
    });
  }
  return actions;
}

export async function cropEditorVideo(host, sourceUrl, cell, signal) {
  if (!host?.callPluginTool) throw new Error('宿主 FFmpeg 插件不可用');
  const crop = ['width', 'height', 'x', 'y'].map((key) => Math.round(cell[key]));
  if (!crop.every(Number.isSafeInteger) || crop[0] <= 0 || crop[1] <= 0 || crop[2] < 0 || crop[3] < 0) {
    throw new Error('视频裁切范围无效');
  }
  const result = await host.callPluginTool('workflow.ffmpeg', 'ffmpeg_custom', {
    inputPath: sourceUrl, args: `-vf crop=${crop.join(':')} -c:a copy`, outputExt: 'mp4',
  }, { signal });
  if (!result?.success || !result.data?.httpPath) throw new Error(result?.message || result?.error || 'FFmpeg 裁切失败');
  return normalizeImageUrl(result.data.httpPath);
}

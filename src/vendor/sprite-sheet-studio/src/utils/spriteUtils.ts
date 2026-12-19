import { flowApi as Flow } from '../services/flowApi';
export async function loadImageFromBase64(base64: string, mimeType = 'image/png'): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败'));
    img.src = `data:${mimeType};base64,${base64}`;
  });
}
function parseAspectRatio(ratio: string): number {
  const [w, h] = ratio.split(':').map(Number);
  if (!w || !h) return 16 / 9;
  return w / h;
}
export async function mergeActionSheetsToBase64(
  actions: Array<{ mediaId: string; columns: number }>,
  aspectRatio = '16:9',
  fitMode: 'contain' | 'cover' | 'fill' = 'cover',
): Promise<{ base64: string; mimeType: 'image/png' }> {
  const loaded = await Promise.all(
    actions.map(async (act) => {
      const { base64, mimeType } = await Flow.media.getBase64({ mediaId: act.mediaId });
      const img = await loadImageFromBase64(base64, mimeType || 'image/png');
      return { img, columns: act.columns };
    }),
  );
  if (loaded.length === 0) {
    throw new Error('没有可合并的动作序列帧');
  }
  const ratio = parseAspectRatio(aspectRatio);
  const canvasWidth = 1024;
  const canvasHeight = Math.max(1, Math.round(canvasWidth / ratio));
  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('无法创建画布上下文');
  }
  const rowHeight = canvasHeight / loaded.length;
  for (let i = 0; i < loaded.length; i++) {
    const { img } = loaded[i];
    const destX = 0;
    const destY = i * rowHeight;
    const destW = canvasWidth;
    const destH = rowHeight;
    const srcW = img.naturalWidth || 1024;
    const srcH = img.naturalHeight || 128;
    if (fitMode === 'fill') {
      ctx.drawImage(img, destX, destY, destW, destH);
    } else if (fitMode === 'contain') {
      const scale = Math.min(destW / srcW, destH / srcH);
      const drawW = srcW * scale;
      const drawH = srcH * scale;
      const drawX = destX + (destW - drawW) / 2;
      const drawY = destY + (destH - drawH) / 2;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
    } else {
      // cover: crop overflow centered
      const scale = Math.max(destW / srcW, destH / srcH);
      const cropW = destW / scale;
      const cropH = destH / scale;
      const sx = (srcW - cropW) / 2;
      const sy = (srcH - cropH) / 2;
      ctx.drawImage(img, sx, sy, cropW, cropH, destX, destY, destW, destH);
    }
  }
  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1] || '';
  return { base64, mimeType: 'image/png' };
}
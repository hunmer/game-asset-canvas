// 仅缓存离屏、已加载的小图元素，复用浏览器解码结果。限制数量和像素，避免持有原图。
export function createThumbnailCache(limit = 48, pixelLimit = 4 * 1024 * 1024) {
  const entries = new Map();
  let pixels = 0;
  function take(url) {
    const entry = entries.get(url);
    if (!entry) return null;
    entries.delete(url);
    pixels -= entry.size;
    return entry.image;
  }
  function release(url, image) {
    const size = image.naturalWidth * image.naturalHeight;
    if (!image.complete || !size || size > Math.min(pixelLimit, 512 * 512)
      || image.isConnected || /^(blob:|data:)/i.test(url)) return;
    take(url);
    entries.set(url, { size, image });
    pixels += size;
    while (entries.size && (entries.size > limit || pixels > pixelLimit)) take(entries.keys().next().value);
  }
  return { take, release };
}

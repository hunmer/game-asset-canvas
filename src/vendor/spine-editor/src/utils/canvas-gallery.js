/**
 * 画布媒体画廊 shim（iframe 侧）——经桥 RPC 请宿主打开 openMediaGallery。
 */

import { invokeHost, isEmbedded } from '../bridge';

/** 与宿主 useCanvasGallery 返回值同形： (items, startIndex) => Promise */
export function useCanvasGallery() {
  return async (items, startIndex = 0) => {
    if (!isEmbedded()) return null;
    return invokeHost('openGallery', { items, startIndex }, { timeoutMs: 60000 });
  };
}

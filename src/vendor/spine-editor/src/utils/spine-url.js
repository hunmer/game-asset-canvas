/**
 * Spine 资源 URL → dataUrl 转换（应用侧）。
 *
 * loadSpine 只认 dataUrl / 原文文本 / ArrayBuffer；上游 http URL 先经此转换。
 * 嵌宿主时走桥 fetchUrl（宿主代理兜底跨域），standalone 直连 fetch。
 */

import { bridgeFetchUrl } from '../bridge';

export default async function urlToDataUrl(url) {
  if (!url) throw new Error('Spine 资源 URL 为空');
  return bridgeFetchUrl(url);
}

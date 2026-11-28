/**
 * storage shim（iframe 侧）——onAnyConfigChanged 改订阅宿主桥的 config-changed 事件。
 * 宿主侧会在 spine-reskin-history.json 等配置变化时转发 spine:config-changed {path, value}。
 */

import { onHostEvent } from '../bridge';

export function onAnyConfigChanged(callback) {
  if (typeof callback !== 'function') return () => {};
  const off = onHostEvent((type, payload) => {
    if (type === 'config-changed') callback(payload?.path, payload?.value);
  });
  return off;
}

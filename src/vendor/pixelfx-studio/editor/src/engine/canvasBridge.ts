// 画布嵌入桥（game-asset-canvas 宿主专用）。
//
// editor 以 iframe 形式嵌入画布节点对话框时（window.parent !== window），
// 通过 postMessage 与宿主通信；独立打开（新标签页直接访问 dist/index.html）
// 时所有函数均为空操作，行为与上游一致。
//
// 协议（与画布侧 src/components/PixelFxDialog.jsx 对应）：
//   editor → 宿主  pixelfx-editor:ready                       挂载完成
//   宿主 → editor  pixelfx-editor:select { fxId }             定位初始特效
//   editor → 宿主  pixelfx-editor:export { filename, blob, … } 导出文件（Blob 经
//                  structured clone 直接传输，宿主收到后 uploadFile 落地）

import { useEditorStore } from "../store/editor";

export function inCanvasHost(): boolean {
  return typeof window !== "undefined" && window.parent !== window;
}

export function installCanvasBridge(): void {
  if (!inCanvasHost()) return;
  window.addEventListener("message", (e: MessageEvent) => {
    const data = e.data as { type?: string; fxId?: unknown } | null;
    if (!data || typeof data !== "object") return;
    if (data.type === "pixelfx-editor:select" && typeof data.fxId === "string") {
      try {
        useEditorStore.getState().selectEffect(data.fxId);
      } catch {
        // 未知特效 id：保持当前选择
      }
    }
  });
  window.parent.postMessage({ type: "pixelfx-editor:ready" }, "*");
}

export function postExportToCanvasHost(blob: Blob, filename: string): void {
  if (!inCanvasHost()) return;
  const s = useEditorStore.getState();
  const seq = s.sequence;
  window.parent.postMessage(
    {
      type: "pixelfx-editor:export",
      filename,
      blob,
      fxId: s.fxId,
      displayName: s.displayName,
      fps: seq?.fps ?? 0,
      frames: seq?.frames.length ?? 0,
      w: seq?.w ?? 0,
      h: seq?.h ?? 0,
    },
    "*"
  );
}

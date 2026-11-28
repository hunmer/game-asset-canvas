# Memory

> 跨轮次记忆：经验教训与硬规则，改动相关区域前先读本文件。

## Vendor 工具接入铁律（2026-11-28）

**vendor 自带编辑器 / 工具界面时，永远不要自建表单替代它**。构建其 dist 产物，用 iframe + postMessage 桥接把导出结果回传画布；节点本体只留一个「打开编辑器」按钮 + 产出预览。

- **教训**：曾为 `src/vendor/pixelfx-studio/` 自建 279 个特效的表单对话框（分类/搜索/参数/渲染/预览全手写），用户明确否决——「不要自己做表单…打开 dist editor 界面」。自建表单永远是重复造轮子：上游编辑器的特效浏览、实时预览、参数面板、导出选项都比自建的好。
- **正确姿势**（参照 lpcCharacter / PixelFxDialog 模式）：
  1. vendor 工程目录内 `npm install && npx vite build --base=./`（相对路径产物，静态文件直接走宿主路由）；
  2. vendor 源码内加一个 bridge 文件（如 `editor/src/engine/canvasBridge.ts`：`ready / select / export` 协议，独立打开时桥自动关闭、上游行为不变）；
  3. 画布侧 `utils/<x>-editor.js` 的 `build<X>EditorUrl()`（路径段同源 URL，从 `AS.srcFileUrl` 提取 projectId）；
  4. 画布侧 Dialog 做 iframe 壳：收 `export` 消息（Blob 可 structured clone 直传）→ `AS.uploadFile` → 写 `data.output.images`；多帧 ZIP 用 `getJSZip()` 解包逐帧上传；
  5. 节点组件小卡片：摘要 + 打开按钮 + FramePlayer 产出预览，参数经 `params.effectId` 等回写。
- vendor 源码允许最小侵入（加 bridge、导出函数分流），但 **UI 交互一律复用上游**，不在画布里重写任何表单控件。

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

## Gradio 6 vendor 应用嵌入（tessera 先例，2026-11-29）

- **跨源 iframe 零补丁**：gradio 6.32 源码无 frame-ancestors/X-Frame-Options/CSP/ALLOWED_PARENTS，spawn 的本地服务器可被任意宿主源 iframe 直接嵌（与 anime-denoise 静态文件服务器需打 CSP 补丁不同）。env `GRADIO_SERVER_NAME/GRADIO_SERVER_PORT` 在 `launch()` 无参时生效；`GRADIO_ANALYTICS_ENABLED='False'` 关遥测。
- **长驻服务器 ≠ local-python-program.cjs**：公共工厂只做短命子进程（runProcess 4MB/超时杀）；gradio 服务器要自管 spawn——detached+unref（宿主退出存活）+ stdout 正则拿实际 URL + 轮询健康（fetch / 查标记）+ 持久化 `{port,installDir,pid,fingerprint}` 到 configs 供重启后孤儿复用；**代码指纹**（源码 hash）不一致即视为重装过期、杀掉重启。进程内 Map（installDir→starting Promise）去重并发启动。
- **坑**：① spawn ENOENT 只发 `error` 事件不发 `exit`，不监听 error 则启动轮询空转到超时；② 动态 `await import('node:path')` 的 join 是异步，混进 spawn 参数会收 Promise 直接 TypeError；③ gradio `js_on_load` 脚本自带顶层 `return`，node --check/esbuild 会假报错——校验前先包一层 function；④ CLIP 类 `from_pretrained` 在 app 启动时联网，安装期必须预缓存（prepare.py），且别设 HF_HUB_OFFLINE 断安装。
- 上游 JS 桥接仍走「export 函数 1 行分流 + 文件末尾 bridge」最小侵入模式；tessera 的 4 变体共用同一提示词名，导出**不做同名 URL 复用**（会丢变体），只按 URL 去重。

## local-python-program 输出协议（2026-11-29 用户实测踩坑）

- 宿主 `parseResult` 只认 **顶层 `{"result": {...}}`** 的最终行：`events.findLast(e => e.result !== undefined)?.result`。裸 `{"modelBytes":...}` 收尾 = 「Python 未返回有效结果」（进度事件全正常、99% 后才炸，极难肉眼看出来）。
- 脚本错误走 **stderr + exit 1**（runProcess 拿 stderr 尾部当错误文案）；stdout 上所有行必须可 JSON.parse。
- `emit()` 类辅助函数会自动包 `{stage,message,progress}`——**结果行绝不能过 emit()**，要裸 `print(json.dumps({"result": ...}))`。
- **验证纪律**：本地 Python 安装脚本冒烟必须模拟 `parseResult`（或经真实 services invoke curl），单测 fakeRun 按协议模拟会掩盖脚本不合规；服务可 `curl POST /api/mini-apps/<id>/services/invoke {"name":"<handler>","payload":{}}` 独立调试。

## 新增 service 文件的上线通路（2026-11-29）

- `src/services/*.js` 的 chokidar 热重载只对**已注册文件**的改动生效；**新增/恢复 service 文件不会被自动发现**（touch 已有服务、重跑 pack.mjs files.json 都无效）——必须重启宿主 API。
- 本机 flow-spaces API（3110，`tsx watch src/app.ts`）由 procm 管理（`dev:server`），`procm restart` 秒级完成，Vite(5173)/electron 不受影响。
- 验证服务是否上线：`curl -X POST http://127.0.0.1:3110/api/mini-apps/game-asset-canvas/services/invoke -d '{"name":"<handler>","payload":{}}'`，报 "Service handler not found" = 未注册/未重启。

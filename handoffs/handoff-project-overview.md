# 项目架构与开发索引

[返回交接索引](README.md)

画布状态见 [数据流](handoff-canvas-state.md#数据流单一数据源)，节点接入见 [如何创建画布节点](../docs/如何创建画布节点.md)，第三方工具见 [Vendor 集成](handoff-vendor-integrations.md)。

## 项目一句话

ReactFlow 搭的「游戏资产生成画布」mini-app：节点化调用文生图/编辑图片/图像处理/配音/视频工作流，节点间连线传图，支持多工作区/复制粘贴/分组/执行队列/Agent RPC。

## 关键路径

```
mini-app 根: packages/server/flow-spaces-data/mini-apps/game-asset-canvas/
  manifest.json          # mini-app 配置 + agents[] 定义（改 agent 改这里）
  src/
    index.jsx            # <ReactFlowProvider><Canvas/></ReactFlowProvider>
    api.js               # Agent 工具实现（RPC 到浏览器）—— 改 agent 能力改这里
    tools.js             # Agent 工具元数据（description/inputSchema）—— 改 agent 工具描述改这里
    components/
      Canvas.jsx         # 编排层（状态/hook 装配 + ReactFlow 回调）；节点移出后延迟 200ms 清除 hover，移回取消计时，避免外侧连接点立即隐藏
      RightPanel.jsx     # 右侧 tabs（新增节点/预设/节点管理/生成记录/素材库/Chat 插槽）：实现位于 components/right-panel/index.jsx；organic-notch 风格，按钮行按可见 tab 数量分配尺寸，两侧预留卡片圆角和连接 SVG 外扩空间，连接宽度随按钮缩放，保留窄面板首尾连接的完整圆弧；按钮行+卡片共处一个 drop-shadow 容器形成统一剪影
      Toolbar.jsx / SettingsDialog.jsx / ExecutionQueuePopover.jsx
      NodeFormDialog.jsx / NodeExecuteDialog.jsx
      PromptPickerDialog.jsx / FileUpload.jsx
      nodes/             # 各节点组件（含 PARAMS_SCHEMA export）
      canvas/            # Canvas 子组件（CanvasWorkspace 主视图/CanvasOverlayDialogs 弹窗层/菜单/分组 overlay）
    hooks/               # 状态/业务逻辑（见下「数据流」）
    utils/
      constants.js       # 节点类型/工作流 ID/各 OPTIONS 枚举（单一数据源）
      canvas-constants.js# 节点组件聚合 + NODE_PARAMS_SCHEMA 映射
      workflow.js / cutout.js / image-ops/  # 执行逻辑
      storage.js / clipboard.js / layout.js
    services/canvas.js   # 服务端持久化（save_canvas/history/workspaces）
    vendor/              # 本地第三方资源（pixelorama/director-desk/painterro/fabric 等）

宿主层（改这些需重启 web）:
  packages/web/src/components/mini-apps/react-renderer.tsx      # resolveExternalModule allowlist + 顶部 import
  packages/web/src/lib/ui-exports.ts                            # 导出到 window.AgentSpacesUI
  packages/web/src/components/mini-apps/use-mini-app-host-api.tsx # window.AgentSpaces 能力（WS/上传/CDN/插件）
  packages/web/src/components/mini-apps/mini-app-host-slots.ts    # 宿主 UI 插槽注册/激活状态同步
  packages/server/src/services/builtin-tools/mini-app-tools.ts  # agent_run/list_agent_presets 内置工具
  packages/server/src/services/mini-app-client-rpc.ts           # RPC 双向通信（requestClient/respondClientRequest）
  packages/server/src/services/mini-app-agent.ts                # loadApiJs/loadMiniAppToolsJs（每次重读，改即生效）
```

**工作流 ID**（在 settings 可换）：text_to_image / edit_image / image_enchanter / text_to_voice / video_generator（具体 UUID 在 `utils/constants.js` WORKFLOWS）。

## 改动刷新策略

- **mini-app src 改动**（含 manifest/api.js/tools.js/节点/服务）→ **刷新即生效**。
- **宿主层改动**（react-renderer/ui-exports/use-mini-app-host-api/mini-app-tools）→ **必须重启 web**。
- 例外：`src/services/*.js` 由 chokidar watcher 热重载，无需重启。

## 功能快速路径（要改 X → 去 Y）

| 要改的功能 | 去哪个文件 | 改什么 |
|---|---|---|
| 加/改 agent（systemPrompt/suggestions） | `manifest.json` | `agents[]` 数组，零宿主改动 |
| 加 agent 工具 | `api.js` + `tools.js` | api.js 加 handler（用 rpc→canvas.xxx），tools.js 加元数据 |
| 加节点类型 | `utils/constants.js` + `utils/canvas-constants.js` + `api.js` + `tools.js` + 节点组件 | 见下「新增节点 Checklist」 |
| 改节点 UI | `components/nodes/XxxNode.jsx` | 节点组件 + PARAMS_SCHEMA（若有枚举参数） |
| 改节点执行逻辑 | `hooks/useNodeExecutions.js` | handleGenerate/handleProcessLocal 等 |
| 改默认工作流 ID | `utils/constants.js` WORKFLOWS 或 settings | WORKFLOWS 是 fallback，settings 是用户配置 |
| 改提示词库 | `utils/prompts.js`（内置）+ configs/prompt-library.json（自定义） | 内置不写盘 |
| 改设置项 | `utils/settings.js` DEFAULT_SETTINGS + `SettingsDialog.jsx` | 加字段 + 加 UI |
| 改画布样式菜单 | `Toolbar.jsx` + `Canvas.jsx` + `components/canvas/floating-edge-utils.js` | 背景/Handle 方向/吸附，配置存 settings |
| 改图像处理算法 | `utils/image-ops/` | 统一 (ImageData, params) => ImageData |
| 改抠图 | `utils/cutout.js` + `CutoutNode.jsx` | runCutout 分流（本地/工作流/rembg） |
| 工作区数据目录（产图落本地） | `utils/workflow.js`（persistImagesToBackend/generateImages）+ `useWorkflow.js` + `useExecutionQueue.js` + Canvas `activeWorkspace?.directory` | 见下「工作区数据目录」 |
| 暴露新第三方库到 mini-app | `react-renderer.tsx` + `ui-exports.ts` | allowlist + 顶部 import（两处都改，需重启 web） |
| 加 host 能力 | `use-mini-app-host-api.tsx` | window.AgentSpaces 上挂方法（需重启 web） |
| 把宿主 Chat 嵌入右侧面板 | `manifest.json` + `mini-app-preview/index.tsx` + `mini-app-host-slots.ts` + `components/right-panel/index.jsx` | `agentChatPlacement: "mini-app-slot"`，宿主 Portal 到 `agent-chat` 插槽 |
| 改 vendor 资源 | `vendor/` + 对应 Dialog/Node | 见下「Vendor 资源」 |
| 引擎节点本地推理（depthExtract/ipEnhance/ipCompress） | `components/nodes/DepthEngineNode.jsx` + `utils/depth-anything-bridge.js` + `hooks/useNodeExecutions.js(handleDepthEngine)` + `vendor/depth-anything-web/` | 三节点共用隐藏 iframe 引擎（daw:* 协议，见 `vendor/depth-anything-web/src/host-bridge.js`）：depth=Depth Anything V2 / upscale=swin2SR（engine=cloud 时转走 enhance 处理器 image_enchanter 工作流）/ compress=jsquash，推理全在 iframe 内 Web Worker；已不依赖 workflow.depth-anything 插件（manifest enabledPlugins 已移除），视频深度随旧节点一并下线 |
| ffmpeg 插件调用 | `workflow.ffmpeg`（当前画布内仅 `ffmpeg_extract_audio` 提音轨） | 经 `callPluginTool('workflow.ffmpeg', action, args)` 调用；插件仍提供 extract_frames/custom/probe，但视频编辑器节点已下线，画布内无调用方 |
| 音频人声分离 | `components/nodes/AudioDisplayNode.jsx` + 插件 `audio-separator` 的 `audio_separate` | hover 菜单「人声分离」（快速/高质量模型）；产物 stem 的本地 filePath 经 `localFileUrl` 转 http URL，`onExportAudios(urls, {titles})` 在右侧插入带「人声/伴奏」标题（`data.title`）的音频节点；需本地启动 audio-separator HTTP 服务（127.0.0.1:8365，见插件 README） |
| 插件访问 mini-app data 目录 | `plugin-runtime-api.ts`（getMiniAppDataDir/saveMiniAppDataFile）+ `routes/plugin.ts:187`（透传 workspaceId） | 打通了 workspaceId → 插件 api 断点，使 ffmpeg 产物能写到当前 mini-app 的 data 沙箱 |
| 角色舞台节点（预设角色移动/动作预览） | `components/nodes/CharacterStageNode.jsx` + `components/CharacterStageDialog.jsx` + 预设包 `src/assets/character-presets/free-character-pack/`（20 张 64×64×6列×13行精灵表，Godot 剑与魔法免费合集） | Dialog 内 canvas rAF 游戏：光标点击/拖动或 WASD 移动（行7/8/9=下/左/上跑，向右镜像行8），右侧 13 行动作列表点击循环播放；预设经 `window.AgentSpaces.srcFileUrl` 加载（.png 在 mini-apps.ts SRC_FILE_MIME 白名单）；上游输入图片按同网格切帧作自定义预设；选择持久化 `data.stagePrefs.sheetId`（pack:N / input:N，失效自动回落） |

## 调试速查

- **语法自检**：`node -e "require('@babel/standalone').transform(require('fs').readFileSync('文件','utf8'),{filename:'x.jsx',presets:['react']})"`
- **host tsx 语法**：babel 需带 `{filename:'x.tsx',presets:[['typescript'],['react']]}`
- **清污染数据**：`configs/canvas.json` 曾被写入 `selected:true`；`panel-layout.json` 旧格式数组需重置为 `{canvas-main:72,canvas-right:28}`
- **多工作区数据**：`configs/workspaces/<id>/`；清单 `configs/workspaces.json`
- **新 mini-app 发现**：手动建目录+manifest.json（id=目录名），或插入 `mini-apps/index.json`

## 后续可做

- 队列任务失败重试 / 实时进度（node:progress 事件）
- 异步轮询工作流替代一味提高 sync 超时
- 提示词库多选 / 导入导出 JSON
- 剪贴板持久化到 localStorage / 粘贴按鼠标位置定位
- 工作区缩略图预览 / 排序 / 收藏
- 图像处理上传多图改并发 uploadFile
- 像素编辑器 vendor pck 裁剪中文字体子集（当前 12MB）
- BBox 查看：多图批量 AI 分析 / ZIP 加 manifest
- agent_run：返回值标注是否消费了图片（非视觉 runtime 静默丢图）
- agent_run：给 codex/grok/hermes/pi/open-agent-sdk runtime 补 userAttachments 图片支持

## Suggested Skills

- **write-mini-app-code** (`docs/skills/write-mini-app-code/SKILL.md`) — 改本 mini-app 前必读
- **handoff** — 继续交接时用

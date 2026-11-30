# 文件索引

> 统计（2026-11-29）：git 跟踪的代码文件 **348 个**（src + 根，不含 `src/vendor/` 1204 个与 `dist/`；其中测试 68 个、Godot 资产脚本 4 个）；vendor 下 27 个应用（多数自带 node_modules 不入 git）。功能归属全量归类见 `docs/feature_map.json`（17 类 79 特性，348/348 全覆盖）。

## 项目根（game-asset-canvas/）

```
game-asset-canvas/
  manifest.json              # mini-app 注册（agents + agentChatPlacement + backgroundService）
  agents.json                # agent 配置（与 manifest.agents 同步）
  package.json / pack.mjs    # 打包：node pack.mjs 生成 files.json + checksums.json（md5 增量发布）
  files.json / checksums.json # 发布清单（生成物，勿手编）
  icon.png / cover.jpg       # 商店图标/封面（AI 生成）
  scripts/                   # 5 个构建/质检脚本（build-vendor / check-syntax / scan-named-import-of-default / build-gallery-catalog / build-pixelfx-catalog）
  tests/                     # 3 个 .test.mjs（node:test，画布右键菜单/历史/边展示）
  docs/                      # feature_map.json + feature_map.html + video-editor-handoff.md
  handoffs/                  # 4 个历史交接文档（只读归档）
  dist/                      # index.cjs 构建产物
  configs/ data/ chat/ tmp/  # 运行时数据（未跟踪；布局见 data-model.md）
  src/                       # ← 源码
```

## src/ 顶层

```
src/
  index.jsx                  # 入口：<ReactFlowProvider><Canvas/></ReactFlowProvider>
  background.js             # 服务端后台图片下载、队列状态和节点 URL 定向写回
  api.js                     # Agent 画布 API（~27 handler，RPC 到浏览器，1269 行）
  api/                       # asset 类 handler 拆分（assets/constants/helpers）
  tools.js                   # Agent 工具元数据（description/inputSchema）
  context/ImageSelectionContext.js  # 跨节点图片多选
  handoff.md                 # 逐轮交接索引文档（改动历史查 git log）
  CLAUDE.md + claude/        # ← 本 AI 上下文
  assets/  vendor/           # 静态资源 / 本地大资源
```

## src/components/（顶层约 45 个）

关键分组（全量清单见 module-responsibilities.md）：
- 编排：`Canvas.jsx`
- 面板/弹层：`Toolbar` / `RightPanel`（→ right-panel/）/ `SettingsDialog` / `ExecutionQueuePopover` / `DownloadQueuePopover` / `NodeFormDialog` / `NodeExecuteDialog` / `PastePropertiesDialog` / `CanvasVersionPanel`
- 工作区：`WorkspaceSwitcher` / `CreateWorkspaceDialog`（创建/重命名+数据目录）/ `DeleteWorkspacesDialog`
- 大对话框：`UiSplitterDialog` / `GridStitchDialog` / `BBoxViewerDialog` / `PixelEditorDialog` / `PhotopeaDialog` / `DirectorDeskDialog` / `CutoutDialog` / `ImageEditorDialog` / `MaskPaintDialog` / `PromptOptimizeDialog` / `PromptPickerDialog` / `StoryboardGenerationDialog` / `ConnectionTargetDialog` / `SpineEditorDialog` / `ExportImagesDialog` / `AssetLibraryPickerDialog` / `GroupConfirmDialog` / `DeleteGroupDialog` / `BatchRunConfirmDialog`
- 通用件：`FileUpload` / `ImageHoverCard` / `FrameSequencePlayer` / `GridAnimationPreview` / `AutoResizeTextarea` / `BorderBeam` / `ConnectionLine` / `AssetLibrary`
- Spine：`SpineEditorDialog`（iframe 壳，RPC 转发）+ `MaskPaintDialog`（蒙版绘制，仍被壳复用）

## src/components/canvas/（16 个）

`CanvasWorkspace`（主视图）/ `CanvasOverlayDialogs`（弹窗层）/ `CanvasContextMenu` / `DropNodeMenu` / `AddNodeMenuItems` / `ImageSelectionMenuItems` / `ImageSelectionToolbar` / `MultiSelectToolbar` / `AlignmentGuides` / `FloatingEdge` + `floating-edge-utils` / `GroupOverlays` / `GroupMiniMap` / `GroupExecutionToolbar` / `GroupRunSelectionDialog` / `GroupOutputBindingDialog`

## src/components/nodes/（64 个源文件：62 .jsx + compact-node.js + pixelfx-params.js；另有 7 个 *.test.*）

外壳/通用：`NodeShell` / `EditableNodeTitle` / `FloatingHandle` / `NodeDialogContext` / `NodeOutput` / `ImageResult` / `UpstreamImageList` / `UploadSection` / `ParamField` / `PickedPromptBadge` / `TextResult` / `TextVariableEditor` / `CountAndConcurrency` / `FramePlayer` / `compact-node`

业务节点：Text / Storyboard / TextToImage / EditImage / ImageDisplay / ImageProcess（12 个 ip* 共用）/ ImageEditor / MaskPaint / PixelEditor / Photopea / UiSplitter / BBoxViewer / Cutout / DepthExtract / DirectorDesk / WorkflowRunner / PromptReverse / TextToVoice / AudioDisplay / VideoGenerator / VideoDisplay / ImageCompare / SpineEditor / Note

## src/components/right-panel/（8 个）+ ui-splitter/（10 个）

- right-panel：`index`（tab 装配 + agent-chat 插槽）/ `AddNodeTab` / `NodeManageTab` / `HistoryTab` / `PresetsTab` / `CharactersTab` / `search` / `constants`
- ui-splitter：Sheet 拆分编辑器（Toolbar/CutoutSettings/InputImageList/SplitResultPanel + fabric/keyboard/5 个 hooks）

## src/hooks/（26 个）

见 module-responsibilities.md「hooks」表。

## src/utils/（约 50 顶层 + image-ops/ 11；reskin 已迁移）

见 module-responsibilities.md「utils」表（核心/画布交互/节点功能/reskin 四组）。

## src/services/（5 个服务 + lib/ 工厂 + tests/）

```
services/
  canvas.js                  # 服务端单写者（31 handler，chokidar 热重载）
  tessera-studio.js          # Tessera 像素工作室本地服务
  pixel-atlas.js             # 像素图标搜索（src/python/pixel_atlas.py）
  anime-denoise.js           # gpt-anime-denoise 本地服务
  sprite-stack.js            # 精灵堆叠 Python 工作台服务（5 handler）
  lib/local-python-program.cjs  # 可复用本地 Python 程序安装工厂（上述 3 个本地服务共用）
  tests/                     # local-python-program / pixel-atlas / tessera-studio 各 1 个 .test.mjs
```

## vendor/spine-editor/（Spine 骨骼编辑器独立 Vite+React 应用）

`src/{App,main,bridge,runtime,workflow,cutout}.js(x)` + `core/` + `loaders/` + `exporters/` + `reskin/` + `components/` + `hooks/` + `ui/kit.jsx` + `utils/` + `test`（node --test）；`public/vendor/` pixi/pixi-spine dist + `public/data/` 角色库；构建产物 `dist/`（pack.mjs 白名单放行 dist/data）

## src/vendor/（27 个应用/库）

`fabric.min.js` / `painterro.min.js` / `browser-image-compression.js` / `jszip-3.10.1.min.js`（宿主 utils/jszip-runtime.js 用）/ `gifenc.js` / `gifuct-js.js` / `image-q.js` / `img-comparison-slider.js` / `pixelorama-web/`（~45MB Godot 导出）/ `director-desk-web/`（3D 导演台构建产物）/ `spine-editor/`（骨骼编辑器 Vite 应用，pixi 运行时在其 public/vendor）/ `fast-image-sequence/`（历史遗留，已不引用）；另有 16 个带 UI 的独立工具应用（tessera-pixel-studio / pixelfx-studio / pixellab-anim / camp-builder / gridstitch-studio / image-splitter / litecanvas / gpt-anime-denoise / sprite-stack-studio / sprite-stacking / pixel-art-lighter / parametric-topdown-pixel-architecture / protocraft-ui / depth-anything-web / framepacker / Universal-LPC-Spritesheet-Character-Generator）。完整清单、文件计数与角色见 `docs/feature_map.json` 的 vendored 表。

## configs/（运行时数据）

```
configs/
  settings.json                  # 全局（工作流槽位/模型列表/AI Agent 配置/画布样式/队列并发/workflowTimeoutMinutes 等）
  prompt-library.json            # 全局（自定义提示词库）
  panel-layout.json              # 全局（{canvas-main:72, canvas-right:28}）
  node-presets.json              # 全局（节点预设子图模板）
  download-queue.json            # 全局任务表（按 workspaceId 过滤展示）
  pixel-atlas.json / sprite-stack.json / anime-denoise.json / tessera-studio.json / tessera-studio-server.json  # 各本地工具服务的运行时状态
  workspaces.json                # 全局（{activeId, workspaces[]:{id,name,createdAt,directory?}}）
  workspaces/<id>/
    canvas.json                  # 画布（nodes/edges/groups/viewport/pages）
    canvas-versions.json         # 画布版本快照
    generation-history.json      # 生成记录（HISTORY_MAX=200）
    last-params.json             # 每节点类型上次提交参数
    asset-library.json           # 素材库
    storyboard-characters.json   # 分镜角色库
```

## 关键路径速查

| 想做什么 | 看哪里 |
|---------|--------|
| 加新节点类型 | `utils/constants.js`（NODE_TYPES/NODE_META/IMAGE_TAGS）+ `utils/canvas-constants.js`（NODE_COMPONENTS/ADD_NODE_ITEMS/initialData/PARAMS_SCHEMA 映射）+ 节点组件 + `api.js`（VALID_NODE_TYPES）+ `tools.js`（NODE_TYPE_ENUM）+ `right-panel/AddNodeTab`；生成类还要 `useCanvasAgentRpc.buildNodeExecution` + `executeNode` 的 GENERATABLE Set。见 handoff「新增节点 Checklist」 |
| 加/改 agent | `manifest.json` agents[]（零宿主改动，刷新生效） |
| 加 agent 工具 | `api.js` handler + `tools.js` 元数据 |
| 加新工作流槽位 | `utils/settings.js` + `SettingsDialog.jsx` |
| 加新图像处理器 | `utils/image-ops/index.js`（PROCESSORS）+ `utils/constants.js` |
| 改 Agent RPC | `src/api.js` + `src/hooks/useCanvasAgentRpc.js` |
| 改服务端单写者 | `src/services/canvas.js`（热重载） |
| 改宿主能力/白名单 | `packages/web/.../use-mini-app-host-api.tsx` + `react-renderer.tsx` + `ui-exports.ts`（**需重启 web**） |
| 改分镜 | `StoryboardNode` + `StoryboardGenerationDialog` + `hooks/useStoryboardOperations` + `utils/storyboard*.js` |
| 改 Spine | `vendor/spine-editor/src/`（编辑器本体）+ `components/SpineEditorDialog.jsx`（宿主 iframe 壳/协议）|

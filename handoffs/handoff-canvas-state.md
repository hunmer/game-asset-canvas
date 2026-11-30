# 画布状态、连线与持久化

[返回交接索引](README.md)

本篇记录画布的数据流、边、分组和持久化。Agent 调用见 [画布 RPC](handoff-agent-rpc.md)，新增类型见 [如何创建画布节点](../docs/如何创建画布节点.md)。

## 多选节点连线

- `components/Canvas.jsx` 的 handle 显隐同时考虑 `node.selected`、悬浮和正在连线，选中节点的现有端口持续显示并可交互，取消选中后恢复原有悬浮行为。
- `components/canvas/CanvasWorkspace.jsx` 用 `.game-asset-canvas-flow` 限定多选框样式，将 `.react-flow__nodesselection` 放到节点视口下方（z-index: 1），避免选区遮挡内部节点端口；选区空白处仍承接整体拖动。

## 通用画布输入源选择（UploadSection 增强）

- `components/nodes/UploadSection.jsx` 不再只是 FileUpload props 注入器：在子内容下方追加「从画布节点选择输入…」虚线按钮，弹 `components/NodeOutputPickerDialog.jsx` 多选画布节点，确认后**程序化建边**（与手工拖线同一条路径），派生输入由 computeInput* 自动接管——20+ 裸用节点零改动获得能力；上游重跑自动跟随（非快照）。
- 候选判定复用 `utils/connection-targets.js` 新增纯函数 `getNodeOutputCandidates(nodes, selfId, selfType, paramsSchema)`（口径=getConnectionTargetsForInputType，携带产出摘要 count/thumb/textPreview；无产出节点允许预连）；测试 `node --test src/utils/connection-targets.test.js`。
- 建边链路：节点 data.onConnectFromNodeOutput（`hooks/useDecoratedNodes.js` 注入）→ Canvas.jsx `handleConnectFromNodeOutput(targetNodeId, sourceNodeIds)` → `onConnect(conn, { multiSource:false })`（不叠加多选扩散；handle 置 null 与 agent RPC connectNodes 同先例）。多目标/分镜多素材自然走既有 ConnectionTargetDialog。
- **通用画布节点选择对话框** `components/CanvasNodePickerDialog.jsx`：关键词过滤（空格分词 AND，搜标题/类型/摘要）+ **dropdown picker 结构化过滤**（`@flow-spaces/ui` 的 DropdownMenu 系列，`DropdownMenuTrigger render={<Button/>}` 形态）+ 多选 + 全选/清空 + initialSelectedIds 预勾选。两个下拉：`类型`（DropdownMenuCheckboxItem 多选勾选，选项=typeLabel 去重计数，onSelect preventDefault 防菜单关闭，附「清除类型筛选」）；`输出`（**DropdownMenuItem 手写单选**——当前项前打 Check 图标，点击切值并关闭菜单；三选一 有输出/无输出/全部；**items 中任一条带布尔 hasOutput 才显示该下拉**，默认=有输出=过滤无输出）。**勿用 DropdownMenuRadioGroup/RadioItem**：宿主 RadioGroupCtx 每次 render 新对象，react-aria MenuItem 内部 selection 同步会死循环报 "Maximum update depth exceeded"（宿主业务层自己也从未用过该组件，RAC 后端下未验证）。纯函数 `utils/node-picker.js`（filterNodePickerItems/buildNodePickerTypeOptions/applyNodePickerFilters——内置 type/hasOutput 两字段取值器，支持 is/is_not/is_any_of/is_not_any_of/includes_all/excludes_all/empty/not_empty，hasOutput undefined 归空值不匹配任何选项；测试 node-picker.test.js）；组件把 dropdown 状态映射为 filters 数组再走 applyNodePickerFilters；搜索框复用 `right-panel/search.jsx` 的 SearchBar。业务对话框薄封装：构造 items（id/title/typeLabel/subtitle/thumb/icon/badge/hasOutput）+ 语义回调。
- 两层组件规避 ReactFlow store 缺 Provider 抛错：外层读 `NodePresentationContext.jsx` 的 `CanvasNodeSelfContext`（由 NodeShell 顶层注入 `{id,type,data}`，conversation 分支共享；无 id 时安全跳过，如不经 NodeShell 的对话框上下文），内层才调 `useNodes()` 取画布节点算候选。自身信息（id/类型/data 回调）只从上下文拿、**不从 `useNodes()` 查找**——对话视图的草稿表单（`hooks/useConversationDraft.js`）不在画布 nodes 里，查不到会误隐藏入口。**宿主 react-renderer 的 @xyflow/react allowlist 不放行 useNodeId/useEdges**（只放行 useNodes/useReactFlow 等），edges 在打开对话框时经 `useReactFlow().getEdges()` 取快照。无候选或无注入回调时不渲染按钮。spine 产出不在 4 类 inputType 体系内，拿不到候选=按钮隐藏（与拖线行为一致）。
- **对话视图草稿表单**：`useConversationDraft` 的 draftCallbacks 给 `onConnectFromNodeOutput` 包一层——先 `promote(draftId)` 把草稿提交成真实节点（与 onRunNode 同先例），再用真实 id 调画布的 `handleConnectFromNodeOutput` 建边；草稿 id 不能直接建边（不在 nodesRef 里，onConnect 会因找不到 targetNode 返回空目标）。promote 后草稿清空，对话视图切回画布节点表单。

## 分组执行实例与表单保存

- `useNodeExecutions.makeOnUpdate` 将分组节点表单写入当前执行实例，并更新画布；`useGroupExecution.switchRun` 切换前保存当前快照。执行 patch 基于当前画布数据合并，后台实例只修改自己的快照。
- `applyNodePropertiesToAssetRuns` 只向已有其他素材实例复制一次所选字段，不修改实例模板；后续编辑独立。上游输出刷新时保留相同素材的表单及产出，素材 URL 变化时沿用该实例表单并更新输入。
- 节点取消通过 `handleScopedCancelProcess` 匹配当前执行实例的队列任务，调用队列 cancel，立即结束 queueStatus；工作流/本地取消同时清理 loading。切换素材时重新计算队列状态，避免其他实例的执行特效残留。
- 回归入口（仓库根）：`node --test apps/web/src/components/workflow/group-execution-state.test.mjs`；无须真实工作区数据或模型请求。

## 分组输入与输出连接点

- `components/canvas/GroupOverlays.jsx` 启用宿主 `WorkflowGroupOverlay.handlesEnabled`；左上角输入通过 `onReceiveConnect(targetGroupId, sourceGroupId)` 打开现有输出绑定对话框，将上游输出接入 GroupExecution，右上角输出通过 `onConnect(groupId, targetNodeId)` 复用叶子节点连线。
- 分组拖线使用 `connectionRadius={160}`（屏幕像素），与画布节点吸附范围一致；预览线吸附到同一画布最近的有效分组/节点输入点，松手完成连接。
- 普通节点拖入分组输入由 `Canvas.jsx.onConnectEnd` 接管，`findGroupInputAtPoint` 在 160 屏幕像素内选取最近的可用分组输入；`assets.binding.sourceNodeId` 记录来源节点，GroupExecution 跟随该节点当前图片输出更新执行实例。`[GroupConnectDebug]` 使用 info 级别记录原生节点拖线起止事件。
- 分组输出拖向节点建立的边带 `data.sourceGroupId`，数据派生仍用叶子节点 source；`decorateGroupOutputEdges` 动态注入右上角坐标，`FloatingEdge` 从分组输出点绘制，保留边选择/删除。旧连线可重新从分组输出拖到同一目标，无重复建边并补上分组标记。
- 分组输入绑定边在 `GroupBindingEdges` 中复用 `FloatingEdge`，通过 `onSelect/onDelete` 回调选中及解除 `assets.binding`；无需真实 ReactFlow 分组节点，空分组也可显示。点击线后显示删除按钮，点击其他区域取消选中；绑定边不显示普通节点边的产出切换及插入节点按钮，执行中/锁定时不可删除。
- 锁定或执行中的分组禁用连接点；旧分组标题连线图标和 `GroupExecutionToolbar.jsx` 中的独立连线按钮已移除。宿主默认不显示连接点，使用方需显式启用。

## 工作区内画布页面

- `components/canvas/CanvasPagesSidebar.jsx`：左上角 48px 垂直图标栏，首个「页面列表」图标展开/收起 300px 占位面板；支持创建、编辑名称/说明、确认删除，至少保留一页。
- `useCanvasState` + `utils/canvas-pages.js`：工作区 `canvas.json` 保存 `pages[]`、`activePageId`；每页独立保存 nodes/edges/groups/viewport，顶层镜像当前页以兼容 Agent 与旧入口。旧单页数据迁移为 `page-default`。切页前立即保存最新快照并重置选中和撤销栈；节点管理跟随页面，生成记录/素材库继续只按工作区隔离。
- `services/canvas.js` 完整 pages 保存以活动页为准；旧格式写入/清空只作用当前页。`background.js` 下载回写遍历页面，不切换活动页。`clientMutationId` 配合内容签名只忽略本端保存回显，保留其他客户端与后台变更同步。
- 执行/上传/图片尺寸预读/缩略图回填期间禁止切页、新建和删除，避免异步结果写错页面；后台下载仍可跨页完成。
- 回归：`node --test src/hooks/useCanvasState.test.mjs src/services/canvas.test.js src/background.test.js src/utils/canvas-history.test.js`。

## 连接线启用状态

- 普通节点连线选中后，`components/canvas/FloatingEdge.jsx` 工具栏提供电源图标切换；`components/Canvas.jsx` 处理 `workflow:edge-toggle-enabled`，将 `data.enabled` 随画布保存，缺省为启用。禁用线降低透明度并显示虚线，保留连线供随时恢复。
- `utils/input-images.js` 在消费连线时跳过禁用边，覆盖图片/视频/音频/文本/Spine 输入；保留连入拓扑产生空派生，避免回退到旧展示数据。文本变量绑定和输出候选同步忽略禁用边。分组素材绑定线仍沿用单独的绑定/解除机制。

## 数据流（单一数据源）

```
useCanvasState(workspaceId)  ← nodes/edges/groups 的唯一 state
  ├─ 持久化到 configs/workspaces/<id>/{canvas,generation-history}.json
  ├─ settings/prompt-library/panel-layout 存顶层（用户级，不隔离）
  └─ 多端同步经 onAnyConfigChanged 广播
        ↓
computeInputImages(nodes, edges)  ← 上游产出图派生到下游 data.images（多跳转发）
                                  ← 同步派生 data.imageResources（仅缩略展示）
computeInputVideos(nodes, edges)  ← 上游产出视频派生到下游 data.videos
computeInputTexts(nodes, edges)   ← 上游 output.text 按 edge.inputTarget 派生到 data.textInputValues
        ↓
useDecoratedNodes({nodes, callbacks})  ← 注入 onUpdate/onGenerate/onProcessLocal 等回调
        ↓
ReactFlow nodes={decoratedNodes}
```

**关键 hook 职责**（改某功能先定位这里）：
- `useNodeCrud` — 节点 CRUD + 定位/布局/导出 + 尺寸自适应 + 表单提交
- `useNodeExecutions` — 工作流生成/媒体/本地算法/抠图/反推提示词执行回调
- `useGroupOperations` — 分组数据 ops + overlay 移动/连线
- `useSelectionClipboard` — 选中 + 对齐分布 + 批量删除 + 复制粘贴
- `useImageOutputs` — 批量产出（addImageNodesFromUrls）
- `useExecutionQueue` — 执行队列（submit/cancel/完成回调）
- `useCanvasAgentRpc` — Agent WS RPC 入口（详见下「Agent RPC」）

## 核心约束 / 坑点（去重精选）

- **多层右键菜单的外部点击判定**：`CanvasContextMenu.jsx` 使用宿主 `apps/web/src/components/ui/context-menu.tsx`。子菜单经 Portal 挂到 body，根菜单和所有子菜单浮层必须共享 `data-context-menu-owner`；不能仅用根容器 `contains(target)`，否则按下第三层菜单项时会先关闭菜单，导致选择动作不执行。

1. **节点选中状态**：不要在 decoratedNodes 里覆盖 `selected`（破坏 ReactFlow 内置机制）。selected 自管，selectedId 只用于面板高亮。
2. **NodeResizer**：节点创建必须带顶层 `width`/`height` + `style:{width,height}`，否则 resize 无效。
3. **交互抑制**：NodeShell 内容区 + NoteNode textarea 必须加 `nodrag nopan nowheel` class。
4. **上传图片持久化**：用 `window.AgentSpaces.uploadFile(file)` 拿 http URL（返回 `.url`），不能用 `URL.createObjectURL`（刷新失效）。提交工作流前 `normalizeImageUrls` 补全 origin。
5. **工作流同步超时**：`execute_workflow_sync` 默认 120s，`max_wait_ms` 由 `runWorkflow` 经 `resolveMaxWaitMs` 从设置 `workflowTimeoutMinutes` 解析（默认 30 分钟，勿另行硬编码）。解析兜底：end 节点 → data.images → 任意 completed 节点。
6. **中断**：`callPluginTool` 不可中断；中断靠 `stopWorkflow(executionId)`，executionId 通过并行订阅 `workflow:started` 拿到。
7. **媒体节点走独立回调 onGenerateMedia**：产出结构不同（audio/video），不能复用 onGenerate。`runWorkflow` 加 `returnRawEndOutput:true` 跳过图片专用提取。
8. **提示词交互 = 展示+合并（非填充）**：选中提示词库存到 `params.pickedPrompt`，用 PickedPromptBadge 展示；提交时 `[pickedPrompt, prompt]` 去空去重合并。三处表单一致。
9. **多工作区隔离用 configs 子目录**：`configs/workspaces/<id>/{canvas,history}.json`；settings/prompt-library 顶层共享。切换由 activeId 驱动，子 hook 接收 workspaceId 重载。
10. **剪贴板是模块级内存**：`utils/clipboard.js` 用模块级 ref（非 localStorage），刷新失效。焦点在 input/textarea/contenteditable 时放行浏览器原生 Ctrl+C/V。
11. **多选隐藏节点菜单**：`NodeHoverMenu` 仅在节点 hover 或菜单打开时于右上角纵向显示，并要求 `selectionCount <= 1`。
12. **节点快捷操作与底部 Handle**：hover 工具栏固定在节点内部右下角，运行直接复用各节点现有 `handleRun`，删除走 `handleDeleteNodeWithHistoryCheck`。`NodeShell` 底部 source handle 必须渲染在外置 `NodeOutput` 之后，并在产出折叠高度变化时调用 `updateNodeInternals`；右侧 source handle 仍跟随主体。
13. **连线路径自动选择**：`FloatingEdge.getAutoEdgePath` 复刻 codeauto，横纵跨度同时超过 100/80 时用 SmoothStep（圆角 18），否则用 Bezier；`ConnectionLine` 必须复用该函数。画布不再维护或写入 `edgePathStyle/pathStyle`，旧边残留字段直接忽略。
12. **图标从 `@flow-spaces/ui` 命名导入**，不要直接 `import from 'lucide-react'`（不在 allowlist）。
13. **config 初始读取要三重读取**：`getConfig + onConfigReady + onAnyConfigChanged`（挂载时快照可能未 ready）。
14. **生成记录必须双路径都写 history**：节点内「生成」走 handleGenerate，表单「⚡生成」走 useExecutionQueue.submit → onComplete。onComplete 必须也调 addHistory。
15. **节点对话框数据持久化**：业务数据存节点 `data.<featureData>`（经 onUpdate 写回），不要只放 Dialog useState。换输入资源时清旧数据。详见原 handoff 同名章节（git 历史可查）。
16. **输出预览模式是节点级状态**：开关持久化在 `node.data.outputPreviewMode`；画布 Controls 入口只批量把所有节点设为开启。是否有产出只看 `data.output.images`，不能把 `data.images`（上游输入）误判为输出。
17. **vendor 库加载**：fabric/browser-image-compression 走 `(0,eval)` 全局求值；painterro 走 loadVendor + esmSuffix 转 ESM；pixelorama/director-desk 走 iframe + postMessage。
18. **API 参数 schema = 节点即文档**：不要在 tools.js 内联枚举值/写 NODE_PARAMS_SPEC 注入提示词。枚举参数的 options 在节点组件 PARAMS_SCHEMA 里**直接引用 constants 的 OPTIONS**（单一数据源）。
18b. **生成类下拉选项以工作流 inputFields 为准（动态优先、常量回退）**：`utils/workflow-inputs.js` 经宿主内置工具 `list_workflows` 拉取工作流完整 nodes，提取 start 节点 `data.inputFields` 里 select 字段的 options/默认值（模块级缓存 60s + in-flight 去重）。文生图/编辑图片/生成视频节点与两对话框的插件/模型/比例/尺寸/质量/时长下拉**优先用工作流定义**，无数据时回退 constants 常量；工作流新增的未知 select 字段由 `getExtraSelectFields` 自动渲染下拉并随 input 提交（`pickSelectValue` 解析默认值）。执行兜底在 `runWorkflow` 内统一调 `fillWorkflowSelectDefaults`：input 缺失/为空的 select 字段（如新增 `plugin`）自动补工作流默认值，覆盖全部调用方（节点/对话框/分镜/角色卡/agent RPC），**工作流改参数后 mini-app 无需改代码**。agent `canvas.getNodeParams` 的 schema 由 `decorateSchemaWithWorkflowFields` 动态覆盖/追加；`useDecoratedNodes` 给三个生成节点注入 `data.workflowId`（`effectiveWorkflowId`，设置页可覆盖）。给 PARAMS_SCHEMA 加 plugin 之类的静态项时注意：静态 options 为空会被动态装饰覆盖，无需手工同步枚举。
19. **工作区数据目录落地是「单写非双写」**：产图只产生**一份**文件。directory 设了 → 落工作区目录 `{historyId}/{index}.ext` + 返回指向该文件的 `localFileUrl`（走 `/local-file` 路由，被 `isBackendUrl` 识别为后端地址，下游/编辑不二次下载、不怕外链过期）；directory 没设 → 回退落 data 目录。**historyId 必须在调用 generateImages 前生成**（作落地子目录名，与 addHistory 共用同一 id）。改这套逻辑同时改两处调用点：`useWorkflow`（节点内生成）+ `useExecutionQueue.submit`（表单生成）。宿主能力 `saveImageToDir`/`localFileUrl`/`revealAbsolutePath` + 服务端 `write-absolute` 路由已具备，纯 mini-app 改动刷新即生效。
20. **Spine gizmo 坐标只用本地变换**：角色和骨骼 Graphics 同挂 `spineContainer`，`_boneToContainer` 只能应用 `spine.transform.localTransform`；使用 `worldTransform` 会把父容器的 fit/zoom/pan 重复应用，导致首次加载骨骼偏到右下方。
22. **ffmpeg 插件产物落 mini-app data 目录**：`routes/plugin.ts:187` 已把 workspaceId 透传给 `createBuiltinPluginApi`，插件 ctx.api 有 `getMiniAppDataDir()` / `saveMiniAppDataFile(relPath, buffer)`（返回 httpPath，走 `/api/mini-apps/:id/data/file`）。ffmpeg 的 extract_frames/custom/probe 都用这套，产物不落全局 public/uploads。
24. **透传节点优先使用当前派生输入**：`imageDisplay` / `videoDisplay` 有连入边时，继续向下游转发必须优先取 `computeInputImages/computeInputVideos` 本轮派生值（包括空数组），不能回退到节点持久化的旧 `data.images/videos`，否则上游切换历史版本后会向更下游残留旧产出。
24. **媒体 URL 不能直接作为 React 列表 key**：工作流可能返回重复 URL（同一图片出现多次），`key={url}` 在历史版本 `1↔2` 张切换时会触发 React 错误复用并残留 DOM。上游输入列表统一用 `occurrenceKeys` 生成“同 URL 出现序号 + URL”的唯一 key。
25. **文本连线是引用，不复制 params**：文字/反推节点的 `data.output.text` 经 `computeInputTexts` 派生到目标的 `data.textInputValues`；目标组件编辑时保留持久化 `data.params` 模板，执行时使用派生值。edge 用 `data.inputType='text'` + `data.inputTarget=<字段 key>`；可选 `data.inputVariable=<变量名>` 只替换同名 `{变量}`。变量值优先级为整字段边 > 变量边 > `data.textVariableValues[field][variable]` 手动 fallback > 原占位符。Tiptap 通过 Decoration 高亮变量，HoverCard 有连线时列出并删除 edge、隐藏输入框，全部断线后显示 fallback 输入。
25. **编辑图片缩略图可直接绘制蒙版**：`EditImageNode` 的输入缩略图悬浮时在底部居中显示并排的编辑/删除图标，编辑动作通过本地 `FileUpload.onEditItem` 打开 `MaskPaintDialog`；蒙版缩略图传 `bottomActions` 复用该底部栏但只显示删除。显隐、绝对定位和按钮尺寸全部使用 `FileUpload` 内的 `.game-asset-upload-thumb*` 作用域 CSS，不依赖 mini-app 源码无法生成的 Tailwind `group-hover` / `bottom-*` 等工具类；绘制快照存 `data.editMaskPaintData`，导出的首张 URL 写入既有 `params.mask`。
26. **本地 FileUpload 上传入口属于缩略图网格**：未达到 `max` 时，紧凑上传入口始终渲染为三列缩略图网格的第一个单元格，后接已有图片；不要恢复为缩略图整行 + 下方独立上传行。
27. **节点产出缩略图操作栏底部居中**：`ImageResult` 的“添加到素材库/删除”按钮统一放在 `.game-asset-output-actions`，悬浮时在图片内部底部居中并排显示；定位、尺寸、显隐必须用组件内作用域 CSS，不要恢复右上/右下负偏移或 Tailwind `group-hover`。
28. **共享 FileUpload 图片预览走 Gallery**：宿主 `packages/web/src/components/ui/file-upload.tsx` 点击图片缩略图调用 `openMediaGallery`，Gallery 只包含有预览 URL 的图片文件并按图片子集定位；缩略图自身悬浮时用 `group/preview` 显示半透明遮罩和眼睛图标，最右侧删除按钮仅在文件行 hover/focus 时显示。该文件是宿主层，修改后必须重启 Web。
29. **画布样式与 Handle**：`bgVariant`（dots/lines/cross）、`snapGrid` 存全局 settings；通用节点用 `NodeHandles` 固定为左/上蓝色输入、右/下绿色输出。旧 `attributionPosition` 仅作为历史冗余字段忽略；分镜动态场景输出 handle 保持专用实现。
29. **自动吸附包含网格与辅助线对齐**：`settings.snapGrid` 开启时，ReactFlow 先按固定网格吸附，`useAlignmentGuides` 再将单个拖动节点与其他可见节点的左/中/右、上/中/下基准线对齐并显示辅助线；匹配阈值固定为屏幕 6px（按 zoom 换算）。多选拖拽不介入，松手、关闭自动吸附或离开阈值后必须清除辅助线。
30. **文件拖拽靠近画布边缘时自动平移**：画布外层统一通过 `useCanvasDragAutoPan` 接管系统文件和 `CANVAS_DROP_MIME` 图片拖拽；72px 热区内按距离加速，四角同时沿双轴平移。位移必须通过受控 `setViewport` 更新，mini-app renderer 的 `useReactFlow()` 实例不保证暴露 `panBy`。`drop`、`dragend`、离开画布和组件卸载都必须停止动画帧，不能影响节点类型拖拽。
29. **复制并应用节点属性有剪贴板与素材实例两个入口**：粘贴单个节点时，若当前至少选中一个节点且全部与来源同类型，先由 `PastePropertiesDialog` 选择字段；当节点所属分组处于“按上传素材执行”且至少有两个素材 run 时，节点顶部工具栏另有“应用到其他节点”入口，目标是其他素材 run 中同一 nodeId 的节点快照，不是画布分组内其他节点。字段默认全不选，列表顶部提供“全选/反选”；`params` 按子字段展开，`output/images/videos/status/loading/error` 等产出、派生输入和运行态字段不参与属性应用。素材实例模式复制 `uploadedImages` 时必须排除来源的 `groupAssetInputUrls`、保留每个目标 run 的 `groupAssetInputUrls`，只替换人工上传图；双槽 `first/second.uploadedImages` 同样处理，并同步更新 `assets.templateNodeStates` 供后续新 run 继承。多节点剪贴板直接沿用原粘贴行为。
30. **分组“运行所有”必须先选 execution runs，再串行执行**：点击 `GroupExecutionToolbar` 的“运行所有”先弹出缩略图选择框，默认全选，支持全选/反选；仅选中的 runs 进入串行队列，单个 run 内沿用组内可执行节点的并行批量运行。每次切换后等待画布提交再构建执行参数，完成后把当前 nodes 保存回该 run，最后恢复启动前的 activeId。素材缩略图下显示 queued/running/done/error/stopped 标签；分组运行期间按钮改为“停止所有”，点击后停止后续队列并取消当前分组内正在执行的节点。运行期间允许切换实例，但禁止切模式、上传、删除和拖连线。
29. **边颜色是展示态且每边不同**：`decorateEdgesForSelection` 按 edges 顺序用 `getEdgeColor(edge,index)` 为路径、箭头和标签分配独立颜色；变量 Decoration 必须复用同一函数和同一 edges 顺序，确保 `{变量}` 与对应 edge 同色。颜色不写入持久化 edges；label 仅在边关联选中节点时显示，使用原生 SVG `rect + text`。
30. **宿主 Chat 内嵌使用 Host Slot，不复制 Chat 实现**：manifest 配置 `agentChatPlacement: "mini-app-slot"` 后，`MiniAppPreview` 将现有 `MiniAppAgentDock` 通过 React Portal 挂到 RightPanel 注册的 `agent-chat` DOM 插槽。mini-app 经 `window.AgentSpaces.registerHostSlot/updateHostSlotState` 注册插槽和同步 tab 状态；Chat 会话、流式响应、权限和对话框仍归宿主管理。插槽激活状态独立于 DOM 保存，mini-app 重载后可恢复 Chat tab。
30. **节点自定义标题存 `data.title`**：`NodeShell` 与 `NoteNode` 的 Header 通过 `EditableNodeTitle` 点击原位编辑，空标题回退节点类型中文名；Agent 使用 `add_node.title` / `add_nodes[].title` / `update_node.title`，旧 `label` 参数仅作兼容。
30. **图片原图与缩略图分离**：工作流图片仍以 `images: string[]` 保存和传给 Gallery/拖拽/下载/下游执行；并行保存 `resources: [{url,thumb}]`，其中 `thumb` 只用于 `<img>` 缩略展示。`computeInputImages` 会把资源派生到 `data.imageResources`，imageDisplay 使用 `data.resources`。旧数据或缩略图失败时必须回退 `thumb || url`，不要把 `images` 改成对象数组。
31. **旧数据补缩略图走调试菜单**：Toolbar「调试 → 一键补缩略图」扫描当前工作区节点、生成记录和素材库，按原图 URL 去重并复用已有 thumb，最多 4 并发调用 `generateImageResources`。回写使用 `save_canvas` / `save_generation_history` / `save_asset_library`；后两者必须保留 resources/thumb，不能用逐条 add_history（会产生重复记录）。
30. **队列中断必须同步清节点状态**：`useExecutionQueue.cancel` 通过 `onCancel(job)` 立即让 Canvas 把 `placeholderNodeId` 写为 `loading:false,status:'cancelled'`；异步任务的晚到结果用 `cancelledJobIdsRef` 丢弃，中断异常不能再走 `onError` 覆盖节点状态。
30. **宿主 taskEvents 必须增量全量分发**：`mini-app-renderer.tsx` 不能只取 `taskEvents.at(-1)`；React 会批处理多个并发 WS 事件，只发最后一条会让其余 `ctx.requestClient` 请求超时。使用事件对象游标把本轮新增项逐条送给 `onTaskEvent` 监听器。
31. **输出分组/标签只扩展 resources**：图片协议保持 `output.images: string[]`；对应的 `output.resources[]` 可选增加 `groupName`、`label`。`ImageResult` 用 `groupName` 渲染可折叠分组、用 `label` 在缩略图右上角显示 badge；缺字段的旧数据保持原布局（旧视频编辑器精灵图资源的 groupName 同理兼容），不得把 images 改为对象数组。
33. **网格拼接编辑态独立持久化**：原 `ipSpriteMerge` 节点对外名称为“网格拼接”，仍走 `sprite-merge` 与 `onProcessLocal` 的历史/状态链路。编辑器顺序及列数、间隔、抠图、统一背景存 `data.gridStitchData`，混合上传/上游输入通过 URL 顺序表恢复；输入删除时丢弃旧 URL，新输入追加。`CutoutSettings` 与 Sheet 拆分编辑器共享，修改时必须保留拆分器普通模式常驻吸色入口；网格编辑器的吸管从左侧原图取色，坐标必须按 `object-contain` 显示范围映射。左侧网格固定铺满可用高度、图片保持 contain，禁止恢复滚动容器或正方形单元格约束。
34. **边标签跟随节点 hover**：`decorateEdgesForSelection` 的选中态只负责边强调样式；关联边 label 由 `Canvas` 传入的 `hoveredNodeId` 控制，鼠标离开节点后立即隐藏，不把 hover 状态写入持久化 edges。
35. **图片排序时隐藏 HoverCard**：`FileUpload`、`UpstreamImageList`、`ImageResult` 在排序拖拽期间统一向 `ImageHoverCard` 传 `disabled`；拖拽开始立即关闭预览，结束后恢复普通悬浮预览。
36. **编辑图片引用编号从 1 开始**：`EditImageNode` 的参考图 mention key 使用 `#1/#2/…`，`promptToText` 转纯文本时原样输出该 key；编号顺序必须与提交的 `input.images` 一致。
37. **手动连线依赖 MarkerType 导入**：`Canvas.jsx` 的 `addConnections` 使用 `MarkerType.ArrowClosed`，必须从 `@xyflow/react` 显式导入 `MarkerType`；renderer 已暴露该符号。
38. **分组素材实例执行必须冻结唯一节点身份**：每个 run 用 `nodeIds[templateNodeId]` 保存由 `groupId + runId + templateNodeId` 稳定生成的执行节点 ID。单节点、队列批量、运行所有和 Agent RPC 发请求时都携带固定 `executionTarget`；运行状态、取消、历史和最终产出只能按该 target 写回对应 run，禁止在请求完成时读取当前 `activeId` 认领结果。队列活动集合使用 `executionNodeId`，不能再用实例间重复的 `placeholderNodeId` 去重。
38. **分组激活优先约束键盘全选**：按 `Ctrl/Cmd+A` 时若 `useGroupOperations.selectedGroupId` 有效，只选中该分组（含嵌套子分组）的节点；未激活分组时才沿用“从当前已选节点推断最小包含分组，否则全画布”的逻辑。节点右键菜单可复制 `{id,type,typeLabel,title,position,data}` JSON，并可在源节点右侧创建、连线一个图片展示节点；新节点继承源节点的直接分组归属。
39. **图片工作流节点保留执行日志入口**：`generateImages` 通过 `runWorkflow.onExecution` 保留 `execute_workflow_sync` 返回的 `executionId`，节点完成后把 `{workflowId,logId}` 写到 `data.workflowExecution`；文生图/编辑图片底栏按钮新窗口打开 `/workflows/<workflowId>?logId=<logId>`。新一轮执行开始时先清空旧入口。
39. **粘贴节点保留可用的上游入边**：`copyNodes` 保存选中节点之间的内部边，以及外部节点指向选中节点的入边；`pasteNodes` 将目标改为新节点 ID，上游源节点仅在目标画布仍存在时沿用原 ID。跨工作区粘贴不得创建悬空边，选中节点指向外部下游的出边不复制。
40. **外网图片进入持久后台下载队列**：图片节点先写回工作流外链，再提交 `persist-images` 到 mini-app background service。`src/background.js` 在服务端保存到工作区 directory（未配置则 data/downloads），把目标节点及生成历史中的精确 URL 替换成本地 HTTP 地址；任务状态存 `configs/download-queue.json`。任务必须携带 `workspaceId/nodeId/historyId`，分组实例还必须携带冻结的 `executionTarget`，页面刷新不影响下载。
41. **派生按边类型过滤**：`computeInputImages` / `computeInputVideos` 会跳过 `edge.data.inputType` 与自身媒体类型不符的边（旧边无 inputType 保持原行为）。depthExtract 是双产出节点：仅产出视频时按 video 连线（`getNodeEffectiveOutputType`），图+视频混合按 image。
42. **深度节点视频转换超时与串行**：Depth Anything 服务端同时只允许一个视频任务（409），多视频必须串行；视频动作用独立 `video_timeout`（默认 10 分钟）做总预算，不能复用单图 `timeout` config（120s 会掐死长视频）。
43. **节点底部操作块固定 footer**：NodeShell 会把带 `data-fixed-footer` 的直接子元素整体抽到节点底部固定 footer（不随表单滚动，位于 `overflow-auto` 内容区之外）；生成类节点（文生图/编辑图片/图像处理/抠图/深度提取/配音/视频/工作流/反推提示词）的「执行/取消按钮 + 已取消/错误提示」统一用该标记包裹。旧的「单个 w-full button」自动识别仍兼容。
44. **SVG presentation attribute 不支持 var()**：`fill="var(--card)"` 解析失败回退 `none`（图形静默不可见）；引用主题变量必须走 `style={{ fill: 'var(--card)' }}`。RightPanel 的 organic-notch 缺口即因此踩坑两轮。
45. **网格拼接新旧双轨**：新节点 `gridStitchStudio`（iframe 工作台，协议/重建见 Vendor 资源条目）已取代菜单里的 `ipSpriteMerge`（label 改「网格拼接（旧版）」）；旧节点的 NODE_TYPES/processor 映射/ImageProcessNode 分支/image-ops sprite-merge/存量 canvas.json 全保留——删旧链路会破坏存量画布。注册共 8 处：`utils/constants.js`（NODE_TYPES/NODE_META/IMAGE_TAGS + **IMAGE_RECEIVER_NODE_TYPES 图片接收注册表**——连线目标白名单（connection-targets.js）与输入派生白名单（input-images.js isReceiverType）均由它派生，新增图片接收节点只改这一处；2026-11-26 gridStitchStudio 首日两处白名单各漏一次，用户报「不支持连接图片展示节点」「连了线但表单不显示已连接」，随后重构合并）、`utils/canvas-constants.js`（组件/菜单/尺寸/initialData）、`src/api/constants.js`、`src/api.js`（legacy 声明区）、`src/tools.js`、`manifest.json` agents[0] systemPrompt。

## 工作区数据目录（产图落本地）

用户可在新建/重命名工作区时用 FolderPicker 选一个宿主机绝对路径作为「数据保存目录」。设了之后，该工作区产出的图片**只产生一份文件**，落在 `<目录>/<historyId>/<index>.<ext>`，画布/历史/编辑节点共享指向该文件的 http URL。

**数据流（directory 驱动落地）**：
```
generateImages(..., {deferPersistence:true})  ← 节点先拿外链并写回 output/history
  └─ useDownloadQueue.enqueue({workspaceId,nodeId,executionTarget,historyId,urls})
       └─ src/background.js（Node 服务端）下载并原子替换 canvas/history URL

generateImages(..., {deferPersistence:false}) ← 分镜/角色库等非节点流程
  └─ persistImagesToBackend 维持同步落地
```

**historyId 前置**（关键时序）：两个调用点都在调用前 `genId('hist')`，落地子目录与 addHistory 复用同一 id：
- `useNodeExecutions.handleGenerate`：histId 在 runWithConcurrency 前生成，作 runWorkflow 第三参（多次调用同批落到同一子目录）。
- `useExecutionQueue.submit`：histId 在入队时生成，传给 generateImages，onComplete 第三参传出给 Canvas addHistory。

**directory 来源链**：`Canvas.activeWorkspace?.directory`（来自 workspaces.json，create/rename_workspace 写入）→ `useWorkflow(directory)` / `useExecutionQueue({directory})`。

**依赖的宿主/服务端能力**：
- `window.AgentSpaces.saveImageToDir(url, dir, filename)` — fetch 图→base64→写绝对路径，filename 无扩展名时按 content-type 自动补全。
- `window.AgentSpaces.localFileUrl(absPath)` — 绝对路径→`/api/mini-apps/:id/local-file?path=...` http URL。
- `window.AgentSpaces.revealAbsolutePath(absPath)` — 在文件管理器定位（重命名对话框「打开文件夹」按钮用）。
- 服务端 `POST /api/mini-apps/:id/data/write-absolute` — 写任意绝对路径，filename 支持子路径（拒绝 `..`/逃逸）。
- `mini-app-background.ts` 为自定义后台 handler 提供 `readConfig/updateConfig/saveImage`；修改该宿主服务后需重启 server。

**workspace 字段**：`workspaces.json` 的 `workspaces[]` 增加 `directory?`（可选，留空不存键）。`CreateWorkspaceDialog` 复用为创建/重命名双模式（mode 区分，重命名模式可改 directory + 打开文件夹）。

**未覆盖**：媒体节点（音频/视频）仍走 data 落地，未接工作区目录。

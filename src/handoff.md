# Handoff: 游戏资产生成画布 (game-asset-canvas)

> 本文件是**索引型文档**：快速理解项目骨架 + 修改某功能去哪个文件。
> 逐轮改动历史查 git log；协议/算法细节需要时读对应源码，不在此堆砌。

## 项目一句话

ReactFlow 搭的「游戏资产生成画布」mini-app：节点化调用文生图/编辑图片/图像处理/配音/视频工作流，节点间连线传图，支持多工作区/复制粘贴/分组/执行队列/Agent RPC。

## 最近改动（2026-11-30）

- **工具栏新增「骨骼动画编辑器」入口（vendor/bone-2d = Bone 2D gh-pages 成品镜像）**（用户需求 m00001：把 iamgatz/Bone-2D 的 gh page 成品下载到 src/vendor 新文件夹，Toolbar.jsx 加 window.open 新窗口入口）：
  - **`src/vendor/bone-2d/`**：GitHub Pages 部署产物的完整镜像。上游只有 `main` 分支（Actions 部署，无 gh-pages 分支可整体下载、无目录列表），且 bundle 懒加载 chunk/资源引用 wget 解析不了 → 自写递归爬虫 `scripts/mirror-bone2d.mjs`（fetch index.html → 提取 HTML/JS/CSS 引用闭包 → 归一化相对路径逐文件下载；`normalizeRef` 兼容 `./`、`assets/`、`/Bone-2D/` 绝对、`new URL(...,import.meta.url)` 各写法）。17 文件 2.5MB：`index.html` + `assets/`（主 bundle index-BbXdDVxr.js 1.7MB、CSS、4 个懒加载 chunk dist/exportPlayer/encodeWorker/_virtual_bone2d-runtime、Inter 字体 7 子集）+ `og.jpg` + `LICENSE`（MIT，上游 main 复制）+ `README.md`（来源/commit/镜像方式/更新入口）。
  - **本地可用性核验（关键结论：零改动即可托管）**：全部引用相对路径（`./assets/…`），无路由（pushState 0 处）/无 Service Worker/无 wasm；运行时唯一外部请求 = 更新日志面板 `fetch('https://api.github.com/repos/iamgatz/Bone-2D/commits')`（离线仅该面板失败，编辑器功能不受影响）。镜像中疑似 404（`assets/stack.xml`、`hero/arm/upper.png`、`assets/bone2d.js`、`bone2d-export-settings.json`）经上下文核对均为 OpenRaster 导入代码与 i18n 帮助文本里的字符串，非真实资源（部署站同样 404）——不是镜像缺漏。
  - **`src/components/Toolbar.jsx`**：新增 `openBone2D()`（模式同 openPixelEditor/openDirectorDesk：`${window.location.origin}/api/mini-apps/game-asset-canvas/src/file/vendor/bone-2d/index.html`，`window.open(url, '_blank', 'noopener')`）+ 工具菜单「在线PS」后插入 `<MenubarItem onClick={openBone2D}>骨骼动画编辑器</MenubarItem>`；菜单注释与实现注释同步。
  - **验证**：①本机 5173/3110 文件路由 curl 全 200（html/js/css/woff2，content-type 正确）——external-apps.json 注册的 game-asset-canvas 在 mini-app-store 里 projectDir 取 `project.localPath`＝本仓库目录，dev 下新文件即时可见无需重装/重启；②TS 解析 Toolbar.jsx 0 错（check-syntax.mjs 本机回退 Windows 路径失效，用 /Users/Zhuanz/Documents/reader/server/node_modules/typescript 等效单文件跑，环境性预存）；③ego-browser 真链路：preview 页工具菜单六项含「骨骼动画编辑器」→ 真实点击弹新 tab `…/src/file/vendor/bone-2d/index.html`（标题「Bone 2D — 免费的 2D 骨骼动画编辑器，Spine 替代工具」）→ 应用完整挂载（#root 1 子节点、4 canvas、85 button，中文 UI：文件/编辑/装配/动画菜单、层级树、创建骨骼工具、载入示例骨架入口）。**验证踩坑**：`page.evaluate` 里合成 `.click()` 无用户激活，window.open 被弹窗拦截返 null——必须用真实 mouse click。
  - **pack.mjs 重跑**：1384 runtime files（+17 = bone-2d 全部；无 vite.config 的纯下载产物进 files 运行时清单、不进 development）。vendor 应用计数 27→28 与 feature_map 待下次 init-project 同步。

- **新增「网格拆分」节点（gridCutStudio，vendor/gridcut-studio 多文件切片工作台）**（用户需求 m00001：把 /Users/Zhuanz/Downloads/gridcut-studio 移入 src/vendor 并接入画布；支持多文件、顶部 tabs 每文件独立编辑态；导出到节点输出；节点卡片除上传外不展示信息、编辑走底部按钮对话框）：
  - **vendor 迁移与改造 `src/vendor/gridcut-studio/`**（Vite+React19+TS+Tailwind4，原 GridCut Studio 单文件应用）：
    - `App.tsx` 重写为多文件状态机：`tabs:MediaAsset[]` + `activeTabId` + `editStates:Record<id,FileEditState>`（rows/cols/rowSplits/colSplits/guides/cropEnabled/aspectPreset/cropRect/imageFormat/videoExportMode 每文件独立）；boot 时 `isEmbedded()`（window.parent!==window）为真则不自动载示例图；卸载统一 revoke 全部 objectURL。
    - 新增 `components/FileTabs.tsx`：顶部横向 tab 条（border-b 底横线，overflow-x-auto），每 tab = 类型图标 + 截断文件名 + hover X 关闭，末尾 + 追加上传；点击切换独立编辑态。
    - 新增 `services/hostBridge.ts`：`gridcut:` 前缀 postMessage 协议（ready / load-media {files:[{id,dataUrl,fileName,kind}], states} / export / exported {images:[{dataUrl,fileName}]} / state 快照 300ms 去抖回推）；`isEmbedded()` false 时桥自动关闭（独立模式零影响）。**load-media 恢复 states 走 `normalizeEditState` 字段级校验 + clampCropRect 钳制**，非法输入不炸。
    - `utils/exportZip.ts` 重构：抽出 `renderCellToBlob`；新增 `exportSlicesToDataUrls({tabs,states,onProgress})`（每 tab 用各自 FileEditState 算 computeSliceRects；视频强制取首帧 PNG；文件名 `{名}_r{行}_c{列}.{ext}`）——导出全部文件切片给画布；独立模式 ZIP 行为不变。`dataUrlToFile`/`loadOffscreenSource` 供桥复用。
    - ControlPanel/MediaStage 嵌入适配：嵌入时导出按钮变「导出到画布 (N)」=全部 tabs 切片总和；空态/无媒体提示改为引导去画布节点上传；视频导出模式提示「将以首帧 PNG 切片」；`<img>/<video>` 加 key=media.id 保证切 tab 时 mediaElementRef 正确换绑。
    - vite.config.ts 加 `base:'./'`（iframe 子路径加载必须相对引用，同 gridstitch-studio 策略；保留 closeBundle 拷贝 src/assets 钩子）。
  - **画布侧**：`components/GridCutStudioDialog.jsx`（iframe 壳，projectId 从 AS.srcFileUrl 正则提取拼 `/api/mini-apps/<id>/src/file/vendor/gridcut-studio/dist/index.html`；ready 后 load-media 注入 dataUrl 化的节点输入+持久化 states（指纹去重防重复注入）；收 exported→fetch→uploadFile→onSave(urls)；收 state 存 ref，**关闭对话框时才 onPersistState 落盘**）；`components/nodes/GridCutStudioNode.jsx`（**卡片只有 FileUpload（image+video 多选）+ 底部「▦ 打开网格拆分编辑器」按钮**，无其他表单——用户要求⑤；handleSave→`onUpdate({status:'done',output:{images:urls}})` 编辑器保持打开）。
  - **注册**：constants.js（NODE_TYPES.gridCutStudio / IMAGE_RECEIVER_NODE_TYPES / NODE_META ✂️ #0ea5e9 / IMAGE_TAGS）、canvas-constants.js（NODE_COMPONENTS / ADD_NODE_ITEMS image-process 分类 / DEFAULT_SIZE 300×220 / createNodeData {status:'idle',output:{images:[]},uploadedMedia:[],upstreamOrder:[],editorState}）、tools.js + api/constants.js + api.js 各 2 处。
  - **验证**：tsc --noEmit 0 错（修复 hostBridge 缺导出 postExportedToParent）；esbuild transform 7 个画布侧文件 0 语法错（check-syntax.mjs 本机硬编码 Windows 路径不可用，环境性预存）；vite build 产物 dist 4 条（index.html/JS 381KB/CSS/示例图）；ego-browser 真实浏览器双链路验证——①独立模式：boot 示例图成 tab、3×3 网格渲染、上传第二文件成 tab、切 tab 独立状态互不干扰 ✓；②桥 harness（同源父页+iframe）：ready→load-media(2 图+states)→state 回推 tabs=2 恢复 2×2/4×1→export→exported 8 张（2×2→4 + 4×1→4，命名 a_r01_c01.png 起）✓。pack.mjs 重跑 1367 条。
  - **踩坑**：① vite build 默认 emptyOutDir 清 dist——测试 harness 必须在 build 后再放，否则请求 SPA fallback 回 index.html 伪装成"app 加载了"；② mergeCutLines 要求切线距边界/彼此 ≥2px，2×2 测试图会收敛成 1 格，非 bug（换 200×150 图即正常）；③ load-media 替换 tabs 时若先 set 新 URL 再「revoke 旧全部」会把新 URL 一并 revoke 导致导出加载失败——revoke 块必须移到加载循环之前（已修，含注释）；④ npm install ERESOLVE：vite@8.4.0 peerOptional 要 esbuild ^0.27||^0.28 而 devDeps 钉 ^0.25——删掉该 devDep 即装成功（vite 自带）。
  - **支持连接视频输出节点**（用户反馈 m00520）：视频源（videoGenerator/videoDisplay/actionTable = VIDEO_OUTPUT_NODE_TYPES）连入 gridCutStudio 三处同步——`connection-targets.js` VIDEO_INPUT_NODE_TYPES += gridCutStudio（连线校验唯一收口 getConnectionTargets，Canvas onConnect/useNodeCrud/agent RPC/edge-display 全走它，一处改全链路生效，视频边 inputTarget='videos'）；`input-images.js` computeInputVideos VIDEO_RECEIVER_TYPES += gridCutStudio（派生 data.videos；inputType=video 的边不参与图片派生，不会混入 data.images）；`GridCutStudioNode.jsx` allInputs = dedupeUrls([uploadedMedia, upstreamImages, upstreamVideos])。视频 dataUrl 经 iframe 端 `dataUrlToFile`→`fileToMediaAsset` 的 `file.type.startsWith('video/')` 自动识别为视频 tab（按首帧 PNG 切片导出）。验证：esbuild 3 文件 0 错、input-images.test.js 全绿、tests/*.test.mjs 全绿（注：`node --test tests/` 目录形式会 MODULE_NOT_FOUND，须用 tests/*.test.mjs glob）、pack.mjs 重跑。

- **视频文件经 FFmpeg 画面裁切导出视频切片**（用户需求 m00613：导出视频文件只导出了图片，应调用 ffmpeg 工作流插件实现视频画面裁切、输出视频）：
  - **协议扩展 `vendor/gridcut-studio/src/services/hostBridge.ts`**：新增三消息 `gridcut:export-videos` {items:[{id,tabId,fileName,cell{x,y,width,height},sourceDataUrl?}]}（vendor→父页，逐 cell 请求裁切）、`gridcut:export-videos-result` {results:{id:{url|error}}}（父页→vendor 逐项回填）、`gridcut:export-videos-progress` {done,total,label}。模块级 `requestVideoCellSlicing(items,{timeoutMs=20min,onProgress})`（单批次 pending map，全齐 resolve，超时缺项填 error）；`GridCutExportResult` 增 `videos?:{url,fileName}[]`。
  - **vendor `App.tsx` runExportToCanvas 双路**：image tabs 走 `exportSlicesToDataUrls`（原逻辑不变）；video tabs 逐 tab `computeTabCells`+`clampCellForVideoCrop`（w/h floor 偶 ≥2，x/y clamp 进画面——ffmpeg crop 越界硬错 `Invalid too big or non positive size`）→ items（id=`${tab.id}#${cell.index}`、fileName=`{名}_r{行}_c{列}.mp4`）→ `requestVideoCellSlicing` → 任一失败 throw（不静默降级回 PNG）。进度权重：有视频时图片段占 40%、视频段 60%。MediaAsset 增 `origin:'bridge'|'local'`+`sourceDataUrl`——local tab 附 dataUrl 源（父页无映射时兜底上传），bridge tab 靠父页 tabId→原始 URL 映射。ControlPanel 嵌入态视频提示改「将通过 FFmpeg 画面裁切导出为视频切片（mp4，整段重编码）」。
  - **画布 `GridCutStudioDialog.jsx`**：新增 `tabSourceMapRef`（injectFiles 时 `f${i}`→inputFiles[i]）；`handleVideoCellSlicing` 逐项解析源 URL（map 优先→sourceDataUrl fetch→AS.uploadFile 兜底）→ `callPluginTool('workflow.ffmpeg','ffmpeg_custom',{inputPath, args:`-vf crop=W:H:X:Y -c:a copy`, outputExt:'mp4'})` → `ret.data.httpPath`→`normalizeImageUrl`→逐项回 result+progress；插件/上传不可用逐项回 error 不炸整批。exported 消息改双载荷 `{images:[{dataUrl,fileName}], videos:[{url,fileName}]}`——图片仍 dataUrl 上传落盘，视频 URL 直通（ffmpeg_custom 已落 mini-app data dir 经 saveMiniAppDataFile）；`onSave({images,videos})`。`GridCutStudioNode.jsx` handleSave 兼容两种形状→`onUpdate({status:'done',output:{images,videos}})`。
  - **连线双产出 `connection-targets.js` getNodeEffectiveOutputType**：gridCutStudio 特判——output.videos 非空按 video 否则 image（onConnect L703 与 getNodeOutputCandidates 输入源弹窗一致生效；先例 depthExtract 同模式，见 L384）。导出含视频后可直接连 videoDisplay。
  - **ffmpeg_custom 契约**（/Users/Zhuanz/Documents/flow-spaces-plugins/ffmpeg/frames.js L216-262）：`runBin(ffmpeg, ['-y','-i',inputPath, ...argTokens, outFile])`，产物落 `getMiniAppDataDir()/video-output/<ts>_<rand>.mp4` 经 saveMiniAppDataFile 回 httpPath；0 帧输出 success:false。
  - **验证**：本地 ffmpeg 7.1.1 实测 `crop=160:120:10:15 -c:a copy` → h264 160x120+aac ✓（奇数 161:121 自动收敛 160x120，越界 400:120 硬错→钳制必需）；tsc 0 错、vite build（index-Dp557RVD.js）、esbuild 画布 3 文件、input-images/canvas-context-menu/canvas-history 全绿、pack.mjs 1384；ego-browser 桥 harness（mock AgentSpaces.callPluginTool）：load-media(1 PNG+1 MP4, 2×2/2×1) → 点 iframe「导出到画布 (6)」→ export-videos 2 items（cell 320×120 y=0/120 精确、hasSrc=false 走 tabId 映射）→ mock ffmpeg args 正确 → exported 4 PNG+2 MP4 URL 无 error ✓。测试物料 harness.html/gcsrc.mp4 验后已删（防入 pack manifest）。

## 最近改动（2026-11-29）

- **视频播放统一到 VideoResult 组件（替换各处裸 `<video controls>`）**（用户需求 m00001：使用 src/components/nodes/VideoResult.jsx 代替其他使用 video 的地方）：
  - **`components/nodes/VideoResult.jsx` 扩展 3 个可选 props**：`compact`（控制条只留 播放/暂停+进度，时间/静音/全屏/切换隐藏，供窄缩略图用）；`videoRef`（外部 ref 直通内部 `<video>`，内部 `const ref = videoRef || fallbackRef` 全部内部操作走 ref）；`onLoadedMetadata`（内部 setDuration 后透传事件）；`<video>` 补 `preload="metadata"`。其余样式/轮播逻辑不变。
  - **替换 5 处**：`right-panel/HistoryTab.jsx` 视频历史（多个 video → 单个轮播播放器，外包 `data-no-select` div——卡片选中 guard 是 `closest('button, audio, video, pre, a, [data-no-select]')`，进度条拖动不得误触选中）；`nodes/SpineEditorNode.jsx` 录制视频列表（单播放器，下载链接改横排 link 行，「导出视频到画布」按钮不变）；`nodes/ActionTableNode.jsx` 每行动作缩略图（`<div className="w-28 shrink-0"><VideoResult compact videos={[action.video]} /></div>`）+ 拼接参考视频；`nodes/StoryboardNode.jsx` SceneMedia 场景视频；`TrimVideoDialog.jsx` 裁剪预览（`videoRef`/`onLoadedMetadata` 保住「取当前/预览/时长/seek」功能）。
  - **刻意保留 3 处不换**：`nodes/VideoDisplayNode.jsx`（自身即整节点自定义播放器：viewport 激活/表面单击播放/双击全屏/缓冲指示，非散落 controls）；`nodes/SpriteStackNode.jsx` 输出预览（autoPlay+loop+muted 像素化透明 WebM 棋盘底动画，非交互播放器）；`vendor/*`（独立应用不碰）。
  - 验证：`npx -y esbuild --loader=jsx < file`（@babel/standalone 本机不可用）6 文件 0 语法错；grep 确认主 src 仅剩上述 3 处 `<video`；`node --test src/components/nodes/StoryboardNode.test.js` 失败为预存环境问题（模块级 readFileSync `/web/src/components/mini-apps/react-renderer.tsx` 宿主路径本机不存在，git stash 复核 HEAD 同样失败，测试断言的 `<SceneMedia` / `scene\.videos` / `<Masonry` 均未被本次编辑破坏）。改动全在 src/**，刷新即生效。

- **设置弹窗改顶部 Tabs 三页 + 工作流超时可配置（默认 30 分钟）**（用户需求 m00001：SettingsDialog 优化布局改顶部 tabs，增加工作流超时设置，默认 30 分钟）：
  - **`SettingsDialog.jsx` 全量重构**：`window.AgentSpacesUI` 解构补 `Tabs/TabsContent/TabsList/TabsTrigger`（与 StoryboardGenerationDialog 同款 RAC 用法），删未用 `Input`。三页：①「工作流」= WORKFLOW_SLOTS 双列槽位 + **新增「工作流超时（分钟）」NumberInput**（min 1 step 5，写 `workflowTimeoutMinutes`，`?? 30` 兜底）+ 完成后通知 Switch；②「AI 助手」= 五个 Agent 卡片化（模块级 `AGENT_SLOTS` 数据数组：initName/initPrompt/idKey/nameKey/userPromptKey/defaultUserPrompt/desc/renderExtra；模块级 `AgentPickerRow`/`UserPromptField` 组件去重 5 处重复的选择行与提示词输入；configure/reset 收口为组件内 `makeAgentActions(slot)` 工厂，行为与旧 5 组函数一致——openAgentEditor 保存写回、重置清 id/name 并恢复默认用户提示词）；③「模型列表」= 2 个 TagInput 原样。error 红条移出滚动区固定底部（border-t 条）。**自动保存机制（lastSavedJson JSON 比较防死循环）原样保留**。
  - **`utils/settings.js`**：DEFAULT_SETTINGS 新增 `workflowTimeoutMinutes: 30`（mergeSettings 补默认覆盖旧 settings.json；save_settings 整体覆盖无字段白名单，新字段直接透传）。
  - **`utils/workflow.js`**：删 `MAX_WAIT_MS=600_000`；新增 `DEFAULT_TIMEOUT_MINUTES=30` + `resolveMaxWaitMs()`（读 `window.AgentSpaces?.getConfig?.('settings.json')?.workflowTimeoutMinutes`，Number.isFinite 且 >0 否则回退 30，×60_000 取整，try/catch 静默）；runWorkflow 每次执行解析并传 `max_wait_ms`；两处超时错误改动态文案 `工作流执行超时（>${timeoutMinutes}分钟）`。
  - **宿主同步放宽（否则 30 分钟被引擎静默钳回 10 分钟）**：flow_spaces `packages/server/src/services/builtin-tools/mini-app-tools.ts` `MAX_WORKFLOW_SYNC_TIMEOUT_MS` 600_000→3_600_000（mini-app 调用路径钳制）+ `workflow-exec-tools.ts` `MAX_SYNC_TIMEOUT_MS` 同步 3_600_000（agent 工具路径）；两文件同时改，tsx watch 单次重启已加载（18:27:55 起生效，tool description 文案自动跟随常量）。**electron 打包版用 dist 不受源码改动影响**，需重新打包才放宽。
  - 文档同步：CLAUDE.md/conventions.md/faq.md/dependencies-and-config.md 的 `max_wait_ms:600000` 旧约定全部改为「设置解析」新语义。验证：esbuild 语法 0 错（3 个改动文件）；改动仅 src/** 刷新即生效，无新 service 文件。

- **新增 libtv 视频模型 magi-2（工作流 + 节点常量 + 插件三处同步）**（用户需求 m00244/m00297）：`libtv model magi-2` 核实 schema——仅 1080P、时长 4-30s（slider step 1 默认 5）、modeType 仅 `text2video`/`mixed2video`（mixed2videoConfig：图≤10/视频≤5/音频≤5/可纯音频）、**无 enableSound**、count [1,2,4]。改动三处：①插件 `/Users/Zhuanz/Documents/flow-spaces-plugins/libtv/actions.js` `VIDEO_MODEL_CONSTRAINTS` 加 `{ match: /magi[\s-]*2/i, resolutions: ['1080P'], duration: [4, 30] }`（resolveModelName/fetchVideoParamSchema 动态已覆盖，静态表只管调用前预校验防浪费积分；39 个视频模型交叉核对仅 MAGI-2 命中该正则）；②工作流 `flow-spaces-workflows/5130958f-a78e-4c36-8f03-1f2f733b87d7/workflow.json` start 节点 model select 28→29 项，`magi-2` 插在 `I2V-01` 后 `star-video2.5` 前（libtv 组头部，与 CLI `model search --type video` 输出序一致），updatedAt 同步刷新——路由无需改（switch 按 `params.plugin` 分流，run_code router map 不含模型键），libtv_generate_video 节点 data 全是 `{{ __data__[start].… }}` 模板引用；③`utils/constants.js` 两处同步：`VIDEO_MODE_MODEL_WHITELIST.mixed2video` += `'magi-2'`（schema 声明支持未实测——**不加则节点 mixed2video 模式下模型下拉会过滤掉它**，动作表预设 mixed2video 首当其冲）+ `VIDEO_MODEL_CONSTRAINTS` 加 `{ match: /magi[\s-]*2/i, resolutions: ['1080'], duration: [4, 30] }`（quality 体系值用 '1080' 非 '1080P'，与插件表保持一致的既有约定；节点据此把质量收敛为仅 1080、时长 4-30）。遗留：工作流 model 列表缺 wanx2.7-video（白名单里有它但选项列表没有，mixed2video 模式下被过滤后选不回）及 happy-horse/kling-v2/v3-turbo/wanxiang/pixverse/viduq2 等 libtv 新模型——按需另补。验证：workflow.json JSON.parse 29 项含 magi-2、esbuild constants 0 错、`node --test src/utils/*.test.js` 156/164（7 失败 stash 复核为预存，均不涉 video 常量，失败文件全都不 import constants.js）。

- **素材图库六库合一（galleryLibrary 合并节点，旧 6 类型已删除）**（用户需求 m00001：把服装库/动画服装库/脸型库/姿势库/深度库/二次元库合并成一个节点，弹窗内选库与分类；m00321 明确「删除旧节点，无需迁移」）：
  - **新类型 `galleryLibrary`（素材图库）**：`utils/constants.js` NODE_TYPES+NODE_META（🖼️/#e879f9）；`utils/canvas-constants.js` NODE_COMPONENTS→GalleryLibraryNode、ADD_NODE_ITEMS 六条→一条（util 分类）、DEFAULT_SIZE 300×340、initialData `{status:'idle', library:'', browsing:{}, output:{images:[]}}`。
  - **旧 6 类型全链路删除（无迁移，沿用 videoEditor 下线先例）**：NODE_TYPES/NODE_META/NODE_COMPONENTS/DEFAULT_SIZE/initialData 旧分支、api NODE_LABELS 旧条目、IMAGE_TAGS.costumeGallery、`isGalleryNodeType()`（gallery-libraries.js 导出与 canvas-constants import 一并删）全部移除；旧画布残留的单库节点按未知类型渲染为 ReactFlow 默认节点。catalog 数据键（costumeGallery 等 6 键）保留——那是 GALLERY_LIBRARIES 注册表/`data.library` 枚举的数据键，不是节点类型。
  - **数据模型**：`data.library`=当前激活库 key（''=未选）；`data.browsing`={ [库key]: {category, keyword, selectedIds} } 每库独立浏览/选择状态，切库不丢已选；「应用为输出」写 status/output.images=跨库已选并集（按库序+库内选择序）。
  - **GalleryLibraryDialog（多库 API）**：props {open, libraries:[{key,library}], initialLibraryKey, initialBrowsing, onApply({activeKey,browsing,selected:{entries,urls},applied}), onClose, onExportImages}——任何关闭方式都 onApply(applied:false) 保存浏览状态（误点遮罩不丢选择）；弹窗顶部库切换 chips 行（chip 徽标显示各库已选数）；标题「素材图库 · {当前库名}」；已选计数=跨库总数；分类/关键词/瀑布流/全选结果/导入画布/应用为输出全部按当前库作用；**底部已选横条**（selectedTotal>0 显示）：跨库已选缩略图横向滚动（库序），「已选 N」胶囊 + 每张 hover 右上角 ×（removeFromSelection(key,id) 跨库移除，不限当前库；移除钮放在 item 内 right-0.5/top-0.5 避免 overflow-x-auto 裁剪）。
  - **GalleryLibraryNode（仅合并模式）**：卡片摘要「当前 X · N 张（六库共 7731 张）」+跨库已选缩略图+清空全部（保留各库浏览条件只清选择/输出）；「打开素材图库」按钮开弹窗。
  - **gallery-libraries.js 导出**：GALLERY_LIBRARIES、GALLERY_LIBRARY_ORDER（目录键序：服装1407→动画服装1320→脸型1499→姿势1439→深度1439→二次元1027，合计7731）、GALLERY_LIBRARY_TOTAL、collectGallerySelection(browsing)（跨库汇总 [{key,id}]，库序优先+库内选择序，null/缺失安全）；`isGalleryNodeType` 已删。
  - **Agent API**：api/constants.js VALID_NODE_TYPES 6→1（'galleryLibrary'，45→39 个合法类型）；NODE_LABELS 只留 galleryLibrary:'素材图库'；tools.js NODE_TYPE_ENUM/DESC 六行→一行（描述含各库条数+data.library 枚举+browsing 结构）；api.js 死代码块同步。Agent 用 add_node type='galleryLibrary' 建节点。
  - **测试**：gallery-libraries.test.mjs 4 测全绿（六库数据完整性/合并节点源码断言——新增旧类型零引用断言/ORDER/TOTAL/collectGallerySelection 库序与空值安全）；esbuild 7 文件 0 语法错误；全量 node:test 377 测 360 过，16 失败均为预存（git stash 复核 HEAD 同样失败，与图库无关）；pack.mjs 重跑。

- **生成视频对话框「生成模式」改用内置中文选项展示 label**（用户反馈 m00001：生成模式需要展示 label，指 constants.js:289-298 的 VIDEO_MODE_OPTIONS）：`NodeExecuteDialog.jsx` 视频分支（本轮在途重构把 actionTableVideo 硬编码改为通用 initialVideoParams 流后）此前把 mode 当作工作流通用 select 字段渲染——选项取自工作流 inputFields（`toOptions` 把裸字符串选项映射成 value=label），下拉显示 `mixed2video` 这类原始值；工作流未定义 mode 字段时下拉完全不渲染（mode 只静默透传）。修复（与 VideoGeneratorNode 的「生成模式：优先组件内置中文选项」对齐）：①constants 导入补回 `VIDEO_MODE_OPTIONS`；②`vidExtraFields` 排除键加 `'mode'`（不再落入工作流原始选项的 extra 渲染分支）；③新增 `vModeValue = VIDEO_MODE_OPTIONS.some((o) => o.value === vExtraVals.mode) ? vExtraVals.mode : ''`（非法值回退 ''=自动）；④`vidResolved.mode` 恒提交（含 ''，与节点 handleRun `mode: modeValue` 同语义——'' 由工作流按参考图数量自动选 modeType；mode 不经 `pickSelectValue` 对工作流选项校验）；⑤视频 grid（比例/质量之后）新增 `<SelectField label="生成模式" options={VIDEO_MODE_OPTIONS} ...>`，展示 自动（按参考图）/文生视频/全能参考/图生视频/首尾帧/图片参考/视频编辑/视频续写。ActionTableNode 预填 `initialVideoParams.mode='mixed2video'` → 显示「全能参考」。**未做**（刻意最小改动）：对话框内 mode→模型白名单过滤（`VIDEO_MODE_MODEL_WHITELIST` 是节点专属守卫；动作表硬编码 wanx3.0+mixed2video 本就在白名单内）。验证：esbuild 解析 0 错误；`node --test src/utils/action-table.test.js` 2/2 过；无 NodeExecuteDialog 组件测试。

- **像素图标搜索恢复为独立节点 pixelIconSearch**（用户反馈 m00503：Tessera 是生成模型检索不了数据集，要求恢复旧搜索节点与像素工作室并存）：
  - **恢复范围**：从 git `cd39f9f`（删除提交 d643c19 的父提交）checkout 回 `src/python/{pixel_atlas.py,requirements.txt,test_pixel_atlas.py}`、`src/services/pixel-atlas.js`、`src/services/tests/pixel-atlas.test.mjs`、`src/components/nodes/PixelAtlasSearchNode.jsx`。服务与 Python 脚本原样恢复（handler `pixel_atlas_status/install/search`、程序 id `pixel-atlas`、config `pixel-atlas.json`），**用户既有安装零迁移**：`/Users/Zhuanz/Documents/pixelAtlas` 的 1,409,404 张图标 venv+数据全在，status 轮询跑 validate 即 ready。
  - **新类型键 `pixelIconSearch`**：`pixelAtlasSearch` 键已被 TesseraStudioNode 占用（旧画布兼容映射），恢复节点用新键注册——`utils/constants.js`（NODE_TYPES+NODE_META 🔎/#22c55e）、`utils/canvas-constants.js`（import/componentMap/ADD_NODE_ITEMS util/size 380×640/initialData 含 params）、`api/constants.js`（VALID_NODE_TYPES+NODE_LABELS）、`tools.js`（类型列表+Agent 描述）。节点组件唯一改动 `nodeType={NODE_TYPES.pixelIconSearch}`，表单/多选上传/设为输出逻辑原样。
  - **测试**：`LocalProgramSetup.test.mjs` 新增第 4 测（恢复版节点：form 存在、not-ready 提交拦截、提交→`pixel_atlas_search` 参数、结果 grid、勾选→fetch mock→uploadFile→onUpdate、全选+导入画布分支），constants mock 补 `pixelIconSearch` 键；服务测试 `pixel-atlas.test.mjs` 6 项原样恢复全绿。
  - **上线要点**：**新增 service 文件不会热加载**——touch 已有服务/重跑 pack.mjs 都不生效，需重启宿主 API（flow-spaces `dev:server` 是 procm 管理的 tsx watch，`procm restart` 即可，秒级）。重启后实测：`pixel_atlas_status` → ready 1409404 张；`pixel_atlas_search {keyword:"sword"}` → 真实命中（longsword/sword belt…）。pack.mjs 重跑（files.json 1196 项含恢复的 6 文件）。

- **像素工作室节点（Tessera）替换像素图标搜索**（用户需求 m00001：克隆 HF Space `thejagstudio/tessera-pixel-studio` 到 `vendor/tessera-pixel-studio`，节点去掉搜索表单、底部按钮弹 iframe）：
  - **vendor 克隆**：`src/vendor/tessera-pixel-studio/`（app.py + tessera/ 8 py + ui/ 3 文件 + assets/，CC BY-NC 4.0，`.git` 已删）。UI 完整复用，唯一上游侵入：`ui/studio.js` 的 `exportPng` toBlob 回调首行插 `if (postPngToHost(blob, name)) return;` + 文件末尾追加 host bridge（standalone 时自动关闭；`tessera:` 前缀 postMessage 协议：父→子 `tessera:hello`，子→父 `tessera:ping`/`tessera:ready`（带 device）/`tessera:export` `{blob,name}`）。上游文件自带顶层 `return`（gradio js_on_load 包装），**不能用 node --check/esbuild 校验**——校验用「包函数 + node --check」法。
  - **安装**：`vendor/tessera-pixel-studio/host/prepare.py` + `host/requirements.txt`（torch 2.9.1/transformers 5.22.2/gradio 6.32.0 等）。install = urllib Range 断点续传下载 tessera-small-fp16.pt（91MB，事件进度 4-94，≥50MB 跳过）+ transformers 预缓存 CLIP `openai/clip-vit-base-patch32`（**app.py 启动强依赖文本编码器，不预缓存则首次启动要联网**；事件 95-99）；validate = 纯 stdlib stat（status() 每次轮询都会跑，必须秒回）。支持 `HF_ENDPOINT`/`TESSERA_MODEL_REPO`/`TESSERA_TEXT_ENCODER` 环境覆盖。模型只落 installDir/model/，**绝不进 src/**（pack.mjs 会带进 app 包）。
  - **服务 `services/tessera-studio.js`**：`tessera_studio_status/install` 走公共工厂（id `tessera-studio`，config `tessera-studio.json`，sourceDir=vendor 目录 **files 由递归 walk 动态生成**——vendor 更新免维护清单，walk 跳 .git/model/venv/__pycache__）；`tessera_studio_start` 长驻 Gradio 服务器管理：就绪检查 → freePort（net listen 0）→ spawn venv python app.py（cwd=installDir，detached+unref，env GRADIO_SERVER_NAME/PORT/ANALYTICS_OFF）→ stdout 解析实际 URL + 轮询 `isTesseraServer`（fetch / 含 /tessera/i，1s×300s）→ 写 `tessera-studio-server.json` {port,installDir,pid,fingerprint}。进程内 Map（installDir→starting Promise 去重/child）+ 宿主重启后孤儿复用（**代码指纹** sha1(app.py+tessera/+ui/) 前 12 位，不一致即视为重装过期、杀掉重启）。gradio 6.32 源码确认**无 frame-ancestors/CSP/ALLOWED_PARENTS**——跨源 iframe 零补丁可嵌（与 anime-denoise 曾打 CSP 补丁不同）。坑：spawn ENOENT 只发 `error` 不发 `exit`，**必须监听 child.on('error') 置 exited**，否则启动循环空转到 300s 超时；venvPython 走动态 import 的 path.join 是 async，spawn 收到 Promise 直接 TypeError（单测抓出）。
  - **前端**：`components/nodes/TesseraStudioNode.jsx`（类型键沿用 `pixelAtlasSearch` 旧画布免迁移；NODE_META 像素工作室/👾/#6c4bff；LocalProgramSetup 安装门禁 + 产出预览 grid + 底部「👾 打开像素工作室」按钮，**无任何表单**）+ `components/TesseraStudioDialog.jsx`（92vw/94vh iframe 壳；**打开时才 invokeService start**，url 校验 /127.0.0.1:\d+/；握手 hello 1s×15 重试直到 ready；导出 blob→File→uploadFile→onSave 逐张追加，节点侧 dedupeUrls 去重；同提示词 4 变体共用一个名字，**不做同名 URL 复用**否则丢变体；重试按钮处理启动失败）。冷启动提示 30-90s（CPU 实测 ~25s）。
  - **删旧**：`components/nodes/PixelAtlasSearchNode.jsx`、`services/pixel-atlas.js`、`services/tests/pixel-atlas.test.mjs`、`src/python/` 整目录删除；`local-python-program.test.mjs` fixture 源文件改指 `src/vendor/tessera-pixel-studio` files `['host/prepare.py']`；`LocalProgramSetup.test.mjs` 第三测重写（无表单断言 + dialog onSave 追加去重；harness 补 useCallback mock）。`configs/pixel-atlas.json` 属用户数据保留。
  - **验证**：冒烟全链路（真实 venv 911MB + pip + prepare install/validate + 服务器起在 7963、HTML/标题/config js_on_load 均含 tessera + bridge 代码 62KB 在内）；服务/组件单测全绿（tessera-studio.test.mjs 4 项含孤儿复用/指纹漂移/spawn 错误路径；LocalProgramSetup.test.mjs 3 项）；全量 372 测 353 过，18 失败均为预存环境缺依赖（@dagrejs/dagre 等，HEAD worktree 复核一致）。babel 单测在独立检出内跑需 `NODE_PATH=<scratch>/node_modules`（apps/web 锚点只在宿主仓布局下存在）。
  - **真实安装首跑踩坑（用户 UI 实测发现，已修）**：prepare.py 首版最终行输出裸 `{"modelPath","modelBytes"}`，而宿主 `local-python-program.cjs` 的 `parseResult` 只认 **顶层 `{"result": {...}}` 包装**（`findLast(event => event.result !== undefined).result`）→ 进度走到 99 后报「Python 未返回有效结果」。错误路径同理：`fail()` 输出 stdout JSON 无效，正确姿势是 **stderr + exit 1**（runProcess 以 stderr 尾部作错误文案）。修复后协议：进度事件 `emit()`（自动包成 `{stage,message,progress}`——**不要用 emit 发结果行**，会嵌进 message）；结果行裸 `print(json.dumps({"result": {...}}))`。教训：**冒烟必须过 parseResult 仿真**（或经真实 service invoke），不能只肉眼看 stdout——单测的 fakeRun 恰好按正确协议模拟，掩盖了脚本不合规。服务可脱离 UI 直接调试：`curl -X POST http://127.0.0.1:<api端口>/api/mini-apps/game-asset-canvas/services/invoke -d '{"name":"tessera_studio_status","payload":{}}'`。
- **PixellabAnim 选择持久化 + 队列缩略图可点击**（用户反馈 m00669/m00641）：动作/朝向/自由旋转/相机高度现在存节点 `data.animState`，重开对话框从 URL 恢复。链路：播放器 `notifySelection()`（app/05-player.js，loadAnim/滑杆 input/boot 后各发一条 `pixellab-anim:selection`，批量导出执行期间静默）→ `PixellabAnimDialog.jsx` 300ms 防抖 `onSelection`（关窗冲刷未落盘的末次）→ `PixellabAnimNode.handleSelection` 写 `data.onUpdate({animState})`；重开时 Dialog 在 open 翻真那一刻读一次 `selection` 调 `buildPixellabAnimUrl(selection)` 拼 `?anim=&dir=&rot=&cam=`（**之后 selection 变化绝不能改 iframe src，否则整页重载丢状态**），播放器 boot 读 URLSearchParams 恢复（含滑杆初值/标签/列表高亮，非法值回退）。附带：header 队列缩略图可点击切换动作（loadAnim 统一 syncActiveClasses——`.motion-btn.active` 与 `.dir-btn[data-dir].active` 同步，动作不在当前分类页时自动切页）。节点卡新增「已选动作：label」小字。playwright 19/19（上报、防抖、恢复、跨分类切页、队列高亮、单个导出回归）。
- **PixellabAnim 批量导出修复「始终只有一张」+ 队列缩略图加大**（用户反馈 m00505）：两条路径都改「末尾统一交付」——下载侧播放器把全部产物 fflate zipSync 打成 `pixellab-anim-batch-<N>.zip` 一个文件（绕开浏览器对 iframe 多文件自动下载的拦截，逐文件 a.click() 在真实 Chrome 只落第一个）；导入侧合并成一条 `pixellab-anim:export` 消息（`batch:true, motions:N, files:[全部]`）。React 端 `PixellabAnimDialog.jsx` sheet/video 分支从"取第一个文件"改为上传全部（单个导出行为不变），节点一次 onSave 拿到 N 张（`PixellabAnimNode.handleSave` 按字段以本次导出为准的替换语义不变）。header 队列缩略图 34→48px（小屏 28→38px）。85 动作文案更正（`49 个`→`85 个`，帧数 9760）：`tools.js`/`utils/pixellab-anim.js`/`PixellabAnimNode.jsx`/`PixellabAnimDialog.jsx`。playwright 16/16 过（zip 内容解包校验、合并消息、单个导出回归）。
- **PixellabAnim BVH 动捕商店**（用户需求 m00001，2026-11-29）：播放器内新增商店（`app/10a-bvh-store.js`，入口 `#store-btn` 在「导入」旁，索引缺失时隐藏），切换两个在线源——万代 Bandai-Namco-Research-Motiondataset（3077 BVH，`dataset/Bandai-Namco-Research-Motiondataset-{1|2}/data/dataset-{ds}_{内容}_{风格}_{变体}.bvh`，227 组，CC BY-NC 4.0）与 CMU cmu-mocap（2548 BVH，`data/{subject3}/{trial}.bvh`，113 组，cgspeed 骨架 120fps）。**索引不下载动作**：`gen-store-index.mjs`（`--reuse` 走 `.store-cache/`）拉 GitHub git/trees master recursive=1 + CMU 官方 `cmu-mocap-index-text.txt` 生成 `store-index.json`（157KB，仅路径/大小/描述；万代文件名 100% 匹配正则重构断言、CMU 4 个 2008 索引后新增 subject 用 "Additional motions"），build.cjs 注入 `window.__BVH_STORE`（新占位符 `/*__STORE__*/`，`<` 转义 `\u003c` 防 `</script>`）。点「获取」→ fetch raw.githubusercontent.com 单个 BVH（CORS `*` 已验证）→ **浏览器内**转换为 18 关节×8 方向×≤48 帧@8fps（import-bvh.mjs 算法移植，函数 b 前缀防撞 01-math.js：FK/关节模糊映射/SCALE+朝向对齐/均匀重采样/头 5 点旋转增量）→ 注册 mannequin `anims/meta/thumbs`（category `Mocap` → 「动捕」tab，group BandaiNamco/CMU）→ `__captureThumb` 出缩略图（外裹 `batchActive=true` 抑制 notifySelection 误报宿主持久化）→ IndexedDB `pixellab-anim-bvhstore`（keyPath id）存 BVH 原文+缩略图，reload 逐条重转换恢复。**URL `?anim=store:...` 的坑（已修）**：boot 时 IndexedDB 恢复是异步、meta 必无该项，loadAnim 会"成功"回退首动作导致恢复分支永不触发——14-boot URL 解析处提前 `storeNotifyBootMiss(bootRawAnim, boot.dir)` 登记，恢复完成且 `getAnim` 命中才补 loadAnim（loadAnim 失败分支保留兜底）。id：`store:bandai:dataset-1_bow_active_001` / `store:cmu:02_01`；label 万代 "Bow (active 001)"、CMU "02_01 walk"。宿主侧**零改动**（selection postMessage 对 store id 透明）。playwright 全过：227/113 组渲染/搜索、万代 162KB + CMU 2MB 真实导入 `__checkPose` hipErr≈0、列表/分类/8 方向/缩略图、reload IndexedDB 恢复、`?anim=` 恢复、chibi/head45 回退播放、zh/en 文案、布局无溢出、console 零错误。
- **骨骼编辑器整体迁移为 vendor 独立应用**（用户需求：独立 Vite+React 项目、蓝白配色、导出三件套同时导出视频、Spine 依赖移出宿主）：
  - **新应用 `vendor/spine-editor/`**（Vite+React 19 + Tailwind v4 蓝白主题 + lucide-react；构建 `npx vite build --base=./`，测试 `node --test 'src/**/*.test.js'` 74 个全绿）。`src/App.jsx` 是原 SpineEditorDialog 完整移植（姿态/播放、骨骼拖拽/移动/旋转、撤销重做、录制、截图/视频/三件套 ZIP 导出、AI 换肤+插槽+历史全套）；`src/ui/kit.jsx` 本地 UI 组件替代 `@flow-spaces/ui` 子集；`src/bridge.js` 实现 `spine:` 前缀 postMessage RPC + `window.AgentSpaces` shim（上传/工作流/插件工具/服务调用/配置订阅全走宿主）；换肤管线 `src/reskin/`、编辑核心 `src/core/`、loader/exporter、SpinePanels/ReskinPanel/SpineCompareViewer 全部迁入；pixi/pixi-spine 运行时放 `public/vendor/`（相对路径 fetch，dev 与 dist 都可用），JSZip 走 npm。
  - **宿主只剩 iframe 壳**：`components/SpineEditorDialog.jsx` 重写为薄壳（camp-builder 模式），`spine:init` 下发 assets/换肤状态/设置，`spine:invoke` 通用 RPC（uploadFile/fetchUrl/callPluginTool/invokeService/generateImages/runWorkflow/runCutout——runCutout 宿主侧注入 runWorkflowFn）、`spine:mask-paint-request` 复用宿主 MaskPaintDialog、`spine:save-image/save-video/save-spine` 回写节点输出。`SpineEditorNode.jsx` 新增 `onExportSpine`（三件套上传后写 `data.uploadedAssets` + `output.images`，编辑器保持打开）。
  - **spineDisplay 节点删除**（编辑器已能导出视频+三件套，展示节点不再必要）：`SpineDisplayNode.jsx`/`SpinePreviewViewer.jsx`/`SpinePreviewApp.js` 删除；constants/canvas-constants/api/tools/NODE_META 同步摘除（37 种节点，旧画布残留按未知类型处理）；`useDecoratedNodes`/`NodeShell` 的 spine 预览分支移除；`computeInputSpineAssets` 改为：接收方仅 spineEditor，来源=任意节点的 spineAssets/uploadedAssets/reskinAssets（编辑器链路 A→B→C 逐跳转发，自身持久化优先于派生）。
  - **宿主瘦身**：删除 `src/spine/`、`utils/reskin/`、`utils/spine-url.js`、`components/ReskinPanel(?.test).jsx`、`components/SpineCompareViewer(?.test).jsx`、`hooks/useSpineReskinHistory.js`、`components/SpinePanels.test.js`、`vendor/spine/`；jszip 保留宿主侧共用——`vendor/jszip-3.10.1.min.js` + `utils/jszip-runtime.js`（export.js/PixelFxDialog 改引）。services/canvas.js 的 `save/delete_spine_reskin_history`、MaskPaintDialog、cutout/workflow/storage/canvas-gallery 均保留（壳 RPC 依赖）。
  - **pack.mjs**：`SKIP_NAMES 'data'` 曾误伤 `vendor/spine-editor/dist/data/`（角色库 json），新增白名单 `vendor/<app>/dist/data` 放行；重跑 files.json（1103 运行时文件，dist 含 4 个 data json，无 src/data 泄漏）。
  - 测试：壳 `SpineEditorDialog.test.js`（9 源码断言）+ `input-images.test.js` 重写（链式转发）全绿；宿主全量测试仅预存失败（@dagrejs/dagre/@babel/standalone 未装，与本迁移无关）；esbuild 语法自检 311 文件 0 失败。文档同步：CLAUDE.md 与 claude/*.md 的节点数/目录树/模块表已更新。
- **视频编辑器节点已下线**：删除 `components/VideoEditorDialog.jsx`、`components/nodes/VideoEditorNode.jsx` 及专属工具 `utils/frame-selection.js`、`utils/video-crop.js`（含测试）与 `video-frame-extraction.test.js`；`utils/constants.js` / `utils/canvas-constants.js` / `api.js` / `api/constants.js` / `tools.js` / `connection-targets.js` / `input-images.js` / `useDecoratedNodes.js` 全部移除 videoEditor 注册与派生分支。不做存量迁移兼容：旧画布残留的 videoEditor 节点按未知类型渲染为 ReactFlow 默认节点。`FrameSequencePlayer` 保留（PixelFxNode 经 `nodes/FramePlayer.jsx` 使用）。

## 素材库文本与 Agent 引用

- `components/AssetLibrary.jsx` / `hooks/useAssetLibrary.js` 支持图片与 `.md` / `.txt` 上传（含空 MIME / 大写扩展名），文本原文随 `type/mimeType/text` 持久化；文本卡支持预览与管理，图片选择、画布图片插入和图片拖拽仅处理图片。
- `utils/asset-library.js` 统一素材类型与文本读取；`services/canvas.js` 的整库导入保存保留文本字段和空文档。
- Agent 默认读取当前激活工作区：`list_asset_categories` → `list_assets` / `find_asset_by_name`（元数据，不含正文）→ `get_asset`（正文、来源 `reference`、`nodeTemplate`）。将模板直接交给 `add_node` / `add_nodes` 创建文字或图片展示节点，再连到下游；图生图也可用素材 URL 设置 `data.uploadedImages`。
- 节点以 `data.assetReferences` 记录工作区、分类和素材 ID，引用内容为创建时快照。缺失正文的旧文本素材返回 URL 和空模板，需读取原文件或重新上传后创建。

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

## 图片去噪节点（Image Denoise，2026-11-29）

- 节点类型 `imageDenoise`（图像处理分类，🧽 图片去噪）：上游 CXP-2024/gpt-anime-denoise（`--depth 1` clone 到 `vendor/gpt-anime-denoise/`，`.git` 未删但 pack 跳过）。核心管线：预缩至 down% → RealESRGAN_x4plus_anime_6B 超分回原尺寸 → L0 平滑（λ）；三档预设 轻柔(80,0.0006)/推荐(60,0.001)/强力(45,0.0018)。
- 双入口交互（用户明确要求并存）：节点表单快速设置（预设下拉+预缩%+L0 数值）+「⚡ 批量去噪」（≤8 张逐张 `anime_denoise_denoise`，产出 uploadFile 落地）；表单下方「打开图片去噪编辑器」按钮弹 `components/AnimeDenoiseDialog.jsx`（92vw/94vh iframe）嵌上游自带 web GUI（`denoise_app.py`，127.0.0.1:7865 或回退随机端口）微调。
- 本地 Python 包装 `vendor/gpt-anime-denoise/anime_denoise_node.py`：子命令 install/validate/denoise，JSON 行协议（stdout 纯 JSON；`dn.fetch` 的 "downloading..." print 用 redirect_stdout 到 stderr 防 kill）；denoise 走 stdin dataUrl → 调 `dn.open_image/sr_at/l0_smooth/save_png` → base64 PNG 返回（与 sprite_stack 的"大二进制写文件"不同，单图 <48MB 直接走 stdout 够用）。
- 服务 `services/anime-denoise.js`（local-python-program 工厂，id `anime-denoise`，requirements=torch/spandrel/numpy/pillow）：`anime_denoise_status/install/denoise` + `anime_denoise_server_start`——按 sha1(denoise_app.py+denoise.py)[:12] 与 `/api/info` 版本比对，版本不符则 spawn `denoise_app.py --no-browser`（detached+unref），stdout 正则捕获回退端口 URL，400ms 轮询双 URL 至 ready；同版本已在运行直接复用（子进程按上游设计 exit 0）。
- iframe 桥接（vendor 最小侵入，2 处补丁）：① `denoise_app.py` CSP `frame-ancestors 'none'` → `'self' http://127.0.0.1:* http://localhost:*`；② `app/index.html` `</body>` 前追加第二个 `<script>`——独立打开时休眠（`window.top===window.self` return）；origin 锁定首个 `adn:hello` 来源且校验本地回环；`adn:hello`→`adn:ready`；`adn:open{images:[dataUrl]}`→`addFiles`（上游自动入队去噪）；monkey-patch `window.saveItem`（上游函数全是顶层 function 声明）在保存完成时回发 `adn:saved{name,dataUrl}`；绝不 post TOKEN。父端协议对偶、`event.origin` 严校验。
- 弹窗导出流（双通道，2026-11-29 补 `adn:export`）：① 编辑器底部「导出到节点」按钮（`下载 PNG` 旁，仅嵌入画布时由桥注入，`#i-image` 图标，`adn:hello` 收到后才插；disabled 态经 monkey-patch `window.syncPanel` 与 dlBtn 同步）→ `finalBlob(S.cur)`（含蒙版/上色合成）→ FileReader dataUrl → `adn:export{name,dataUrl}` → 父端 `exportOne`：同名复用已传 url（exportedRef Map），`AS.uploadFile` 单张上传 → `onSave({images:[url],append:true})`，编辑器不关闭；节点端 append 分支按 url 去重合并进 `output.images`。② 原「导入 N 张到节点」仍为整体替换并关窗：`adn:saved` 聚合 Map → fetch dataUrl→blob→`AS.uploadFile`→`onSave({images})` 写 `output.images`；打开时把节点输入（≤8 张）经 `AS.proxyImageUrl`→dataUrl 注入编辑器并同步快速表单参数。`app/index.html` 由 `denoise_app.py` do_GET 每请求重读（`PAGE.read_bytes()`），改 HTML 无需重启服务、不影响 VERSION 指纹。
- 注册 6 处与 pixelAtlasSearch 同集：`utils/constants.js`（NODE_TYPES/IMAGE_RECEIVER_NODE_TYPES/NODE_META/IMAGE_TAGS）、`utils/canvas-constants.js`（组件/菜单/尺寸 380×640/initialData 含 params.preset/down/l0）、`api/constants.js`、`tools.js`。无 PARAMS_SCHEMA/buildNodeExecution（agent 可建可连不可跑，同 pixelAtlasSearch 先例）。
- `pack.mjs` SKIP 新增 `examples`（上游 16MB demo 图）+ `__pycache__`/`venv`/`outputs` + 精确路径 `vendor/gpt-anime-denoise/models`（模型安装时下载，勿伤 `director-desk-web/models` 静态资产）。
- 测试：`node --test src/services/canvas.test.js` 15/15；全量 utils+services+api 178 pass/8 fail，stash 对照证明 8 个失败（`@dagrejs/dagre` 等宿主依赖未装）为预存基线。安装首次约 1-2GB（PyTorch+spandrel）+ RealESRGAN 18MB。
- 坑（TDZ 崩组件，2026-11-29 修）：`adn:export` 首版把 `exportOne`（const useCallback）声明在 message 监听 `useEffect` 之后，而该 effect 的 deps 数组 `[... , exportOne]` 渲染期求值 → `ReferenceError: Cannot access 'exportOne' before initialization`，AnimeDenoiseDialog 首帧即白屏（React 树整个卸载）。修复：`exportedRef/exportingRef/exportOne` 块上移到该 effect 之前（现 133-161 行，带注释防回归）。教训：**deps 数组在渲染期求值**——回调体里的晚引用没事（闭包运行时才解引用），deps 里的早引用必崩；新增 hook 依赖谁就把谁声明在前面。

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

## 图像处理节点自动执行

- `components/nodes/ImageProcessNode.jsx` 的 autoRun 防抖仅在定时器真正执行时记录已处理 key；不能在调度时记录，否则重渲染清除定时器后会漏跑。保留首次加载不重跑、300ms 防抖及运行/上传期间暂缓。
- 回归测试：`node --test src/components/nodes/ImageProcessNode.test.mjs`，覆盖重渲染、连续调参、忙碌恢复、输入变化和卸载清理。
- 降采样图片对比复用 `components/nodes/ImageComparePreview.jsx`，`allowFullscreen` 可选启用右上角查看图标，弹窗宽度固定 `80vw`，保留滑块对比。`ImageEditorNode.jsx` 的「来自连线」放在上传区之前，仍保持上传优先；交互回归见 `components/nodes/ImageComparePreview.test.mjs`。

## 像素打光节点（Pixel Art Lighter，2026-11-26）

- 节点类型 `pixelLighter`（编辑分类，💡 像素打光）：把用户提供的单文件 `Pixel-Art-Lighter-v3.6.1.html`（MIT, (c) 2026 Red Hat Sprite，法线贴图/Light Mask 生成 + 像素画光照预览）拆分进 `vendor/pixel-art-lighter/` 作为 iframe 画布节点（原文件已从 Downloads 移除）。
- 拆分结构：`index.html`（原 head/body + `<script type="module" src="js/main.js">`，Cloudflare beacon 未迁）+ `style.css` + `js/` 15 个 ES modules（原 IIFE 内 13 个工厂函数各一文件加 `export`，逻辑零改动；`main.js` 装配；`host-bridge.js` 新增）。行号对照表见 `vendor/pixel-art-lighter/README.md`。CRLF→LF。
- iframe↔父协议（前缀 `pal:`，同源 postMessage，桥在 `vendor/pixel-art-lighter/js/host-bridge.js`，父端 `components/PixelLighterDialog.jsx`）：`pal:ready` → 父发 `pal:load-image{dataUrl,fileName}`（第一张输入图作 albedo；桥先清空三种纹理绕过 mismatch confirm 弹窗）→ 回 `pal:loaded{ok,width,height}`；父发 `pal:export{views,autoGenerate}`（默认 `['normal','mask']`，缺失自动生成）→ 回 `pal:exported{images:[{kind,dataUrl}]}`；错误回 `pal:error{message}`。
- `js/editor-controller.js` 是唯一功能性改造文件：返回扩展为 `{ loadTexture, generateMaps, exportMaps, appState }`。`generateMaps` 复刻 `openGeneration` 校验 + `closeGeneration(true)` 写回副作用（hostPrepareControls 复位 gen-* 控件→`generateTexture`→写 `appState.textures[kind]` + 清 fileAccess handles/stamps/errors→`rebuild/updateTextureButtons/watchStatus`）；`exportMaps` 按视图离屏 canvas 渲染（`canvasPresenter.renderPixels(ctx, view)` 返回 ImageData）→ `toDataURL`。
- 节点/注册：`components/nodes/PixelLighterNode.jsx`（输入=上传+上游，第一张作 albedo，`maxFiles=1`）+ `PixelLighterDialog.jsx`；注册 7 处与 liteCanvas 同集（`utils/constants.js` NODE_TYPES/NODE_META/label、`utils/canvas-constants.js` 组件/菜单/尺寸/initialData、`api.js`、`tools.js`、`utils/connection-targets.js`、`utils/input-images.js`、`api/constants.js`）。
- 语法自检 `node scripts/check-syntax.mjs`（15 个 vendor js + 9 个改动文件）全过；全量 `node --test` 中 18 个失败均为基线预存（stash 对照验证），与本改动无关。

## 精灵堆叠节点（Sprite Stack Studio，2026-11-26）

- 节点类型 `spriteStack`（编辑分类，📦 精灵堆叠）：四视图（俯/侧/正/背）→ 本地 Python 切片 → iframe 工作台转台预览 → 导出带 Alpha 的透明旋转 WebM 写回 `output.videos`（可连线视频展示节点；节点上「导出视频到画布」按钮经 `data.onExportVideos` 生成 videoDisplay 节点）。
- 上游 `vendor/sprite-stacking/`（GitHub danielwh2/sprite-stacking，MIT，`--depth 1` clone 后已删 .git）：`skills/sprite-stacking/scripts/views_to_slices.py` 提供 `views_to_slices()`（四视图→RGBA 体数据 (n,h,w,4)）与 `render_stack_image()`（单帧渲染：最近邻采样 + squash 压暗 + 1px 轮廓 + 投影）。自建 `server/sprite_stack_server.py` wrapper：子命令 install/validate（`--directory`，ffmpeg 冒烟渲染）/carve/render（stdin JSON；stdout 按行 JSON 进度+result，与 local-python-program 协议一致）；**大二进制不走 stdout（4MB 限制），写 installDir/output/ 后由服务读文件转 dataUrl 返回**；render 逐帧 PNG 序列 → imageio-ffmpeg 捆绑 ffmpeg 编 libvpx-vp9 yuva420p（`-crf 20 -b:v 0 -auto-alt-ref 0`）→ turntable.webm。requirements：numpy/Pillow/imageio-ffmpeg。
- 独立网页应用 `vendor/sprite-stack-studio/`（新文件夹，无构建，原生 ESM）：`index.html`（深色 UI：左参数栏 + 棋盘底转台 + 底部控制条）+ `js/app.js`（状态/canvas 渲染/播放/宿主桥）+ `js/host-bridge.js`。canvas 渲染数学与 Python `render_stack_image` 正映射对齐：`translate(cx, baseY-lift*scale) → scale(scale, scale*squash) → rotate(rad) → drawImage(strip, z*planeW,0,planeW,planeH, -planeW/2,-planeH/2)`；画布 art 尺寸 `diag=ceil(hypot(w,h))+8, cw=diag+12, ch=ceil(diag*squash)+liftMax+16, baseY=ch-ceil(diag*squash/2)-6`；预览固定 4× 内部分辨率 + CSS pixelated；outline 用合成后 alpha 环描（(24,28,36,255)，与 Python 同色）；播放速度 = turnSpan*fps/frames °/s 与导出节奏一致；squash/spacing/outline 导出取预览当前值（所见即所得，导出面无重复轮廓开关）。独立浏览器打开时宿主桥自动关闭（仅预览，无法切片/渲染）。
- iframe↔父协议（前缀 `sst:`，同源 postMessage，桥在 `vendor/sprite-stack-studio/js/host-bridge.js`，父端 `components/SpriteStackDialog.jsx`）：`sst:ready` → 父发 `sst:load-image{dataUrl,fileName}`（第一张输入图）→ 回 `sst:loaded{ok,width,height}`（载入新图自动触发一次 carve）→ iframe 发 `sst:carve{image,params}` → 父调 `sprite_stack_carve` → 回 `sst:carved{ok,slices,check,meta}`；iframe 发 `sst:export{slices,check,params}` → 父调 `sprite_stack_render` → video/slices/check 三件逐个 uploadFile → `onSave({videos,images})` → 回 `sst:exported{ok,url}`；进度/错误 `sst:progress`/`sst:error`。
- 服务 `services/sprite-stack.js`（chokidar 热重载）：`sprite_stack_status/install`（本地 Python 程序，同 pixel-atlas 模式：复制 3 文件 → venv → pip → install/validate 冒烟；安装目录配置 `sprite-stack.json`，跨工作区共享）；`sprite_stack_carve({image,params})`（dataUrl ≤40MB，超时 300s）返回 `{slices,check,meta}`；`sprite_stack_render({slices,params})`（超时 900s，视频 >60MB 拒绝）返回 `{video,width,height,frames,fps,bytes}`。参数归一化：carve slices null=自动/0=原生/2-200、枚举 topNose/sideNose/order；render frames 1-240 / fps 1-60 / scale 1-8（UI「自动」≈480px 宽）/ squash 0.2-1 / spacing 0.25-4 / turnSpan 15-360 / crf 10-40。
- 节点/注册：`components/nodes/SpriteStackNode.jsx`（LocalProgramSetup 安装引导 + FileUpload maxFiles=1 + UpstreamImageList 上游四视图 + 工作台按钮 + 输出视频棋盘底 `<video loop muted autoPlay>` + output.images 缩略图）+ `SpriteStackDialog.jsx`（对齐 PixelLighterDialog 结构）。注册 `utils/constants.js`（NODE_TYPES/NODE_META/IMAGE_TAGS/IMAGE_RECEIVER_NODE_TYPES）、`utils/canvas-constants.js`（组件/菜单 edit 分类/尺寸 320×560/initialData `{status:'idle',output:{videos:[],images:[]}}`）、`api.js`、`api/constants.js`、`tools.js`；connection-targets/input-images 走 `IMAGE_RECEIVER_NODE_TYPE_SET` 单一来源，无需另改。
- E2E 验证（`tmp/sprite_stack_e2e.py`，真实 subprocess 链路，复刻 tests/check.py 的 car 四视图合成）：carve 16 层（22×42）strip 352×42 无警告；render 16 帧 12fps 2× 136×146 共 16KB；alpha 校验 80.9% 透明像素 ✓。
- **坑（VP9 alpha 验证）**：ffmpeg 原生 VP8/VP9 解码器不读 Matroska BlockAdditional 的 alpha（`ffmpeg -i x.webm -pix_fmt rgba` 解出全 255，会误判"编码丢 alpha"）；验证必须 `-c:v libvpx-vp9` 前置于 `-i` 软解。编码侧 imageio-ffmpeg 捆绑 ffmpeg 4.2 与系统 ffmpeg 9 均正确写 alpha（alpha_mode:1 元数据 + BlockAdditional），Chrome 原生支持 VP9 alpha 播放——产品链路自始至终正确，勿因原生解不出 alpha 误改编码参数。
- **坑（ESM await 漏 async）**：`host-bridge.js` 曾在同步 `addEventListener('message', (event) => {...})` 回调里写 `await`（后补的 loadImage 异步化只改了调用处没加 async），浏览器解析期 `SyntaxError: Unexpected reserved word`，整个工作台模块加载失败。宿主 `scripts/check-syntax.mjs` 是 TypeScript transpile 模式**只查纯语法、抓不到这类语义错误**；vendor 前端 ESM 脚本可靠自检法：复制为 `.mjs` 后 `node --check x.mjs`（完整 parse 含 async/await 语义校验）。已修复：监听器改 `async (event) =>`。

### 2026-11-26 二轮：后续优化 4 项

- **序列图导出（sheet 模式）**：render params 加 `output:'video'|'sheet'`；sheet 模式逐帧渲染+放大后横拼一张透明底 sprite sheet PNG（`installDir/output/sheet.png`，宽=frameW*frames），result 返回 `{sheetPath,frameW,frameH,width,height,frames,bytes}`；服务 render 按 output 分支返回 `{sheet,...}`；Dialog sheet 分支上传 `sprite-stack-sheet.png` → `onSave({videos:[],images})`（下游 spriteSheet 节点可用）。工作台导出面板加「导出形式」select，按钮文案随模式切换。
- **法线/自发光图**：carve params 加 `normals`/`emissive`（bool）。复用上游 `views_to_slices.py` 的 `compute_normals(vol)`/`detect_emissive(vol)` 纯函数（import 可用），产物 `output/normals.png`/`output/emissive.png`（与切片条同尺寸的横条），result 带 `normalsPath`/`emissivePath`（未勾选为 null）；服务返回 dataUrl，工作台检查图区展示，导出时随切片条一起上传进 images（`sprite-stack-normals.png`/`sprite-stack-emissive.png`）。
- **carve LRU 缓存**：`services/sprite-stack.js` 模块级 `carveCache` Map，上限 6 条，key=`sha1(image+'\n'+JSON.stringify(归一化params))`（`node:crypto` 动态 import）；命中 touch 后直接返回，miss 走 Python 后 set+淘汰最旧。同图同参重复打开工作台/重复点「生成切片」秒回（省 Python 冷启动 1-2s + 全量切片计算）。
- **渲染进度细化**：invokeService 无流式 → 进度镜像文件轮询。Python `emit()` 除打印 JSON 行外同步把事件（含 `frame/frames/done` 扩展字段）写 `installDir/output/progress.json`；新服务 `sprite_stack_progress`（`ctx.readConfig('sprite-stack.json')` 拿 installDir 后纯文件读，**不进 runReady 队列**，渲染占队列时轮询仍实时）返回 `{active,...事件}`；Dialog 导出期间 800ms 轮询 → statusMsg + 转发 `sst:progress` 给工作台（底部状态栏实时显示"渲染帧 N/M"），渲染返回/失败/卸载即 `clearInterval`（seq 计数防晚到覆盖）。
- E2E 扩展（同 `tmp/sprite_stack_e2e.py`）：carve normals+emissive（352×42 与切片条同尺寸 ✓）；video alpha 80.9% ✓；sheet 16 帧 136×146 → 2176×146 RGBA 透明 78.1% ✓；progress.json `{'stage':'render','done':True,'progress':99}` ✓。服务 handler 复查：`sprite_stack_status/install/carve/render/progress` 5 个注册 ✓（chokidar 热重载后生效）。

## 像素工作室（Tessera Pixel Studio）

- 节点类型 `pixelAtlasSearch`（**键名沿用旧像素图标搜索**，旧画布节点直接渲染为新组件；语义已是 Tessera 像素工作室），入口在新增节点菜单的工具分类；UI 位于 `components/nodes/TesseraStudioNode.jsx`，注册在 `utils/constants.js`、`utils/canvas-constants.js`、`api/constants.js`、`tools.js`。节点**无表单**：安装门禁（LocalProgramSetup）+ 产出预览 + 底部「打开像素工作室」按钮。
- 已移除节点（2026-11-23）：`imageEditor`、`cutout`、`ipResizeNearest`、`ipInnerStroke`、`ipComposeOverlay` 五种类型不再出现在菜单/Agent RPC/组件映射。`NODE_TYPES.cutout` 键与 `handleCutout`/`CutoutDialog`/CUTOUT_* 常量保留——BBoxViewerDialog 抠图复用；算法文件（`utils/cutout.js`、`image-ops/stroke.js`、`image-ops/compose.js`）保留——reskin/grid-stitch/spriteSheet 复用。NodeExecuteDialog 内 kind==='cutout' 分支为不可达死代码（EXECUTABLE_TYPES/EXEC_KIND 已摘），组件文件 ImageEditorNode.jsx/CutoutNode.jsx 已删，旧画布存留节点将 fallback 为 ReactFlow 默认渲染。
- 内描边移入轻量编辑器（2026-11-23）：litecanvas 新增 `innerStroke` 工具（左工具栏 PenTool 图标，抽屉可调宽度 1-10px 与颜色，默认 2px/黑色）。算法在 `vendor/litecanvas/src/services/innerStroke.ts`（BFS 距离场，移植自 `image-ops/stroke.js`）；store action `applyStrokeToLayer`（入历史可撤销）。改 litecanvas 源码后需 `cd vendor/litecanvas && bun install && bun run build && rm -rf node_modules` 重建 dist。
- 首次填写服务器本机安装绝对路径（可选 Python 命令），`tessera_studio_install` 复制 vendor 程序、建独立 venv（torch/transformers/gradio，~700MB）、下载 91MB tessera-small-fp16.pt 并预缓存 CLIP 文本编码器（磁盘共约 3GB）；`tessera_studio_status` 查询阶段/进度/错误，仅 ready 状态允许打开工作室。安装配置在 mini-app 内共享，跨工作区/节点复用。
- 「打开像素工作室」弹 `TesseraStudioDialog`：iframe 加载 `tessera_studio_start` 启动的本地 Gradio 服务器（完整上游 UI：提示词文生 16×16、inpaint 补全、像素编辑器、Explore 画廊）。工室内任意下载入口（瓦片 ⤓/详情页 PNG/编辑器导出）经 `tessera:export` 回传 PNG Blob → 宿主 `uploadFile` → **追加**（dedupeUrls 去重）写 `output.images`，可连线下游。关闭对话框服务器保持运行（detached），重开秒连；宿主重启后按 `tessera-studio-server.json` + 健康检查 + 代码指纹复用孤儿，过期自动换新。
- 服务实现 `services/tessera-studio.js`（status/install/start/stop 四 handler；start 为长驻进程管理，超出公共工厂短命子进程模型），部署源在 `src/vendor/tessera-pixel-studio/`（上游 HF Space 克隆），安装脚本 `host/prepare.py`。失败可在节点/对话框中重试；刷新页面后通过服务恢复状态。
- 验证入口：`node --test src/services/tests/tessera-studio.test.mjs`（4 项）+ `node --test src/components/LocalProgramSetup.test.mjs`（4 项，第 3 项即本节点）。CPU 冷启动实测：pip 安装数分钟，模型加载 ~25s，生成 16×16 数秒级。

## 像素图标搜索（pixelIconSearch，恢复版 2026-11-29）

- 本地数据集检索节点（与像素工作室并存：**搜索=检索既有图标库，工作室=生成新精灵**）。类型键 `pixelIconSearch`（`pixelAtlasSearch` 旧键已被 Tessera 工作室占用；此前用旧键保存的画布节点仍渲染为工作室）。入口在新增节点菜单工具分类；UI `components/nodes/PixelAtlasSearchNode.jsx`，注册五处同其他节点。
- 服务 `services/pixel-atlas.js`（handler `pixel_atlas_status/install/search`，公共工厂 id `pixel-atlas`），部署源 `src/python/pixel_atlas.py`+`requirements.txt`（numpy/pillow）。首次安装下载约 259MB 数据（140 万张 16×16 图标，caption/subject 英文元数据），安装配置 `configs/pixel-atlas.json` 共享。
- 节点表单：关键词（英文、不区分大小写）+ 搜索范围（both/caption/subject）+ 结果上限（≤100）；结果横滚 grid 多选（全选/清空）→ fetch dataURL → `uploadFile` → 「设为节点输出」（替换 `output.images`）或「输出并导入画布」。安装门禁同其他本地程序节点（LocalProgramSetup，`pixel_atlas_status/install`）。
- 验证：`node --test src/services/tests/pixel-atlas.test.mjs`（6 项）+ `LocalProgramSetup.test.mjs` 第 4 测；真实链路 curl invoke 验证过（见最近改动条目）。

## 可复用本地 Python 程序安装

- 公共后端 `services/lib/local-python-program.cjs` 提供 `createLocalPythonProgram(definition)`：统一复制程序文件、创建独立 venv、安装依赖、后台进度、失败重试、目录占用保护、重启校验与串行业务调用。每套程序使用独立 id/configPath；同一程序的所有节点共用环境，不同程序不能覆盖同一安装目录。
- 各节点只需添加薄 service，声明源码文件、安装参数、校验参数与结果转换；下载/解压等程序专属逻辑仍在各自 Python 脚本内。接入示例见 `services/lib/README.md`。
- 公共前端 `components/LocalProgramSetup.jsx` 接收 `statusService`、`installService`、标题和说明，统一目录/Python 输入、进度、错误、重试与轮询。`onStatusChange` 回传状态，节点按 `status === 'ready'` 放行业务；安装请求发出时立即关闭业务入口。
- 安装目录输入已改用宿主 `@flow-spaces/ui` 的 `FolderPicker`（手输 + Browse 目录浏览/新建/权限检查，走宿主 `/api/folder/browse`）；`typeof FolderPicker === 'function'` 不满足时回退旧文本输入，兼容未导出该组件的宿主。busy/禁用态用外层 `pointer-events-none opacity-60` 包裹。`LocalProgramSetup.test.mjs` 的 `@flow-spaces/ui` mock 已同步加 `FolderPicker`。
- 现役使用者：`TesseraStudioNode`（tessera-studio，见「像素工作室」节）、`PixelAtlasSearchNode`（pixel-atlas，见「像素图标搜索」节）。接入新程序照抄：公共工厂 definition（sourceDir+files+install/validateArgs+结果转换）+ 薄 service + 节点内 LocalProgramSetup。files 清单可用 `tessera-studio.js` 的 `vendorFiles()` 递归 walk 思路免维护。
- 顶层 service 仍可热重载；公共 `.cjs` 模块使用 Node 模块缓存，修改公共库后需重启服务端；前端刷新生效。
- 验证：`node --test src/services/tests/*.test.mjs src/components/LocalProgramSetup.test.mjs`（12 项后端 + 3 项 UI），覆盖第二套程序隔离、同目录冲突、校验/重试、业务串行与前端状态门禁；不下载真实数据集。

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

## Agent RPC 通路

```
Agent → api.js handler → ctx.requestClient(type, payload, timeoutMs)
  → mini-app-client-rpc.ts 广播 miniApp.clientRequest
  → useCanvasAgentRpc 监听 → 按 type 分流 → setNodes/setEdges/setGroups 或调执行回调
  → respondClientRequest(requestId, result) → Promise resolve 回 api.js
```

**RPC case 清单**（在 useCanvasAgentRpc.js）：addNode / addNodes / updateNodeData / deleteNode / connectNodes / connectBatch / getSelection / deleteEdge / getCanvas / arrangeGroup / executeNode / waitNodeResult / getNodeParams。

**关键实现**：
- `ctxRef` 持有最新 nodes/edges/callbacks，effect deps `[]` 只订阅一次 WS（避免重订阅抖动）。
- onTaskEvent 回调是 **async**（waitNodeResult 用 `await new Promise` + setTimeout 轮询）。
- useCanvasAgentRpc 调用必须放在 Canvas.jsx 里 **nodeCallbacks useMemo 之后**（TDZ：依赖 handleGenerate/handleGenerateMedia）。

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

## 分镜创作节点

- `storyboard` 节点在节点表单内直接维护 `sourceText + scenes[] + params`，不使用独立分镜编辑对话框，也没有源“文案转分镜”应用的项目管理。
- “AI 拆镜”是节点顶部按钮入口，默认不渲染文案输入区；展开后调用设置中配置的 `storyboardAgentConfigId` + `agent_run`，解析后把角色按名称合并到当前工作区角色库。
- 分镜 Agent 在全局 `SettingsDialog` 里通过 `openAgentEditor` 配置，与 BBox/反推/提示词优化 Agent 同款；节点内不保存 Agent ID。
- storyboard 节点顶部“角色库”按钮打开宿主 `Dialog`，对话框内复用角色管理面板；数据仍持久化到 `configs/workspaces/<id>/storyboard-characters.json`，写入统一走 `services/canvas.js`。
- 角色库“生图”打开 `CharacterImageGenerationDialog`，使用文生图/图生图两个 Tabs；提交时立即把模式、两个图片预设和图生图参考图写入角色 `generationParams`。
- 分镜卡片的旁白、画面提示词、动画提示词均有可见 label。节点顶部设置图标打开统一四 Tab Dialog，并保存 `params.textToImage/editImage/video/voice`；`utils/storyboard-generation.js` 负责兼容旧扁平字段。
- 每张分镜只通过 Avatar Group 展示当前 `characterIds` 对应角色；加号打开 checkbox 多选角色选择器，不再平铺整个角色库 badge。
- scene 图片使用宿主 `Masonry` 三列瀑布流并在加载后记录自然宽高比；scene 列表左侧的 sticky 垂直导航使用首图或序号，点击对应 DOM ref 执行平滑滚动。
- scene 列表右侧有一一对应的输出 handle 列表；该列表绝对定位在 `NodeShell` 外部，避开节点卡片的 overflow 裁剪。handle ID 为 `storyboard-scene:<sceneId>`，缩略项展示首图/媒体类型和素材数，无素材时保留禁用项。
- 分镜卡片仅通过 `GripVertical` 手柄触发 HTML5 拖拽；落点排序后统一重写 `scenes[].index = 1..N` 并经节点 `data` 持久化。
- 单镜/批量图片、视频、语音生成复用 `generateImages/generateVideo/generateAudio`，结果追加到对应 `scene.images/videos/audios` 并在分镜卡片底部原位预览，不自动创建画布展示节点。
- 图片生成有角色主参考图时使用 `editImageWorkflowId + params.editImage`，否则使用 `textToImageWorkflowId + params.textToImage`；视频、配音分别透传 `params.video`、`params.voice`。
- 分镜 handle 的素材由 `utils/storyboard-assets.js` 从 `scene.images/videos/audios` 派生。多素材连接先在 `ConnectionTargetDialog` 选素材，再按素材类型过滤目标输入；选中项写入 `edge.data.sourceAsset`，输入派生只转发该 URL。
- 动态 handle 依赖 React Flow `useUpdateNodeInternals`；宿主 mini-app renderer 已暴露该既有导出，修改宿主后需重启 web。

**关键文件**：`components/nodes/StoryboardNode.jsx`、`components/StoryboardGenerationDialog.jsx`、`components/ConnectionTargetDialog.jsx`、`components/nodes/AudioDisplayNode.jsx`、`components/right-panel/CharactersTab.jsx`（仅作为角色对话框内容复用）、`hooks/useStoryboardOperations.js`、`hooks/useCharacterLibrary.js`、`utils/storyboard.js`、`utils/storyboard-assets.js`、`utils/storyboard-generation.js`、`utils/connection-targets.js`。

## 新增节点 Checklist

1. `utils/constants.js`：`NODE_TYPES` 加 key，`NODE_META` 加 {label, color}，`IMAGE_TAGS`（如产出图）。
2. `utils/canvas-constants.js`：`NODE_COMPONENTS` 注册组件，`ADD_NODE_ITEMS` 加 `{type, category}`（category 取值 generate/image-process/edit/media/util，见 `right-panel/constants.js` 的 `NODE_CATEGORIES`），`DEFAULT_SIZE`/`initialData` 加默认，`computeInputImages.isReceiverType`（如接收上游图）。
3. `components/nodes/XxxNode.jsx`：写组件（用 NodeShell 外壳，内容加 nodrag nopan nowheel）。
4. `src/api/constants.js`：`VALID_NODE_TYPES` + `NODE_LABELS` 加新类型（agent add_node 校验）。
5. `src/tools.js`：`NODE_TYPE_ENUM` + `NODE_TYPE_DESC` 加新类型（agent 工具 schema）。
6. ~~`components/RightPanel.jsx`：`ADD_ITEMS` 加卡片~~ → 已单一化（2026-11-19）：右侧面板/历史 tab 的 `ADD_ITEMS` 从 `ADD_NODE_ITEMS` 派生（`right-panel/constants.js`，label 取 NODE_META + 3 个短名覆盖），只需第 2 步即可。
7. **有枚举参数**：节点组件 `export const PARAMS_SCHEMA`（options 引用 constants OPTIONS），`canvas-constants.js` 的 `NODE_PARAMS_SCHEMA` 加映射。
8. **生成类节点**（agent 可执行）：`useCanvasAgentRpc.js` 的 `buildNodeExecution` 加分支 + `canvas.executeNode` case 的 `GENERATABLE` Set 加 type；本地渲染类分支返回 `{kind:'<type>', params}` 并在 execute_node 分发处调 `ctxRef.current.on<Type>`，Canvas.jsx 的 `useCanvasAgentRpc({...})` 注入对应 scoped 回调（参照 pixelBuilding/onPixelBuilding）。
9. **本地产图节点**（浏览器端渲染，非云端工作流）：参照 `utils/pixel-building.js` + `useNodeExecutions.js` 的 `handlePixelBuilding`（runProcessor 范式外的独立 handler，产出 ImageData[] → `imageDataToUrl` 上传）。
10. **对话框编辑态**：遵守约束 #15（data.<featureData> 持久化）。

## 新增 Agent Checklist

1. `manifest.json` 的 `agents[]` 加一项：`{id, name, avatar, systemPrompt, suggestions}`。
2. 零宿主改动、零源码改动，刷新即生效。
3. systemPrompt 里引用工具能力即可，工具描述自解释（不要重复列枚举值）。

## Agent 工具清单（api.js）

- `add_node` / `add_nodes` — 建节点（可选 groupName 归组，可选 data 预填参数）
- `list_nodes` / `get_canvas` — 查节点（可按 type 过滤）
- `connect_nodes` / `connect_batch` — 连线
- `delete_node` / `delete_edge` — 删除
- `update_node` — patch 节点 data
- `get_selection` — 查选中节点
- `get_node_params` — 查节点参数 schema（改枚举参数前必查）
- `arrange_group` — 按分组 id/名称对组内节点做横向、纵向或网格编排
- `execute_node` / `execute_nodes` — 执行生成类节点（可选 waitForResult 等待产出）

## Vendor 资源（需要时读对应源码）

- `vendor/gpt-anime-denoise/` — CXP-2024/gpt-anime-denoise GPT 动画图去噪（`--depth 1` clone，`.git` 保留但 pack 跳过）：`denoise.py`（核心：MODELS/fetch/load_model/default_device/sr_at/l0_smooth/open_image/save_png，模块全局 DOWN 控制预缩比）、`denoise_app.py`（本地 web GUI，127.0.0.1:7865，TOKEN 注入 X-Token，/api/info 版本指纹 sha1(denoise_app.py+denoise.py)[:12]）、`app/index.html`（123KB 单页 GUI，顶层 function 全局可 monkey-patch：addFiles/saveItem/setParams/finalBlob）。自建 wrapper `anime_denoise_node.py`（install/validate/denoise JSON 行协议）；2 处最小侵入补丁：CSP frame-ancestors 放行本地宿主、index.html `</body>` 前追加 `<script>` iframe 桥（前缀 `adn:`，协议见上「图片去噪节点」节；父端 `components/AnimeDenoiseDialog.jsx`）。服务 `services/anime-denoise.js`。模型装到安装目录 `models/`（RealESRGAN 18MB）；`examples/` 16MB demo 图已从 pack 排除。
- `vendor/pixel-art-lighter/` — 像素打光 Pixel Art Lighter v3.6.1（由单文件 HTML 拆分，无构建步骤）：`index.html` + `style.css` + `js/` 15 个 ES modules（13 个原工厂函数 + `main.js` + `host-bridge.js`），iframe + 同源 postMessage（前缀 `pal:`，协议见上「像素打光节点」节；父端 `components/PixelLighterDialog.jsx`）。独立浏览器打开 `index.html` 行为同原版（宿主桥自动关闭）；Cloudflare beacon（原文件行 7063-7066）未随迁。
- `vendor/tessera-pixel-studio/` — thejagstudio/tessera-pixel-studio 像素工作室（HF Space 克隆，CC BY-NC 4.0，`.git` 已删）：Gradio 6.32 Blocks 应用（`app.py` + `tessera/` 推理包 + `ui/studio.{html,js,css}` 完整工作室 + `assets/` 画廊数据）+ 自建 `host/`（prepare.py 安装/校验脚本、requirements.txt）。模型 tessera-small-fp16.pt 91MB 装到安装目录 `model/`，文本编码器 CLIP 走 HF 缓存。跨源 iframe 桥接：`ui/studio.js` 的 `exportPng` 内 1 行分流 + 文件末尾 host bridge（前缀 `tessera:`，协议见上「像素工作室」节；父端 `components/TesseraStudioDialog.jsx`，本地服务器由 `services/tessera-studio.js` spawn 管理）。上游 js 带 gradio js_on_load 顶层 `return`，node --check 需包函数再验。
- `vendor/pixelfx-studio/` — PixelFX Studio 像素特效库（hunmer/pixelfx-studio，clone 后已删 `.git`）：`src/` 库本体（`core/index.js` + `fx/<cat>/<name>.js` 共 279 个特效，纯 ESM 零依赖，每特效模块带 meta 导出）、`editor/`（Vite+React19+TS+Tailwind4+zustand 源码工程 + `dist/` 构建产物，279 特效经 `@fx` alias 构建期打进 bundle）、`tools/`（CLI：render/store-index 等）。编辑器 iframe + 同源 postMessage（`pixelfx-editor:ready` / 父→iframe `pixelfx-editor:select {fxId}` / iframe→父 `pixelfx-editor:export {filename,blob,fxId,displayName,fps,frames,w,h}`，桥接 `vendor/pixelfx-studio/editor/src/engine/canvasBridge.ts`：独立打开时桥自动关闭；`exporters/index.ts` 的 `downloadBlob` 在 iframe 模式改走 postMessage 转发 Blob）；父端 `components/PixelFxDialog.jsx`：GIF/精灵表 PNG 上传为产出图、PNG 序列 ZIP 经 `getJSZip()`（spine/runtime）解包逐帧上传（zip 帧名 `_000` 零填充，字典序即帧序）、WebM/`.pfx.json` 进 `output.resources`；URL 由 `utils/pixelfx-editor.js` 的 `buildPixelFxEditorUrl()` 推导（同 LPC 路径段模式）。重建：editor 目录内 `npm install && npx vite build --base=./`（tsc -b 非必须，vite/esbuild 直接出产物）。另保留本地渲染双通道（agent `execute_node` / 节点工具栏快捷重渲）：`useNodeExecutions.handlePixelFx`（`utils/pixelfx-engine.js` 经宿主 srcFileUrl dynamic import vendor `src/` 本地渲染，`utils/pixelfx-catalog.js` 静态 279 特效清单由 `scripts/build-pixelfx-catalog.mjs` 扫描生成）。
- `vendor/sprite-stacking/` — danielwh2/sprite-stacking 四视图→假 3D 精灵（MIT，`skills/sprite-stacking/scripts/views_to_slices.py` 切片/渲染核心 + `viewer.html` 单文件查看器）；`server/` 子目录为自建 wrapper（`sprite_stack_server.py` + `requirements.txt`：numpy/Pillow/imageio-ffmpeg），服务 `services/sprite-stack.js` 经 local-python-program 复制 3 文件安装。无构建；clone 后已删 `.git`。
- `vendor/sprite-stack-studio/` — 精灵堆叠工作台（自建独立网页应用，无构建，原生 ESM：`index.html` + `js/app.js` + `js/host-bridge.js`）；iframe + 同源 postMessage（前缀 `sst:`，协议见上「精灵堆叠节点」节；父端 `components/SpriteStackDialog.jsx`）。载入四视图自动 carve 一次；独立打开时宿主桥自动关闭（仅预览）。`samples/sample-views-car.png`（1224×480，`tmp/gen_sample_views.py` 生成）为示例四视图样张，可直接上传节点测试。
- `vendor/pixelorama-web/` — Godot 4.7 导出像素编辑器，iframe + postMessage（pxr-load/pxr-export），COOP/COEP 由自带 SW 注入。改 GDScript 后需 Godot 重新导出 pck。
- `vendor/litecanvas/` — LiteCanvas 轻量图片编辑器（React+Konva+TS 源码 + vite 构建产物 `dist/`），iframe + 同源 postMessage（`litecanvas:ready/load-images/export/exported`，桥接在 `vendor/litecanvas/src/services/hostBridge.ts`；父端 `components/LiteCanvasDialog.jsx`）。每张输入图一个标签页，多图导出；改 TS 源码后需在目录内 `bun install && bun run build` 并删除 node_modules。示例图层（App 初始化/TopBar 菜单/空态按钮/sampleGenerator.ts）已删除。
  - **蒙版绘制模式（2026-11-26）**：URL 带 `?mode=mask` 打开 dist 时 `main.tsx` 改挂 `MaskPaintApp`（不渲染 TopBar/LeftToolbar/RightPanel，隐藏编辑器工具栏）。协议常量 `litecanvas:mask-ready/-load/-change/-export/-exported`（桥接 `vendor/litecanvas/src/services/maskBridge.ts`）；`components/MaskPaintApp.tsx` 原生 canvas 绘制（无 fabric）：画笔/套索/矩形/橡皮 + 大小滑条 + 颜色预设 + undo/redo/clear + 多图缩略图条，离屏 maskCache（imgW×imgH 透明底+includeSource+ops 增量画）。`mode:'binary-mask'`（Spine 部件重绘）输入图作初始蒙版+锁白色 `setColor('#ffffff')`；`exportMode:'alpha-mask'` 导出 RGB 全黑+涂出区透明（destination-out），默认 black-white 黑底白笔。重建：目录内 `npm install && npm run build`（vite，tsc --noEmit 过）。
  - 宿主端 `components/MaskPaintDialog.jsx` 已从内置 fabric.js 版（863 行）重写为 iframe 壳（~290 行）：props 契约不变（open/inputImages/initialData/mode/exportMode/onDataChange/onSave/onClose，调用方 SpineEditorDialog/EditImageNode/MaskPaintNode 无感）。就绪后 dataUrl 注入（按 inputSignature 指纹去重、快照 inputSignature 匹配才恢复 initialOps）；`litecanvas:mask-change`（防抖 250ms）经 onDataChange 写回 `{inputSignature, perImage:{[url]:{imgW,imgH,ops}}}`（与旧格式一致，旧快照可直接恢复）；导出→父端逐张 uploadFile→`onSave(httpUrls)`→`onClose()`（导出成功后关闭）。
  - **裁切选区模式（2026-11-26）**：URL 带 `?mode=crop` 打开 dist 时 `main.tsx` 改挂 `CropApp`（同样不渲染 TopBar/LeftToolbar/RightPanel）。协议常量 `litecanvas:crop-ready/-load/-apply/-applied`（桥接 `vendor/litecanvas/src/services/cropBridge.ts`）；`components/CropApp.tsx` 移植原 CropDialog 选区交互（百分比 rect 0-100 + 比例锁定 RATIO_OPTIONS + MIN_PCT=2 + fitLockedRect + 四角手柄 + 三分线 + box-shadow 遮罩），仅做**选区交互**：宿主点「裁切」发 `crop-apply`，iframe 回 `crop-applied {rect,imgW,imgH,ratio}`，**像素裁切仍由宿主 PROCESSORS.crop（mode:'custom'）本地执行**——onRun 契约/生成记录/参数持久化/历史重放全部保留。**本机坑（2026-11-26 修复）**：`useCropBridge`/`useMaskBridge` 监听 effect deps `[]` 捕获首帧闭包，message 回调里**读** state（非 setter）必须经 ref 镜像（CropApp 的 imgRef/rectRef/naturalRef/ratioRef、MaskPaintApp 的 entriesRef 同理）——曾因 onApplyRequest 直读 useState 的 img/natural 拿到初始 null，报「裁切失败：裁切图片未加载」（图能显示是因为 onLoad 只调 setter，setter 引用稳定）。
  - 宿主端 `components/CropDialog.jsx` 已从内置选区实现（322 行）重写为 iframe 壳（~250 行）：props 契约不变（open/images/onClose/onRun，调用方 CropNode + Canvas 快速路径零改动）。就绪后 dataUrl 注入全部图（选区在首图交互、多图同选区，按 `inputs.join('|')` 指纹去重）；底部「裁切」按钮 post `crop-apply`，收 `crop-applied` 后 `await onRun({mode:'custom', x:round2(rect.x), y, w, h}, list)` 成功→`onClose()`，异常→setError 保持 running（与旧 handleSubmit 一致）。
- `vendor/gridstitch-studio/` — GridStitch-Studio 网格拼接工作台（React19+TS+Vite 源码工程 + `dist/` 构建产物，2026-11-26 自 E:\GridStitch-Studio 整体迁入），iframe + 同源 postMessage（`gridstitch:ready/load-images/export/exported`，桥接在 `vendor/gridstitch-studio/src/services/hostBridge.ts`（useHostBridge(store) 挂在 App.tsx，自定义 useAppStore 非 zustand 故传 store 对象）；父端 `components/GridStitchStudioDialog.jsx`）。多图输入整批导入为拼接帧（loadImageFiles+addFrames replaceAll），导出 exportCompositeImage 单图集回传。节点 `gridStitchStudio`（菜单 image-process 分类，取代旧 `ipSpriteMerge`；旧节点全链路保留兼容存量画布，仅菜单不再列出）。重建：目录内 `npm install && npm run build`（vite.config.ts 已设 `base:'./'`）；**本机坑**：esbuild>1MB transform 走 inputFS 临时文件、Go 侧 os.Remove 被 Access denied（杀软/POSIX-delete 竞态），构建前需 patch `node_modules/esbuild/lib/main.js` 的 `input.length > 1024*1024` 阈值为 1GB 强制走 stdin，构建后删 node_modules。
- `vendor/director-desk-web/` — storyai-3d-director-desk 构建产物，iframe + postMessage（director-desk-ready/captures-sent/panorama）。
- `vendor/camp-builder/` — 场景搭建器（Vite+React 独立源码工程，`src/` + `public/assets/` 素材 + `dist/` 构建产物随仓库提交），iframe + postMessage（`camp:*`，桥接 `vendor/camp-builder/src/host.js`；父端 `components/CampBuilderDialog.jsx`）。改源码后需在目录内 `npm install && npm run build` 重建 dist（node_modules 不提交，本地 `dist/` 用子目录 `.gitignore` 反包含）。
- `vendor/protocraft-ui/` — UI 原型绘制（ProtoCraft，由单文件 HTML 拆分）：经典 script 01~16 按序加载，`15-host-bridge.js` 与 `components/UiPrototypeDialog.jsx` 用信封式 postMessage 通信（`protocraft:ready/init/state/exports/export-failed`，payload:{project|images|message}）；多页面数据 `state.pages`（state.elements 恒为活动页引用，重赋值后必须 `syncActivePage()`）；合并组用 `el.groupId`（`14-groups.js`，选区自动扩展 `expandSelectionToGroups()`）；每页 PNG 经离屏 SVG 导出。节点数据 `data.protoData` 持久化工程草稿（防抖 500ms 上报）。
- `vendor/protocraft-ui/` 布局与 AI UI 图（第 4 轮）：工具栏移到画布下方常驻条 `#canvas-toolbar`；画布上方 `#pages-strip/#strip-items` 缩略图条（页面 SVG 快照 + AI 图 + 生成中占位 + 「+」加号）；`#ui-image-viewer` 全画布查看 AI 图（点击页面缩略图返回编辑）。新消息：iframe→父 `protocraft:request-image-edit`（当前页 dataUrl），父→iframe `protocraft:ui-images`（{images,pending,justFinished}）/`init` 附带 `{uiImages,pending}`。AI 生成走节点 `onGenerate(id,'editImage',{workflowId:WORKFLOWS.edit_image,input})`，完成由 UiPrototypeNode effect 把 `data.output.images` 追加进 `data.uiImages=[{id,url,label}]`（lastAppendRef 防重），生成期间 `data.uiGenPending={prompt,startedAt}`；对话框内嵌 NodeFormDialog（editImage 表单）提交即触发，对话框可关闭、生成归属节点。
- `vendor/protocraft-ui/` 渲染前后对比（第 5 轮）：`uiImages` 条目新增 `sourceUrl`（生成时 `task.input.images[0]`，经 `uiGenPending.sourceUrl` 带入），AI 图缩略图右上角对比图标仅在有 `sourceUrl` 时渲染（嵌套 button，strip click 委托先拦 `button[data-compare]` 再走查看模式，两模式互斥）。`#ui-compare-viewer` 对比视图：`#compare-stage`（pointerdown/move + setPointerCapture）拖动分界，`#compare-after-img` 用 `clip-path: inset(0 X% 0 0)` 裁剪，`#compare-divider` 白色竖线+⇄手柄跟随；frame 尺寸按 before 图 naturalWidth/Height 等比 fit（load once 后 `fitCompareFrame`+`setCompareRatio(0.5)`），函数在 13c-pages.js（`showUiCompare/hideUiCompare/setCompareRatio/fitCompareFrame/bindCompareEvents`），`clamp` 来自 03-utils.js。
- UI 原型生成表单参数记忆（第 5 轮修复）：「+」表单每次空白 → 现在预填 `lastParams('editImage')`。链路：`useLastParams`（configs/workspaces/<id>/last-params.json，按工作区×nodeType）→ Canvas `getLastParams` → `useDecoratedNodes` 注入 `data.getLastParams`（**注意：onGenerate/onUpdate 等回调都注入在 node.data，不在顶层 props**，UiPrototypeNode 曾误从 props 解构 onGenerate 导致生成从未发起）→ UiPrototypeNode 传 `initialEditParams` → Dialog 快照 `formInitialParams` → `NodeFormDialog` 新 prop `initialParams`（open effect 应用 prompt/model/aspect/size/plugin；提交仍走 handleGenerate 内 saveLastParams 回写，形成闭环）。Canvas 层 formState 也支持 `initialParams` 透传。
- UI 原型取消生成（第 6 轮）：缩略图条「生成中…」占位改为可点 button（`dataset.action='cancel'`，hover 变红+✕ 图标）→ 弹 `#modal-cancel-gen` 确认框（13c-pages.js bindStripEvents 内绑定：dismiss 关闭 / confirm → `postToHost('protocraft:request-cancel-generate')`）→ Dialog 监听后 `onCancelGenerateRef` → UiPrototypeNode `handleCancelGenerate` → `data.onCancelProcess(id)`（useNodeExecutions.handleCancelProcess：标记 aborted + stopWorkflow / abortController，立即置 status='cancelled'）→ 既有 effect 清 `uiGenPending` → Dialog 推 `protocraft:ui-images {pending:null}` → iframe 占位消失，晚到结果被画布中断机制丢弃。
- NodeFormDialog 提示词升级 tiptap（第 6 轮）：用户反馈「+」表单是 textarea 而节点本体是富文本。根因：EditImageNode 用 `TextVariableEditor`（包宿主 `@flow-spaces/ui` 的 `PromptTextEditor`，valueFormat html，@ 引用 #1/#2… 输入图），而 NodeFormDialog/NodeExecuteDialog 均用 AutoResizeTextarea。修复：①`editPromptToText`（R0/R1 旧关键字→#N 归一+HTML→纯文本）从 EditImageNode.jsx 上移到 utils/workflow.js 导出，两处共用 ②NodeFormDialog 提示词区换 TextVariableEditor（data={{}} 全可选链安全；references=表单输入图按提交顺序 [...referenceImages,...images] 映射 #1..#N；提交 merged 用 editPromptToText 转换）③lastParams 恢复纯文本时无 '<' 则 \n→<br>（tiptap 按 HTML 解析否则丢换行）。EditImageNode 的 promptToText import 已清（改用 editPromptToText）。workflow.test.js 因缺 @babel/standalone 在本机跑不了（环境问题）。
- UI 原型查看器操作条 + 对比穿透 + UI 徽标（第 7 轮）：①`#ui-image-viewer` 按钮区改 5 图标按钮（download 导出下载/import 导入画布/edit 编辑/compare 对比/delete 删除，02-state dom 对应 5 个新 id，原 `ui-image-viewer-open` 移除）；13c-pages.js 新函数 `downloadActiveUiImage`（a[download] 同源直下）/`importActiveUiImage`（createComponentElement('image')+el.src=图 URL+320 宽画布居中插入当前页）/`editActiveUiImage`（postToHost request-image-edit {image:http URL}）/`deleteActiveUiImage`（乐观删+postToHost protocraft:delete-ui-image {id}）。②AI 图缩略角标由对比按钮改「刷新」`button[data-refresh]`→`regenerateUiImage(id)`：条目有 prompt → postToHost protocraft:request-regenerate-ui-image {id}（Dialog 找条目→onRegenerateUiImage({id,url,sourceUrl,prompt,model})→Node `handleRegenerateUiImage`：pending 带 prompt/model/sourceUrl + onGenerate input {images:normalizeImageUrls([sourceUrl||url]),prompt,model:img.model||DEFAULT_MODEL}）；无 prompt（旧数据）→退化 request-image-edit {image:sourceUrl||url} 弹编辑表单。`uiImages` 条目现带 `prompt`/`model`（additions 从 uiGenPending 带入），Dialog request-image-edit 支持 http URL 直用（仅 data:image 才 uploadFile）。③对比/大图查看模式不再穿透选组件：两 viewer 上 pointerdown/move/up/click/dblclick/wheel/contextmenu 全 stopPropagation（bindStripEvents 内数组循环绑定）+ bindKeyboardEvents 开头 viewerActive 时仅放行 Escape。④生成传图默认盖 UI 徽标：`buildPageSvgString(page,includeAnnotations,opts)` opts.uiBadge 时右上角紫色 #7C3AED 圆角 rect+『UI PROTOTYPE』text（badgeW=max(96,canvasW*0.09)），`renderPageToDataUrl` 透传 opts；仅 requestImageEdit 传 {uiBadge:true}（导出到节点/缩略图不带）。⑤07a-render.js image 组件支持 el.src 真图渲染（clipPath rx 圆角+image href preserveAspectRatio slice），导入画布的 AI 图可见。
- UI 原型生成入口重构 + 文生 UI + 真·子页面模型（第 8 轮，含 11-22 二次返工）：**数据模型：page 增可选 `parentId`（string|null）**——顶级页显示在左侧「页面」列表（renderPagesList 只列 `!parentId`，名称后缀「+N子页」），子页面在**顶部缩略图条**内管理；层级可任意嵌套（子页下可再建孙页）。①缩略图条结构（renderPagesStrip）：段0 父页返回卡（活动页是子页时，data-action=`back-parent`→switchPage(父)）→ 活动页原型卡 → 段1.5 子页卡（`parentId===activePageId`：文生占位态/失败态/常规态）→ AI 图子页签 → 图生占位 → 段4「+」按钮（data-action=`add`→`addChildPage()` 在当前页下建空白子页，13b `addPage(null,{parentId})`：名 `${parent.name} · 子页 N`、沿用当前画布尺寸、不进左侧列表/重命名）→ 子页常规卡（data-action=`enter-child`→switchPage 进编辑，emerald 边+「子页」角标+stripBuildSvgThumb 缩略图+✕ 删除按钮 data-action=`delete-child`→deletePage 级联删）。②生成入口在底部工具栏主工具组内部：`#ai-gen-wrap`（eraser 后带分隔线）内 `#btn-ai-gen` 渐变按钮点开 `#ai-gen-menu` 两菜单项 data-ai-gen="image"（→ `openGenOptsDialog()` 原图生 UI 流程不变）/"text"（→ `openTextUiDialog()`）。③文生 UI 链路（结果落**新子页面**，不动当前页）：`#modal-text-ui` 弹窗 textarea 输入需求（keydown stopPropagation 防穿透画布快捷键，Ctrl/Cmd+Enter 提交，Esc/遮罩/✕ 关闭）→ 13c `runTextToUi(text)`：先建占位子页 `{id,name:'文生 UI 中…',parentId:当前页,沿用画布尺寸,elements:[]}` 入 state.pages → `state.textUiPending={parentId,childId,text,startedAt,error?}`（02-state.js 声明，运行态不入历史）→ strip 出现 fuchsia 虚线占位卡（data-action=`cancel-text-ui`→removeTextUiChildPage() 删子页+清 pending，晚到结果因 `textUiPending!==pending` 丢弃）→ 15-host-bridge `requestTextToUi(pageId,text,canvasW,canvasH)`（`protocraft:request-text-to-ui`，300s）→ UiPrototypeDialog.jsx 分支：uiTextAgentConfigId 校验 + prompt=uiTextUserPrompt 模板+画布尺寸行+需求描述 → agent_run（maxTokens 16384）→ extractJsonFromText → `protocraft:text-ui-result` → 成功：`child.name=data.title.slice(0,24)||'文生页面'`、`applyUiAnalysisToPage(child.id,data)`（写非活动页安全）、switchPage(child) 自动进入新子页；失败：child.name='文生失败'、pending.error 置上、占位卡转红色（data-action=`retry-text-ui` 用原描述重跑复用同一子页 + `dismiss-text-ui` ✕ 删子页）。④deletePage 级联删除（13b）：doomed Set 逐层收集后代；顶级页至少一页按 `!parentId` 计数；活动页被删优先退回父页否则首个顶级页；textUiPending.childId 被连带删时清 pending；toast 含子页数。⑤15-host-bridge exportProjectData/importProjectData pages 白名单加 `parentId:p.parentId||null`（v2 序列化兼容，undo/redo 因 pushHistory 快照 JSON 全字段天然支持）。⑥agent 预设三件套：constants.js `UI_TEXT_AGENT_INIT_NAME='文生 UI 设计师'`/`UI_TEXT_SYSTEM_PROMPT`（BBox 同款 {title,elements[]} schema）/`UI_TEXT_USER_PROMPT`；settings.js 增 `uiTextAgentConfigId/uiTextAgentName/uiTextUserPrompt`；SettingsDialog.jsx configureUiTextAgent/resetUiTextAgent + 「文生 UI AI」区块（BBox 后）⑦刷新改表单（11-22 三改）：缩略图角标「刷新」不再直跑——Dialog `request-regenerate-ui-image` 分支改用 NodeFormDialog（editImage）重开图生图表单，预填该图上次参数（`setFormInitialImages(formImages||[sourceUrl||url])`+prompt/model/plugin，formPageIdRef=img.pageId 归属不变），确认走 `onGenerateImage`；已删除 `onRegenerateUiImage` prop/ref 与 Node `handleRegenerateUiImage` 直跑链路（第 7 轮②所述直跑机制废弃；无 prompt 旧图仍退化 request-image-edit）⑧移除 UI 徽标（11-22 三改）：`buildPageSvgString(page,includeAnnotations)` 与 `renderPageToDataUrl(page,scale,includeAnnotations)` 删除 uiBadge/opts 参数与整个徽标绘制块（第 7 轮④机制废弃，requestImageEdit 不再传 {uiBadge:true}），发给图生图的页面原型图为干净画面。
- `vendor/depth-anything-web/` — 深度/放大/压缩本地推理引擎（原独立 Vite 项目整体迁入：`src/` 源码 + `vite.config.js`；根 `index.html` 引 `/src/main.js` 是 dev 入口，运行用 `dist/index.html`）。宿主端 `utils/depth-anything-bridge.js` 建隐藏 iframe 单例加载 dist，`daw:*` 同源 postMessage（协议 `src/host-bridge.js`：父→iframe `daw:ping` / `daw:process{taskId,task:'depth'|'upscale'|'compress',images:[{dataUrl,fileName}],params}`；回 `daw:ready` / `daw:progress` / `daw:done` / `daw:error`）；推理全在 iframe 内 Web Worker：depth=onnx-community/depth-anything-v2-{small,base,large}、upscale=swin2SR、compress=jsquash。引擎三节点 ipEnhance/ipCompress/depthExtract 共用（组件 `components/nodes/DepthEngineNode.jsx`，入口 `useNodeExecutions.handleDepthEngine`；完整三标签版对话框 `components/DepthEngineDialog.jsx`）。重建：目录内 `npm install && npm run build`（vite 插件把 ORT wasm 拷到 `dist/ort/`、jsquash codec wasm 拷到 `dist/codecs/`）。**注意：dist 未入库也未进 app.json 运行清单（pack.mjs 本意 dist 作 runtime files 分发）——当前仓库状态 GitHub 安装后引擎 iframe 会 404，需先在安装环境构建或补交 dist**。
- `spine/` + `vendor/spine/` — Spine 编辑核心、宿主 React UI 与本地 PixiJS/pixi-spine/JSZip 固定版本 dist，无独立构建步骤。
- `vendor/painterro.min.js` — 图片编辑器，loadVendor + esmSuffix 转 ESM。
- `vendor/fabric.min.js` / `browser-image-compression.js` — `(0,eval)` 全局求值。
- `vendor/{gifenc,gifuct-js,image-q,jszip}.js` — 图像处理，Blob URL dynamic import。
- `vendor/fast-image-sequence/` — 历史遗留 dist，当前帧播放器不再引用；播放由 `FrameSequencePlayer.jsx` 直接完成。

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


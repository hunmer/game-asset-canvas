# 画布节点与素材功能

[返回交接索引](README.md)

新增类型按 [如何创建画布节点](../docs/如何创建画布节点.md) 操作。下方清单保留迁移时的记录，存储约定见 [画布状态与约束](handoff-canvas-state.md)。

## 素材库文本与 Agent 引用

- `components/AssetLibrary.jsx` / `hooks/useAssetLibrary.js` 支持图片与 `.md` / `.txt` 上传（含空 MIME / 大写扩展名），文本原文随 `type/mimeType/text` 持久化；文本卡支持预览与管理，图片选择、画布图片插入和图片拖拽仅处理图片。
- `utils/asset-library.js` 统一素材类型与文本读取；`services/canvas.js` 的整库导入保存保留文本字段和空文档。
- Agent 默认读取当前激活工作区：`list_asset_categories` → `list_assets` / `find_asset_by_name`（元数据，不含正文）→ `get_asset`（正文、来源 `reference`、`nodeTemplate`）。将模板直接交给 `add_node` / `add_nodes` 创建文字或图片展示节点，再连到下游；图生图也可用素材 URL 设置 `data.uploadedImages`。
- 节点以 `data.assetReferences` 记录工作区、分类和素材 ID，引用内容为创建时快照。缺失正文的旧文本素材返回 URL 和空模板，需读取原文件或重新上传后创建。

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

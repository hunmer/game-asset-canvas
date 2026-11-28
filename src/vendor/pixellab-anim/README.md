# Pixellab Template Motion 复刻

## 交付物

- **`pixellab-anim-preview.html`**（约 5.8 MB，单文件）—— 双击即可在浏览器打开，零依赖、无需联网。
  完整复刻 https://www.pixellab.ai/create-character/06ebaee5-.../add-animation 页面
  "Template motion" 区域的动作选择与播放体验。

## 复刻内容

- **85 个 mannequin 动作**（49 个官方 API 动作 + 36 个自制动作），含 label / category / group / description 元数据，
  官方动作分组与原站一致（Walking / Running / Idle / Jumping / Punching / Kicking / Reactions 等），
  自制动作归入 Custom 组（Emotes / Celebration / Weapons / BattleStates / Explore）
- **85 条中文动作描述**（`motions-meta.json` 的 `description` 字段）：左侧列表项两行截断展示，
  右侧预览区同步显示当前动作名与完整描述
- **85 张动作缩略图**（`thumbs/<动作id>.png`，中间帧 south 视角渲染，由 `gen-thumbs.cjs` 无头生成后内嵌）：
  左侧动作列表每项 44×44 缩略图展示，主体取景大小一致
- **批量导出**：页面 header 左侧是导出队列——列表末尾的加号占位把当前动作加入队列
  （记录加入时的朝向；重复添加闪烁提示），缩略图右上角 hover 出现 × 可移除；
  队列数量超过 1 时 header 右侧出现「导出全部」按钮，打开的导出对话框切换为批量模式
  （标题/描述均为复数文案，五个导出操作逐动作顺序执行，完成后自动恢复原动作、帧、旋转与播放状态）。
  方向图批量取中间帧，缺方向的动作会被汇总提示并跳过；中英文文案随语言切换。
  交付方式为「末尾统一交付」：**下载**把全部产物打进一个 `pixellab-anim-batch-<N>.zip`
  （fflate zipSync，绕开浏览器对 iframe 多文件自动下载的拦截）；**导入到画布**合并成一条
  `pixellab-anim:export` 消息（`batch:true, motions:N, files:[全部]`），画布端一次上传全部 PNG/视频
  写入节点产出——两条路径都不会再出现「批量只得到一张」
- **队列缩略图可点击**：点击 header 队列项切换到该动作（含入队时的朝向），左侧动作列表与
  方向按钮高亮实时同步（跨分类页自动切页；`dir-btn` 以 `data-dir` 属性定位，不受语言影响）
- **选择持久化（宿主嵌入协议）**：嵌入宿主 iframe 时，动作/朝向/自由旋转/相机高度的每次变化
  （loadAnim、滑杆 input、boot 恢复后）向父页面 postMessage
  `pixellab-anim:selection` `{animId, dir, label, rotation, cameraHeight}`（批量导出执行期间静默）；
  宿主（PixellabAnimDialog）300 ms 防抖回调节点写 `data.animState`，重开对话框时
  `buildPixellabAnimUrl(selection)` 以查询参数 `?anim=&dir=&rot=&cam=` 传回，播放器 boot 时恢复
  （滑杆初值/数值标签/列表高亮一并同步，非法参数静默回退默认）
- **8 个朝向**：South / South-East / East / North-East / North / North-West / West / South-West
  （85 动作 × 8 方向 = 680 份骨架数据，9760 帧）
- **分类筛选**：All / Movement / Combat / Interactions
- **播放器**：8 fps 循环播放（125 ms/帧，与源站一致）、播放/暂停、帧滑块、帧号 x/y
- **3D 渲染**：算法逐行照搬源站 bundle（chunk 2515 模块 33765）：
  - `mannequin.fbx` 紫色 #b6a9ff stand-in 身体（内嵌 base64）
  - 18 关节 → FBX 骨骼的对齐驱动（增量四元数 `setFromUnitVectors` + 根部 `makeBasis` 旋转）
  - 正交相机自动取景（1.22× 包围盒、20° 俯角）
  - 灯光：hemisphere(#e8e4ff, #1a2233, 1.6) + directional(2.2)
- **配色**：按原站 getComputedStyle 实测值（底 #1a202c、teal 选中态、pink 引擎徽章、Inter 字体）

## 数据来源（API）

```
GET https://api.pixellab.ai/skeleton-animation-preview
    ?character_id=06ebaee5-f5a0-4c99-b931-5900ce503aaf
    &template=mannequin
    &animation=<motion-id>
    &view=low-top-down
    &direction=<south|south-east|east|north-east|north|north-west|west|south-west>
Authorization: Bearer <JWT>
```

响应：`{camera_tilt, rest[18 关节], frame_count, frames[{frame_index, joints[18]}]}`
关节：NOSE / NECK / 双侧 SHOULDER·ELBOW·ARM·HIP·KNEE·LEG / 双眼双耳。

## 目录

| 路径 | 说明 |
|---|---|
| `pixellab-anim-preview.html` | 最终单文件交付物 |
| `data/*.json` | 680 份骨架数据（`<motion>.json`=south，`<motion>.<dir>.json`=其他方向） |
| `motions-meta.json` | 85 个动作的 value/label/category/group/description 元数据（官方源自 bundle 解析，description 为中文动作描述） |
| `thumbs/*.png` | 85 张动作缩略图（中间帧渲染，gen-thumbs.cjs 生成，build.cjs 内嵌） |
| `mannequin.fbx` | 站点预览身体模型（原样下载） |
| `app/*.js` + `template.html` + `build.cjs` + `vendor/` | 复刻页源码与构建脚本（`app/` 为原 app.js 按功能拆分的 15 个片段，build.cjs 按文件名顺序拼回单一 IIFE；three r128 + FBXLoader 内嵌） |
| `gen-thumbs.cjs` | 缩略图无头批量生成（playwright + 本机 Chrome，`NODE_PATH=<全局node_modules> node gen-thumbs.cjs`） |
| `ego-scripts/` | 抓取/验证脚本（ego-browser） |
| `js/` | 逆向用的站点 bundle |

## 自制动作（程序化生成，synth-*.mjs）

| 动作 id | 帧数 | 生成器 | 说明 |
|---|---|---|---|
| wave-hello | 24 | synth-wave.mjs | 挥手问候：抬臂+弯肘+绕上臂轴摆手，躯干反相 0.9° |
| head-shake | 16 | synth-motions.mjs | 摇头：头部绕颈 y 轴 ±22°，2.5 周期渐入出 |
| bow | 28 | synth-motions.mjs | 鞠躬：躯干绕髋前倾 40°+微低头，深鞠→浅鞠两次 |
| cheer-jump | 32 | synth-motions.mjs | 欢呼跳：两周期（下蹲蓄力→V 举臂抛物线跳→落地缓冲），真弯腿（髋降多膝降少踝不动） |
| taichi-cloud-hands | 40 | synth-motions.mjs | 太极云手：双腕体前反相画斜圆 + 二段 IK 保骨长 + 重心左右移 + 躯干微倾 |

生成方式：node synth-motions.mjs && node build.cjs（会重写 data/*.json 与 motions-meta.json 的 Custom 项）。

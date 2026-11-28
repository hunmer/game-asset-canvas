# Handoff: 快速根据图片或文本描述创建 PixelFX 商店特效

> **目标场景**：下一位 Agent 接手后，能够根据用户提供的**参考图片（精灵序列图/概念图）**或**文本描述**，快速高质量地编写独立特效模块、完成「渲染—肉眼审图—迭代精修—自动化校验」闭环，并将其注册到 PixelFX Editor 的商店列表中立即可用。

---

## 1. 当前会话进展与工作区状态

- **仓库根目录**：`E:\pixelfx`
- **已完成任务**：参考用户上传的 6 帧赛璐珞火柱精灵条，迭代 5 轮完成并注册了 `fire/inferno-pillar`（烈焰火柱），后按用户反馈将前半段改为与结尾熄灭镜像对称的「裂地 → 小火苗 → 细火尖 → 膨胀成宽火柱 → 咆哮 → 收束熄灭」全过程（`3.0 s / 30 fps`）。
- **已修改 / 新增的商店文件**：
  - `E:\pixelfx\editor\public\store\fx\inferno-pillar.js`（新建特效）
  - `E:\pixelfx\editor\public\store\element-pack.json`（已注册 `fire` 分类与 `fire/inferno-pillar`）
- **未污染核心库**：`E:\pixelfx\src\fx\` 保持干净，未放入临时草稿。
- **可复用的本地渲染与校验脚本**（位于 scratch 目录，可直接拿来测试任何商店特效）：
  - `C:\Users\Administrator\.gemini\antigravity\brain\37711fbc-8622-4a22-895d-a97b4a70fc0c\scratch\test_store_fx.mjs`
  - 最终渲染预览表参考：`C:\Users\Administrator\.gemini\antigravity\brain\37711fbc-8622-4a22-895d-a97b4a70fc0c\scratch\out\contact_v5.png`

---

## 2. Suggested Skills & Mandatory References

下一位 Agent 开始新特效前，建议优先加载 / 阅读以下资料（不要重复抄写，按需查阅）：

- **Skill（项目内核心规范）**：`E:\pixelfx\skills\pixelfx\SKILL.md` — PixelFX 创作心法（Draft → Render → Look → Refine 闭环、常见画面问题速查表）。
- **核心契约文档**：`E:\pixelfx\docs\AUTHORING.md` — Painter API、Simulated (`create(o)`) vs Pure (`draw(p, t, o)`)、本地坐标与质量红线。
- **商店加载器实现**：
  - `E:\pixelfx\editor\src\engine\storeLoader.ts` — 商店清单结构（`StoreManifest`）与模块 ESM 重写规则。
  - `E:\pixelfx\editor\src\store\storeSources.ts` — 编辑器默认自动加载的内置商店源（`DEFAULT_STORE_SOURCES`）。
- **Core 导出索引**：`E:\pixelfx\src\core\index.js` — 商店特效唯一允许导入的 API 集合。

---

## 3. 商店特效的硬性契约（避坑必看）

1. **导入路径必须写 `"pixelfx"`**：
   - `import { Rng, fit, clamp, ... } from "pixelfx";`
   - 编辑器运行时通过 `storeLoader.ts` 中的 `CORE_SPECIFIER_RE` 将 `"pixelfx"` 重写为内存 ESM Bridge Blob URL。
   - **禁止**从 `../../core/index.js` 或 `src/fx/*/_lib.js` 相对导入（后者在浏览器商店环境下无法解析，所有辅助函数必须内联在单个 `.js` 文件内）。
2. **仅使用 `src/core/index.js` 导出的符号**：常用如 `Rng, rand, rng, fit, clamp, lerp, seg, smooth, bump, ease, noise, noise2, fbm, loopNoise, tileFbm, TAU, WHITE, PAL, hex, rgb, mix, scale, Particles, Bits, Lights, P, PF, B, sparkle, flare, band, crystal`。
3. **单文件自包含 + 编辑器参数面板（`meta.schema`）**：
   - `meta.options` 必须支持 `palette`（暗到亮 hex 数组，代码里用 `fit(o.palette, N)` 适配任意长度，保证编辑器换色可用）和 `seed`（禁用 `Math.random()`）。
   - `meta.schema` 为可调参数提供中文 `label`、`group`（如 `"颜色"` / `"形态"` / `"粒子"` / `"运动"`）、`min` / `max` / `step` / `unit`，编辑器 Inspector 会自动生成控件。
   - 禁止使用保留字段名作为 option：`x`, `y`, `flip`, `angle`, `light`。
4. **单次特效 vs 循环特效**：
   - **单次特效（`loop: false`）**：推荐 `export function create(o)`（带粒子/物理状态），**必须在 `t = meta.duration` 时完全清空（`endPx = 0`）**。
   - **循环特效（`loop: true`）**：推荐纯函数 `export function draw(p, t, o)`（基于相位 `ph = (t % D) / D`），首尾无缝衔接。

---

## 4. 快速创建并注册商店特效的 6 步工作流

### Step 1：拆解需求（图片或文本 → 1 句话美术指导 + 时序表）
- **若给参考图片**：先拆解关键要素：
  1. 画面宽高比与主体轮廓（如宽柱 vs 细束、对称 vs 方向性、锚点 `origin` 在脚底 `y = 0` 还是中心）。
  2. 色彩层级与渲染风格（赛璐珞硬阶 vs 柔光粒子、高光核/中间层/暗边缘、是否需要暗色碎块压在亮核前制造对比）。
  3. 关键阶段与节奏（起手蓄力/升起 → 爆发/高潮 → 维持/循环 → 收束/残余消散）。
- **若给文本描述**：先写 1 句话定调（主体 + 运动方式 + 色板 + 时长），再查阅 `node tools/list.mjs <关键词>` 看内置库相近特效可借鉴哪些参数与层次。

### Step 2：选型与编写初稿到 `editor/public/store/fx/<kebab-name>.js`
- 直接写到 `E:\pixelfx\editor\public\store\fx\<name>.js`（不要动 `src/fx/`）。
- 参考现有商店特效模板：
  - 纯函数循环型：`editor/public/store/fx/plasma-helix.js`
  - 纯函数单次型：`editor/public/store/fx/sakura-burst.js`
  - 完整模拟 + 分层像素着色单次型：`editor/public/store/fx/inferno-pillar.js`
- **性能注意**：像素级循环（如柱体/火焰/光束）内避免多层 `fbm(octaves=3+)` 与内层嵌套遍历，优先预计算轮廓边界或使用 2-octave `noise2`，目标平均单帧 `< 2 ms`。

### Step 3：用独立脚本渲染预览表 + 自动校验（无需改 `src/fx/`）
运行可复用的验证脚本（与 `storeLoader.ts` 使用相同的 `"pixelfx"` 重写逻辑）：

```powershell
node "C:/Users/Administrator/.gemini/antigravity/brain/37711fbc-8622-4a22-895d-a97b4a70fc0c/scratch/test_store_fx.mjs" `
  "E:/pixelfx/editor/public/store/fx/<name>.js" `
  "C:/Users/Administrator/.gemini/antigravity/brain/37711fbc-8622-4a22-895d-a97b4a70fc0c/scratch/out" `
  v1
```

该脚本一步输出：
- 24 帧 `zoom=2` 的高清 Contact Sheet（`contact_v1.png`）
- 越界检测（`spill`、`spillLight`、`bounds`）
- 结尾清空检测（`endPx`）
- 帧耗时统计（`avg` / `max` ms）
- 确定性比对（两次独立运行逐像素比对）与 `PAL.ice` 换色验证

> 注：如果新会话无法访问上述 scratch 路径，可在 `%TEMP%` 重新创建一个约 80 行的同名脚本：读取目标 `.js`，用 `CORE_SPECIFIER_RE` 将 `"pixelfx"` 替换为 `"file:///E:/pixelfx/src/core/index.js"` 后经 `data:text/javascript;base64,...` 动态 `import()`，再调用 `file:///E:/pixelfx/tools/lib/fxlib.mjs` 的 `renderFrames` / `contactSheet` / `save`。

### Step 4：肉眼审图 → 至少 2~3 轮迭代精修
- 用 `read_file` 打开 `contact_v1.png`，与参考图/预期逐帧对比，优先修最显眼的问题（常见雷区：硬平顶边界、第 0 帧生硬椭圆、过强 `p.glow` 洗白内部明暗层次、收尾突变跳帧、粒子/光晕溢出画布）。
- 每修一轮重新渲染为 `v2` / `v3` 并看图确认，直到达到：`spill=0`、`spillLight=0`、`endPx=0`、`avg < 2 ms`、`deterministic=true`。

### Step 5：注册到商店清单 JSON
编辑器默认自动加载两个内置清单（见 `editor/src/store/storeSources.ts`）：
- `E:\pixelfx\editor\public\store\element-pack.json`（元素实验包：火/能量/花瓣等自然与元素系）
- `E:\pixelfx\editor\public\store\neon-pack.json`（霓虹与星辰包：赛博/霓虹/星际系）

在对应 JSON 中：
1. 若需要新分类，在 `categories` 中添加：
   ```json
   { "id": "<cat>", "name": "<cat>", "label": "中文分类名", "blurb": "简短说明" }
   ```
2. 在 `effects` 中注册条目：
   ```json
   {
     "id": "<cat>/<name>",
     "cat": "<cat>",
     "name": "中文特效名",
     "url": "./fx/<name>.js",
     "author": "PixelFX Lab"
   }
   ```
- 若要新建独立主题商店包（如 `editor/public/store/<pack>.json`），除了创建该 JSON，还需视用户需求决定是否把它加入 `editor/src/store/storeSources.ts` 的 `DEFAULT_STORE_SOURCES`（或在编辑器商店弹窗中通过 `/store/<pack>.json` 手动添加源）。

### Step 6：最终核对
1. 确认 JSON 语法有效且清单中所有 `url` 指向的 `./fx/*.js` 文件均存在。
2. 确认无 `Math.random`、换色正常、画布无越界、单次特效结束清空。
3. 运行 `git status --short editor/public/store src/fx` 确认只改动了预期文件。

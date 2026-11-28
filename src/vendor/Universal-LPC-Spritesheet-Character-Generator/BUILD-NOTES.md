# Universal LPC Spritesheet Character Generator（vendored 精简版）

上游：https://github.com/liberatedpixelcup/Universal-LPC-Spritesheet-Character-Generator
来源 commit：04140673ec02906f8233523639733c83690df750（浅克隆）

## 素材库下载记录（2026-11-29）

- `spritesheets/` 自上游 master `86a3719ee4a7e2e9fb27c7c152e29a741d3e930a` 浅克隆拷贝（367M / 88,114 png）。
- 该 commit 与来源 commit 0414067 之间仅 6 个提交且均未触及 `spritesheets/`（GitHub compare API 核对），素材内容与 metadata 构建时一致。
- 校验：与上游克隆 `diff -rq` 全树零差异；`node tools/scan-variants.mjs` 重生成 `assets/variants-map.js` 与既有文件字节一致（125 个变体 item）。
- 注意：metadata 里的动画名与 png 目录名有意不同（`combat`→`combat_idle`、`1h_slash`→`backslash`、`watering` 复用 thrust 行，见上游 `sources/state/constants.ts` ANIMATIONS 表）；部分 bodytype 目录被 metadata 超集声明（如 zombie 的 walk 为变体目录），均属上游固有形态，非拷贝缺失。

## 本目录内容

自研精简版角色工坊（不复用上游 Mithril UI），仅取上游的**素材库与数据**：

- `index.html` — 自研单文件工坊（面包屑选件 / 体型 / 肤色调色 / 动画预览 / zPos 图层叠加合成 / 导出 PNG / postMessage 回传画布 / 「📦 素材库」分类下载对话框）
- `assets/item-metadata-Dsv7kCpD.js` — 657 个部件条目（名称/路径/动画/调色板声明），上游 Vite 构建产物
- `assets/layers-metadata-BtQjEo6A.js` — 每部件各 layer 的 zPos 与体型目录映射，上游构建产物
- `assets/palette-metadata-BXTIzKrQ.js` — LPC 调色板（6 档色阶 hex），上游构建产物
- `assets/variants-map.js` — 125 个 png 变体 item 元数据（`node tools/scan-variants.mjs` 扫描 spritesheets 生成：这些 item 的动画 png 在变体子目录下，如 buckles/walk/{bronze,gold,iron,silver}.png）
- `assets/file-counts.js` — 21 分类文件数汇总 + 每分类探测文件 + 上游 pin SHA（`node tools/scan-files.mjs` 生成）
- `assets/file-list-<分类>.js`（21 个）— 每分类完整相对路径清单（下载对话框按需 dynamic import）
- `assets/rolldown-runtime-COiEfhsA.js` — 上述 metadata 的运行时依赖
- `LICENSE` — LPC 素材协议（CC/GPL，使用产出需署名）
- ~~`spritesheets/`~~ — **已物理迁移至数据目录 `data/lpc-spritesheets/`**（见下节）；源码目录不再保存 367M 素材

## 素材库迁移至数据目录 + 下载对话框（2026-11-29）

素材 PNG 属运行时数据而非源码，88k 文件留在 `src/` 会污染仓库（虽已 gitignore，但目录结构/编辑器索引/拷贝成本都在）。迁移方案：

- **物理迁移**：`src/vendor/.../spritesheets/` → `<项目根>/data/lpc-spritesheets/`（`mv`，88,114 文件 / 367M，内部结构 `<分类>/…` 原样；`.gitignore` 忽略 `data/`，`pack.mjs` SKIP_NAMES 跳过 `data` 目录 → 不进 files.json 安装清单）。
- **加载路径改写**（index.html `loadPng`）：逻辑路径 `spritesheets/X` 按序解析——① 数据目录：宿主 miniapp API `AgentSpaces.dataFileUrl('lpc-spritesheets/X')`（同源、query token，工坊 iframe 经 `window.parent` 链取宿主窗口的 `window.AgentSpaces`；React miniapp 渲染在宿主 window、与 iframe 同源）；② 回退：GitHub raw `https://raw.githubusercontent.com/…/<pin SHA>/spritesheets/X`（crossOrigin=anonymous，raw 带 ACAO:*，画布不污染可 toDataURL 导出；已抽查多分类与本地字节一致）。分类级 `presence`（HEAD 探测）为 'no' 时跳过 ①省 404。imgCache 键 = 逻辑路径。
- **「📦 素材库」对话框**（顶栏按钮，`#dlPanel` 模态）：21 分类列表（中文名/文件数/本地存在探测/进度条/速度/失败重试），下载全部未完成 + 并发数选择（默认 12，localStorage `lpc_dl_conc_v1`）；进度记录 localStorage `lpc_dl_state_v1`，显示状态以数据目录 HEAD 探测为准（与记录矛盾显示「数据目录缺失/部分 N/M」）。
- **下载引擎**：分类间串行队列 + 分类内 N 并发 worker；`fetch(GitHub raw)→arrayBuffer→AgentSpaces.saveDataFile('lpc-spritesheets/<file>')` 落盘数据目录；每文件 3 次重试（500ms 递增退避）；失败收集为「重试失败」子集；完成分类清 imgCache/recolorCache 并刷新预览/列表。
- **清单生成**：`node tools/scan-files.mjs`（扫 `data/lpc-spritesheets/`，回退本目录 `spritesheets/`，`--src` 可指定）产出 `assets/file-counts.js` + `assets/file-list-<分类>.js`；随源码进 files.json（约 5.9M），供下载对话框与 GitHub 安装后的分类补全。
- data 目录探测/写入走宿主服务端：`GET/PUT /api/mini-apps/{id}/data/content`、`GET /api/mini-apps/{id}/data/file?path=…&token=…`（png 在 MIME 白名单），写盘 `writeFileSync` 到 `<项目根>/data/<rel>`（服务端防穿越）。


## 构建/再生成方式

metadata 三个 js 由上游 `npx vite build` 产出（commit 见上）；如上游更新需重新构建后替换同名文件，并同步 index.html 里的哈希文件名。
variants-map.js 重生成：spritesheets 有变动时跑 `node tools/scan-variants.mjs`（扫 LAYERS×动画×体型目录的变体子目录，取交集为 options）。
file-counts.js / file-list-*.js 重生成：素材树有变动时跑 `node tools/scan-files.mjs`（默认扫 `data/lpc-spritesheets/`；新装环境需先把 spritesheets 放进数据目录或 `--src` 指定），并把新 pin SHA 同步进 `tools/scan-files.mjs` 的 SHA 常量与 index.html 的 `GH_RAW_BASE`（后者由 file-counts 的 SPRITESHEETS_SHA 推导，只需改 scan-files）。

## 集成协议（iframe → 父 postMessage，targetOrigin '*'）

- `lpc-workshop:ready { width, height }`
- `lpc-workshop:export { dataUrl, width, height }` — 完整精灵表 PNG（全部动画纵拼，宽=最大动画宽）

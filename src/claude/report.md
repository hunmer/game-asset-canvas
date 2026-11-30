# 代码自检报告（init-project 2026-11-29）

> 四组自检：结构与职责 / 重复 / 可读性 / 可复用性。证据口径全部为**实测**（grep / wc -l / node --test），不采信任何文档宣称。基线：HEAD=6e03fb8，非 vendor 代码文件 348 个（含 4 个 Godot 示例残留 + 3 个 .py），JS/JSX/MJS/CJS 342 个，测试文件 67 个（.test.js/.test.mjs）。

## 一、结构与职责

| # | 结论 | 证据 |
|---|------|------|
| ✓ | utils 层零 React 依赖，纯函数层干净 | `grep -l "from 'react" src/utils/*.js src/utils/image-ops/*.js` → 0 命中 |
| ✓ | services 层不反向依赖 UI 层 | `grep -rn "components/" src/services/*.js src/services/lib/*.cjs` → 仅 1 处注释（tessera-studio.js:13 说明数据流向） |
| ✓ | 分层与 src/CLAUDE.md 宣称一致（编排→hooks→utils→components 展示） | feature_map 全量归类后 c-canvas/c-nodes/c-exec 三层特征文件互不越界 |
| ⚠ | 「Canvas.jsx 只做编排」处于边缘 | Canvas.jsx 2622 行、27 个 useState、8 个 useEffect——仍是最大单文件，但状态确已下放 hooks（31 个） |
| ⚠ | 节点类型双注册表需人工同步 | `src/utils/constants.js`（NODE_TYPES 单一数据源，1153 行）与 `src/api/constants.js`（VALID_NODE_TYPES 39 项）是两份手工维护的清单；六库合一时曾发生 45→39 漏同步（见 handoff.md 2026-11-29 条目） |

**建议**：① Canvas.jsx 拆出对话框装配区（CanvasOverlayDialogs 已开头，可继续下沉）；② 考虑让 api/constants.js 从 utils/constants.js 派生或加一致性测试。

## 二、重复

| # | 结论 | 证据 |
|---|------|------|
| ⚠ | Node↔Dialog 成对模式是最大模板重复 | 16 个工具型功能各持 `XxxNode.jsx` + `XxxDialog.jsx` 两件（52 个 Dialog 组件中占 31），骨架高度同构：iframe/host 加载 + 参数表单 + 确认执行 |
| ⚠ | 5 个 PickerDialog 骨架重复 | CanvasNodePicker / NodeOutputPicker / AssetLibraryPicker / PromptPicker / ConnectionTargetDialog 都是「搜索 + 列表 + 选中回填」三件套 |
| ✓ | 无 script loader 重复 | `grep loadScript` → 0 命中 |
| ✓ | 视频播放已统一 | VideoResult.jsx 被 5 处复用（11-29 重构成果，handoff.md 有记录） |
| ✓ | iframe 桥无重复实现 | 仅 depth-anything-bridge.js 一个 message 桥；tb/lpc/pixellab 各走专属协议封装 |

**建议**：抽 `VendorToolDialog` 基座（iframe host + 参数面板 + 执行按钮三槽），16 个工具 Dialog 预计可省 30–40% 代码。

## 三、可读性

| # | 结论 | 证据 |
|---|------|------|
| ⚠ | 巨文件 5 个，其中 2 个建议拆分 | 实测 Top：Canvas.jsx 2622 / HistoryTab.jsx 1314 / api.js 1269 / constants.js 1153 / pixel-downscale.js 1111 行；HistoryTab（历史/分组/版本切换）职责过多最该拆 |
| ✓ | 零 TODO/FIXME 残留 | `grep TODO\|FIXME` → 0 |
| ✓ | 调试日志受控 | 非测试 console.log 17 处（其中含 [CanvasStateUpdate] 协议日志，属设计内） |
| ✓ | 命名一致性强 | hooks 一律 use*；对话框一律 *Dialog；vendor 协议一律 `xxx:` 前缀（pal:/sst:/adn:/daw:/tessera:） |
| ✓ | 模块级中文职责注释普遍存在 | 如 useImportImagesPicker.js / processing-controllers.js / tb-workshop.js 头部均有「是什么+被谁复用」注释 |

## 四、可复用性

| # | 结论 | 证据 |
|---|------|------|
| ✓ | 节点公共件复用率高 | NodeShell/NodeHandles/ParamField/NodeHoverMenu 被 42+ 节点组件共用（feature_map c-nodes 55 文件支撑） |
| ✓ | 本地 Python 程序工厂已抽象 | services/lib/local-python-program.cjs + LocalProgramSetup.jsx 被 tessera / pixel-atlas / anime-denoise 三工具复用 |
| ✓ | 双入口共享逻辑已抽取 | useImportImagesPicker（Toolbar 与右键菜单复用，文件头注释明示） |
| ✓ | 图像算子统一进 image-ops（11 文件），未散落各节点 |
| ⚠ | 测试在「独立克隆」场景必挂 17/304 | `node --test` 全量：304 用例，286 过，17 挂。逐一定性：4 个文件缺宿主包 `@dagrejs/dagre`；5 个文件缺 `@babel/standalone`；3 个文件直接读宿主仓源码（`../../../../../../apps/web/.../react-renderer.tsx`、`packages/web/.../prompt-text-editor.tsx` 相对穿越）；1 个文件用 `mock.module`（需实验旗标）。全部是环境性失败而非逻辑失败，但 README 明示本项目从模板商店独立安装——装完跑测试必红 |
| ✓ | 索引覆盖完整 | feature_map.py check：348/348 代码文件归类（100%），vendor 27 应用另有 942 运行时文件 + 317 开发文件入 vendored 表 |

**建议**：给读宿主文件的测试加存在性守卫（host 文件缺失即 skip），并把 @dagrejs/dagre / @babel/standalone 缺失降级为 skip 而非 fail。

## 附：本次索引产出

- `docs/feature_map.json` + `docs/feature_map.html`（17 类 79 特性，348/348，check ✓）
- 根级 `CLAUDE.md`（新建，仓库根索引）
- `src/CLAUDE.md` 扫描状态更新；`src/claude/changelog.md` 新增条目
- 发现但未处理：`src/python/__pycache__/pixel_atlas.cpython-312.pyc` 误提交（建议删除 + gitignore `__pycache__`）

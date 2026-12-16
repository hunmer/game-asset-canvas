# 精灵工作台（sprite-sheet-studio）交接文档

> 2026-12-16 交付。桌面原型（`C:\Users\Administrator\Desktop\新建文件夹\app.tsx` 1289 行）封装为
> vendor 独立应用 + 画布节点 `spriteStudio`（面板「生成」分区，🤸 精灵工作台）。
> 本文档供后续 agent 维护此 vendor 应用时快速上手；宿主项目级索引见 `src/CLAUDE.md`。

## 1. 架构总览

```
SpriteStudioNode.jsx（节点：上传/连线/产出预览）
  └─ SpriteStudioDialog.jsx（宿主壳：Dialog + iframe + 消息路由）
       └─ iframe → src/vendor/sprite-sheet-studio/dist/index.html（Vite 构建）
            ├─ App.tsx            ← 桌面原件，仅 import 行 + 2 个 effect 改造
            ├─ services/flowApi.ts    ← flow-sdk 兼容双态适配层（核心改造）
            └─ services/hostBridge.ts ← postMessage 桥（requestId 请求/响应）
```

宿主侧生成图片**不走 vendor 自己的 API**——桥接到宿主 `generateImages(WORKFLOWS.edit_image)`，
与画布「图生图」节点同一工作流（参考图 + prompt + model + aspect）。

## 2. 文件清单

| 文件 | 职责 |
|------|------|
| `package.json` | react 19 / lucide-react / tailwindcss 4 / @tailwindcss/vite / vite 7 / typescript 5.9 |
| `vite.config.ts` | `base:'./'`（iframe 相对路径必须）+ react + tailwindcss 插件 |
| `src/main.tsx` | named import `{ App }`；index.css 全高深底色 |
| `src/App.tsx` | 桌面原件：骨架图上传 → 提示词生成动作序列帧 → 版本管理/对比模式/换装叠层/部件拆图 |
| `src/hooks/useFlowState.ts` | 原型状态 hook，flow-sdk import 已换 flowApi |
| `src/utils/spriteUtils.ts` | 精灵图合成纯函数（`mergeActionSheetsToBase64` 等），import 已换 flowApi |
| `src/services/flowApi.ts` | 双态 API：见 §4 |
| `src/services/hostBridge.ts` | 桥协议：见 §3 |

## 3. 桥协议（`sprstudio:` 前缀，origin 校验）

**编辑器 → 宿主**（`SpriteStudioDialog.jsx` 消息路由）：

| type | payload | 宿主响应 |
|------|---------|---------|
| `ready` | — | （不回，等宿主主动 init） |
| `init`（由 flowApi.whenReady 触发） | — | → `sprstudio:init` `{state, skeletonUrl}` |
| `state` | `{state}`（防抖 800ms） | `onStateChange` 持久化到节点 `data.editorState` |
| `generate` | `{prompt, referenceImageMediaIds, aspect, modelDisplayName}` | `generateImages(WORKFLOWS.edit_image,...)` → `sprstudio:generated` `{requestId, url}` |
| `upload` | `{dataUrl, fileName}` | dataUrl→File→`AS.uploadFile` → `sprstudio:uploaded` `{requestId, url}` |
| `export`（用户点「应用到画布」触发） | `{requestId}` | → `sprstudio:export` `{requestId}`（要求导出） |
| `exported` | `{requestId, images:[{dataUrl,fileName}]}` | 逐张 fetch→File→uploadFile → `onSave(urls)` 写节点产出 + `sprstudio:exported` `{requestId, ok, urls}` |

`bridgeRequest` 带 requestId（`req_${Date.now()}_${seq}`）+ 超时 reject（generate 35 分钟，其余 30s）。

## 4. flowApi 双态设计（核心）

保持原型 `flow-sdk` 调用签名不变，按运行环境切换实现：

| API | iframe 内（isEmbedded） | 独立打开（无桥） |
|-----|------------------------|------------------|
| `media.getUrl` | identity（mediaId 即宿主 URL） | 同 |
| `media.getBase64` | fetch→blob→FileReader | 同 |
| `media.select` / `registerDropTarget` | 原生 file input / 原生 drag-drop（**不用** Flow SDK 选择器） | 同 |
| `generate.image` / `imageLayers` | bridge → 宿主图生图工作流 | reject（无桥不能生成） |
| `upload` | bridge | dataUrl 直返 |
| `storage.get/setItem` | init 握手取 state / 防抖 800ms `state` 消息 | localStorage |

- `generate.imageLayers`：画布无多图层工作流，**退化为单图**返回单元素 layers。
- `registerDropTarget`：ref 未挂载时 200ms 轮询重试（上限 10s）。
- init 握手：模块加载即 postToHost('ready')+`init` 请求，**4s 超时兜底 resolve**（独立模式不等死）。

## 5. 宿主侧关键点

- **iframe URL**（`SpriteStudioDialog.jsx:62`）：`srcFileUrl('x')` 正则解析 projectId →
  `/api/mini-apps/<id>/src/file/vendor/sprite-sheet-studio/dist/index.html?_v=<ts>`（cache-bust，仿 ImageSplitterDialog）。
- **模型回退**：vendor 传 `'🍌 Nano Banana 3'` 不在宿主 MODEL_OPTIONS → 回退 `DEFAULT_MODEL`（gpt-image-2）。
- **导出收集器**（App.tsx 内 `registerExportCollector`）：优先 activeVersion → `merged_sprite_sheet.png`；
  否则 selectedActions 合成 → `part_<i>.png` 逐层；否则 skeleton → `skeleton.png`；全空 throw。
- **节点组件**（`SpriteStudioNode.jsx`）：仿 ImageSplitterNode——`uploadedImages + upstreamImages` dedupeUrls、
  `handleSave(urls)`→`output:{images:urls}`、`handleStateChange`→`data.editorState`、无输入也可打开对话框。
- **注册 7 处**（已全部完成）：`src/utils/constants.js`×4（NODE_TYPES/IMAGE_RECEIVER/NODE_META/IMAGE_TAGS）、
  `src/utils/canvas-constants.js`×5（import/组件/面板 generate 分区/DEFAULT_SIZE 300×330/initialData）、
  `src/api/constants.js`×2（VALID_NODE_TYPES/NODE_LABELS）、`src/tools.js`×2（枚举/描述）。

## 6. 维护操作

```bash
# 构建（改 src/vendor/sprite-sheet-studio/src/** 后必跑）
cd src/vendor/sprite-sheet-studio && npm install && npx vite build

# 宿主侧发布三连（改任何文件后）
cd /e/game-asset-canvas
node scripts/check-syntax.mjs     # JS/JSX 语法自检
git add src/vendor/sprite-sheet-studio   # ⚠ dist 也必须跟踪，否则 pack 不收（git ls-files 守门）
node pack.mjs                     # files.json + checksums.json（生成物勿手编）
```

## 7. 已知坑

1. **pack.mjs 只收 git 已跟踪文件**：新 vendor 目录忘 `git add` → dist 不进 files.json → 宿主 iframe 404（本次踩过）。
2. **mediaId 即 URL**：编辑器里 `media.getUrl` 是 identity，图片直接 `<img src={mediaId}>`。
3. **`generateImages` 不带 directory/historyId opts**：与 SpineEditorDialog 同款直调；历史落盘由画布侧统一收口。
4. **`node scripts/build-vendor.mjs` 未收录本工程**：构建走 vendor 目录内 `npx vite build`（如需纳管见 `scripts/build-vendor.mjs`）。
5. **feature_map 未刷新**：脚本在 macOS 路径（`/Users/Zhuanz/.dsh/...`），本机不可用；`docs/feature_map.html` 不含 spriteStudio 条目。
6. **原型状态草稿随节点走**：`data.editorState` 由 Dialog 防抖 500ms 写回（vendor 侧防抖 800ms 发 `state`，宿主再 500ms 落库）。

## 8. suggested skills

- `init-project`：下次全量重扫项目时让 `src/CLAUDE.md` 与 feature_map 收录 spriteStudio。
- `improve`（只读审查）：如需对 vendor 应用或桥协议做质量审计。

## 9. 后续可做（未做）

- 编辑器内多图层生成（等画布侧出现多图层工作流后接 `generate.imageLayers` 真实现）。
- `scripts/build-vendor.mjs` 纳管本工程统一构建。
- Agent RPC（`src/api/`）暴露 spriteStudio 的 editorState 读写（当前只能 UI 操作）。

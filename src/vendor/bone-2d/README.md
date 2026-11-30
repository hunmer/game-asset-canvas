# bone-2d（本地镜像）

[Bone 2D](https://github.com/iamgatz/Bone-2D) 的 GitHub Pages 成品镜像：免费开源的浏览器端 2D 骨骼动画编辑器（Spine 替代品，支持骨骼/加权网格/IK/物理，导出 Spine 4.3 JSON/binary、GIF、视频、精灵表，可导入 Spine 与 DragonBones 工程）。

- **来源**：`https://iamgatz.github.io/Bone-2D/`（Actions 部署的构建产物，非源码仓库；上游只有 `main` 分支）
- **镜像方式**：递归抓取部署站（index.html → JS/CSS 内引用闭包），无目录列表，无 gh-pages 分支可整体下载
- **上游 commit**（镜像时 main 最新）：`ad40554b4e639094206b752aad55071467b08307`（2026-11-27，"Add the Search Console verification tag"）——Pages 产物与该 commit 的对应关系以上游 CI 为准
- **镜像日期**：2026-11-30
- **许可证**：MIT（见 [LICENSE](./LICENSE)，从上游 main 分支复制）
- **运行时外部请求**：仅 `https://api.github.com/repos/iamgatz/Bone-2D/commits`（更新日志面板，离线时对应面板失败，不影响编辑器功能）；Bug/链接跳转 `github.com`，均非功能依赖
- **结构**：Vite 构建的 SPA，全部引用相对路径（`./assets/…`），无路由 / 无 Service Worker / 无 wasm，可直接静态托管

## 在本仓库中的用法

工具栏「工具」菜单 →「骨骼动画编辑器」：`window.open` 新窗口打开

```
/api/mini-apps/game-asset-canvas/src/file/vendor/bone-2d/index.html
```

## 文件清单

| 文件 | 说明 |
|------|------|
| `index.html` | 入口（Vite 产物） |
| `assets/index-BbXdDVxr.js` | 主 bundle（1.7MB） |
| `assets/index-BYpNTfEj.css` | 样式 |
| `assets/dist-B88ttKpl.js` / `exportPlayer-DK1ehQZI.js` / `encodeWorker-g1JysoHf.js` | 懒加载 chunk（导出/播放器/编码 Worker） |
| `assets/_virtual_bone2d-runtime-B08ojZ9-.js` | 运行时模块 |
| `assets/inter-*.woff2` | Inter 字体（7 个子集） |
| `og.jpg` | 站点分享图（og:image） |

> 更新方式：重跑 `scripts/mirror-bone2d.mjs`（`node scripts/mirror-bone2d.mjs`，仓库根执行；产物文件名带 hash，更新后需同步核对 `index.html` 内引用并重跑 `node pack.mjs`）。

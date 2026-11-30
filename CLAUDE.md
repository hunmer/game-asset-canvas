# game-asset-canvas（仓库根索引）

Flow Spaces mini-app「游戏资产生成画布」的仓库根。**源码索引在 [src/CLAUDE.md](src/CLAUDE.md)**（轻量索引 + `src/claude/` 12 个详情文件）；逐轮改动查 `src/handoff.md`（活文档，优先级最高）；硬规则见 `src/Memory.md`。本文件只覆盖仓库根的东西。

## 根目录速览

| 路径 | 用途 | 备注 |
|------|------|------|
| `manifest.json` | mini-app 注册清单 | id=game-asset-canvas, type=react, enabledPlugins 6 个, enableAgents |
| `agents.json` | Agent 装配声明（36KB） | 与 manifest.agents 同步维护 |
| `package.json` / `pack.mjs` | 打包脚本 | `node pack.mjs` 生成 files.json + checksums.json（md5 增量发布） |
| `files.json` / `checksums.json` | 发布产物（生成物，勿手编） | 1360 个文件条目 + vendor 开发清单 |
| `icon.png` / `cover.jpg` | 商店图标/封面 | AI 生成 |
| `scripts/` | 5 个构建/质检脚本 | build-vendor / check-syntax / scan-named-import-of-default / build-gallery-catalog / build-pixelfx-catalog |
| `tests/` | 3 个根级 node:test | 画布右键菜单 / 历史 / 边展示 |
| `docs/` | `feature_map.json` + `feature_map.html` + video-editor-handoff.md | feature map 由 `/Users/Zhuanz/.dsh/skills/init-project/scripts/feature_map.py` 维护 |
| `handoffs/` | 4 个历史交接文档 | 只读归档 |
| `dist/` | 构建产物（index.cjs） | 生成物 |
| `data/` `configs/` `chat/` `tmp/` | 运行时数据（未跟踪） | 多工作区数据在 `configs/workspaces/<id>/` |
| `src/` | 源码主体 | 见 src/CLAUDE.md |

## 常用命令

```bash
node pack.mjs                # 重新生成发布清单（改文件后必跑）
node scripts/build-vendor.mjs [--filter <app>] [--install]   # 构建 src/vendor 下 npm 项目
node scripts/check-syntax.mjs    # JS/JSX 语法自检（用宿主 typescript）
node --test <file.test.js>       # 单跑测试；全量直接跑会在缺宿主包的用例上挂（环境性，见 src/claude/report.md）
```

## 注意

- **无本地 node_modules**：运行时依赖由宿主 allowlist 提供（@xyflow/react / @dagrejs/dagre / @flow-spaces/ui）——裸 node 跑依赖这些包的测试会 ERR_MODULE_NOT_FOUND，属预期。
- vendor 应用与构建：`src/vendor/` 27 个独立应用（多数自带 node_modules，不入 git）；改 vendor 或复用上游编辑器前必读 `src/Memory.md`。
- `src/python/__pycache__/*.pyc` 曾误提交——若再出现，删除并 gitignore。

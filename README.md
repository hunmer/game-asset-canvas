# game-asset-canvas

[Flow Spaces](https://github.com/hunmer/flow_spaces) Mini App —— 游戏素材画布。

## 从 Flow Spaces 安装

在 Flow Spaces「Mini App → 模板商店 → 从 GitHub 安装」中输入本仓库地址：

```
https://github.com/hunmer/game-asset-canvas
```

Flow Spaces 会拉取仓库根的 `manifest.json`（轻量元数据），安装时再读取 `files.json`（文件级 md5 清单），server 对比本地文件按需增量下载，无需打包 zip。

## 本地开发

仓库根即 mini-app 项目（`manifest.json` + `src/`）。`src/vendor/` 内置 LPC 角色生成器与 Spine 等资源。

## 构建产物

```bash
node pack.mjs   # 或 pnpm build
```

读取现有 `manifest.json`，生成 `files.json` 文件清单和 `checksums.json`。清单覆盖 manifest.json + src/** + README.md + 图标资产。修改源码后请重跑并提交这两个产物。

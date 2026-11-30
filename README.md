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

在画布仓库执行，`--dir` 填写 Flow Spaces 主仓库路径。

```bash
pnpm --dir "/absolute/path/to/flow_spaces" mini-app:build "$PWD"
node pack.mjs
```

先将新增的运行资源纳入 Git，再运行 `pack.mjs`。发布时一起提交 `dist/`、`files.json` 和 `checksums.json`。商店默认使用 `dist/index.cjs`，安装开发版时可下载源码。

图片去噪引擎依赖 `src/vendor/gpt-anime-denoise` 子模块。本地开发使用已检出该子模块的画布目录。

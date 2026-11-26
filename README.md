# game-asset-canvas

[Flow Spaces](https://github.com/hunmer/flow_spaces) Mini App —— 游戏素材画布。

## 从 Flow Spaces 安装

在 Flow Spaces「Mini App → 模板商店 → 从 GitHub 安装」中输入本仓库地址：

```
https://github.com/hunmer/game-asset-canvas
```

Flow Spaces 会拉取仓库根的 `app.zip`（manifest + src）完成安装。

## 本地开发

仓库根即 mini-app 项目（`manifest.json` + `src/`）。`src/vendor/` 内置 LPC 角色生成器与 Spine 等资源。

## 构建产物

```bash
node pack.mjs   # 或 pnpm build
```

生成 `app.zip`（剔除运行时数据与内部字段），提交入库供安装使用。修改源码后请重跑并提交新的 `app.zip`。

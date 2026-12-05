# 游戏资产生成画布交接索引

ReactFlow 节点编排的 Flow Spaces mini-app，支持游戏素材生成、编辑、分组执行、多工作区和 Agent 调用。

## 项目交接

- [项目架构与开发索引](handoff-project-overview.md) · 项目骨架、功能入口、刷新规则和调试方法。
- [画布状态、连线与持久化](handoff-canvas-state.md) · 节点数据流、上下游输入、分组执行、画布页面及工作区数据。
- [画布节点与素材功能](handoff-canvas-nodes.md) · 素材库、图像与像素节点、本地 Python 和分镜创作。
- [Agent 工具与画布 RPC](handoff-agent-rpc.md) · Agent 请求链路、工具清单和新增 Agent 步骤。
- [Vendor 资源与宿主集成](handoff-vendor-integrations.md) · 第三方编辑器、iframe 消息、构建和资源加载。
- [2026-12-06 改动交接](handoff-2026-12-06.md) · pixellab-anim 精灵图导出文件名带视图角度标签（rot=绝对朝向角、cam=相机高度，默认视角命名不变）。
- [2026-12-05 改动交接](handoff-2026-12-05.md) · 角色舞台首次载入无网格图片弹网格选择对话框（几行几列+实时预览）。
- [2026-12-01 改动交接](handoff-2026-12-01.md) · pixellab-anim 导出视频/动作表前弹循环设置对话框、data 目录从产物逆向恢复、新增完美像素节点（tachiSnap）。
- [2026-11-30 改动交接](handoff-2026-11-30.md) · 帧编辑器批量应用参数、节点输出下载、骨骼动画入口、导入文件支持视频/文本等。
- [2026-11-29 改动交接](handoff-2026-11-29.md) · 素材图库、画布交互、视频展示等当日改动。

## 现有专题

- [对话视图](handoff-conversation-view-2026-11-28.md)
- [画布数据局部更新](handoff-data-state-updates.md)
- [分镜创作](handoff-storyboard.md)
- [Spine 编辑器](spine-editor-handoff.md)
- [视频编辑器历史交接](../docs/video-editor-handoff.md)

## 开发指南

- [如何创建画布节点](../docs/如何创建画布节点.md)
- [源码总览](../src/CLAUDE.md)

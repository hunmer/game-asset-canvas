# 画布聊天视图交接

日期：2026-11-28（Asia/Shanghai）。本文件按用户要求保存到项目 `handoffs/`，覆盖 handoff 技能默认临时目录规则。

## 当前状态与继续目标

本轮功能及修复均已提交；交接前工作区干净。当前分支为 `main`，功能最新提交 `0a57ac0`。用户当前只要求保存交接，未提出新的实现任务。

若继续排查，优先验证最近两次交互修复：切回画布后，节点列表单击添加和拖入添加均不切换视图；聊天视图仍禁止列表拖拽，单击只切换待提交表单。最近两次修复仅做代码及语法检查，尚未做实际浏览器拖放验收。

## 已确认的产品语义

- 画布与聊天视图共享已有节点、参数、产出及执行路径。
- 聊天底部选择新节点类型时只创建内存草稿，填写参数不写画布；提交或运行时才创建实际节点。
- 历史记录的“重新编辑”更新原节点，重新运行不增加节点数量。
- 复用各节点原有表单，通过共用外壳改变呈现，不为每个类型另写表单分支。
- “＋”仍显式直接添加；卡片主体和类型选择器按当前视图分流。
- 视图选择保存在应用设置；底部表单固定高度、内部滚动；历史最新在下、卡片有间距。

## 实现依据（避免重复提交细节）

按以下提交阅读具体 diff：

- `14cfeea`：聊天视图、原表单复用、草稿提交、图库依赖修复、视图偏好持久化。
- `3c9bb78`：底部高度、历史时间及稳定排序、卡片间距。
- `4ffdbdd`：列表点击保持当前视图。
- `0a57ac0`：仅在画布视图恢复节点列表拖拽。

关键入口：

- `src/components/Canvas.jsx`：编排、视图设置、右侧列表分流、历史回填。
- `src/components/canvas/CanvasWorkspace.jsx`、`ConversationView.jsx`：两种视图与聊天布局。
- `src/components/right-panel/AddNodeTab.jsx`、`index.jsx`：列表点击、拖拽回调传递。
- `src/hooks/useConversationDraft.js`：草稿状态和提交时创建实际节点；需防止重复创建。
- `src/components/nodes/NodeShell.jsx`、`NodePresentationContext.jsx`：共用外壳切换，保留节点表单。
- `src/utils/conversation-records.js`：合并生成历史及节点输出版本、去重和升序排列。
- `src/hooks/useSettings.js`、`src/utils/settings.js`：`canvasViewMode` 持久化。

其他现有交接文档位于同一 `handoffs/` 目录；本文件只覆盖本次聊天视图相关工作。

## 验证事实与边界

已做浏览器验证：

- 画布／聊天切换、历史重新编辑后节点数量不增加。
- 文生图／图生图草稿切换时不增加节点。
- 便签草稿填写不增加节点，显式提交后仅增加一个且内容保存；测试便签随后已删除。
- 六种图库表单可显示索引数量和分类，二次元图库编辑器可读取条目。
- 切换聊天视图后刷新，保存的视图能够恢复。

未真实调用付费或远程生成工作流；不能据以上结果声称所有节点执行均已端到端验证。

相关检查命令：

```powershell
node --test src/utils/conversation-records.test.mjs src/utils/gallery-libraries.test.mjs src/components/nodes/NodeShellToolbar.test.js
node scripts/check-syntax.mjs src/components/Canvas.jsx src/components/right-panel/index.jsx src/components/right-panel/AddNodeTab.jsx src/components/canvas/ConversationView.jsx
git diff --check
```

图库修复时以上三组测试共 14 项通过；后续排序新增一项，排序文件最近单独执行 5 项通过。不要把不同时间的测试结果误称为最后一次全量验证。

早期执行过 `src/components/TextNodeOutput.test.js`，其中已有正则断言因 MarkdownEditor 属性换行格式失败；该节点文件未改，未顺手修复这个测试。

## 已知注意事项

- `src/data/gallery` 在原工作区缺失，且 `data/` 被 Git 忽略。不要重新依赖该路径。实际索引已迁到可追踪的 `src/catalogs/`，入口是 `src/utils/gallery-libraries.js`。
- 索引更新脚本：`scripts/build-gallery-catalog.mjs`；来源及许可见生成文件头和 `src/catalogs/GALLERY_NOTICES.md`。索引约 2.4 MB，图片仍使用上游 URL。更新需要网络，不应每次测试自动更新。
- 本地运行入口曾为 `http://127.0.0.1:5173/mini-apps-preview?id=game-asset-canvas`。宿主动态编译可能缓存；源码修复后必要时用应用顶部“重载”。
- 浏览器测试时图库弹窗标题关闭按钮曾被报告无法接收指针，Escape 后即时读取仍显示弹窗；本次没有进一步排查关闭行为。不要声称图库弹窗全部交互已验证。
- 旧历史只保存过部分参数，不能凭空恢复未存储的完整输入。新执行记录已有参数快照；无独立生成历史的本地工具从画布输出版本派生展示。

## 工作约束

用户最近提供的工程规则：中文、极简；改前检查暂存区干净；查源后最小修复；自动提交；优先代码测试，非必要不全量测试；长期进程使用 procm-mcp。

输出要求：进度用【意图】【假设】【验收标准】，结果用【总结】【验收步骤】【后续优化】。未明确授权不要主动分派子代理。

## Suggested skills

- `ego-browser`：确需浏览器交互或拖放验证时先读取并遵循技能；优先于其他浏览器工具。不要只凭点击回执判断操作成功。
- `procm-http`：仅在需要启动／重启长期进程且 procm-mcp 工具不可用时使用。
- `handoff`：继续更新交接时使用；当前用户指定项目 `handoffs/` 为保存位置。

以上技能按需读取，不要求无关任务调用。

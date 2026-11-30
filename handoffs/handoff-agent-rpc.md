# Agent 工具与画布 RPC

[返回交接索引](README.md)

本篇记录宿主如何将 Agent 工具请求转给画布，以及新增 Agent 和工具的入口。

## Agent RPC 通路

```
Agent → api.js handler → ctx.requestClient(type, payload, timeoutMs)
  → mini-app-client-rpc.ts 广播 miniApp.clientRequest
  → useCanvasAgentRpc 监听 → 按 type 分流 → setNodes/setEdges/setGroups 或调执行回调
  → respondClientRequest(requestId, result) → Promise resolve 回 api.js
```

**RPC case 清单**（在 useCanvasAgentRpc.js）：addNode / addNodes / updateNodeData / deleteNode / connectNodes / connectBatch / getSelection / deleteEdge / getCanvas / arrangeGroup / executeNode / waitNodeResult / getNodeParams。

**关键实现**：
- `ctxRef` 持有最新 nodes/edges/callbacks，effect deps `[]` 只订阅一次 WS（避免重订阅抖动）。
- onTaskEvent 回调是 **async**（waitNodeResult 用 `await new Promise` + setTimeout 轮询）。
- useCanvasAgentRpc 调用必须放在 Canvas.jsx 里 **nodeCallbacks useMemo 之后**（TDZ：依赖 handleGenerate/handleGenerateMedia）。

## 新增 Agent Checklist

1. `manifest.json` 的 `agents[]` 加一项：`{id, name, avatar, systemPrompt, suggestions}`。
2. 零宿主改动、零源码改动，刷新即生效。
3. systemPrompt 里引用工具能力即可，工具描述自解释（不要重复列枚举值）。

## Agent 工具清单（api.js）

- `add_node` / `add_nodes` — 建节点（可选 groupName 归组，可选 data 预填参数）
- `list_nodes` / `get_canvas` — 查节点（可按 type 过滤）
- `connect_nodes` / `connect_batch` — 连线
- `delete_node` / `delete_edge` — 删除
- `update_node` — patch 节点 data
- `get_selection` — 查选中节点
- `get_node_params` — 查节点参数 schema（改枚举参数前必查）
- `arrange_group` — 按分组 id/名称对组内节点做横向、纵向或网格编排
- `execute_node` / `execute_nodes` — 执行生成类节点（可选 waitForResult 等待产出）

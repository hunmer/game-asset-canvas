// 设置对话框：顶部 Tabs 分「工作流 / AI 助手 / 模型列表」三页
// - 工作流：各节点类型调用的目标工作流、工作流超时、完成后通知
// - AI 助手：分镜创作 / BBox 分析 / 文生 UI / 反推提示词 / 提示词优化五个 Agent
// - 模型列表：文生图 / 图生图模型选择器的候选值
// 修改即保存（无保存/取消按钮）：cfg 变化时自动 onSave，用 JSON 比较避免与父组件回传 value 死循环。
import { useEffect, useRef, useState } from 'react';
import {
  WORKFLOW_SLOTS,
  DEFAULT_TEXT_TO_IMAGE_MODELS, DEFAULT_EDIT_IMAGE_MODELS,
} from '../utils/settings';
import { BBOX_AGENT_INIT_NAME, BBOX_AI_SYSTEM_PROMPT, BBOX_AI_USER_PROMPT, PROMPT_REVERSE_AGENT_INIT_NAME, PROMPT_REVERSE_SYSTEM_PROMPT, PROMPT_REVERSE_USER_PROMPT, PROMPT_OPTIMIZE_AGENT_INIT_NAME, PROMPT_OPTIMIZE_SYSTEM_PROMPT, PROMPT_OPTIMIZE_USER_PROMPT, UI_TEXT_AGENT_INIT_NAME, UI_TEXT_SYSTEM_PROMPT, UI_TEXT_USER_PROMPT } from '../utils/constants';
import { STORYBOARD_AGENT_INIT_NAME, STORYBOARD_AGENT_SYSTEM_PROMPT } from '../utils/storyboard';

const {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  Button, Label, NumberInput, Textarea, Workflow, RotateCcw, Bot, Sparkles, Search, TagInput, Switch, Wand2,
  Tabs, TabsContent, TabsList, TabsTrigger,
} = window.AgentSpacesUI;

// 工作流槽位行
function WorkflowSlot({ slot, value, onPick, onReset }) {
  const name = value[slot.nameKey] || '';
  const id = value[slot.idKey] || '';
  const usingDefault = id === slot.defaultId;
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-sm font-medium">{slot.label}</Label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="flex flex-1 items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm transition hover:border-primary"
          onClick={() => onPick(slot.key)}
          title={id || '未设置'}
        >
          <Workflow className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="flex-1 truncate text-left">
            {name || id || '点击选择工作流'}
          </span>
          {usingDefault && <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">默认</span>}
        </button>
        {id && !usingDefault && (
          <Button size="sm" variant="ghost" className="shrink-0" onClick={onReset}>
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
      <div className="text-xs text-muted-foreground">{slot.desc}</div>
    </div>
  );
}

// Agent 选择行（五个 AI 槽位共用）：点击打开宿主 openAgentEditor 弹窗，配置过可一键重置
function AgentPickerRow({ label, name, id, busy, onConfigure, onReset }) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className="flex flex-1 items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm transition hover:border-primary disabled:opacity-60"
        onClick={onConfigure}
        disabled={busy}
        title={id || '未配置'}
      >
        <Bot className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="flex-1 truncate text-left">
          {name || id || label}
        </span>
        {busy && <span className="shrink-0 text-[10px] text-muted-foreground">打开中…</span>}
      </button>
      {id && (
        <Button size="sm" variant="ghost" className="shrink-0" onClick={onReset} title="恢复默认">
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}

// 用户提示词输入区（BBox / 文生 UI / 反推 / 提示词优化共用）
function UserPromptField({ label, hint, value, onChange, placeholder, rows = 3 }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs font-medium">
        {label}
        {hint ? <span className="ml-1 text-[10px] text-muted-foreground">{hint}</span> : null}
      </Label>
      <Textarea
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        className="text-xs"
        placeholder={placeholder}
      />
    </div>
  );
}

// 五个 AI 槽位：openAgentEditor 初始预设 + settings 字段映射 + 各自的专属控件/说明。
// configure/reset 逻辑完全一致（见组件内 makeAgentActions），差异全部收口在这份数据里。
const AGENT_SLOTS = [
  {
    key: 'storyboard',
    title: '分镜创作 AI',
    icon: Bot,
    pickLabel: '点击配置分镜创作 Agent',
    initName: STORYBOARD_AGENT_INIT_NAME,
    initPrompt: STORYBOARD_AGENT_SYSTEM_PROMPT,
    idKey: 'storyboardAgentConfigId',
    nameKey: 'storyboardAgentName',
    desc: '分镜创作节点的「AI 拆镜」使用该 Agent。系统提示词在 Agent 配置弹窗中维护。',
  },
  {
    key: 'bbox',
    title: 'BBox AI 分析',
    icon: Sparkles,
    pickLabel: '点击配置 AI 模型',
    initName: BBOX_AGENT_INIT_NAME,
    initPrompt: BBOX_AI_SYSTEM_PROMPT,
    idKey: 'bboxAgentConfigId',
    nameKey: 'bboxAgentName',
    userPromptKey: 'bboxAiUserPrompt',
    defaultUserPrompt: BBOX_AI_USER_PROMPT,
    desc: (
      <>
        图片以 base64 附件形式传给视觉模型（需 agent runtime 支持，如 Claude/GPT-4o/Gemini）。原图体积超过「压缩阈值」时才压缩，<b>仅降体积不改尺寸</b>（AI 看到的图与画布原图坐标 1:1 同源，画布预览图不被替换）；≤ 阈值时直接用原图。「配置 AI 模型」弹窗里设置系统提示词（检测规则）。
      </>
    ),
    renderExtra: (cfg, setCfg) => (
      <>
        <UserPromptField
          label="用户提示词"
          hint="（图片会以附件形式传给 AI）"
          value={cfg.bboxAiUserPrompt}
          onChange={(v) => setCfg((prev) => ({ ...prev, bboxAiUserPrompt: v }))}
          placeholder="请分析这张界面图像，按系统提示词的 JSON schema 输出检测结果。"
        />
        <div className="flex flex-wrap items-end gap-3">
          <Label className="flex flex-col gap-1">
            <span className="text-xs font-medium">压缩阈值 (MB)</span>
            <NumberInput
              min={0}
              step={0.1}
              value={cfg.bboxCompressThresholdMB ?? 2}
              onChange={(v) => setCfg((prev) => ({ ...prev, bboxCompressThresholdMB: v ?? 2 }))}
              className="h-8 w-28 text-xs"
            />
          </Label>
          <Label className="flex flex-col gap-1">
            <span className="text-xs font-medium">压缩目标 (MB)</span>
            <NumberInput
              min={0.01}
              step={0.1}
              value={cfg.bboxCompressTargetMB ?? 1}
              onChange={(v) => setCfg((prev) => ({ ...prev, bboxCompressTargetMB: v ?? 1 }))}
              className="h-8 w-28 text-xs"
            />
          </Label>
        </div>
      </>
    ),
  },
  {
    key: 'uiText',
    title: '文生 UI AI',
    icon: Sparkles,
    pickLabel: '点击配置 AI 模型',
    initName: UI_TEXT_AGENT_INIT_NAME,
    initPrompt: UI_TEXT_SYSTEM_PROMPT,
    idKey: 'uiTextAgentConfigId',
    nameKey: 'uiTextAgentName',
    userPromptKey: 'uiTextUserPrompt',
    defaultUserPrompt: UI_TEXT_USER_PROMPT,
    desc: '原型编辑器底部工具栏「AI 生成 → 文生 UI」使用该 Agent：输入需求描述，AI 返回界面布局 JSON 并落成当前页组件。「配置 AI 模型」弹窗里设置系统提示词（布局规则与 JSON schema）。',
    renderExtra: (cfg, setCfg) => (
      <UserPromptField
        label="用户提示词模板"
        hint="（发送时会自动拼接画布尺寸与需求描述）"
        value={cfg.uiTextUserPrompt}
        onChange={(v) => setCfg((prev) => ({ ...prev, uiTextUserPrompt: v }))}
        placeholder="请根据下面的 UI 需求描述，按系统提示词的 JSON schema 输出完整界面布局。"
      />
    ),
  },
  {
    key: 'promptReverse',
    title: '反推提示词 AI',
    icon: Search,
    pickLabel: '点击配置 AI 模型',
    initName: PROMPT_REVERSE_AGENT_INIT_NAME,
    initPrompt: PROMPT_REVERSE_SYSTEM_PROMPT,
    idKey: 'promptReverseAgentConfigId',
    nameKey: 'promptReverseAgentName',
    userPromptKey: 'promptReverseUserPrompt',
    defaultUserPrompt: PROMPT_REVERSE_USER_PROMPT,
    desc: '反推提示词节点支持上传/连线多张图，AI 按顺序为每张图生成一段提示词文本。图片以 base64 附件形式传给视觉模型（需 agent runtime 支持）。「配置 AI 模型」弹窗里设置系统提示词（输出格式）。',
    renderExtra: (cfg, setCfg) => (
      <UserPromptField
        label="用户提示词"
        hint="（图片会以附件形式传给 AI）"
        value={cfg.promptReverseUserPrompt}
        onChange={(v) => setCfg((prev) => ({ ...prev, promptReverseUserPrompt: v }))}
        placeholder="请对附带的每张图片分别反推一段可直接用于文生图的提示词。"
      />
    ),
  },
  {
    key: 'promptOptimize',
    title: '提示词优化 AI',
    icon: Wand2,
    pickLabel: '点击配置 AI 模型',
    initName: PROMPT_OPTIMIZE_AGENT_INIT_NAME,
    initPrompt: PROMPT_OPTIMIZE_SYSTEM_PROMPT,
    idKey: 'promptOptimizeAgentConfigId',
    nameKey: 'promptOptimizeAgentName',
    userPromptKey: 'promptOptimizeUserPrompt',
    defaultUserPrompt: PROMPT_OPTIMIZE_USER_PROMPT,
    desc: '文生图/图生图节点提示词框右下角的「优化」图标会调用此模型：输入优化方向后，AI 返回优化结果并以 diff 形式展示新旧差异，确认后应用。纯文本调用（无图），「配置 AI 模型」弹窗里设置系统提示词（输出格式）。',
    renderExtra: (cfg, setCfg) => (
      <UserPromptField
        label="用户提示词模板"
        hint={<>（{`{prompt}`}=原始提示词，{`{direction}`}=优化方向）</>}
        value={cfg.promptOptimizeUserPrompt}
        onChange={(v) => setCfg((prev) => ({ ...prev, promptOptimizeUserPrompt: v }))}
        placeholder={PROMPT_OPTIMIZE_USER_PROMPT}
      />
    ),
  },
];

export default function SettingsDialog({ open, value, onClose, onSave }) {
  const AS = window.AgentSpaces;
  const [cfg, setCfg] = useState(value || {});
  const [error, setError] = useState('');
  const [agentBusy, setAgentBusy] = useState(false);

  // lastSavedJson 必须先声明（在两个 effect 之前），供自动保存比较基准使用。
  const lastSavedJson = useRef('');
  const savedRef = useRef(onSave);
  savedRef.current = onSave;

  // 打开时同步外部 value + 重置基准（不触发保存）
  // 必须在「自动保存」effect 之前声明：首次打开时先初始化 lastSavedJson，
  // 否则自动保存 effect 会因 lastSavedJson 为空字符串而误触发一次保存。
  useEffect(() => {
    if (open) {
      setCfg(value || {});
      lastSavedJson.current = JSON.stringify(value || {});
      setError('');
    }
  }, [open, value]);

  // 自动保存：cfg 变化且与上次已保存值不同时，调 onSave。
  // 用 lastSavedJson 比较规避与父组件回传 value 的死循环（父传回相同 value 不再触发保存）。
  useEffect(() => {
    if (!open) return;
    const json = JSON.stringify(cfg);
    if (json === lastSavedJson.current) return;
    lastSavedJson.current = json;
    savedRef.current?.(cfg);
  }, [open, cfg]);

  // —— openAgentEditor 通用封装（五个 AI 槽位逻辑一致，仅字段/初始预设不同）：
  // 保存后写回槽位字段；重置清空 id/name 并恢复默认用户提示词。
  const makeAgentActions = (slot) => ({
    configure: async () => {
      if (!AS?.openAgentEditor) { setError('宿主未提供 openAgentEditor'); return; }
      setAgentBusy(true);
      setError('');
      try {
        const saved = await AS.openAgentEditor({
          initialName: slot.initName,
          initialPrompt: slot.initPrompt,
          agentId: cfg[slot.idKey] || undefined,
        });
        if (saved) {
          setCfg((prev) => ({
            ...prev,
            [slot.idKey]: saved.id,
            [slot.nameKey]: saved.name || slot.initName,
          }));
        }
      } catch (e) {
        setError('打开模型配置失败：' + (e?.message || e));
      } finally {
        setAgentBusy(false);
      }
    },
    reset: () => {
      setCfg((prev) => {
        const next = { ...prev, [slot.idKey]: '', [slot.nameKey]: '' };
        if (slot.userPromptKey) next[slot.userPromptKey] = slot.defaultUserPrompt;
        return next;
      });
    },
  });

  // 打开宿主工作流选择器
  const openPicker = async (slotKey) => {
    try {
      const workflow = await AS.openWorkflowListDialog();
      if (!workflow) return;
      const slot = WORKFLOW_SLOTS.find((item) => item.key === slotKey);
      if (!slot) return;
      const id = workflow.id || workflow.workflow_id;
      const name = workflow.name || workflow.title || '未命名工作流';
      setCfg((prev) => ({ ...prev, [slot.idKey]: id, [slot.nameKey]: name }));
    } catch (err) {
      setError(err?.message || String(err));
    }
  };

  const resetSlot = (slot) => {
    setCfg((prev) => ({
      ...prev,
      [slot.idKey]: slot.defaultId,
      [slot.nameKey]: slot.defaultName,
    }));
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent
        className="flex flex-col gap-0 overflow-hidden p-0"
        style={{ width: '94vw', maxWidth: '94vw', maxHeight: '94vh', height: '94vh' }}
        onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
      >
        <DialogHeader className="border-b border-border px-6 py-5">
          <DialogTitle>设置</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="workflows" className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 border-b border-border px-6 py-3">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="workflows">工作流</TabsTrigger>
              <TabsTrigger value="agents">AI 助手</TabsTrigger>
              <TabsTrigger value="models">模型列表</TabsTrigger>
            </TabsList>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
            {/* —— 工作流页：槽位 + 超时 + 完成后通知 —— */}
            <TabsContent value="workflows" className="mt-0">
              <p className="mb-4 text-xs text-muted-foreground">
                节点执行时会调用此处配置的工作流；未设置时使用内置默认值。
              </p>
              <div className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
                {WORKFLOW_SLOTS.map((slot) => (
                  <WorkflowSlot
                    key={slot.key}
                    slot={slot}
                    value={cfg}
                    onPick={openPicker}
                    onReset={() => resetSlot(slot)}
                  />
                ))}
              </div>

              {/* 工作流超时：runWorkflow 提交 execute_workflow_sync 的 max_wait_ms */}
              <div className="mt-6 flex items-center justify-between gap-4 border-t border-border pt-4">
                <div className="flex flex-col gap-0.5">
                  <Label className="text-sm font-medium">工作流超时（分钟）</Label>
                  <span className="text-xs text-muted-foreground">
                    同步等待工作流执行结果的时间上限，超过按失败处理。jimeng/可灵等异步生成较慢，不建议设太短。
                  </span>
                </div>
                <NumberInput
                  min={1}
                  step={5}
                  value={cfg.workflowTimeoutMinutes ?? 30}
                  onChange={(v) => setCfg((prev) => ({ ...prev, workflowTimeoutMinutes: v ?? 30 }))}
                  className="h-8 w-24 shrink-0 text-xs"
                />
              </div>

              {/* 完成后通知 */}
              <div className="mt-5 flex items-center justify-between gap-4 border-t border-border pt-4">
                <div className="flex flex-col gap-0.5">
                  <Label className="text-sm font-medium">完成后通知</Label>
                  <span className="text-xs text-muted-foreground">节点生成成功后发送系统通知</span>
                </div>
                <Switch
                  checked={!!cfg.notifyOnComplete}
                  onCheckedChange={(v) => setCfg((prev) => ({ ...prev, notifyOnComplete: v }))}
                />
              </div>
            </TabsContent>

            {/* —— AI 助手页：五个 Agent 卡片 —— */}
            <TabsContent value="agents" className="mt-0 flex flex-col gap-4">
              {AGENT_SLOTS.map((slot) => {
                const { configure, reset } = makeAgentActions(slot);
                const Icon = slot.icon;
                return (
                  <section key={slot.key} className="flex flex-col gap-3 rounded-lg border border-border p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                      <Icon className="h-4 w-4" /> {slot.title}
                    </div>
                    <AgentPickerRow
                      label={slot.pickLabel}
                      name={cfg[slot.nameKey]}
                      id={cfg[slot.idKey]}
                      busy={agentBusy}
                      onConfigure={configure}
                      onReset={reset}
                    />
                    {slot.renderExtra?.(cfg, setCfg)}
                    <p className="text-xs text-muted-foreground">{slot.desc}</p>
                  </section>
                );
              })}
            </TabsContent>

            {/* —— 模型列表页 —— */}
            <TabsContent value="models" className="mt-0">
              <p className="mb-4 text-xs text-muted-foreground">
                自定义节点模型选择器的可选值。节点支持临时输入列表外的值。
              </p>
              <div className="flex flex-col gap-6">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-medium">文生图模型</Label>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-xs"
                      onClick={() => setCfg((prev) => ({ ...prev, textToImageModels: [...DEFAULT_TEXT_TO_IMAGE_MODELS] }))}
                      title="恢复内置默认模型列表"
                    >
                      <RotateCcw className="h-3 w-3" /> 恢复默认
                    </Button>
                  </div>
                  <TagInput
                    value={Array.isArray(cfg.textToImageModels) ? cfg.textToImageModels : []}
                    onChange={(tags) => setCfg((prev) => ({ ...prev, textToImageModels: tags }))}
                    placeholder="输入模型名，如 gpt-image-2"
                    addLabel="添加"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-medium">图生图模型</Label>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-xs"
                      onClick={() => setCfg((prev) => ({ ...prev, editImageModels: [...DEFAULT_EDIT_IMAGE_MODELS] }))}
                      title="恢复内置默认模型列表"
                    >
                      <RotateCcw className="h-3 w-3" /> 恢复默认
                    </Button>
                  </div>
                  <TagInput
                    value={Array.isArray(cfg.editImageModels) ? cfg.editImageModels : []}
                    onChange={(tags) => setCfg((prev) => ({ ...prev, editImageModels: tags }))}
                    placeholder="输入模型名，如 gpt-image-2"
                    addLabel="添加"
                  />
                </div>
              </div>
            </TabsContent>
          </div>
        </Tabs>

        {/* 错误提示固定在底部，不随内容滚动 */}
        {error && (
          <div className="shrink-0 border-t border-border px-6 py-3">
            <div className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-500">{error}</div>
          </div>
        )}
      </DialogContent>

    </Dialog>
  );
}

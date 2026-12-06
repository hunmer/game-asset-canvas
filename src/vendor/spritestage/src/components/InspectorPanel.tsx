import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  FlipHorizontal2,
  ImagePlus,
  Layers,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActionBinding,
  AtlasFrame,
  GridConfig,
  BackgroundFit,
  CustomBackgroundSource,
  SpriteAction,
  StageBackground,
  StageConfig,
  StagePreset,
} from '../types/sprite';
import { normalizeKey } from '../utils/animationEngine';
import { RowsPerActionDialog } from './RowsPerActionDialog';
import { ActionThumbnail } from './ActionThumbnail';
import { getActionRangeColor } from '../utils/actionRangeColor';

interface InspectorPanelProps {
  actions: SpriteAction[];
  selectedActionId: string | null;
  editingActionId: string | null;
  showOtherActionRanges: boolean;
  imageElement: HTMLImageElement | null;
  grid: GridConfig;
  atlasFrames?: AtlasFrame[];
  blankFrames: ReadonlySet<number>;
  playingActionId: string | null;
  totalFrames: number;
  /** 当前网格行数；图集帧模式下传 null（按行添加不可用） */
  gridRows: number | null;
  gridCols: number;
  config: StageConfig;
  customBackground: CustomBackgroundSource | null;
  presets: StagePreset[];
  activePresetId: string | null;
  capturingActionId: string | null;
  onSelectAction: (id: string) => void;
  onToggleEditAction: (id: string) => void;
  onAddAction: () => void;
  onAddActionsByRows: (rowsPerAction: number) => void;
  onClearAllActions: () => void;
  onUpdateAction: (id: string, patch: Partial<SpriteAction>) => void;
  onDeleteAction: (id: string) => void;
  onTriggerAction: (id: string) => void;
  onSetCapturingActionId: (id: string | null) => void;
  onUpdateConfig: (patch: Partial<StageConfig>) => void;
  onUploadBackground: (file: File) => void;
  onClearBackground: () => void;
  onSavePreset: (name: string) => void;
  onApplyPreset: (id: string) => void;
  onRenamePreset: (id: string, name: string) => void;
  onOverwritePreset: (id: string) => void;
  onDeletePreset: (id: string) => void;
}

const BINDING_OPTIONS: Array<{ value: ActionBinding; label: string; short: string }> = [
  { value: 'idle', label: '待机', short: '待机' },
  { value: 'move_up', label: '上 (W)', short: 'W' },
  { value: 'move_down', label: '下 (S)', short: 'S' },
  { value: 'move_left', label: '左 (A)', short: 'A' },
  { value: 'move_right', label: '右 (D)', short: 'D' },
  { value: 'move_up_left', label: '左上 (W+A)', short: 'W+A' },
  { value: 'move_up_right', label: '右上 (W+D)', short: 'W+D' },
  { value: 'move_down_left', label: '左下 (S+A)', short: 'S+A' },
  { value: 'move_down_right', label: '右下 (S+D)', short: 'S+D' },
  { value: 'jump', label: '跳跃 (Space)', short: 'SPACE' },
  { value: 'skill', label: '技能键', short: '技能' },
];

const BACKGROUND_OPTIONS: Array<{ value: StageBackground; label: string }> = [
  { value: 'grid', label: '网格' },
  { value: 'checker', label: '棋盘' },
  { value: 'solid', label: '纯色' },
  { value: 'arena', label: '场地' },
  { value: 'studio', label: '暗室' },
  { value: 'image', label: '图片' },
];

const BACKGROUND_FIT_OPTIONS: Array<{ value: BackgroundFit; label: string }> = [
  { value: 'cover', label: '填充' },
  { value: 'contain', label: '完整' },
  { value: 'tile', label: '平铺' },
];

/** 「新增动作」下拉菜单：单个添加 / 按行数批量添加 */
const AddActionMenu: React.FC<{
  variant?: 'compact' | 'prominent';
  byRowsDisabled?: boolean;
  onAddAction: () => void;
  onAddByRows: () => void;
}> = ({ variant = 'compact', byRowsDisabled = false, onAddAction, onAddByRows }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // 点击菜单外部 / Escape 关闭
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={
          variant === 'prominent'
            ? 'inline-flex items-center gap-1 h-7 px-3 rounded-md text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors cursor-pointer'
            : 'inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors whitespace-nowrap cursor-pointer'
        }
      >
        <Plus className="w-3.5 h-3.5" />
        <span>{variant === 'prominent' ? '新增动作' : '新增'}</span>
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          role="menu"
          aria-label="新增动作选项"
          className="absolute right-0 top-full mt-1 z-50 w-48 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onAddAction();
            }}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
          >
            <Plus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            添加动作
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              if (byRowsDisabled) return;
              setOpen(false);
              onAddByRows();
            }}
            disabled={byRowsDisabled}
            title={byRowsDisabled ? '图集帧模式下不可用' : undefined}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer text-left"
          >
            <Layers className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            根据行数添加动作
          </button>
        </div>
      )}
    </div>
  );
};

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  actions,
  selectedActionId,
  editingActionId,
  showOtherActionRanges,
  imageElement,
  grid,
  atlasFrames,
  blankFrames,
  playingActionId,
  totalFrames,
  gridRows,
  gridCols,
  config,
  customBackground,
  presets,
  activePresetId,
  capturingActionId,
  onSelectAction,
  onToggleEditAction,
  onAddAction,
  onAddActionsByRows,
  onClearAllActions,
  onUpdateAction,
  onDeleteAction,
  onTriggerAction,
  onSetCapturingActionId,
  onUpdateConfig,
  onUploadBackground,
  onClearBackground,
  onSavePreset,
  onApplyPreset,
  onRenamePreset,
  onOverwritePreset,
  onDeletePreset,
}) => {
  const bgInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<'actions' | 'presets'>('actions');
  const [hoveredActionId, setHoveredActionId] = useState<string | null>(null);
  const [inlineEditingActionId, setInlineEditingActionId] = useState<string | null>(null);
  const [newPresetName, setNewPresetName] = useState('');
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [editingPresetName, setEditingPresetName] = useState('');
  const [rowsDialogOpen, setRowsDialogOpen] = useState(false);

  // Capture next key press when binding a skill hotkey
  useEffect(() => {
    if (!capturingActionId) return;

    const handleCapture = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        onSetCapturingActionId(null);
        return;
      }
      const key = normalizeKey(e.key);
      if (['shift', 'control', 'alt', 'meta'].includes(key)) return;
      onUpdateAction(capturingActionId, { binding: 'skill', hotkey: key });
      onSetCapturingActionId(null);
    };

    window.addEventListener('keydown', handleCapture, true);
    return () => window.removeEventListener('keydown', handleCapture, true);
  }, [capturingActionId, onUpdateAction, onSetCapturingActionId]);

  const maxFrameIdx = Math.max(0, totalFrames - 1);

  const handleCreatePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPresetName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setNewPresetName('');
  };

  const handleStartEditPreset = (preset: StagePreset) => {
    setEditingPresetId(preset.id);
    setEditingPresetName(preset.name);
  };

  const handleCommitPresetEdit = (id: string) => {
    const trimmed = editingPresetName.trim();
    if (trimmed) {
      onRenamePreset(id, trimmed);
    }
    setEditingPresetId(null);
  };

  return (
    <aside
      aria-label="动作与舞台参数"
      className="w-80 xl:w-[348px] shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-0"
    >
      {/* Section 1: Actions / Presets Tabbed Panel */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="h-10 shrink-0 px-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          {/* Tab Switcher */}
          <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('actions')}
              aria-pressed={activeTab === 'actions'}
              className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab === 'actions'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <span>动作</span>
              <span className="font-mono tabular-nums text-[11px] opacity-70">
                {actions.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('presets');
                setHoveredActionId(null);
                setInlineEditingActionId(null);
              }}
              aria-pressed={activeTab === 'presets'}
              className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab === 'presets'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <span>预设</span>
              <span className="font-mono tabular-nums text-[11px] opacity-70">
                {presets.length}
              </span>
            </button>
          </div>

          {activeTab === 'actions' && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onClearAllActions}
                disabled={actions.length === 0}
                aria-label="清空全部动作"
                className="h-7 px-2 rounded-md text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
              >
                清空
              </button>
              <AddActionMenu
                onAddAction={onAddAction}
                onAddByRows={() => setRowsDialogOpen(true)}
                byRowsDisabled={gridRows == null}
              />
            </div>
          )}
        </div>

        {/* Actions Tab Content */}
        {activeTab === 'actions' ? (
          <div
            data-testid="action-list"
            className="flex-1 overflow-y-auto thin-scrollbar divide-y divide-slate-100 dark:divide-slate-800/80"
          >
            {actions.length === 0 ? (
              <div className="h-full min-h-36 flex flex-col items-center justify-center gap-2.5 text-center px-4">
                <span className="text-xs text-slate-400 dark:text-slate-500">
                  暂无动作
                </span>
                <AddActionMenu
                  variant="prominent"
                  onAddAction={onAddAction}
                  onAddByRows={() => setRowsDialogOpen(true)}
                  byRowsDisabled={gridRows == null}
                />
              </div>
            ) : (
              actions.map((action, index) => {
                const isSelected = action.id === selectedActionId;
                const isEditingOnGrid = action.id === editingActionId;
                const isLive = action.id === playingActionId;
                const isCapturing = capturingActionId === action.id;

                const bindingText =
                  action.binding === 'skill'
                    ? (action.hotkey === 'space' ? 'SPACE' : (action.hotkey || '-').toUpperCase())
                    : BINDING_OPTIONS.find((b) => b.value === action.binding)?.short ?? '';

                return (
                  <div
                    key={action.id}
                    onPointerEnter={(event) => {
                      if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
                        setHoveredActionId(action.id);
                      }
                    }}
                    onPointerLeave={() => setHoveredActionId(null)}
                    className={`px-3.5 py-2.5 transition-colors ${
                      isSelected || isEditingOnGrid
                        ? 'bg-blue-50/75 dark:bg-blue-950/35'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {/* Row header */}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectAction(action.id)}
                        className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                      >
                        <ActionThumbnail
                          action={action}
                          active={isEditingOnGrid || hoveredActionId === action.id || (isSelected && inlineEditingActionId === action.id)}
                          totalFrames={totalFrames}
                          defaultFps={config.fps}
                          blankFrames={blankFrames}
                          imageElement={imageElement}
                          grid={grid}
                          atlasFrames={atlasFrames}
                          pixelated={config.pixelated}
                        />
                        {editingActionId && showOtherActionRanges && !isEditingOnGrid && (
                          <span
                            aria-hidden="true"
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: getActionRangeColor(index) }}
                          />
                        )}
                        <span
                          className={`text-xs font-semibold truncate ${
                            isLive || isEditingOnGrid
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {action.name}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                          {action.startFrame}–{action.endFrame}
                        </span>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[11px] font-mono font-semibold text-blue-600 dark:text-blue-400 min-w-6 text-right mr-0.5">
                          {bindingText}
                        </span>

                        <button
                          type="button"
                          onClick={() => onToggleEditAction(action.id)}
                          aria-label={`编辑动作 ${action.name}`}
                          aria-pressed={isEditingOnGrid}
                          title="网格选帧编辑"
                          className={`w-6 h-6 rounded flex items-center justify-center transition-colors cursor-pointer ${
                            isEditingOnGrid
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-500 hover:text-blue-600 hover:bg-blue-100/70 dark:hover:bg-blue-900/40 dark:hover:text-blue-300'
                          }`}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            onSelectAction(action.id);
                            onTriggerAction(action.id);
                          }}
                          aria-label={`播放动作 ${action.name}`}
                          title="试播"
                          className="w-6 h-6 rounded flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-100/70 dark:hover:bg-blue-900/40 dark:hover:text-blue-300 transition-colors cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteAction(action.id)}
                          aria-label={`删除动作 ${action.name}`}
                          title="删除"
                          className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Inline Editor when selected */}
                    {isSelected && (
                      <div
                        className="mt-2.5 pt-2.5 border-t border-blue-200/60 dark:border-blue-900/50 space-y-2"
                        onFocus={() => setInlineEditingActionId(action.id)}
                        onBlur={(event) => {
                          if (!event.currentTarget.contains(event.relatedTarget)) setInlineEditingActionId(null);
                        }}
                      >
                        {/* Name & Binding row */}
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={action.name}
                            onChange={(e) => onUpdateAction(action.id, { name: e.target.value })}
                            aria-label="动作名称"
                            placeholder="动作名称"
                            className="h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                          />

                          <div className="flex items-center gap-1">
                            <select
                              value={action.binding}
                              onChange={(e) => {
                                const nextBinding = e.target.value as ActionBinding;
                                onUpdateAction(action.id, {
                                  binding: nextBinding,
                                  hotkey:
                                    nextBinding === 'skill' ? action.hotkey || 'j' : undefined,
                                  loop: nextBinding !== 'skill' && nextBinding !== 'jump',
                                });
                              }}
                              aria-label="动作绑定"
                              className="flex-1 min-w-0 h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                            >
                              {BINDING_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>

                            {action.binding === 'skill' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onSetCapturingActionId(isCapturing ? null : action.id)
                                }
                                aria-label="绑定快捷键"
                                className={`h-7 min-w-10 px-2 rounded border text-xs font-mono font-semibold uppercase transition-colors cursor-pointer shrink-0 ${
                                  isCapturing
                                    ? 'border-blue-600 bg-blue-600 text-white'
                                    : 'border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-950 text-blue-600 dark:text-blue-400 hover:border-blue-500'
                                }`}
                              >
                                {isCapturing
                                  ? '...'
                                  : action.hotkey === 'space'
                                    ? 'SPC'
                                    : action.hotkey || '设键'}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Range & FPS row */}
                        <div className="grid grid-cols-3 gap-2">
                          <label className="flex flex-col gap-0.5">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              起始帧
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={maxFrameIdx}
                              value={action.startFrame}
                              onChange={(e) => {
                                const v = Math.max(
                                  0,
                                  Math.min(maxFrameIdx, Number(e.target.value) || 0)
                                );
                                onUpdateAction(action.id, { startFrame: v });
                              }}
                              className="h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                            />
                          </label>

                          <label className="flex flex-col gap-0.5">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              结束帧
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={maxFrameIdx}
                              value={action.endFrame}
                              onChange={(e) => {
                                const v = Math.max(
                                  0,
                                  Math.min(maxFrameIdx, Number(e.target.value) || 0)
                                );
                                onUpdateAction(action.id, { endFrame: v });
                              }}
                              className="h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                            />
                          </label>

                          <label className="flex flex-col gap-0.5">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              帧率
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={60}
                              placeholder={String(config.fps)}
                              value={action.fps ?? ''}
                              onChange={(e) => {
                                const raw = e.target.value.trim();
                                onUpdateAction(action.id, {
                                  fps:
                                    raw === ''
                                      ? undefined
                                      : Math.max(1, Math.min(60, Number(raw) || 1)),
                                });
                              }}
                              className="h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                            />
                          </label>
                        </div>

                        {/* Loop & FlipX toggles */}
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => onUpdateAction(action.id, { loop: !action.loop })}
                            aria-pressed={action.loop}
                            className={`flex-1 h-7 rounded border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                              action.loop
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <Repeat className="w-3 h-3" />
                            <span>循环</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onUpdateAction(action.id, { flipX: !action.flipX })}
                            aria-pressed={action.flipX}
                            className={`flex-1 h-7 rounded border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                              action.flipX
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <FlipHorizontal2 className="w-3 h-3" />
                            <span>水平翻转</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          /* Presets Tab Content */
          <div className="flex-1 flex flex-col min-h-0">
            <form
              onSubmit={handleCreatePreset}
              className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800/80 flex items-center gap-2"
            >
              <input
                type="text"
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                aria-label="新预设名称"
                placeholder="输入新预设名称"
                className="flex-1 min-w-0 h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={!newPresetName.trim()}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="w-3 h-3" />
                <span>保存当前</span>
              </button>
            </form>

            <div
              data-testid="preset-list"
              className="flex-1 overflow-y-auto thin-scrollbar divide-y divide-slate-100 dark:divide-slate-800/80"
            >
              {presets.length === 0 ? (
                <div className="h-full min-h-32 flex items-center justify-center text-xs text-slate-400 dark:text-slate-500">
                  暂无预设
                </div>
              ) : (
                presets.map((preset) => {
                  const isEditing = editingPresetId === preset.id;
                  const isActive = activePresetId === preset.id;

                  return (
                    <div
                      key={preset.id}
                      className={`px-3.5 py-2.5 transition-colors ${
                        isActive
                          ? 'bg-blue-50/75 dark:bg-blue-950/35'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {isEditing ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingPresetName}
                              onChange={(e) => setEditingPresetName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleCommitPresetEdit(preset.id);
                                if (e.key === 'Escape') setEditingPresetId(null);
                              }}
                              aria-label="编辑预设名称"
                              className="flex-1 min-w-0 h-7 px-2 rounded border border-blue-500 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleCommitPresetEdit(preset.id)}
                              aria-label="保存预设名称"
                              className="w-7 h-7 rounded bg-blue-600 text-white flex items-center justify-center hover:bg-blue-700 cursor-pointer shrink-0"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPresetId(null)}
                              aria-label="取消编辑预设"
                              className="w-7 h-7 rounded border border-slate-200 dark:border-slate-700 text-slate-500 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = editingPresetName.trim();
                              if (trimmed && trimmed !== preset.name) {
                                onRenamePreset(preset.id, trimmed);
                              }
                              onOverwritePreset(preset.id);
                              setEditingPresetId(null);
                            }}
                            className="w-full h-7 rounded border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>用当前配置覆盖此预设</span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-xs font-semibold truncate ${
                                isActive
                                  ? 'text-blue-600 dark:text-blue-400'
                                  : 'text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              {preset.name}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                              <span>
                                {preset.grid.cols}×{preset.grid.rows}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans">{preset.actions.length}动作</span>
                              <span aria-hidden="true">·</span>
                              <span>{preset.config.fps}fps</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onApplyPreset(preset.id)}
                              aria-label={`应用预设 ${preset.name}`}
                              className="h-6 px-2 rounded text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-100/70 dark:hover:bg-blue-900/40 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              应用
                            </button>

                            <button
                              type="button"
                              onClick={() => handleStartEditPreset(preset)}
                              aria-label={`编辑预设 ${preset.name}`}
                              title="编辑预设"
                              className="w-6 h-6 rounded flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-100/70 dark:hover:bg-blue-900/40 dark:hover:text-blue-300 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>

                            <button
                              type="button"
                              onClick={() => onDeletePreset(preset.id)}
                              aria-label={`删除预设 ${preset.name}`}
                              title="删除预设"
                              className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Section 2: Stage Parameters */}
      <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 px-3.5 py-3 bg-slate-50/70 dark:bg-slate-950/50 space-y-3">
        <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
          舞台参数
        </h2>

        {/* Background selector */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">背景</span>
            <input
              ref={bgInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              aria-label="选择舞台背景图"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onUploadBackground(file);
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => bgInputRef.current?.click()}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              <ImagePlus className="w-3 h-3" />
              <span>上传背景图</span>
            </button>
          </div>

          <div className="grid grid-cols-6 gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
            {BACKGROUND_OPTIONS.map((bg) => {
              const active = config.background === bg.value;
              return (
                <button
                  key={bg.value}
                  type="button"
                  onClick={() => {
                    if (bg.value === 'image' && !customBackground) {
                      bgInputRef.current?.click();
                      return;
                    }
                    onUpdateConfig({ background: bg.value });
                  }}
                  aria-pressed={active}
                  className={`h-7 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {bg.label}
                </button>
              );
            })}
          </div>

          {customBackground && config.background === 'image' && (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-1 p-0.5 rounded-md bg-slate-200/60 dark:bg-slate-800/70">
                {BACKGROUND_FIT_OPTIONS.map((opt) => {
                  const fitActive = config.backgroundFit === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onUpdateConfig({ backgroundFit: opt.value })}
                      aria-pressed={fitActive}
                      className={`h-6 px-2 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        fitActive
                          ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1 min-w-0">
                <span
                  className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-24"
                  title={customBackground.name}
                >
                  {customBackground.name}
                </span>
                <button
                  type="button"
                  onClick={onClearBackground}
                  aria-label="清除背景图"
                  title="清除背景图"
                  className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sliders: FPS, Move Speed, Scale */}
        <div className="space-y-2.5">
          <SliderRow
            label="全局帧率"
            value={config.fps}
            min={1}
            max={30}
            step={1}
            unit=" fps"
            onChange={(v) => onUpdateConfig({ fps: v })}
          />
          <SliderRow
            label="移动速度"
            value={config.moveSpeed}
            min={40}
            max={500}
            step={10}
            unit=" px/s"
            onChange={(v) => onUpdateConfig({ moveSpeed: v })}
          />
          <SliderRow
            label="角色缩放"
            value={config.scale}
            min={0.5}
            max={5}
            step={0.25}
            unit="×"
            format={(v) => Number(v.toFixed(2)).toString()}
            onChange={(v) => onUpdateConfig({ scale: v })}
          />
          <SliderRow
            label="脚底线"
            value={Math.round((config.footLineY ?? 0.92) * 100)}
            min={0}
            max={100}
            step={1}
            unit="%"
            format={(v) => v.toString()}
            onChange={(v) => onUpdateConfig({ footLineY: v / 100 })}
          />
        </div>

        {/* Crisp pixel & Auto flipX & Foot shadow toggles */}
        <div className="grid grid-cols-3 gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => onUpdateConfig({ pixelated: !config.pixelated })}
            aria-pressed={config.pixelated}
            className={`h-7 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              config.pixelated
                ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300 dark:bg-blue-500/20'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
            }`}
          >
            像素锐化
          </button>

          <button
            type="button"
            onClick={() => onUpdateConfig({ autoFlipX: !config.autoFlipX })}
            aria-pressed={config.autoFlipX}
            className={`h-7 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              config.autoFlipX
                ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300 dark:bg-blue-500/20'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
            }`}
          >
            自动左右翻转
          </button>

          <button
            type="button"
            onClick={() => onUpdateConfig({ showFootShadow: !(config.showFootShadow ?? true) })}
            aria-pressed={config.showFootShadow ?? true}
            title="在脚底水平线处绘制椭圆阴影"
            className={`h-7 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              config.showFootShadow ?? true
                ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300 dark:bg-blue-500/20'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
            }`}
          >
            脚底阴影
          </button>
        </div>
      </div>

      {/* 根据行数添加动作 */}
      <RowsPerActionDialog
        open={rowsDialogOpen}
        gridRows={gridRows}
        gridCols={gridCols}
        totalFrames={totalFrames}
        onConfirm={(rowsPerAction) => {
          setRowsDialogOpen(false);
          onAddActionsByRows(rowsPerAction);
        }}
        onClose={() => setRowsDialogOpen(false)}
      />
    </aside>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  format?: (v: number) => string;
  onChange: (value: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit,
  format,
  onChange,
}) => (
  <div className="flex items-center gap-2.5">
    <span className="text-xs text-slate-600 dark:text-slate-300 w-14 shrink-0">
      {label}
    </span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      aria-label={label}
      onChange={(e) => onChange(Number(e.target.value))}
      className="flex-1 h-1.5 accent-blue-600 cursor-pointer"
    />
    <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 w-14 text-right shrink-0">
      {format ? format(value) : value}
      {unit}
    </span>
  </div>
);

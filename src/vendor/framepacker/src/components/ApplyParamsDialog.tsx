import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardCopy,
  CheckSquare,
  Clock,
  FileArchive,
  FileVideo,
  Gauge,
  Image as ImageIcon,
  ListChecks,
  Square,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { WorkspaceAsset } from '../types/FrameStudio';
import {
  ApplyParamFields,
  getAssetEditParams,
} from '../utils/applyParams';
import { formatTimecode } from '../utils/timecode';

interface ApplyParamsDialogProps {
  /** 打开时渲染（条件挂载，每次打开状态重置）。 */
  source: WorkspaceAsset;
  assets: WorkspaceAsset[];
  onClose: () => void;
  onApply: (targetIds: string[], fields: ApplyParamFields) => void;
}

const FIELD_META: {
  key: keyof ApplyParamFields;
  label: string;
  icon: React.ReactNode;
}[] = [
  { key: 'timeRange', label: '时间范围', icon: <Clock className="w-3.5 h-3.5" /> },
  { key: 'fps', label: '帧率', icon: <Gauge className="w-3.5 h-3.5" /> },
  { key: 'frameSelection', label: '选中帧数', icon: <ListChecks className="w-3.5 h-3.5" /> },
  { key: 'editParams', label: '帧编辑参数', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
];

export function ApplyParamsDialog({
  source,
  assets,
  onClose,
  onApply,
}: ApplyParamsDialogProps) {
  const targets = useMemo(
    () => assets.filter((a) => a.id !== source.id),
    [assets, source.id]
  );

  // 参数默认全选
  const [fields, setFields] = useState<ApplyParamFields>({
    timeRange: true,
    fps: true,
    frameSelection: true,
    editParams: true,
  });
  // 目标素材默认全选
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(targets.map((a) => a.id))
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const sourceEdit = useMemo(() => getAssetEditParams(source), [source]);

  const fieldValues: Record<keyof ApplyParamFields, string> = {
    timeRange: source.extractRange
      ? `${formatTimecode(source.extractRange.start)} – ${formatTimecode(source.extractRange.end)}`
      : '完整时长',
    fps: `${source.fps} FPS`,
    frameSelection: `${source.frames.filter((frame) => frame.selected).length} / ${source.frames.length} 帧 · 仅同总帧数`,
    editParams: sourceEdit
      ? `来自第 ${sourceEdit.frameIndex + 1} 帧 · 仅应用到目标选中帧`
      : '无编辑 · 仅还原目标选中帧',
  };

  const allSelected = targets.length > 0 && selectedIds.size === targets.length;
  const selectedCount = selectedIds.size;
  const fieldsCount = (Object.keys(fields) as (keyof ApplyParamFields)[]).filter(
    (k) => fields[k]
  ).length;
  const canApply = selectedCount > 0 && fieldsCount > 0;
  const hasVideoTarget = targets.some(
    (a) => a.source && selectedIds.has(a.id)
  );
  const hasUnextractedVideoTarget =
    ((fields.frameSelection && source.frames.length > 0) || (fields.editParams && Boolean(sourceEdit))) &&
    targets.some(
      (a) => a.source?.url && a.frames.length === 0 && selectedIds.has(a.id)
    );

  const toggleField = (key: keyof ApplyParamFields) => {
    setFields((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleTarget = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelectedIds((prev) =>
      prev.size === targets.length ? new Set() : new Set(targets.map((a) => a.id))
    );
  };

  const getKindIcon = (kind: WorkspaceAsset['kind']) => {
    switch (kind) {
      case 'video':
        return <FileVideo className="w-4 h-4 text-[#2563EB]" />;
      case 'zip':
        return <FileArchive className="w-4 h-4 text-[#2563EB]" />;
      default:
        return <ImageIcon className="w-4 h-4 text-[#2563EB]" />;
    }
  };

  const handleApply = () => {
    if (!canApply) return;
    onApply([...selectedIds], fields);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="apply-params-dialog-title"
      data-testid="apply-params-dialog"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2140]/35 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-white border border-[#BFDBFE] shadow-xl p-5 flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
              <ClipboardCopy className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3
                id="apply-params-dialog-title"
                className="text-sm font-semibold text-[#0F2140]"
              >
                应用到其他素材
              </h3>
              <p className="text-xs text-[#738EB5] truncate">
                来源：{source.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="关闭弹窗"
            onClick={onClose}
            className="p-1 text-[#738EB5] hover:text-[#0F2140] rounded-md shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 参数选择 */}
        <div className="mt-4 shrink-0">
          <div className="text-xs font-semibold text-[#4A658C]">覆盖参数</div>
          <div className="mt-2 space-y-1.5">
            {FIELD_META.map(({ key, label, icon }) => (
              <label
                key={key}
                data-testid={`apply-params-field-${key}`}
                className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg border transition-colors ${
                  fields[key]
                    ? 'bg-[#EFF6FF] border-[#BFDBFE]'
                    : 'bg-white border-[#E2ECFA] hover:bg-[#F8FBFF]'
                } cursor-pointer`}
              >
                <input
                  type="checkbox"
                  className="accent-[#2563EB] w-3.5 h-3.5"
                  checked={fields[key]}
                  onChange={() => toggleField(key)}
                />
                <span className="flex items-center gap-1.5 text-xs font-medium text-[#0F2140] shrink-0">
                  <span className="text-[#2563EB]">{icon}</span>
                  {label}
                </span>
                <span className="ml-auto text-[11px] font-mono text-[#4A658C] tabular-nums truncate">
                  {fieldValues[key]}
                </span>
              </label>
            ))}
          </div>
          {fields.timeRange && !hasVideoTarget && (
            <p className="mt-2 text-[11px] text-[#B45309]">
              时间范围仅对视频素材生效，当前选中的目标不含视频素材。
            </p>
          )}
        </div>

        {/* 目标素材 */}
        <div className="mt-4 flex flex-col min-h-0">
          <div className="flex items-center justify-between shrink-0">
            <div className="text-xs font-semibold text-[#4A658C]">
              应用到（{selectedCount}/{targets.length}）
            </div>
            <button
              type="button"
              onClick={toggleAll}
              className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#1D4ED8] rounded-md hover:bg-[#EFF6FF]"
            >
              {allSelected ? (
                <CheckSquare className="w-3.5 h-3.5" />
              ) : (
                <Square className="w-3.5 h-3.5" />
              )}
              {allSelected ? '取消全选' : '全选'}
            </button>
          </div>
          <div className="mt-2 min-h-0 overflow-y-auto space-y-1.5 pr-1">
            {targets.map((asset) => {
              const checked = selectedIds.has(asset.id);
              return (
                <label
                  key={asset.id}
                  data-testid={`apply-params-target-${asset.id}`}
                  className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg border transition-colors ${
                    checked
                      ? 'bg-[#EFF6FF] border-[#BFDBFE]'
                      : 'bg-white border-[#E2ECFA] hover:bg-[#F8FBFF]'
                  } cursor-pointer`}
                >
                  <input
                    type="checkbox"
                    className="accent-[#2563EB] w-3.5 h-3.5"
                    checked={checked}
                    onChange={() => toggleTarget(asset.id)}
                  />
                  <div className="w-9 h-7 rounded border border-[#D9E6FA] checkerboard-bg overflow-hidden flex items-center justify-center shrink-0">
                    {asset.frames[0]?.editedThumbUrl ??
                    asset.frames[0]?.originalThumbUrl ??
                    asset.thumbUrl ? (
                      <img
                        src={
                          asset.frames[0]?.editedThumbUrl ??
                          asset.frames[0]?.originalThumbUrl ??
                          asset.thumbUrl!
                        }
                        alt={asset.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      getKindIcon(asset.kind)
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[#0F2140] truncate">
                      {asset.name}
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[10px] text-[#4A658C] tabular-nums truncate">
                      {asset.frames.length > 0 ? (
                        <span className="text-[#2563EB] font-medium">
                          {asset.frames.length} 帧
                        </span>
                      ) : asset.source ? (
                        <span>{formatTimecode(asset.source.duration)}</span>
                      ) : null}
                      {asset.fps > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{asset.fps} FPS</span>
                        </>
                      )}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* 底部操作 */}
        <div className="mt-4 pt-4 border-t border-[#EDF3FC] flex flex-col gap-2.5 shrink-0">
          <p className="text-[11px] text-[#738EB5]">
            应用后转入后台处理：素材列表将显示加载状态，完成后缩略图自动更新。
          </p>
          {hasUnextractedVideoTarget && (
            <p className="text-[11px] text-[#1D4ED8]">
              {fields.frameSelection && source.frames.length > 0
                ? `未提取的视频将自动提取 ${source.frames.length} 帧，再同步选帧。`
                : '未提取的视频将按时间范围和帧率自动提取，选帧后可应用编辑参数。'}
            </p>
          )}
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#1E3A8A] bg-[#F4F8FF] border border-[#D9E6FA] rounded-lg hover:bg-[#E8F1FF] transition-colors whitespace-nowrap"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={!canApply}
              data-testid="apply-params-apply-btn"
              className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              应用到 {selectedCount} 个素材
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import {
  Button, Check, Checkbox,
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@flow-spaces/ui';
import { SearchBar } from './right-panel/search.jsx';
import { applyNodePickerFilters, buildNodePickerTypeOptions, filterNodePickerItems } from '../utils/node-picker.js';

// 默认值必须保持引用稳定，否则初始化 effect 会在自身更新后再次触发。
const EMPTY_ITEMS = Object.freeze([]);
const EMPTY_SELECTED_IDS = Object.freeze([]);

const OUTPUT_MODES = [
  { value: 'has', label: '有输出' },
  { value: 'none', label: '无输出' },
  { value: 'all', label: '全部' },
];

export default function CanvasNodePickerDialog({
  open, items = EMPTY_ITEMS, initialSelectedIds = EMPTY_SELECTED_IDS,
  title = '选择画布节点', description, confirmLabel = '确定',
  onConfirm, onClose,
}) {
  const [query, setQuery] = useState('');
  const [activeTypes, setActiveTypes] = useState(new Set());
  const [outputMode, setOutputMode] = useState('has');
  const [selected, setSelected] = useState(new Set());

  const outputAware = useMemo(
    () => items.some((item) => typeof item?.hasOutput === 'boolean'),
    [items],
  );

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveTypes(new Set());
    setOutputMode(outputAware ? 'has' : 'all');
    setSelected(new Set(initialSelectedIds));
  }, [open, outputAware, initialSelectedIds]);

  const typeOptions = useMemo(() => buildNodePickerTypeOptions(items), [items]);
  const filters = useMemo(() => {
    const result = [];
    if (activeTypes.size) {
      result.push({ id: 'type', field: 'type', operator: 'is_any_of', values: [...activeTypes] });
    }
    if (outputAware && outputMode !== 'all') {
      result.push({ id: 'hasOutput', field: 'hasOutput', operator: 'is_any_of', values: [outputMode === 'has'] });
    }
    return result;
  }, [activeTypes, outputAware, outputMode]);

  const filtered = useMemo(
    () => applyNodePickerFilters(filterNodePickerItems(items, query), filters),
    [items, query, filters],
  );

  const toggleSelected = (id, checked) => setSelected((current) => {
    const next = new Set(current);
    if (checked) next.add(id);
    else next.delete(id);
    return next;
  });
  const toggleType = (label, checked) => setActiveTypes((current) => {
    const next = new Set(current);
    if (checked) next.add(label);
    else next.delete(label);
    return next;
  });
  const selectFiltered = (checked) => setSelected((current) => {
    const next = new Set(current);
    for (const item of filtered) {
      if (checked) next.add(item.id);
      else next.delete(item.id);
    }
    return next;
  });

  const handleConfirm = () => {
    if (!selected.size) return;
    onConfirm?.([...selected]);
  };

  const hasActiveFilter = Boolean(query.trim()) || activeTypes.size > 0 || (outputAware && outputMode !== 'all');
  const noMatch = hasActiveFilter ? '没有匹配的节点' : '暂无可选节点';
  const typeTriggerLabel = activeTypes.size ? `类型：${activeTypes.size} 项` : '类型：全部';
  const outputModeLabel = OUTPUT_MODES.find((mode) => mode.value === outputMode)?.label || '全部';

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose?.(); }}>
      <DialogContent className="overflow-hidden p-0" style={{ width: '420px', maxWidth: '92vw' }}>
        <DialogHeader className="p-5 pb-3">
          <DialogTitle className="text-sm">{title}</DialogTitle>
          {description && (
            <DialogDescription className="text-[12px] text-muted-foreground">{description}</DialogDescription>
          )}
        </DialogHeader>

        <div className="nodrag nopan nowheel flex min-w-0 flex-col gap-2 overflow-hidden px-5 pb-1">
          <SearchBar value={query} onChange={setQuery} placeholder="搜索节点标题 / 类型 / 产出" />
          {(typeOptions.length > 1 || outputAware) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {typeOptions.length > 1 && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={(
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-[11px] font-normal text-muted-foreground hover:text-foreground"
                      >
                        {typeTriggerLabel}
                      </Button>
                    )}
                  />
                  <DropdownMenuContent align="start" className="w-44">
                    {typeOptions.map((option) => {
                      const checked = activeTypes.has(option.label);
                      return (
                        <DropdownMenuItem
                          key={option.label}
                          className="text-xs"
                          closeOnClick={false}
                          onClick={() => toggleType(option.label, !checked)}
                        >
                          <span className="flex h-3.5 w-3.5 items-center justify-center">
                            {checked && <Check className="h-3.5 w-3.5" />}
                          </span>
                          {option.label}（{option.count}）
                        </DropdownMenuItem>
                      );
                    })}
                    {activeTypes.size > 0 && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-xs" onClick={() => setActiveTypes(new Set())}>
                          清除类型筛选
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {outputAware && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={(
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-[11px] font-normal text-muted-foreground hover:text-foreground"
                      >
                        输出：{outputModeLabel}
                      </Button>
                    )}
                  />
                  <DropdownMenuContent align="start" className="w-32">
                    {OUTPUT_MODES.map((mode) => (
                      <DropdownMenuItem
                        key={mode.value}
                        className="text-xs"
                        onClick={() => setOutputMode(mode.value)}
                      >
                        <span className="flex w-4 shrink-0 items-center justify-center">
                          {mode.value === outputMode ? <Check className="h-3.5 w-3.5" /> : null}
                        </span>
                        {mode.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          )}
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>共 {filtered.length} 个，已选 {selected.size} 个</span>
            {filtered.length > 0 && (
              <span className="flex gap-2">
                <button type="button" className="hover:text-foreground" onClick={() => selectFiltered(true)}>全选</button>
                <button type="button" className="hover:text-foreground" onClick={() => selectFiltered(false)}>清空</button>
              </span>
            )}
          </div>
        </div>

        <div className="flex max-h-72 flex-col gap-1.5 overflow-y-auto px-5 py-2">
          {filtered.length === 0 ? (
            <p className="px-1 py-6 text-center text-xs text-muted-foreground">{noMatch}</p>
          ) : filtered.map((item) => {
            const ItemIcon = item.icon;
            return (
              <label
                key={item.id}
                className="flex cursor-pointer items-center gap-2.5 rounded border border-border p-2 text-left transition hover:border-primary/60"
              >
                <Checkbox
                  checked={selected.has(item.id)}
                  onCheckedChange={(checked) => toggleSelected(item.id, Boolean(checked))}
                />
                <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded bg-muted">
                  {item.thumb ? (
                    <img src={item.thumb} alt="" className="h-full w-full object-cover" />
                  ) : ItemIcon ? (
                    <ItemIcon className="h-4 w-4 text-muted-foreground" />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">{item.title}</span>
                  {(item.subtitle || item.typeLabel) && (
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {[item.typeLabel, item.subtitle].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </span>
                {item.badge && (
                  <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">{item.badge}</span>
                )}
              </label>
            );
          })}
        </div>

        <DialogFooter className="gap-2 p-5 pt-3">
          <Button type="button" variant="outline" onClick={onClose}>取消</Button>
          <Button type="button" disabled={!selected.size} onClick={handleConfirm}>
            {confirmLabel}{selected.size > 0 ? `（${selected.size}）` : ''}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, Masonry, toast } from '@flow-spaces/ui';
import { Check, Search, X } from '@flow-spaces/ui';

/**
 * 素材图库编辑器弹窗（六库合一，由 GalleryLibraryNode 打开）。
 *
 *  - libraries: [{ key, library }]，library 形如 { TITLE, COUNT, ITEMS, CATEGORIES, thumbUrl, rawUrl }；
 *  - browsing: { [key]: { category, keyword, selectedIds } } 每库独立浏览/选择状态，切库不丢已选；
 *  - 弹窗顶部库切换 chips 行（chip 徽标显示该库已选数），已选计数 = 跨库总数；
 *  - 底部已选横条：跨库已选缩略图横向滚动，hover 右上角 × 可从任意库移除单张。
 *
 * 关闭（任何方式）经 onApply({ activeKey, browsing, selected, applied:false }) 写回浏览状态；
 * 「应用为输出」applied=true，由节点侧额外写 status/output.images=selected.urls；
 * 「导入画布」直接调 onExportImages(selected.urls) 建图片展示节点。
 */
const PAGE_SIZE = 120;

export default function GalleryLibraryDialog({
  open,
  libraries = [],
  initialLibraryKey = '',
  initialBrowsing,
  onApply,
  onClose,
  onExportImages,
}) {
  const [activeKey, setActiveKey] = useState('');
  const [browsing, setBrowsing] = useState({});
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const scrollRef = useRef(null);

  const fallbackKey = libraries[0]?.key || '';

  // 每次打开时从节点 data 同步浏览/选择状态（selectedIds 拷贝，避免直接改节点 data 引用）
  useEffect(() => {
    if (!open) return;
    const seed = {};
    for (const { key } of libraries) {
      const state = initialBrowsing?.[key];
      seed[key] = {
        category: typeof state?.category === 'string' ? state.category : '',
        keyword: typeof state?.keyword === 'string' ? state.keyword : '',
        selectedIds: Array.isArray(state?.selectedIds) ? [...state.selectedIds] : [],
      };
    }
    setBrowsing(seed);
    setActiveKey(libraries.some((l) => l.key === initialLibraryKey) ? initialLibraryKey : fallbackKey);
    setVisibleCount(PAGE_SIZE);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅开弹窗时播种，弹窗内交互不重置
  }, [open]);

  const activeEntry = libraries.find((l) => l.key === activeKey) || libraries[0];
  const activeLibrary = activeEntry?.library;
  const active = browsing[activeKey] || { category: '', keyword: '', selectedIds: [] };

  const selectedTotal = useMemo(
    () => libraries.reduce((sum, { key }) => sum + (browsing[key]?.selectedIds?.length || 0), 0),
    [libraries, browsing],
  );

  const selectedSet = useMemo(() => new Set(active.selectedIds), [active.selectedIds]);

  const filtered = useMemo(() => {
    if (!activeLibrary) return [];
    const kw = active.keyword.trim().toLowerCase();
    return activeLibrary.ITEMS.filter(([cid, cat, kws]) => {
      if (active.category && cat !== active.category) return false;
      if (!kw) return true;
      return cid.toLowerCase().includes(kw) || kws.toLowerCase().includes(kw);
    });
  }, [activeLibrary, active.category, active.keyword]);

  const visible = filtered.slice(0, visibleCount);

  const patchActive = (patch) => {
    setBrowsing((prev) => ({
      ...prev,
      [activeKey]: { ...(prev[activeKey] || { category: '', keyword: '', selectedIds: [] }), ...patch },
    }));
  };

  const toggleSelect = (cid) => {
    const prevSel = browsing[activeKey]?.selectedIds || [];
    const next = prevSel.includes(cid) ? prevSel.filter((x) => x !== cid) : [...prevSel, cid];
    patchActive({ selectedIds: next });
  };

  const selectAllFiltered = () => {
    const prevSel = browsing[activeKey]?.selectedIds || [];
    patchActive({ selectedIds: [...new Set([...prevSel, ...filtered.map((it) => it[0])])] });
  };

  const switchLibrary = (key) => {
    if (key === activeKey) return;
    setActiveKey(key);
    setVisibleCount(PAGE_SIZE);
  };

  // 跨库汇总已选（按 libraries 顺序）：title/thumb 供底部横条展示，url=rawUrl 供导出
  const selectedEntries = useMemo(() => {
    const entries = [];
    for (const { key, library } of libraries) {
      const ids = browsing[key]?.selectedIds || [];
      for (const id of ids) {
        entries.push({
          key,
          id,
          title: library?.TITLE || key,
          thumb: library?.thumbUrl?.(id) || library?.rawUrl?.(id) || '',
          url: library?.rawUrl?.(id) || '',
        });
      }
    }
    return entries;
  }, [libraries, browsing]);

  // entries=[{key,id,url}]，urls 去掉无效 URL
  const collectSelected = () => ({
    entries: selectedEntries.map(({ key, id, url }) => ({ key, id, url })),
    urls: selectedEntries.map((e) => e.url).filter(Boolean),
  });

  // 从任意库移除一张已选（不限当前库），供底部横条移除钮
  const removeFromSelection = (key, cid) => {
    setBrowsing((prev) => {
      const ids = prev[key]?.selectedIds || [];
      if (!ids.includes(cid)) return prev;
      return {
        ...prev,
        [key]: {
          ...(prev[key] || { category: '', keyword: '', selectedIds: [] }),
          selectedIds: ids.filter((x) => x !== cid),
        },
      };
    });
  };

  // 任何关闭方式都先保存浏览/选择状态，避免误点遮罩丢选择；
  // applied=true 时节点侧额外写 status/output.images
  const handleApply = (applied) => {
    const selected = collectSelected();
    onApply?.({ activeKey, browsing, selected, applied });
    onClose?.();
  };

  const handleClose = () => handleApply(false);

  const handleExportToCanvas = () => {
    const { urls } = collectSelected();
    if (!urls.length) return;
    onExportImages?.(urls);
    toast(`已导入 ${urls.length} 张到画布`);
  };

  if (!activeLibrary) return null;

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) handleClose(); }}>
      <DialogContent
        className="flex flex-col gap-0 overflow-hidden p-0"
        style={{ width: '76vw', maxWidth: '76vw', maxHeight: '86vh', height: '86vh' }}
      >
        <DialogHeader className="flex-row items-center justify-between border-b border-border px-4 py-3 pr-12">
          <DialogTitle className="text-sm">
            {`素材图库 · ${activeLibrary.TITLE}`}（{activeLibrary.COUNT} 张）
          </DialogTitle>
          <span className="text-xs text-muted-foreground">已选 {selectedTotal} 张</span>
        </DialogHeader>

        {/* 库切换行：chip 内小徽标显示该库已选数 */}
        <div className="flex flex-wrap gap-1 border-b border-border px-4 py-2.5">
            {libraries.map(({ key, library }) => {
              const isActive = key === activeKey;
              const sel = browsing[key]?.selectedIds?.length || 0;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => switchLibrary(key)}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs transition ${
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:bg-primary/10 hover:text-primary'
                  }`}
                >
                  <span>{library.TITLE} {library.COUNT}</span>
                  {sel > 0 && (
                    <span
                      className={`rounded-full px-1.5 text-[10px] leading-4 ${
                        isActive ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-primary/15 text-primary'
                      }`}
                    >
                      选 {sel}
                    </span>
                  )}
                </button>
              );
            })}
        </div>

        {/* 工具行：分类 chips + 搜索 */}
        <div className="flex flex-col gap-2 border-b border-border px-4 py-2.5">
          <div className="flex flex-wrap gap-1">
            {[{ name: '全部', count: activeLibrary.COUNT }, ...activeLibrary.CATEGORIES].map((cat) => {
              const active2 = (active.category || '全部') === cat.name;
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => { patchActive({ category: cat.name === '全部' ? '' : cat.name }); setVisibleCount(PAGE_SIZE); }}
                  className={`rounded-full px-2.5 py-1 text-xs transition ${
                    active2
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:bg-primary/10 hover:text-primary'
                  }`}
                >
                  {cat.name} {cat.count}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex flex-1 items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1.5 focus-within:border-primary">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                value={active.keyword}
                onChange={(e) => { patchActive({ keyword: e.target.value }); setVisibleCount(PAGE_SIZE); }}
                placeholder="搜索 ID / 关键词"
                className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
              {active.keyword && (
                <button
                  type="button"
                  title="清空搜索"
                  onClick={() => { patchActive({ keyword: '' }); setVisibleCount(PAGE_SIZE); }}
                  className="shrink-0 text-muted-foreground transition hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">
              {filtered.length} 张
            </span>
            <button
              type="button"
              onClick={selectAllFiltered}
              disabled={!filtered.length}
              className="shrink-0 rounded-md border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              全选结果
            </button>
            <button
              type="button"
              onClick={() => patchActive({ selectedIds: [] })}
              disabled={!active.selectedIds.length}
              className="shrink-0 rounded-md border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              清空本库已选
            </button>
          </div>
        </div>

        {/* 缩略图瀑布流（滚动区，滚到底自动加载更多） */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3">
          {filtered.length ? (
            <Masonry
              data={visible}
              getKey={(it) => it[0]}
              getMeta={() => ({ aspect: '3:4', lazy: true })}
              columns={{ base: 4, md: 6, xl: 8 }}
              gap={8}
              enterAnimation={false}
              exitAnimation={false}
              hasMore={filtered.length > visible.length}
              onLoadMore={() => setVisibleCount((n) => n + PAGE_SIZE)}
              scrollContainerRef={scrollRef}
              loader={<span className="text-xs text-muted-foreground">加载中…</span>}
              renderItem={([cid, cat, kws]) => {
                const isSelected = selectedSet.has(cid);
                return (
                  <button
                    type="button"
                    title={`${cid} · ${cat} · ${kws}`}
                    onClick={() => toggleSelect(cid)}
                    className={`group relative block h-full w-full overflow-hidden rounded-md border transition ${
                      isSelected
                        ? 'border-primary ring-2 ring-primary/60'
                        : 'border-border hover:border-primary/50'
                    }`}
                  >
                    <img
                      src={activeLibrary.thumbUrl(cid)}
                      alt={kws}
                      loading="lazy"
                      draggable={false}
                      className="h-full w-full bg-muted object-cover"
                    />
                    {isSelected && (
                      <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground shadow">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                    <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1 py-0.5 text-[9px] leading-tight text-white opacity-0 transition group-hover:opacity-100">
                      {cid}
                    </span>
                  </button>
                );
              }}
            />
          ) : (
            <div className="rounded-md border border-dashed border-border py-16 text-center text-sm text-muted-foreground">
              无匹配结果，换个关键词试试
            </div>
          )}
        </div>

        {/* 跨库已选缩略图横条：hover 右上角可移除 */}
        {selectedTotal > 0 && (
          <div className="flex items-center gap-2 border-t border-border px-4 py-2">
            <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
              已选 {selectedTotal}
            </span>
            <div className="flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
              {selectedEntries.map(({ key, id, title, thumb }) => (
                <div key={`${key}:${id}`} className="group relative shrink-0" title={`${title} · ${id}`}>
                  <img
                    src={thumb}
                    alt={id}
                    loading="lazy"
                    className="h-12 w-9 rounded-sm border border-border object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeFromSelection(key, id)}
                    aria-label={`移除 ${title} ${id}`}
                    className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition-opacity hover:bg-black/90 group-hover:opacity-100"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 底部操作 */}
        <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3">
          <Button variant="outline" size="sm" onClick={handleClose}>
            关闭
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportToCanvas}
            disabled={!selectedTotal}
          >
            导入画布（{selectedTotal}）
          </Button>
          <Button size="sm" onClick={() => handleApply(true)} disabled={!selectedTotal}>
            应用为输出
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, Download, Loader, Search } from '@flow-spaces/ui';

const PAGE = 100;
const actionClass = 'inline-flex items-center justify-center gap-1 rounded-md px-2 py-1 text-xs transition disabled:cursor-not-allowed disabled:opacity-50';
const categoryClass = 'flex w-full items-center justify-between gap-1 px-2 py-1 text-left text-xs transition';
const cellClass = 'relative flex flex-col items-center rounded border p-1 transition';

async function invoke(name, payload = {}) {
  if (!window.AgentSpaces?.invokeService) throw new Error('服务调用能力不可用');
  return window.AgentSpaces.invokeService(name, payload);
}

export default function PixelAtlasLibraryDialog({ open, onSave, onClose }) {
  const [categories, setCategories] = useState(null);
  const [categoryError, setCategoryError] = useState('');
  const [keyword, setKeyword] = useState('');
  const [mode, setMode] = useState('category');
  const [activeCategory, setActiveCategory] = useState('');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [items, setItems] = useState([]);
  const [queryTotal, setQueryTotal] = useState(0);
  const [queryOffset, setQueryOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(new Map());
  const [exporting, setExporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const onSaveRef = useRef(onSave);
  const listRef = useRef(null);
  const letterRefs = useRef(new Map());

  const loadPage = useCallback(async (category, offset) => {
    setLoading(true);
    setError('');
    try {
      const response = await invoke('pixel_atlas_browse', { category, offset, limit: PAGE });
      setItems(response?.results || []);
      setQueryTotal(response?.total || 0);
      setQueryOffset(offset);
    } catch (err) {
      setError(err?.message || '加载分类失败');
      setItems([]);
      setQueryTotal(0);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadCategories = useCallback(async () => {
    setCategoryError('');
    try {
      const response = await invoke('pixel_atlas_categories', {});
      const list = response?.categories || [];
      setCategories(list);
      if (list.length) {
        setActiveCategory(list[0].name);
        setMode('category');
        setSearchKeyword('');
        loadPage(list[0].name, 0);
      }
    } catch (err) {
      setCategoryError(err?.message || '分类加载失败');
    }
  }, [loadPage]);

  const runSearch = useCallback(async (rawKeyword, offset) => {
    const trimmed = rawKeyword.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError('');
    setMode('search');
    setSearchKeyword(trimmed);
    try {
      const response = await invoke('pixel_atlas_search', { keyword: trimmed, searchIn: 'both', maxResults: PAGE, offset });
      setItems(response?.results || []);
      setQueryTotal(response?.total || 0);
      setQueryOffset(offset);
    } catch (err) {
      setError(err?.message || '搜索失败');
      setItems([]);
      setQueryTotal(0);
    } finally {
      setLoading(false);
    }
  }, [loading]);

  const toggleSelect = useCallback((item) => {
    if (exporting) return;
    setSelected((value) => {
      const next = new Map(value);
      if (next.has(item.index)) next.delete(item.index);
      else next.set(item.index, item);
      return next;
    });
  }, [exporting]);

  const selectPage = useCallback(() => {
    if (exporting || !items.length) return;
    setSelected((value) => {
      const next = new Map(value);
      for (const item of items) next.set(item.index, item);
      return next;
    });
  }, [items, exporting]);

  const clearSelected = useCallback(() => setSelected(new Map()), []);

  const handleExport = useCallback(async () => {
    if (!selected.size || exporting) return;
    setExporting(true);
    setError('');
    setStatusMsg('');
    try {
      const api = window.AgentSpaces;
      if (!api?.uploadFile) throw new Error('上传能力不可用');
      const urls = [];
      for (const [index, item] of selected) {
        const blob = await (await fetch(item.url)).blob();
        const uploaded = await api.uploadFile(new File([blob], `pixel-atlas-${index}.png`, { type: 'image/png' }));
        const url = uploaded?.url || uploaded?.httpPath;
        if (!url) throw new Error('图片上传未返回地址，请重试');
        urls.push(url);
      }
      onSaveRef.current?.(urls);
      setStatusMsg(`已导出 ${urls.length} 张到节点输出`);
      setSelected(new Map());
    } catch (err) {
      setError(err?.message || '导出失败');
    } finally {
      setExporting(false);
    }
  }, [selected, exporting]);

  useEffect(() => {
    if (open && categories === null && !categoryError) loadCategories();
  }, [open, categories, categoryError, loadCategories]);

  const groups = useMemo(() => {
    if (!categories) return [];
    const map = new Map();
    for (const category of categories) {
      const letter = (category.name?.[0] || '#').toUpperCase();
      if (!map.has(letter)) map.set(letter, []);
      map.get(letter).push(category);
    }
    return [...map.entries()];
  }, [categories]);

  const submitSearch = (event) => {
    event.preventDefault();
    if (!keyword.trim() || loading || exporting) return;
    runSearch(keyword, 0);
  };

  const pickCategory = (name) => {
    if (loading || exporting || name === activeCategory) return;
    setActiveCategory(name);
    setMode('category');
    setSearchKeyword('');
    setStatusMsg('');
    loadPage(name, 0);
  };

  const scrollToLetter = (letter) => {
    const target = letterRefs.current.get(letter);
    const container = listRef.current;
    if (target && container) container.scrollTo({ top: target.offsetTop - container.offsetTop - 4 });
  };

  const prevOffset = queryOffset - PAGE;
  const nextOffset = queryOffset + PAGE;

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) onClose?.(); }}>
      <DialogContent className="gap-0 overflow-hidden p-0 flex flex-col w-[92vw] max-w-[92vw] sm:max-w-none" style={{ width: '92vw', maxWidth: '92vw', height: '94vh', maxHeight: '94vh' }}>
        <DialogHeader className="flex flex-row items-center gap-3 border-b border-border px-4 py-3 pr-12 !gap-0">
          <DialogTitle className="shrink-0 text-sm font-medium">像素图标库</DialogTitle>
          <form onSubmit={submitSearch} className="relative ml-2 flex min-w-0 flex-1 justify-center">
            <input
              value={keyword} onChange={(event) => setKeyword(event.target.value)} disabled={exporting}
              placeholder="搜索英文关键词，如 sword / slime / potion（回车）"
              className="w-full max-w-md rounded-md border border-border bg-background px-3 py-1.5 pr-8 text-xs"
            />
            <button type="submit" disabled={!keyword.trim() || loading || exporting} aria-label="搜索" className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted disabled:opacity-50">
              {loading ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
            </button>
          </form>
          <button
            type="button" onClick={handleExport} disabled={!selected.size || exporting}
            className={`${actionClass} ml-2 shrink-0 bg-primary px-3 py-1.5 font-medium text-primary-foreground hover:bg-primary/90`}
            title="把已选图标上传并追加到节点输出"
          >
            {exporting ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            导出到输出{selected.size ? `（${selected.size}）` : ''}
          </button>
        </DialogHeader>
        {error && <p role="alert" className="whitespace-pre-wrap bg-red-500/10 px-4 py-2 text-xs text-red-500">{error}</p>}
        {statusMsg && <p className="bg-primary/10 px-4 py-2 text-xs text-primary">{statusMsg}</p>}
        <div className="relative flex min-h-0 flex-1">
          <aside className="flex w-56 shrink-0 min-w-0 flex-col border-r border-border">
            <div className="grid grid-cols-7 gap-px border-b border-border bg-muted/40 p-1 text-center">
              {groups.map(([letter]) => (
                <button key={letter} type="button" onClick={() => scrollToLetter(letter)} className="rounded text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground" title={`跳转到 ${letter}`}>{letter}</button>
              ))}
            </div>
            <div ref={listRef} className="relative flex-1 overflow-y-auto">
              {categories === null && !categoryError && <div className="flex items-center justify-center gap-2 p-3 text-xs text-muted-foreground"><Loader className="h-3.5 w-3.5 animate-spin" />分类加载中…</div>}
              {categoryError && (
                <div className="space-y-2 p-3 text-xs text-red-500">
                  <p role="alert">{categoryError}</p>
                  <button type="button" className={`${actionClass} border border-border px-2 py-1`} onClick={() => { setCategoryError(''); loadCategories(); }}>重试加载分类</button>
                </div>
              )}
              {groups.map(([letter, list]) => (
                <div key={letter}>
                  <div ref={(el) => { if (el) letterRefs.current.set(letter, el); else letterRefs.current.delete(letter); }} className="sticky top-0 z-10 border-b border-border bg-background/95 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground backdrop-blur">{letter}</div>
                  {list.map((category) => (
                    <button
                      key={category.name} type="button" onClick={() => pickCategory(category.name)}
                      title={`${category.name}（${category.count} 张）`}
                      className={category.name === activeCategory && mode === 'category'
                        ? `${categoryClass} bg-primary/15 text-primary`
                        : `${categoryClass} hover:bg-muted`}
                    >
                      <span className="min-w-0 flex-1 truncate">{category.name}</span>
                      <span className="shrink-0 text-[10px] text-muted-foreground">{category.count}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </aside>
          <main className="flex min-w-0 flex-1 flex-col">
            <div className="relative flex-1 overflow-y-auto p-2">
              {loading && <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60"><Loader className="h-5 w-5 animate-spin" /></div>}
              {items.length === 0 && !loading && (
                <p className="p-6 text-center text-xs text-muted-foreground">{error ? '加载失败，可重试' : '没有匹配结果'}</p>
              )}
              <div className="grid gap-1" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(50px, 1fr))' }}>
                {items.map((item) => {
                  const isSelected = selected.has(item.index);
                  return (
                    <button
                      key={item.index} type="button" onClick={() => toggleSelect(item)} aria-pressed={isSelected}
                      title={`#${item.index} ${item.caption}\n${item.subject}`} disabled={exporting}
                      className={isSelected ? `${cellClass} border-primary bg-primary/15` : `${cellClass} border-border hover:bg-muted`}
                    >
                      <img src={item.url} alt={item.caption} className="mx-auto h-12 w-12 object-contain" style={{ imageRendering: 'pixelated' }} />
                      {isSelected && <span className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] leading-none text-primary-foreground">✓</span>}
                    </button>
                  );
                })}
              </div>
            </div>
            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
              <span className="truncate">
                {mode === 'search' ? `搜索「${searchKeyword}」` : `分类「${activeCategory}」`} · 共 {queryTotal} 张 · 已选 {selected.size} 张
              </span>
              <span className="flex items-center gap-1">
                <button type="button" className={`${actionClass} border border-border px-2 py-0.5`} onClick={selectPage} disabled={exporting || !items.length}>全选本页</button>
                <button type="button" className={`${actionClass} border border-border px-2 py-0.5`} onClick={clearSelected} disabled={exporting || !selected.size}>清空选择</button>
                <button type="button" className={`${actionClass} px-1`} disabled={prevOffset < 0 || loading || exporting}
                  onClick={() => (mode === 'category' ? loadPage(activeCategory, prevOffset) : runSearch(searchKeyword, prevOffset))}>‹</button>
                <span>{queryTotal ? `${Math.floor(queryOffset / PAGE) + 1} / ${Math.max(1, Math.ceil(queryTotal / PAGE))} 页` : '0 页'}</span>
                <button type="button" className={`${actionClass} px-1`} disabled={nextOffset >= queryTotal || loading || exporting}
                  onClick={() => (mode === 'category' ? loadPage(activeCategory, nextOffset) : runSearch(searchKeyword, nextOffset))}>›</button>
              </span>
            </footer>
          </main>
        </div>
        <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
          左侧按 A–Z 浏览 6 千余个分类；顶部关键词搜索描述与主题；多选后点右上角「导出到输出」追加为节点图片输出。
        </div>
      </DialogContent>
    </Dialog>
  );
}

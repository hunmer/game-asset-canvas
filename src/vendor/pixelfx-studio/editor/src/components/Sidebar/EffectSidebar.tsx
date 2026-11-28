import React, { useEffect, useMemo, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import {
  ChevronDown,
  ChevronRight,
  Search,
  X,
  Bookmark,
  Folder,
  Store,
  Plus,
  RefreshCw,
  Trash2,
  AlertCircle,
  Loader2,
  PackagePlus,
} from "lucide-react";
import { CATEGORIES, CATEGORY_LABELS, FX_LIST, getFx } from "../../engine/catalog";
import type { EffectGroup } from "../../engine/types";
import { useEditorStore } from "../../store/editor";
import { confirmDialog } from "../../store/dialog";
import { useStoreSources } from "../../store/storeSources";
import { useExternalEffects, type ExternalLoadedItem } from "../../store/externalEffects";
import { ThumbCard } from "./ThumbCard";
import { EffectGroupList } from "./EffectGroupList";
import { StoreSourceDialog } from "./StoreSourceDialog";
import { CustomImportDialog } from "./CustomImportDialog";

export const EffectSidebar: React.FC = () => {
  const fxId = useEditorStore((s) => s.fxId);
  const activePresetId = useEditorStore((s) => s.activePresetId);
  const dirty = useEditorStore((s) => s.dirty);
  const presets = useEditorStore((s) => s.presets);
  const selectEffect = useEditorStore((s) => s.selectEffect);
  const selectExternalEffect = useEditorStore((s) => s.selectExternalEffect);
  const selectPreset = useEditorStore((s) => s.selectPreset);
  const deletePreset = useEditorStore((s) => s.deletePreset);

  const externalItems = useExternalEffects((s) => s.items);
  const removeExternal = useExternalEffects((s) => s.removeExternal);

  const sources = useStoreSources((s) => s.sources);
  const selectedSourceId = useStoreSources((s) => s.selectedSourceId);
  const runtime = useStoreSources((s) => s.runtime);
  const setSelectedSource = useStoreSources((s) => s.setSelectedSource);
  const loadActive = useStoreSources((s) => s.loadActive);
  const addSource = useStoreSources((s) => s.addSource);
  const removeSource = useStoreSources((s) => s.removeSource);

  const [tab, setTab] = useState<"local" | "store">("local");
  const [localQuery, setLocalQuery] = useState("");
  const [storeQuery, setStoreQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const currentCat = fxId.startsWith("store:") || fxId.startsWith("external/") ? "" : fxId.split("/")[0];
  const [localOpenGroups, setLocalOpenGroups] = useState<Record<string, boolean>>(() => ({
    __presets__: true,
    __external__: true,
    ...(currentCat ? { [currentCat]: true } : {}),
    fire: true,
  }));
  const [storeOpenGroups, setStoreOpenGroups] = useState<Record<string, boolean>>({});

  // Auto-load store sources the first time user opens the Store tab
  useEffect(() => {
    if (tab === "store") {
      void loadActive(false);
    }
  }, [tab, loadActive]);

  const toggleLocalGroup = (id: string) =>
    setLocalOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));

  const toggleStoreGroup = (id: string) =>
    setStoreOpenGroups((prev) => ({
      ...prev,
      [id]: id in prev ? !prev[id] : false,
    }));

  // ---- Local tab data (reusing EffectGroup[])
  const lq = localQuery.trim().toLowerCase();

  const filteredPresets = useMemo(() => {
    if (!lq) return presets;
    return presets.filter((p) => {
      const base = getFx(p.base);
      return [p.name, p.base, base.name, ...base.meta.tags].join(" ").toLowerCase().includes(lq);
    });
  }, [presets, lq]);

  const filteredExternal = useMemo(() => {
    if (!lq) return externalItems;
    return externalItems.filter((item) => {
      const r = item.record;
      const tags = item.entry?.meta.tags ?? r.tags ?? [];
      return [r.name, r.desc ?? "", r.author ?? "", r.url ?? "", ...tags]
        .join(" ")
        .toLowerCase()
        .includes(lq);
    });
  }, [externalItems, lq]);

  const localGroups: EffectGroup[] = useMemo(() => {
    return CATEGORIES.map((c) => {
      const zh = CATEGORY_LABELS[c.id] ?? c.name;
      const list = FX_LIST.filter((f) => {
        if (f.cat !== c.id) return false;
        if (!lq) return true;
        return [f.id, f.name, f.meta.desc, zh, ...f.meta.tags]
          .join(" ")
          .toLowerCase()
          .includes(lq);
      });
      return { id: c.id, name: c.name, label: zh, blurb: c.blurb, list };
    }).filter((g) => g.list.length > 0);
  }, [lq]);

  const localShownCount = localGroups.reduce((acc, g) => acc + g.list.length, 0);

  // ---- Store tab data (reusing EffectGroup[])
  const sq = storeQuery.trim().toLowerCase();
  const activeSourceList = useMemo(
    () =>
      selectedSourceId === "__all__"
        ? sources
        : sources.filter((s) => s.id === selectedSourceId),
    [sources, selectedSourceId]
  );

  const selectedSourceObj = useMemo(
    () => (selectedSourceId === "__all__" ? null : sources.find((s) => s.id === selectedSourceId) ?? null),
    [sources, selectedSourceId]
  );

  const storeLoading = activeSourceList.some((s) => runtime[s.id]?.status === "loading");
  const storeErrors = activeSourceList.flatMap((s) => {
    const rt = runtime[s.id];
    const errs: string[] = [];
    if (rt?.status === "error" && rt.error) errs.push(`${s.name}: ${rt.error}`);
    if (rt?.data?.errors?.length) errs.push(...rt.data.errors);
    return errs;
  });

  const storeTotalCount = activeSourceList.reduce(
    (acc, s) => acc + (runtime[s.id]?.data?.effects.length ?? 0),
    0
  );

  const storeGroups: EffectGroup[] = useMemo(() => {
    const out: EffectGroup[] = [];
    for (const s of activeSourceList) {
      const bundle = runtime[s.id]?.data;
      if (!bundle) continue;
      for (const g of bundle.groups) {
        const list = !sq
          ? g.list
          : g.list.filter((f) =>
              [f.id, f.name, f.meta.desc, g.label, g.name, f.author ?? "", ...f.meta.tags]
                .join(" ")
                .toLowerCase()
                .includes(sq)
            );
        if (list.length > 0) {
          out.push({
            ...g,
            label: g.label,
            name:
              selectedSourceId === "__all__" && activeSourceList.length > 1
                ? `${g.name} · ${s.name}`
                : g.name,
            list,
          });
        }
      }
    }
    return out;
  }, [activeSourceList, runtime, sq, selectedSourceId]);

  const storeShownCount = storeGroups.reduce((acc, g) => acc + g.list.length, 0);

  // ---- Shared selection handlers
  const confirmDiscard = async () => {
    if (!dirty) return true;
    return confirmDialog({
      title: "放弃未保存修改",
      message: "当前特效有未保存的参数修改，确定切换并放弃更改？",
      confirmText: "放弃并切换",
      danger: true,
    });
  };

  const handleSelectEffect = async (id: string) => {
    if (id === fxId && !activePresetId) return;
    if (!(await confirmDiscard())) return;
    selectEffect(id);
  };

  const handleSelectExternal = async (item: ExternalLoadedItem) => {
    if (!item.entry) return;
    if (item.record.id === fxId && !activePresetId) return;
    if (!(await confirmDiscard())) return;
    selectExternalEffect(item.record);
  };

  const handleDeleteExternal = async (item: ExternalLoadedItem) => {
    const ok = await confirmDialog({
      title: "删除外部导入特效",
      message: `确定要删除「${item.record.name}」吗？数据将从浏览器 IndexedDB 移除。`,
      confirmText: "删除",
      danger: true,
    });
    if (!ok) return;
    const wasActive = fxId === item.record.id;
    await removeExternal(item.record.id);
    if (wasActive) {
      selectEffect(FX_LIST[0].id);
    }
  };

  const handleSelectPreset = async (id: string) => {
    if (id === activePresetId) return;
    if (!(await confirmDiscard())) return;
    selectPreset(id);
  };

  const handleRemoveSource = async () => {
    if (!selectedSourceObj || selectedSourceObj.builtin) return;
    const ok = await confirmDialog({
      title: "移除商店源",
      message: `确定要移除商店源「${selectedSourceObj.name}」吗？`,
      confirmText: "移除",
      danger: true,
    });
    if (ok) removeSource(selectedSourceObj.id);
  };

  return (
    <aside className="h-full flex flex-col bg-[var(--ground)] border-r border-[var(--line)] select-none min-w-0">
      <Tabs.Root
        value={tab}
        onValueChange={(v) => setTab(v as "local" | "store")}
        className="h-full flex flex-col min-h-0"
      >
        {/* Top Local / Store Tabs */}
        <Tabs.List className="flex-none grid grid-cols-2 border-b border-[var(--line)] bg-[var(--ground)]">
          <Tabs.Trigger value="local" className="pfx-tab-trigger">
            <Folder size={12} />
            <span>本地</span>
          </Tabs.Trigger>
          <Tabs.Trigger value="store" className="pfx-tab-trigger">
            <Store size={12} />
            <span>商店</span>
          </Tabs.Trigger>
        </Tabs.List>

        {/* LOCAL TAB */}
        <Tabs.Content value="local" className="flex-1 min-h-0 flex flex-col outline-none">
          <div className="p-2 border-b border-[var(--line)] flex flex-col gap-1.5 flex-none">
            <div className="flex items-center gap-1">
              <div className="relative flex items-center flex-1 min-w-0">
                <Search size={13} className="absolute left-2 text-[var(--quiet)] pointer-events-none" />
                <input
                  type="text"
                  value={localQuery}
                  onChange={(e) => setLocalQuery(e.target.value)}
                  placeholder="搜索本地特效、分组、标签..."
                  className="pfx-input w-full !pl-7 !pr-7"
                />
                {localQuery && (
                  <button
                    type="button"
                    onClick={() => setLocalQuery("")}
                    className="absolute right-1.5 text-[var(--quiet)] hover:text-[var(--ink)] cursor-pointer p-0.5"
                    title="清空搜索"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <button
                type="button"
                className="pfx-btn !px-2 !py-1.5 text-[11px] flex-none"
                onClick={() => setImportOpen(true)}
                title="自定义导入 JS 文件、HTTP 链接或粘贴分享 JSON"
              >
                <PackagePlus size={13} />
                <span>导入</span>
              </button>
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-[var(--quiet)] px-0.5">
              <span>本地库 · 悬浮预览</span>
              <span>
                {localShownCount}/{FX_LIST.length}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overflow-x-hidden">
            {/* External Imported Effects (IndexedDB) */}
            <div className="border-b border-[var(--line)]">
              <div className="flex items-center justify-between px-2.5 py-2 hover:bg-[var(--panel)]">
                <button
                  type="button"
                  onClick={() => toggleLocalGroup("__external__")}
                  className="flex items-center gap-1.5 font-mono text-[12px] text-[var(--ink)] flex-1 text-left cursor-pointer min-w-0"
                >
                  {localOpenGroups.__external__ || lq ? (
                    <ChevronDown size={13} className="flex-none" />
                  ) : (
                    <ChevronRight size={13} className="flex-none" />
                  )}
                  <PackagePlus size={12} className="text-[var(--patch)] flex-none" />
                  <span className="truncate">外部导入</span>
                </button>
                <div className="flex items-center gap-1.5 flex-none">
                  <span className="font-mono text-[11px] text-[var(--quiet)]">
                    {filteredExternal.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="text-[var(--quiet)] hover:text-[var(--ink)] cursor-pointer p-0.5"
                    title="导入新特效"
                    aria-label="导入新特效"
                  >
                    <Plus size={12} />
                  </button>
                </div>
              </div>
              {(localOpenGroups.__external__ || lq) && (
                <div className="px-2 pb-2.5">
                  {filteredExternal.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setImportOpen(true)}
                      className="w-full text-left text-[11px] font-mono text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--quiet)] px-2 py-2 border border-dashed border-[var(--line)] cursor-pointer transition-colors"
                    >
                      {externalItems.length === 0
                        ? "+ 点击导入自定义 JS、HTTP 链接或粘贴分享 JSON"
                        : "无匹配的外部导入特效"}
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5">
                      {filteredExternal.map((item) =>
                        item.entry ? (
                          <ThumbCard
                            key={item.record.id}
                            fx={item.entry}
                            title={item.record.name}
                            subtitle={item.record.sourceType === "url" ? "URL" : item.record.sourceType === "base" ? "JSON" : "JS"}
                            active={!activePresetId && fxId === item.record.id}
                            params={item.record.params}
                            global={item.record.global}
                            onClick={() => void handleSelectExternal(item)}
                            onDelete={() => void handleDeleteExternal(item)}
                          />
                        ) : (
                          <div
                            key={item.record.id}
                            className="p-2 border border-[var(--patch)] bg-[var(--panel)] flex flex-col justify-between gap-1 font-mono text-[10px]"
                          >
                            <span className="text-[var(--ink)] truncate" title={item.record.name}>
                              {item.record.name}
                            </span>
                            <span className="text-[var(--patch)] break-all line-clamp-2" title={item.error}>
                              加载失败: {item.error}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleDeleteExternal(item)}
                              className="pfx-btn !py-0.5 !px-1 text-[10px] self-end"
                            >
                              删除
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* My Presets */}
            <div className="border-b border-[var(--line)]">
              <button
                type="button"
                onClick={() => toggleLocalGroup("__presets__")}
                className="w-full flex items-center justify-between px-2.5 py-2 hover:bg-[var(--panel)] cursor-pointer text-left"
              >
                <span className="flex items-center gap-1.5 font-mono text-[12px] text-[var(--ink)]">
                  {localOpenGroups.__presets__ || lq ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  <Bookmark size={12} className="text-[var(--patch)]" />
                  <span>我的预设</span>
                </span>
                <span className="font-mono text-[11px] text-[var(--quiet)]">
                  {filteredPresets.length}
                </span>
              </button>
              {(localOpenGroups.__presets__ || lq) && (
                <div className="px-2 pb-2.5">
                  {filteredPresets.length === 0 ? (
                    <div className="text-[11px] font-mono text-[var(--muted)] px-1.5 py-2 border border-dashed border-[var(--line)]">
                      {presets.length === 0
                        ? "编辑顶部名称或点击新建预设，即可将自定义参数存为预设"
                        : "无匹配预设"}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5">
                      {filteredPresets.map((p) => {
                        const fx = getFx(p.base);
                        return (
                          <ThumbCard
                            key={p.id}
                            fx={fx}
                            title={p.name}
                            subtitle="预设"
                            active={activePresetId === p.id}
                            params={p.params}
                            global={p.global}
                            onClick={() => void handleSelectPreset(p.id)}
                            onDelete={async () => {
                              const ok = await confirmDialog({
                                title: "删除预设",
                                message: `确定要删除预设「${p.name}」吗？此操作无法撤销。`,
                                confirmText: "删除",
                                danger: true,
                              });
                              if (ok) deletePreset(p.id);
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <EffectGroupList
              groups={localGroups}
              query={localQuery}
              activeFxId={fxId}
              activePresetId={activePresetId}
              openGroups={localOpenGroups}
              onToggleGroup={toggleLocalGroup}
              onSelectEffect={(id) => void handleSelectEffect(id)}
            />
          </div>
        </Tabs.Content>

        {/* STORE TAB */}
        <Tabs.Content value="store" className="flex-1 min-h-0 flex flex-col outline-none">
          {/* JSON Source selector & controls */}
          <div className="p-2 border-b border-[var(--line)] bg-[var(--panel)] flex flex-col gap-1.5 flex-none">
            <div className="flex items-center gap-1">
              <select
                aria-label="选择商店 JSON 源"
                value={selectedSourceId}
                onChange={(e) => setSelectedSource(e.target.value)}
                className="pfx-input flex-1 min-w-0 !py-1 !px-2 !text-[11px]"
              >
                <option value="__all__">全部商店源 ({sources.length})</option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="pfx-btn !p-1.5 flex-none"
                onClick={() => setAddOpen(true)}
                title="添加商店 JSON 源"
                aria-label="添加商店 JSON 源"
              >
                <Plus size={12} />
              </button>
              <button
                type="button"
                className="pfx-btn !p-1.5 flex-none"
                disabled={storeLoading}
                onClick={() => void loadActive(true)}
                title="刷新当前商店源"
                aria-label="刷新当前商店源"
              >
                <RefreshCw size={12} className={storeLoading ? "animate-spin" : ""} />
              </button>
              {selectedSourceObj && !selectedSourceObj.builtin && (
                <button
                  type="button"
                  className="pfx-btn !p-1.5 flex-none"
                  onClick={() => void handleRemoveSource()}
                  title={`移除自定义源「${selectedSourceObj.name}」`}
                  aria-label="移除自定义商店源"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>

            {/* Search store effects */}
            <div className="relative flex items-center">
              <Search size={13} className="absolute left-2 text-[var(--quiet)] pointer-events-none" />
              <input
                type="text"
                value={storeQuery}
                onChange={(e) => setStoreQuery(e.target.value)}
                placeholder="搜索商店特效、作者、标签..."
                className="pfx-input w-full !pl-7 !pr-7"
              />
              {storeQuery && (
                <button
                  type="button"
                  onClick={() => setStoreQuery("")}
                  className="absolute right-1.5 text-[var(--quiet)] hover:text-[var(--ink)] cursor-pointer p-0.5"
                  title="清空搜索"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-[var(--quiet)] px-0.5">
              <span className="truncate">
                {selectedSourceObj
                  ? selectedSourceObj.url
                  : activeSourceList.length === 1
                    ? activeSourceList[0].url
                    : "多源聚合 · 悬浮预览"}
              </span>
              <span className="flex-none ml-1">
                {storeShownCount}/{storeTotalCount}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overflow-x-hidden">
            {storeErrors.length > 0 && (
              <div className="m-2 p-2 border border-[var(--patch)] bg-[var(--panel)] flex flex-col gap-1 font-mono text-[11px]">
                <div className="flex items-center gap-1.5 text-[var(--patch)] font-semibold">
                  <AlertCircle size={12} />
                  <span>部分商店源加载失败</span>
                </div>
                {storeErrors.map((err, i) => (
                  <div key={i} className="text-[var(--quiet)] break-all">
                    {err}
                  </div>
                ))}
              </div>
            )}

            {storeLoading && storeGroups.length === 0 ? (
              <div className="p-6 flex items-center justify-center gap-2 font-mono text-[12px] text-[var(--quiet)]">
                <Loader2 size={14} className="animate-spin text-[var(--patch)]" />
                <span>正在加载商店特效...</span>
              </div>
            ) : (
              <EffectGroupList
                groups={storeGroups}
                query={storeQuery}
                activeFxId={fxId}
                activePresetId={activePresetId}
                openGroups={storeOpenGroups}
                defaultOpenAll={true}
                onToggleGroup={toggleStoreGroup}
                onSelectEffect={(id) => void handleSelectEffect(id)}
                emptyText={storeTotalCount === 0 ? "当前商店源暂无可用特效" : "没有匹配的商店特效"}
              />
            )}
          </div>
        </Tabs.Content>
      </Tabs.Root>

      <StoreSourceDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onSubmit={(data) => addSource(data)}
      />
      <CustomImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={(item) => {
          setLocalOpenGroups((prev) => ({ ...prev, __external__: true }));
          if (item.entry) selectExternalEffect(item.record);
        }}
      />
    </aside>
  );
};

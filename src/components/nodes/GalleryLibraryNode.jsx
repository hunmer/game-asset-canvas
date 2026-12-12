import { useEffect, useMemo, useState } from 'react';
import { X } from '@flow-spaces/ui';
import NodeShell from './NodeShell';
import GalleryLibraryDialog from '../GalleryLibraryDialog';
import { loadGalleryLibraries } from '../../utils/gallery-libraries';

/**
 * 素材图库节点（六库合一）：服装/动画服装/脸型/姿势/深度/二次元共用一个合并节点。
 * 卡片只放概要与「打开编辑器」入口，完整浏览/搜索/多选界面在 GalleryLibraryDialog 弹窗中。
 * - data.library = 当前激活库 key（''=未选择）；
 * - data.browsing = { [库key]: {category, keyword, selectedIds} } 每库独立浏览/选择状态，切库不丢已选；
 * - 弹窗关闭时把浏览状态写回 data（onApply applied:false）；「应用为输出」额外写
 *   status/output.images=跨库已选并集（按库序+库内选择序），供下游连线消费；
 * - 「导入画布」经 data.onExportImages 在画布上批量创建图片展示节点。
 */
const MAX_THUMBS = 6;

export default function GalleryLibraryNode(props) {
  const [registry, setRegistry] = useState(null);
  if (registry) return <GalleryContent {...props} registry={registry} />;
  return (
    <NodeShell {...props} nodeType={props.type} sourceHandle>
      <GalleryLoader onReady={setRegistry} />
    </NodeShell>
  );
}

// 由 NodeShell 在表单首次可见时挂载，离屏图库节点不触发下载。
function GalleryLoader({ onReady }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (failed) return;
    let active = true;
    loadGalleryLibraries().then(
      (value) => { if (active) onReady(value); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [failed, onReady]);
  return failed
    ? <button className="nodrag" onClick={() => setFailed(false)}>图库加载失败，点击重试</button>
    : '正在加载图库…';
}

function GalleryContent({ id, type, data, selected, registry }) {
  const { GALLERY_LIBRARIES, GALLERY_LIBRARY_ORDER, GALLERY_LIBRARY_TOTAL, collectGallerySelection } = registry;
  const onUpdate = data?.onUpdate;
  const [dialogOpen, setDialogOpen] = useState(false);

  const { libraries, initialLibraryKey, initialBrowsing, summary, selectedEntries } = useMemo(() => {
    const all = GALLERY_LIBRARY_ORDER.map((key) => ({ key, library: GALLERY_LIBRARIES[key] }));
    const browsing = data?.browsing && typeof data.browsing === 'object' && !Array.isArray(data.browsing)
      ? data.browsing
      : {};
    const activeKey = typeof data?.library === 'string' && all.some((l) => l.key === data.library)
      ? data.library
      : '';
    const activeLibrary = activeKey ? GALLERY_LIBRARIES[activeKey] : null;
    return {
      libraries: all,
      initialLibraryKey: activeKey,
      initialBrowsing: browsing,
      summary: activeLibrary
        ? `当前 ${activeLibrary.TITLE} · ${activeLibrary.COUNT} 张 · ${activeLibrary.CATEGORIES.length} 分类（六库共 ${GALLERY_LIBRARY_TOTAL} 张）`
        : `六库合一 · 共 ${GALLERY_LIBRARY_TOTAL} 张`,
      selectedEntries: collectGallerySelection(browsing),
    };
    // 弹窗打开期间节点 data 不变（写回发生在关闭时），引用稳定
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.library, data?.browsing]);

  const total = selectedEntries.length;
  const thumbs = selectedEntries.slice(0, MAX_THUMBS);

  // 弹窗关闭/应用回调：写回节点 data（applied=true 时额外写 status/output）
  const handleDialogApply = ({ activeKey, browsing, selected, applied }) => {
    const patch = {
      library: activeKey,
      browsing: { ...browsing },
    };
    if (applied) {
      patch.status = selected.urls.length ? 'done' : 'idle';
      patch.output = { images: selected.urls };
    }
    onUpdate?.(patch);
  };

  // 清空已选：保留各库浏览条件（category/keyword），只清选择与输出
  const handleClearSelection = () => {
    const cleared = {};
    for (const key of GALLERY_LIBRARY_ORDER) {
      const state = data?.browsing?.[key];
      if (state) {
        cleared[key] = {
          category: typeof state.category === 'string' ? state.category : '',
          keyword: typeof state.keyword === 'string' ? state.keyword : '',
          selectedIds: [],
        };
      }
    }
    onUpdate?.({ browsing: cleared, status: 'idle', output: { images: [] } });
  };

  return (
    <NodeShell
      id={id}
      nodeType={type}
      data={data}
      selected={selected}
      sourceHandle
      toolbarActions={[
        {
          label: '清空',
          icon: <X className="h-3.5 w-3.5" />,
          title: '清空全部库已选',
          onClick: handleClearSelection,
          disabled: !total,
        },
      ]}
    >
      {/* 概要 */}
      <div className="text-[11px] leading-relaxed text-muted-foreground">{summary}</div>

      {/* 已选预览（跨库汇总缩略图） */}
      {total ? (
        <div className="flex items-center gap-1">
          {thumbs.map(({ key, id: cid }) => (
            <img
              key={`${key}:${cid}`}
              src={GALLERY_LIBRARIES[key]?.thumbUrl(cid)}
              alt={cid}
              loading="lazy"
              draggable={false}
              className="h-12 w-9 rounded border border-border bg-muted object-cover"
            />
          ))}
          {total > MAX_THUMBS && (
            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
              +{total - MAX_THUMBS}
            </span>
          )}
          <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">已选 {total}</span>
        </div>
      ) : (
        <div className="rounded-md border border-dashed border-border px-2 py-3 text-center text-[11px] text-muted-foreground">
          尚未选择图片
        </div>
      )}

      {/* 打开编辑器 */}
      <button
        type="button"
        onClick={() => setDialogOpen(true)}
        className="nodrag w-full rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90"
      >
        打开素材图库
      </button>

      {dialogOpen && <GalleryLibraryDialog
        open={dialogOpen}
        libraries={libraries}
        initialLibraryKey={initialLibraryKey}
        initialBrowsing={initialBrowsing}
        onApply={handleDialogApply}
        onClose={() => setDialogOpen(false)}
        onExportImages={(urls) => data?.onExportImages?.(urls)}
      />}
    </NodeShell>
  );
}

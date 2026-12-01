// 节点预设库 tab：展示已保存的预设，可点击添加（视口中心）或拖拽到画布（落点）。
// Masonry 多列高度自适应布局：列数随面板宽度自适应，卡片实际高度经 ResizeObserver
// 测量回填（ConversationView 模式）；封面图缺失时用节点类型头像组（AvatarGroup）代替，
// 卡片右上角编辑按钮打开 PresetEditDialog（改名称/描述/封面图）。
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollArea, Masonry, AvatarGroup, Plus, Trash2, Pencil, Boxes } from '@flow-spaces/ui';
import { NODE_META } from '../../utils/constants';
import PresetEditDialog from './PresetEditDialog';

// 封面卡列宽基准：含 16:10 封面的卡片远宽于旧文本卡，本 tab 用局部常量
// （共享 ./constants 的 96px 基准仍归 AddNodeTab 使用，不改动）。
const MIN_CARD_WIDTH = 152; // px
const MIN_COLS = 1;
const MAX_COLS = 6;
const GAP = 8;          // 列间距
const LIST_PADDING = 16; // Masonry 外层 p-2

// 首帧高度估算（ResizeObserver 实测回填前的占位）：封面 16:10 + 信息区 + 卡片内边距
const estimateCardHeight = (colWidth) => Math.max(120, colWidth * (10 / 16) + 64);

/** 取节点内第一张可用图：data.resources 的 thumb/url 优先，data.uploadedImages 兜底 */
function firstNodeImage(node) {
  const data = node?.data || {};
  const resources = Array.isArray(data.resources) ? data.resources : [];
  for (const r of resources) {
    if (r?.thumb) return r.thumb;
    if (r?.url) return r.url;
  }
  const uploaded = Array.isArray(data.uploadedImages) ? data.uploadedImages : [];
  for (const u of uploaded) {
    if (u) return u;
  }
  return '';
}

/** 无封面时的头像组数据：按节点类型去重取首个节点，有图用图、无图用类型 emoji 圆徽章 */
function presetAvatars(preset, limit = 5) {
  const seen = new Set();
  const avatars = [];
  for (const node of preset?.nodes || []) {
    if (!node?.type || seen.has(node.type)) continue;
    seen.add(node.type);
    const meta = NODE_META[node.type];
    const label = meta?.label || node.type;
    const imageUrl = firstNodeImage(node);
    if (imageUrl) {
      avatars.push({ imageUrl, name: label });
    } else {
      avatars.push({
        name: label,
        // avatarNode 优先级高于 imageUrl，需自带尺寸类（h-5 w-5 对齐 size="sm"）
        avatarNode: (
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[10px] leading-none">
            {meta?.icon || '🔷'}
          </span>
        ),
      });
    }
    if (avatars.length >= limit) break;
  }
  return avatars;
}

/**
 * @param {Object} props
 * @param {Array} props.presets           预设列表（useNodePresets.presets）
 * @param {(presetId:string)=>void} props.onAdd              点击「+」添加到视口中心
 * @param {(presetId:string,e:object)=>void} props.onDragStartPreset  拖拽起始（写 MIME）
 * @param {(presetId:string)=>void} props.onDelete           删除预设
 * @param {(presetId:string,patch:object)=>void} props.onUpdatePreset  更新预设元数据（名称/描述/封面图）
 */
export default function PresetsTab({ presets, onAdd, onDragStartPreset, onDelete, onUpdatePreset }) {
  // 外层容器：测宽度算列数（同步存在，比 ScrollArea 内部 viewport 更稳）
  const rootRef = useRef(null);
  // ScrollArea 内部滚动视口（HistoryTab setScrollRef 模式）→ Masonry 在面板内监听滚动
  const scrollRef = useRef(null);
  const setScrollRef = (el) => {
    if (!el) return;
    scrollRef.current = el.querySelector?.('[data-slot="scroll-area-viewport"]') || el;
  };

  const [containerWidth, setContainerWidth] = useState(0);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cols = useMemo(() => {
    if (!containerWidth) return MIN_COLS;
    const n = Math.floor((containerWidth - LIST_PADDING) / MIN_CARD_WIDTH);
    return Math.min(MAX_COLS, Math.max(MIN_COLS, n));
  }, [containerWidth]);
  const colWidth = containerWidth
    ? (containerWidth - LIST_PADDING - GAP * (cols - 1)) / cols
    : MIN_CARD_WIDTH;

  // 卡片高度测量：单实例 ResizeObserver + callback ref 注册每张卡片（ConversationView 模式），
  // 实际高度写回 cardHeights 驱动 Masonry 重排；估算值只在首帧占位。
  const [cardHeights, setCardHeights] = useState({});
  const cardObserver = useRef(null);
  const cardKeys = useRef(new WeakMap());
  const measureCard = (key) => (element) => {
    if (!element) return;
    if (!cardObserver.current) {
      cardObserver.current = new ResizeObserver((entries) => {
        const updates = {};
        for (const entry of entries) {
          const k = cardKeys.current.get(entry.target);
          if (k != null) updates[k] = entry.target.getBoundingClientRect().height;
        }
        const keys = Object.keys(updates);
        if (keys.length) {
          setCardHeights((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const k of keys) {
              if (next[k] !== updates[k]) {
                next[k] = updates[k];
                changed = true;
              }
            }
            return changed ? next : prev;
          });
        }
      });
    }
    cardKeys.current.set(element, key);
    cardObserver.current.observe(element);
  };

  const list = useMemo(() => (Array.isArray(presets) ? presets : []), [presets]);
  const [editing, setEditing] = useState(null);

  const handleSaveEdit = (patch) => {
    if (editing) onUpdatePreset?.(editing.id, patch);
    setEditing(null);
  };

  return (
    <div ref={rootRef} className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <span className="text-xs font-semibold text-foreground">节点预设</span>
        <span className="rounded-full bg-muted px-1.5 text-[10px] text-muted-foreground">{list.length}</span>
      </div>

      <ScrollArea ref={setScrollRef} className="min-h-0 flex-1">
        <div className="p-2">
          <Masonry
            data={list}
            getKey={(preset) => preset.id}
            columns={cols}
            gap={GAP}
            enterAnimation={false}
            exitAnimation={false}
            layoutTransition={false}
            scrollContainerRef={scrollRef}
            getMeta={(preset) => ({
              height: cardHeights[preset.id] ?? estimateCardHeight(colWidth),
              lazy: true,
            })}
            renderItem={(preset) => (
              <PresetCard
                preset={preset}
                measureRef={measureCard(preset.id)}
                onAdd={onAdd}
                onDragStartPreset={onDragStartPreset}
                onDelete={onDelete}
                onEdit={setEditing}
              />
            )}
          />
          {list.length === 0 && (
            <div className="flex flex-col items-center gap-2 px-2 py-10 text-center">
              <Boxes className="h-8 w-8 text-muted-foreground/50" />
              <p className="text-xs text-muted-foreground">还没有预设</p>
              <p className="text-[11px] leading-relaxed text-muted-foreground/80">
                在画布上选中多个节点或分组后，<br />
                点击底部工具栏的【保存预设】即可创建。
              </p>
            </div>
          )}
        </div>
      </ScrollArea>

      {/* 编辑对话框：改名/描述/封面图（封面写入 preset.coverImage，清空后回退头像组） */}
      <PresetEditDialog
        open={!!editing}
        preset={editing}
        onClose={() => setEditing(null)}
        onSave={handleSaveEdit}
      />
    </div>
  );
}

function PresetCard({ preset, measureRef, onAdd, onDragStartPreset, onDelete, onEdit }) {
  const [hovered, setHovered] = useState(false);
  const nodeCount = preset.nodes?.length || 0;
  const groupCount = (preset.groups?.length || 0) + (preset.createGroup === true ? 1 : 0);
  const avatars = useMemo(() => presetAvatars(preset), [preset]);

  return (
    <div
      ref={measureRef}
      className="relative flex flex-col rounded-lg border border-border bg-background p-2 transition hover:border-primary/60 hover:shadow-sm"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* 左上角：添加到视口中心（常驻） */}
      <button
        type="button"
        onClick={() => onAdd?.(preset.id)}
        title="添加到画布"
        className="absolute left-1 top-1 z-10 flex h-6 w-6 items-center justify-center rounded-md bg-background/70 text-muted-foreground shadow-sm transition hover:bg-primary/10 hover:text-primary"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
      {/* 右上角：编辑 + 删除（hover 显示；内置预设不可改删） */}
      {!preset.builtin && (
        <div
          className={
            'absolute right-1 top-1 z-10 flex gap-0.5 transition-opacity ' +
            (hovered ? 'opacity-100' : 'opacity-0')
          }
        >
          <button
            type="button"
            onClick={() => onEdit?.(preset)}
            title="编辑预设"
            className="flex h-6 w-6 items-center justify-center rounded-md bg-background/70 text-muted-foreground shadow-sm transition hover:bg-primary/10 hover:text-primary"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete?.(preset.id)}
            title="删除预设"
            className="flex h-6 w-6 items-center justify-center rounded-md bg-destructive/10 text-destructive transition hover:bg-destructive/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {/* 主体：拖拽手柄（信息区发起 drag；封面区由下方 capture 拦截补写 MIME） */}
      <div
        draggable
        onDragStart={(e) => onDragStartPreset?.(preset.id, e)}
        className="flex cursor-grab flex-col gap-1.5 active:cursor-grabbing"
      >
        {/* 封面区：封面图或节点类型头像组（16:10）。
            AvatarGroup 内部 img 原生可拖：capture 截获并补写预设 MIME，防止拖出裸图片。 */}
        <div
          className="overflow-hidden rounded-md"
          onDragStartCapture={(e) => {
            e.stopPropagation();
            onDragStartPreset?.(preset.id, e);
          }}
        >
          {preset.coverImage ? (
            <img
              src={preset.coverImage}
              alt={preset.name || '预设封面'}
              draggable={false}
              className="w-full object-cover"
              style={{ aspectRatio: '16 / 10' }}
            />
          ) : (
            <div
              className="flex w-full items-center justify-center bg-muted/40"
              style={{ aspectRatio: '16 / 10' }}
            >
              {avatars.length
                ? <AvatarGroup size="sm" avatarUrls={avatars} />
                : <Boxes className="h-6 w-6 text-muted-foreground/40" />}
            </div>
          )}
        </div>
        {/* 信息区 */}
        <div className="flex flex-col gap-0.5 px-0.5 text-center">
          <span className="line-clamp-2 text-xs font-medium leading-tight">{preset.name}</span>
          {preset.description && (
            <span className="line-clamp-2 text-[10px] leading-snug text-muted-foreground">
              {preset.description}
            </span>
          )}
          <span className="text-[10px] text-muted-foreground">
            {nodeCount} 节点{groupCount > 0 ? ` · ${groupCount} 分组` : ''}
          </span>
        </div>
      </div>
    </div>
  );
}

import { Plus, X } from 'lucide-react';
import type { ImageItem } from '../types';

interface ThumbnailStripProps {
  items: ImageItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onAddClick: () => void;
}

export function ThumbnailStrip({
  items,
  activeId,
  onSelect,
  onRemove,
  onAddClick,
}: ThumbnailStripProps) {
  return (
    <aside className="thumb-sidebar">
      <div className="thumb-sidebar-header">
        <span className="section-header">文件 ({items.length})</span>
        <button
          type="button"
          className="chip-btn"
          onClick={onAddClick}
        >
          <Plus size={12} />
          <span>添加</span>
        </button>
      </div>

      <div className="thumb-list">
        {items.map((item) => (
          <div
            key={item.id}
            className={`thumb-item ${item.id === activeId ? 'active' : ''}`}
            onClick={() => onSelect(item.id)}
            title={item.name}
          >
            <div className="thumb-img-wrap">
              <img
                src={item.resultThumbUrl ?? item.thumbUrl}
                alt={item.name}
                className="thumb-img"
                decoding="async"
                draggable={false}
              />
            </div>
            <div className="thumb-info">
              <div className="thumb-title-row">
                <span className={`status-dot ${item.status}`} />
                <span className="thumb-name">{item.name}</span>
              </div>
              <span className="thumb-dims">
                {item.originalWidth}×{item.originalHeight}
              </span>
            </div>
            <button
              type="button"
              className="thumb-remove"
              onClick={(e) => {
                e.stopPropagation();
                onRemove(item.id);
              }}
              aria-label="移除"
            >
              <X size={11} />
            </button>
          </div>
        ))}

        <button type="button" className="thumb-add-row" onClick={onAddClick}>
          <Plus size={14} />
          <span>导入图片</span>
        </button>
      </div>
    </aside>
  );
}

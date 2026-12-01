// 预设编辑对话框：修改名称 / 描述 / 封面图。
// 封面图上传后压缩为 ≤640px 的 JPEG dataURL 存入 preset.coverImage（node-presets.json 全局共享，
// 体积必须克制）；压缩库不可用时降级为原始 dataURL。清空封面后卡片回退为节点类型头像组。
import { useEffect, useRef, useState } from 'react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
  Button, Input, ImagePlus, Loader2, X, toast,
} from '@flow-spaces/ui';
import { getImageCompression } from '../../utils/image-ops/cdn';

// 封面压缩参数：卡片封面按 16:10 裁切展示，640px 宽 / 0.25MB 足够清晰且不拖慢 JSON 读写
const COVER_MAX_DIM = 640;
const COVER_MAX_MB = 0.25;

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('图片转 base64 失败'));
    reader.readAsDataURL(blob);
  });
}

/** File → 压缩 JPEG dataURL；压缩失败降级原图 dataURL（与 ImageSplitterDialog 同范式） */
async function fileToCoverDataUrl(file) {
  try {
    const compress = await getImageCompression();
    const compressed = await compress(file, {
      maxSizeMB: COVER_MAX_MB,
      maxWidthOrHeight: COVER_MAX_DIM,
      useWebWorker: true,
      fileType: 'image/jpeg',
    });
    if (compressed) return await blobToDataUrl(compressed);
  } catch (err) {
    console.warn('[preset-cover] 压缩失败，降级用原图:', err?.message || err);
  }
  return blobToDataUrl(file);
}

/**
 * @param {Object} props
 * @param {Object|null} props.preset      当前编辑的预设（null 时对话框不渲染内容）
 * @param {boolean} props.open
 * @param {()=>void} props.onClose
 * @param {(patch:object)=>void} props.onSave  提交 {name, description, coverImage}
 */
export default function PresetEditDialog({ preset, open, onClose, onSave }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef(null);

  // 打开时从预设初始化表单
  useEffect(() => {
    if (!open) return;
    setName(preset?.name || '');
    setDescription(preset?.description || '');
    setCoverImage(preset?.coverImage || '');
    setBusy(false);
  }, [open, preset]);

  const handlePickFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // 允许重复选择同一文件
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('请选择图片文件');
      return;
    }
    setBusy(true);
    try {
      const dataUrl = await fileToCoverDataUrl(file);
      setCoverImage(typeof dataUrl === 'string' ? dataUrl : '');
    } catch (err) {
      console.error('[preset-cover] 封面上传失败:', err);
      toast.error('封面图读取失败');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = () => {
    if (!preset) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    onSave?.({
      name: trimmed,
      description: description.trim(),
      // coverImage 为空时传 undefined：JSON 序列化时该 key 被丢弃，卡片回退头像组
      coverImage: coverImage || undefined,
    });
    onClose?.();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !busy) onClose?.(); }}>
      <DialogContent className="p-5" style={{ width: '420px', maxWidth: '92vw' }}>
        <DialogHeader>
          <DialogTitle className="text-sm">编辑预设</DialogTitle>
          <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">
            修改预设的名称、描述与封面图，节点结构不受影响。
          </DialogDescription>
        </DialogHeader>

        {/* 封面图：预览 / 上传占位 */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium text-muted-foreground">封面图</span>
          {coverImage ? (
            <div className="group relative">
              <img
                src={coverImage}
                alt="预设封面预览"
                draggable={false}
                className="w-full rounded-md border border-border object-cover"
                style={{ aspectRatio: '16 / 10' }}
              />
              <button
                type="button"
                title="移除封面"
                onClick={() => setCoverImage('')}
                disabled={busy}
                className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-md bg-background/80 text-muted-foreground shadow-sm transition hover:bg-destructive/10 hover:text-destructive"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
              className="flex w-full flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-border bg-muted/30 px-2 py-5 text-muted-foreground transition hover:border-primary/60 hover:bg-primary/5 hover:text-primary disabled:opacity-50"
              style={{ aspectRatio: '16 / 10' }}
            >
              {busy
                ? <Loader2 className="h-5 w-5 animate-spin" />
                : <ImagePlus className="h-5 w-5" />}
              <span className="text-[11px]">{busy ? '正在处理封面…' : '点击上传封面图'}</span>
            </button>
          )}
          <span className="text-[10px] leading-snug text-muted-foreground">
            未设置封面时，卡片用节点类型头像组代替封面。
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handlePickFile}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium text-muted-foreground">预设名称</span>
          <Input
            value={name}
            placeholder="输入预设名称"
            onChange={(e) => setName(e.target.value)}
            className="h-9"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium text-muted-foreground">描述（可选）</span>
          <textarea
            value={description}
            placeholder="一句话说明这个预设的用途"
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            className="min-h-16 resize-y rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground outline-none focus-visible:border-primary/60"
          />
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>取消</Button>
          <Button onClick={handleSave} disabled={busy || !name.trim()}>保存修改</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

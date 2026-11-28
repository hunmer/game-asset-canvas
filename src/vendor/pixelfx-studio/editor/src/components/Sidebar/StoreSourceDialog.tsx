import React, { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Plus, X } from "lucide-react";

interface StoreSourceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: { name: string; url: string }) => void;
}

export const StoreSourceDialog: React.FC<StoreSourceDialogProps> = ({
  open,
  onOpenChange,
  onSubmit,
}) => {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const urlRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName("");
    setUrl("");
    setError(null);
    requestAnimationFrame(() => urlRef.current?.focus());
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const u = url.trim();
    if (!u) {
      setError("请输入商店 JSON 地址");
      urlRef.current?.focus();
      return;
    }
    onSubmit({ name: name.trim(), url: u });
    onOpenChange(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="pfx-dialog-overlay" />
        <Dialog.Content className="pfx-dialog-content w-[440px] max-w-[92vw]">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--line)]">
            <div className="flex items-baseline gap-2">
              <Dialog.Title className="m-0 font-display text-[20px] leading-none">
                add source.
              </Dialog.Title>
              <span className="font-mono text-[11px] text-[var(--quiet)]">
                添加商店 JSON 源
              </span>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="pfx-btn !p-1" aria-label="关闭">
                <X size={13} />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col">
            <div className="p-4 flex flex-col gap-3.5">
              <div className="flex flex-col gap-1">
                <label className="font-mono text-[11px] text-[var(--quiet)]">
                  JSON 源地址 <span className="text-[var(--patch)]">*</span>
                </label>
                <input
                  ref={urlRef}
                  type="text"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="/store/categories.json 或 https://example.com/categories.json"
                  className="pfx-input w-full !py-1.5"
                />
                {error && <span className="font-mono text-[11px] text-[var(--patch)]">{error}</span>}
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-mono text-[11px] text-[var(--quiet)]">
                  显示名称（可选，默认使用清单内名称）
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：我的自定义特效源"
                  className="pfx-input w-full !py-1.5"
                />
              </div>

              <div className="p-2.5 bg-[var(--panel)] border border-[var(--line)] font-mono text-[10px] text-[var(--quiet)] leading-relaxed">
                JSON 需包含 <code className="text-[var(--ink)]">categories</code> 与{" "}
                <code className="text-[var(--ink)]">effects</code>（每项含 id / cat / name / url），JS 特效文件可直接{" "}
                <code className="text-[var(--ink)]">import &#123; ... &#125; from &quot;pixelfx&quot;</code>。
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[var(--line)] bg-[var(--panel)]">
              <Dialog.Close asChild>
                <button type="button" className="pfx-btn">
                  取消
                </button>
              </Dialog.Close>
              <button type="submit" className="pfx-btn pfx-btn-patch min-w-[96px]">
                <Plus size={13} />
                <span>添加并加载</span>
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

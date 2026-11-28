import React, { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Switch from "@radix-ui/react-switch";
import { X, Save, Plus } from "lucide-react";
import type { FxEntry, Preset } from "../../engine/types";

interface PresetDialogProps {
  open: boolean;
  mode: "create" | "edit";
  fx: FxEntry;
  preset: Preset | null;
  dirty: boolean;
  defaultName: string;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: { name: string; desc: string; syncParams: boolean }) => void;
}

export const PresetDialog: React.FC<PresetDialogProps> = ({
  open,
  mode,
  fx,
  preset,
  dirty,
  defaultName,
  onOpenChange,
  onSubmit,
}) => {
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [syncParams, setSyncParams] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (mode === "edit" && preset) {
      setName(preset.name);
      setDesc(preset.desc ?? "");
      setSyncParams(dirty);
    } else {
      setName(defaultName);
      setDesc("");
      setSyncParams(true);
    }
    setError(null);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }, [open, mode, preset, defaultName, dirty]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("请输入预设名称");
      inputRef.current?.focus();
      return;
    }
    onSubmit({ name: trimmed, desc: desc.trim(), syncParams });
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
                {mode === "create" ? "new preset." : "edit preset."}
              </Dialog.Title>
              <span className="font-mono text-[11px] text-[var(--quiet)]">
                {mode === "create" ? "新建预设" : "更改预设信息"}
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
              {/* Base effect info */}
              <div className="flex items-center justify-between px-2.5 py-1.5 bg-[var(--panel)] border border-[var(--line)] font-mono text-[11px]">
                <span className="text-[var(--quiet)]">基础特效</span>
                <span className="text-[var(--ink)]">
                  {fx.name} <span className="text-[var(--quiet)]">({fx.id})</span>
                </span>
              </div>

              {/* Preset name */}
              <div className="flex flex-col gap-1">
                <label className="font-mono text-[11px] text-[var(--quiet)]">
                  预设名称 <span className="text-[var(--patch)]">*</span>
                </label>
                <input
                  ref={inputRef}
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="例如：蓝色烈焰火球"
                  className="pfx-input w-full !py-1.5 !text-[13px]"
                />
                {error && <span className="font-mono text-[11px] text-[var(--patch)]">{error}</span>}
              </div>

              {/* Preset note/desc */}
              <div className="flex flex-col gap-1">
                <label className="font-mono text-[11px] text-[var(--quiet)]">
                  备注说明（可选）
                </label>
                <textarea
                  rows={3}
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="记录适用场景、配色或参数调整说明..."
                  className="pfx-input w-full resize-none !py-1.5 !text-[12px] leading-relaxed"
                />
              </div>

              {/* In edit mode when dirty, offer saving current param changes too */}
              {mode === "edit" && dirty && (
                <div className="flex items-center justify-between px-2.5 py-2 bg-[var(--panel)] border border-[var(--line)]">
                  <span className="text-[12px] text-[var(--ink)]">
                    同时将当前已修改的参数写入此预设
                  </span>
                  <Switch.Root
                    className="pfx-switch"
                    checked={syncParams}
                    onCheckedChange={setSyncParams}
                  >
                    <Switch.Thumb className="pfx-switch-thumb" />
                  </Switch.Root>
                </div>
              )}

              {mode === "edit" && preset && (
                <div className="font-mono text-[10px] text-[var(--quiet)]">
                  上次更新：{new Date(preset.updatedAt).toLocaleString("zh-CN")}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[var(--line)] bg-[var(--panel)]">
              <Dialog.Close asChild>
                <button type="button" className="pfx-btn">
                  取消
                </button>
              </Dialog.Close>
              <button type="submit" className="pfx-btn pfx-btn-patch min-w-[96px]">
                {mode === "create" ? <Plus size={13} /> : <Save size={13} />}
                <span>{mode === "create" ? "创建预设" : "保存更改"}</span>
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

import React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertTriangle, X } from "lucide-react";
import { useDialogStore } from "../../store/dialog";

export const ConfirmDialog: React.FC = () => {
  const current = useDialogStore((s) => s.current);
  const close = useDialogStore((s) => s.close);

  const isAlert = current?.mode === "alert";

  return (
    <Dialog.Root
      open={!!current}
      onOpenChange={(open) => {
        if (!open) close(false);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="pfx-dialog-overlay" />
        <Dialog.Content
          className="pfx-dialog-content w-[400px] max-w-[92vw]"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              close(true);
            }
          }}
        >
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--line)]">
            <div className="flex items-center gap-2">
              {current?.danger && <AlertTriangle size={14} className="text-[var(--patch)] flex-none" />}
              <Dialog.Title className="m-0 font-mono text-[13px] font-semibold text-[var(--ink)]">
                {current?.title ?? "确认"}
              </Dialog.Title>
            </div>
            <button
              type="button"
              onClick={() => close(false)}
              className="pfx-btn !p-1"
              aria-label="关闭"
            >
              <X size={13} />
            </button>
          </div>

          <Dialog.Description className="m-0 px-4 py-4 text-[13px] leading-relaxed text-[var(--desc-ink)]">
            {current?.message}
          </Dialog.Description>

          <div className="flex items-center justify-end gap-2 px-4 py-2.5 border-t border-[var(--line)] bg-[var(--panel)]">
            {!isAlert && (
              <button
                type="button"
                className="pfx-btn min-w-[68px]"
                onClick={() => close(false)}
              >
                {current?.cancelText ?? "取消"}
              </button>
            )}
            <button
              type="button"
              autoFocus
              className={`pfx-btn min-w-[76px] ${
                current?.danger ? "pfx-btn-patch" : ""
              }`}
              data-active={!current?.danger ? "true" : undefined}
              onClick={() => close(true)}
            >
              {current?.confirmText ?? "确定"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

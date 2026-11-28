import { create } from "zustand";

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  mode?: "confirm" | "alert";
}

interface ActiveDialog extends ConfirmOptions {
  resolve: (result: boolean) => void;
}

interface DialogState {
  current: ActiveDialog | null;
  open: (opts: ConfirmOptions) => Promise<boolean>;
  close: (result: boolean) => void;
}

export const useDialogStore = create<DialogState>((set, get) => ({
  current: null,
  open: (opts) =>
    new Promise<boolean>((resolve) => {
      const prev = get().current;
      if (prev) prev.resolve(false);
      set({ current: { ...opts, resolve } });
    }),
  close: (result) => {
    const cur = get().current;
    if (cur) {
      set({ current: null });
      cur.resolve(result);
    }
  },
}));

export function confirmDialog(opts: Omit<ConfirmOptions, "mode">): Promise<boolean> {
  return useDialogStore.getState().open({ ...opts, mode: "confirm" });
}

export async function alertDialog(opts: { title: string; message: string; okText?: string }): Promise<void> {
  await useDialogStore.getState().open({
    title: opts.title,
    message: opts.message,
    confirmText: opts.okText ?? "确定",
    mode: "alert",
  });
}

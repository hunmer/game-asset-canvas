import React, { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Tabs from "@radix-ui/react-tabs";
import { Upload, Link2, FileCode2, ClipboardPaste, X, Loader2, Check } from "lucide-react";
import { compileEffectCode } from "../../engine/storeLoader";
import { useExternalEffects, type ExternalLoadedItem } from "../../store/externalEffects";

interface CustomImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: (item: ExternalLoadedItem) => void;
}

export const CustomImportDialog: React.FC<CustomImportDialogProps> = ({
  open,
  onOpenChange,
  onImported,
}) => {
  const importFromForm = useExternalEffects((s) => s.importFromForm);
  const importFromJsonText = useExternalEffects((s) => s.importFromJsonText);

  const [mode, setMode] = useState<"form" | "json">("form");
  // Form fields
  const [name, setName] = useState("");
  const [author, setAuthor] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [desc, setDesc] = useState("");
  const [sourceType, setSourceType] = useState<"code" | "url">("code");
  const [fileName, setFileName] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [url, setUrl] = useState("");

  // JSON paste field
  const [jsonText, setJsonText] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setBusy(false);
  }, [open]);

  const resetForm = () => {
    setName("");
    setAuthor("");
    setTagsText("");
    setDesc("");
    setFileName(null);
    setCode("");
    setUrl("");
    setJsonText("");
    setError(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    const text = await file.text();
    setFileName(file.name);
    setCode(text);

    // Auto-extract metadata from JS file if form fields are empty
    try {
      const mod = await compileEffectCode(text);
      if (!name.trim()) {
        setName(mod.meta?.name || file.name.replace(/\.(m?js)$/i, ""));
      }
      if (!desc.trim() && mod.meta?.desc) {
        setDesc(mod.meta.desc);
      }
      if (!tagsText.trim() && Array.isArray(mod.meta?.tags) && mod.meta.tags.length) {
        setTagsText(mod.meta.tags.join(", "));
      }
    } catch (err) {
      if (!name.trim()) setName(file.name.replace(/\.(m?js)$/i, ""));
      setError(`JS 语法/模块校验提示：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setJsonText(text);
        setError(null);
      }
    } catch {
      setError("无法自动读取剪贴板，请直接按 Ctrl+V 粘贴到下方文本框");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      let item: ExternalLoadedItem;
      if (mode === "form") {
        if (sourceType === "code" && !code.trim()) {
          throw new Error("请先上传 JS 文件或粘贴 JS 特效代码");
        }
        if (sourceType === "url" && !url.trim()) {
          throw new Error("请输入特效 JS 文件的 HTTP 链接");
        }
        const tags = tagsText
          .split(/[,，\s]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        item = await importFromForm({
          name: name.trim() || fileName?.replace(/\.(m?js)$/i, "") || "自定义特效",
          desc: desc.trim() || undefined,
          author: author.trim() || undefined,
          tags: tags.length ? tags : undefined,
          sourceType,
          code: sourceType === "code" ? code : undefined,
          url: sourceType === "url" ? url.trim() : undefined,
        });
      } else {
        if (!jsonText.trim()) {
          throw new Error("请先粘贴分享 JSON 或自定义特效 JSON");
        }
        item = await importFromJsonText(jsonText.trim());
      }
      resetForm();
      onOpenChange(false);
      onImported(item);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="pfx-dialog-overlay" />
        <Dialog.Content className="pfx-dialog-content w-[540px] max-w-[94vw]">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--line)]">
            <div className="flex items-baseline gap-2.5">
              <Dialog.Title className="m-0 font-display text-[20px] leading-none">
                import fx.
              </Dialog.Title>
              <span className="font-mono text-[11px] text-[var(--quiet)]">
                外部导入 · 保存至浏览器 IndexedDB
              </span>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="pfx-btn !p-1" aria-label="关闭">
                <X size={13} />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
            <Tabs.Root
              value={mode}
              onValueChange={(v) => {
                setMode(v as "form" | "json");
                setError(null);
              }}
              className="flex flex-col min-h-0 flex-1"
            >
              <Tabs.List className="grid grid-cols-2 border-b border-[var(--line)] bg-[var(--ground)] flex-none">
                <Tabs.Trigger value="form" className="pfx-tab-trigger">
                  <FileCode2 size={12} />
                  <span>表单 / JS 文件或链接</span>
                </Tabs.Trigger>
                <Tabs.Trigger value="json" className="pfx-tab-trigger">
                  <ClipboardPaste size={12} />
                  <span>直接粘贴 JSON</span>
                </Tabs.Trigger>
              </Tabs.List>

              <div className="p-4 overflow-y-auto flex-1 flex flex-col gap-3">
                <Tabs.Content value="form" className="flex flex-col gap-3 outline-none">
                  {/* Source type toggle */}
                  <div className="flex flex-col gap-1">
                    <label className="font-mono text-[11px] text-[var(--quiet)]">特效代码来源</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        className="pfx-btn text-[11px]"
                        aria-pressed={sourceType === "code"}
                        onClick={() => setSourceType("code")}
                      >
                        <Upload size={12} />
                        <span>上传 JS 文件 / 代码</span>
                      </button>
                      <button
                        type="button"
                        className="pfx-btn text-[11px]"
                        aria-pressed={sourceType === "url"}
                        onClick={() => setSourceType("url")}
                      >
                        <Link2 size={12} />
                        <span>HTTP(S) 链接</span>
                      </button>
                    </div>
                  </div>

                  {sourceType === "code" ? (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-[var(--quiet)]">
                          JS 特效代码 {fileName ? `(${fileName})` : ""}
                        </span>
                        <button
                          type="button"
                          className="pfx-btn !py-1 !px-2 text-[11px]"
                          onClick={() => fileRef.current?.click()}
                        >
                          <Upload size={12} />
                          <span>选择 .js 文件</span>
                        </button>
                        <input
                          ref={fileRef}
                          type="file"
                          accept=".js,.mjs,text/javascript"
                          onChange={(e) => void handleFileChange(e)}
                          className="hidden"
                        />
                      </div>
                      <textarea
                        rows={6}
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder={`上传 .js 文件，或直接粘贴标准 pixelfx 代码：\nimport { fit, TAU } from "pixelfx";\nexport const meta = { name: "我的特效", size: [96, 96], origin: [48, 48], duration: 1.5, loop: true };\nexport function draw(p, t, o) { ... }`}
                        className="pfx-input w-full resize-y font-mono !text-[11px] leading-relaxed"
                      />
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      <label className="font-mono text-[11px] text-[var(--quiet)]">
                        JS 文件 URL <span className="text-[var(--patch)]">*</span>
                      </label>
                      <input
                        type="text"
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                        placeholder="https://example.com/fx/my-effect.js 或 /store/fx/neon-pulse.js"
                        className="pfx-input w-full !py-1.5"
                      />
                    </div>
                  )}

                  {/* Metadata */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="flex flex-col gap-1">
                      <label className="font-mono text-[11px] text-[var(--quiet)]">
                        特效名称（留空自动读取 meta.name）
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="例如：星际脉冲"
                        className="pfx-input w-full !py-1.5"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-mono text-[11px] text-[var(--quiet)]">作者（可选）</label>
                      <input
                        type="text"
                        value={author}
                        onChange={(e) => setAuthor(e.target.value)}
                        placeholder="例如：My Studio"
                        className="pfx-input w-full !py-1.5"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="font-mono text-[11px] text-[var(--quiet)]">
                      标签（可选，逗号或空格分隔）
                    </label>
                    <input
                      type="text"
                      value={tagsText}
                      onChange={(e) => setTagsText(e.target.value)}
                      placeholder="cyber, neon, loop"
                      className="pfx-input w-full !py-1.5"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="font-mono text-[11px] text-[var(--quiet)]">简介说明（可选）</label>
                    <textarea
                      rows={2}
                      value={desc}
                      onChange={(e) => setDesc(e.target.value)}
                      placeholder="特效描述或使用说明..."
                      className="pfx-input w-full resize-none !py-1.5"
                    />
                  </div>
                </Tabs.Content>

                <Tabs.Content value="json" className="flex flex-col gap-2.5 outline-none">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[var(--quiet)]">
                      粘贴从「代码 → 分享」复制的 JSON，或自定义特效 JSON
                    </span>
                    <button
                      type="button"
                      className="pfx-btn !py-1 !px-2 text-[11px]"
                      onClick={() => void handlePasteClipboard()}
                    >
                      <ClipboardPaste size={12} />
                      <span>粘贴剪贴板</span>
                    </button>
                  </div>
                  <textarea
                    rows={12}
                    value={jsonText}
                    onChange={(e) => setJsonText(e.target.value)}
                    placeholder={`{\n  "type": "pixelfx-share",\n  "name": "我的特效",\n  "base": "fire/fireball",\n  "params": { ... },\n  "global": { ... }\n}`}
                    className="pfx-input w-full resize-y font-mono !text-[11px] leading-relaxed"
                  />
                  <div className="p-2 bg-[var(--panel)] border border-[var(--line)] font-mono text-[10px] text-[var(--quiet)] leading-relaxed">
                    支持三种 JSON：① 内含 <code className="text-[var(--ink)]">code</code> 源码；② 内含{" "}
                    <code className="text-[var(--ink)]">url / codeUrl</code> 链接；③ 引用内置{" "}
                    <code className="text-[var(--ink)]">base</code> 特效并携带参数与全局调色。导入后统一归入【外部导入】分组。
                  </div>
                </Tabs.Content>

                {error && (
                  <div className="p-2.5 border border-[var(--patch)] bg-[var(--panel)] font-mono text-[11px] text-[var(--patch)] break-all">
                    {error}
                  </div>
                )}
              </div>
            </Tabs.Root>

            {/* Footer */}
            <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--line)] bg-[var(--panel)] gap-3 flex-none">
              <span className="font-mono text-[10px] text-[var(--quiet)]">
                将校验模块并保存至【外部导入】
              </span>
              <div className="flex items-center gap-2 flex-none">
                <Dialog.Close asChild>
                  <button type="button" className="pfx-btn">
                    取消
                  </button>
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={busy}
                  className="pfx-btn pfx-btn-patch min-w-[104px]"
                >
                  {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                  <span>验证并导入</span>
                </button>
              </div>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

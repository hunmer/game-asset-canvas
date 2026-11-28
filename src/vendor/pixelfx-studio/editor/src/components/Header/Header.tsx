import React, { useState, useRef, useEffect } from "react";
import * as Popover from "@radix-ui/react-popover";
import {
  Download,
  Undo2,
  Redo2,
  Save,
  CopyPlus,
  Upload,
  RotateCcw,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  Pencil,
  Sun,
  Moon,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEditorStore } from "../../store/editor";

interface HeaderProps {
  leftOpen: boolean;
  rightOpen: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  leftOpen,
  rightOpen,
  onToggleLeft,
  onToggleRight,
}) => {
  const fxId = useEditorStore((s) => s.fxId);
  const displayName = useEditorStore((s) => s.displayName);
  const activePresetId = useEditorStore((s) => s.activePresetId);
  const dirty = useEditorStore((s) => s.dirty);
  const canUndo = useEditorStore((s) => s.past.length > 0);
  const canRedo = useEditorStore((s) => s.future.length > 0);
  const theme = useEditorStore((s) => s.theme);
  const sfxEnabled = useEditorStore((s) => s.sfxEnabled);

  const setDisplayName = useEditorStore((s) => s.setDisplayName);
  const savePreset = useEditorStore((s) => s.savePreset);
  const saveAsPreset = useEditorStore((s) => s.saveAsPreset);
  const resetAllParams = useEditorStore((s) => s.resetAllParams);
  const importPresetJson = useEditorStore((s) => s.importPresetJson);
  const setExportOpen = useEditorStore((s) => s.setExportOpen);
  const toggleTheme = useEditorStore((s) => s.toggleTheme);
  const toggleSfx = useEditorStore((s) => s.toggleSfx);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);

  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(displayName);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftName(displayName);
  }, [displayName]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 1800);
  };

  const commitName = () => {
    setEditing(false);
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== displayName) {
      setDisplayName(trimmed);
      flash(activePresetId ? "已重命名预设" : "已保存为新预设");
    } else {
      setDraftName(displayName);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const text = await file.text();
    const res = importPresetJson(text);
    flash(res.ok ? "已导入预设" : `导入失败: ${res.error}`);
    setMenuOpen(false);
  };

  return (
    <header className="h-[44px] flex-none flex items-center justify-between px-3 border-b border-[var(--line)] bg-[var(--ground)] select-none gap-3">
      {/* Left: brand + panel toggle */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          className="pfx-btn pfx-btn-ghost !px-1.5"
          onClick={onToggleLeft}
          title={leftOpen ? "收起左侧特效库" : "展开左侧特效库"}
          aria-pressed={leftOpen}
        >
          <PanelLeft size={14} />
        </button>
        <div className="flex items-center gap-2">
          <svg
            className="w-5 h-5 flex-none pfx-pixel"
            viewBox="0 0 7 7"
            shapeRendering="crispEdges"
            aria-label="pixelfx"
          >
            <rect x="1" y="1" width="6" height="6" fill="var(--ink)" />
            <rect x="0" y="0" width="3" height="3" fill="var(--patch)" />
          </svg>
          <span className="font-display text-[20px] leading-none tracking-normal text-[var(--ink)]">
            pixelfx.
          </span>
          <button
            type="button"
            className="pfx-btn !p-1.5"
            onClick={toggleTheme}
            title={theme === "dark" ? "切换到亮色模式" : "切换到深色模式"}
            aria-label={theme === "dark" ? "切换到亮色模式" : "切换到深色模式"}
          >
            {theme === "dark" ? <Sun size={13} /> : <Moon size={13} />}
          </button>
          <button
            type="button"
            className="pfx-btn !p-1.5"
            onClick={toggleSfx}
            title={sfxEnabled ? "关闭像素点击音效" : "开启像素点击音效"}
            aria-label={sfxEnabled ? "关闭像素点击音效" : "开启像素点击音效"}
          >
            {sfxEnabled ? <Volume2 size={13} /> : <VolumeX size={13} className="text-[var(--quiet)]" />}
          </button>
        </div>
      </div>

      {/* Center: editable effect name */}
      <div className="flex items-center justify-center gap-2 min-w-0 flex-1 max-w-[440px]">
        {editing ? (
          <input
            ref={inputRef}
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitName();
              if (e.key === "Escape") {
                setDraftName(displayName);
                setEditing(false);
              }
            }}
            className="pfx-input text-center w-full max-w-[260px] !py-1 !text-[13px] !border-[var(--ink)]"
            aria-label="编辑特效名称"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="group flex items-center gap-1.5 px-2.5 py-1 border border-transparent hover:border-[var(--line)] hover:bg-[var(--panel)] transition-colors min-w-0 max-w-full cursor-text"
            title="点击编辑名称（修改内置特效名称将自动另存为预设）"
          >
            {dirty && (
              <span
                className="w-2 h-2 bg-[var(--patch)] flex-none"
                title="有未保存的参数修改"
              />
            )}
            <span className="font-medium text-[14px] text-[var(--ink)] truncate">
              {displayName}
            </span>
            <Pencil
              size={11}
              className="text-[var(--quiet)] opacity-0 group-hover:opacity-100 flex-none transition-opacity"
            />
          </button>
        )}
        <span className="font-mono text-[11px] text-[var(--quiet)] truncate hidden md:inline">
          {fxId}
        </span>
        {activePresetId && (
          <span className="font-mono text-[10px] px-1 py-0.5 border border-[var(--patch)] text-[var(--patch)] leading-none hidden lg:inline">
            预设
          </span>
        )}
        {toast && (
          <span className="font-mono text-[11px] text-[var(--patch)] whitespace-nowrap">
            {toast}
          </span>
        )}
      </div>

      {/* Right: undo/redo, preset menu, export, right panel toggle */}
      <div className="flex items-center gap-1.5 flex-none">
        <button
          type="button"
          className="pfx-btn !px-2"
          onClick={undo}
          disabled={!canUndo}
          title="撤销 (Ctrl+Z)"
        >
          <Undo2 size={13} />
        </button>
        <button
          type="button"
          className="pfx-btn !px-2"
          onClick={redo}
          disabled={!canRedo}
          title="重做 (Ctrl+Shift+Z)"
        >
          <Redo2 size={13} />
        </button>

        <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
          <Popover.Trigger asChild>
            <button type="button" className="pfx-btn !px-2" title="预设与参数操作">
              <MoreHorizontal size={14} />
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="end"
              sideOffset={6}
              className="z-50 w-48 border border-[var(--line)] bg-[var(--ground)] p-1 flex flex-col gap-0.5 shadow-xl"
            >
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1.5 text-left text-[12px] font-mono hover:bg-[var(--panel)] cursor-pointer"
                onClick={() => {
                  savePreset();
                  flash("预设已保存");
                  setMenuOpen(false);
                }}
              >
                <Save size={13} />
                <span>保存预设</span>
              </button>
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1.5 text-left text-[12px] font-mono hover:bg-[var(--panel)] cursor-pointer"
                onClick={() => {
                  saveAsPreset();
                  flash("已另存为新预设");
                  setMenuOpen(false);
                }}
              >
                <CopyPlus size={13} />
                <span>另存为预设</span>
              </button>
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1.5 text-left text-[12px] font-mono hover:bg-[var(--panel)] cursor-pointer"
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={13} />
                <span>导入 .pfx.json</span>
              </button>
              <div className="h-px bg-[var(--line)] my-1" />
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1.5 text-left text-[12px] font-mono text-[var(--quiet)] hover:text-[var(--ink)] hover:bg-[var(--panel)] cursor-pointer"
                onClick={() => {
                  resetAllParams();
                  flash("已重置所有参数");
                  setMenuOpen(false);
                }}
              >
                <RotateCcw size={13} />
                <span>重置所有参数</span>
              </button>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>

        <input
          ref={fileRef}
          type="file"
          accept=".json,.pfx.json"
          onChange={handleImportFile}
          className="hidden"
        />

        <button
          type="button"
          className="pfx-btn pfx-btn-patch"
          onClick={() => setExportOpen(true)}
        >
          <Download size={13} />
          <span>导出</span>
        </button>

        <button
          type="button"
          className="pfx-btn pfx-btn-ghost !px-1.5"
          onClick={onToggleRight}
          title={rightOpen ? "收起右侧属性栏" : "展开右侧属性栏"}
          aria-pressed={rightOpen}
        >
          <PanelRight size={14} />
        </button>
      </div>
    </header>
  );
};

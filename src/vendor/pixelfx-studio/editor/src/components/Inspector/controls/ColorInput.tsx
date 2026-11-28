import React from "react";
import { RotateCcw } from "lucide-react";

interface ColorInputProps {
  label: string;
  value: string;
  modified?: boolean;
  onChange: (hex: string) => void;
  onReset?: () => void;
}

export const ColorInput: React.FC<ColorInputProps> = ({
  label,
  value,
  modified,
  onChange,
  onReset,
}) => {
  const safeHex = /^#[0-9a-f]{6}$/i.test(value)
    ? value
    : /^#[0-9a-f]{3}$/i.test(value)
    ? "#" + value[1] + value[1] + value[2] + value[2] + value[3] + value[3]
    : "#ffffff";

  return (
    <div className="flex items-center justify-between gap-2 py-1">
      <div className="flex items-center gap-1.5 min-w-0">
        {modified && <span className="w-1.5 h-1.5 bg-[var(--patch)] flex-none" />}
        <span className={`text-[12px] truncate ${modified ? "text-[var(--ink)] font-medium" : "text-[var(--quiet)]"}`}>
          {label}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <label className="relative w-6 h-5 border border-[var(--line)] cursor-pointer block" style={{ backgroundColor: safeHex }}>
          <input
            type="color"
            value={safeHex}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 opacity-0 cursor-pointer"
          />
        </label>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="pfx-input w-[76px] !py-0.5 !px-1.5 !text-[11px]"
        />
        {modified && onReset && (
          <button
            type="button"
            onClick={onReset}
            className="text-[var(--quiet)] hover:text-[var(--ink)] cursor-pointer p-0.5"
            title="重置颜色"
          >
            <RotateCcw size={11} />
          </button>
        )}
      </div>
    </div>
  );
};

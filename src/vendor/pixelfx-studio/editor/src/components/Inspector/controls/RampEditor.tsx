import React from "react";
import { Plus, X, RotateCcw } from "lucide-react";
import { toHex } from "@fx/core/index.js";
import { PaletteSelect } from "./PaletteSelect";

interface RampEditorProps {
  label: string;
  value: Array<string | number>;
  modified?: boolean;
  onChange: (next: string[]) => void;
  onReset?: () => void;
}

function normHex(c: string | number): string {
  if (typeof c === "number") return toHex(c);
  if (/^#[0-9a-f]{3}$/i.test(c)) {
    return "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
  }
  return c.slice(0, 7);
}

export const RampEditor: React.FC<RampEditorProps> = ({
  label,
  value,
  modified,
  onChange,
  onReset,
}) => {
  const colors = value.map(normHex);

  const updateAt = (idx: number, hexStr: string) => {
    const next = colors.slice();
    next[idx] = hexStr;
    onChange(next);
  };

  const addStop = () => {
    const last = colors[colors.length - 1] ?? "#ffffff";
    onChange([...colors, last]);
  };

  const removeAt = (idx: number) => {
    if (colors.length <= 2) return;
    onChange(colors.filter((_, i) => i !== idx));
  };

  return (
    <div className="flex flex-col gap-1.5 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {modified && <span className="w-1.5 h-1.5 bg-[var(--patch)] flex-none" />}
          <span className={`text-[12px] truncate ${modified ? "text-[var(--ink)] font-medium" : "text-[var(--quiet)]"}`}>
            {label}
          </span>
          <span className="font-mono text-[10px] text-[var(--muted)]">{colors.length}色</span>
        </div>
        <div className="flex items-center gap-1">
          <PaletteSelect
            currentColors={colors}
            placeholder="套用色板..."
            onSelect={(p) => onChange(p)}
            className="w-[144px]"
          />
          <button
            type="button"
            onClick={addStop}
            className="pfx-btn !p-1"
            title="新增色阶"
          >
            <Plus size={11} />
          </button>
          {modified && onReset && (
            <button
              type="button"
              onClick={onReset}
              className="text-[var(--quiet)] hover:text-[var(--ink)] cursor-pointer p-0.5"
              title="重置色板"
            >
              <RotateCcw size={11} />
            </button>
          )}
        </div>
      </div>

      {/* Stepped pixel palette bar */}
      <div className="flex h-6 border border-[var(--line)]">
        {colors.map((c, i) => (
          <div key={i} className="relative flex-1 group" style={{ backgroundColor: c }}>
            <input
              type="color"
              value={c}
              onChange={(e) => updateAt(i, e.target.value)}
              title={`色阶 #${i + 1}: ${c}`}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            {colors.length > 2 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removeAt(i);
                }}
                title="移除该色阶"
                className="absolute -top-1.5 -right-1 z-10 w-3.5 h-3.5 bg-black border border-[var(--line)] text-white hidden group-hover:flex items-center justify-center cursor-pointer"
              >
                <X size={8} />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

import React, { useMemo, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { ChevronDown, Check } from "lucide-react";
import { PAL } from "@fx/core/index.js";

const PAL_ZH: Record<string, string> = {
  fire: "火焰",
  ember: "余烬",
  lava: "熔岩",
  smoke: "烟雾",
  dust: "尘土",
  ice: "寒冰",
  water: "水流",
  electric: "电弧",
  volt: "雷金",
  poison: "剧毒",
  holy: "圣光",
  heal: "治愈",
  arcane: "奥术",
  shadow: "暗影",
  blood: "鲜血",
  earth: "大地",
  stone: "岩石",
  gold: "黄金",
  leaf: "枝叶",
  wood: "木质",
  metal: "金属",
  bone: "骨骼",
  neon: "霓虹",
  cyber: "赛博",
  matrix: "矩阵",
  candy: "糖果",
  night: "夜空",
};

interface StackedDotsProps {
  colors: string[];
  max?: number;
}

const StackedDots: React.FC<StackedDotsProps> = ({ colors, max = 6 }) => {
  const stops = useMemo(() => {
    if (colors.length <= max) return colors;
    return Array.from({ length: max }, (_, i) =>
      colors[Math.round((i * (colors.length - 1)) / (max - 1))]
    );
  }, [colors, max]);

  return (
    <span className="inline-flex items-center flex-none" aria-hidden="true">
      {stops.map((c, i) => (
        <span
          key={i}
          className="inline-block w-3 h-3 rounded-full flex-none"
          style={{
            backgroundColor: c,
            marginLeft: i === 0 ? 0 : -4,
            boxShadow: "0 0 0 1px var(--ground)",
            borderRadius: "9999px",
            zIndex: i + 1,
          }}
        />
      ))}
    </span>
  );
};

interface PaletteSelectProps {
  currentColors?: string[];
  placeholder?: string;
  onSelect: (colors: string[], name: string) => void;
  className?: string;
}

export const PaletteSelect: React.FC<PaletteSelectProps> = ({
  currentColors,
  placeholder = "套用色板...",
  onSelect,
  className = "",
}) => {
  const [open, setOpen] = useState(false);

  const matchedKey = useMemo(() => {
    if (!currentColors || !currentColors.length) return null;
    const norm = currentColors.map((c) => c.toLowerCase()).join(",");
    for (const [k, v] of Object.entries(PAL)) {
      if (v.map((c) => c.toLowerCase()).join(",") === norm) return k;
    }
    return null;
  }, [currentColors]);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={`pfx-input flex items-center justify-between gap-2 cursor-pointer text-left !py-1 !px-2 !text-[11px] ${className}`}
          aria-label={placeholder}
        >
          {matchedKey ? (
            <span className="flex items-center justify-between gap-2 min-w-0 flex-1">
              <span className="truncate font-mono text-[var(--ink)]">
                {matchedKey}
                {PAL_ZH[matchedKey] ? ` · ${PAL_ZH[matchedKey]}` : ""}
              </span>
              <StackedDots colors={PAL[matchedKey]} max={5} />
            </span>
          ) : (
            <span className="truncate font-mono text-[var(--quiet)] flex-1">
              {placeholder}
            </span>
          )}
          <ChevronDown size={12} className="text-[var(--quiet)] flex-none" />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={4}
          className="z-50 w-[230px] max-h-[280px] overflow-y-auto border border-[var(--line)] bg-[var(--ground)] p-1 shadow-xl"
        >
          <div className="flex flex-col gap-0.5">
            {Object.entries(PAL).map(([key, colors]) => {
              const active = matchedKey === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    onSelect([...colors], key);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 text-left cursor-pointer transition-colors ${
                    active
                      ? "bg-[var(--panel-2)] text-[var(--ink)]"
                      : "hover:bg-[var(--panel)] text-[var(--ink)]"
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="w-3 flex-none flex items-center justify-center">
                      {active && <Check size={11} className="text-[var(--patch)]" />}
                    </span>
                    <span className="font-mono text-[11px] truncate">{key}</span>
                    {PAL_ZH[key] && (
                      <span className="text-[11px] text-[var(--quiet)] truncate">
                        {PAL_ZH[key]}
                      </span>
                    )}
                  </span>
                  <StackedDots colors={colors} max={6} />
                </button>
              );
            })}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};

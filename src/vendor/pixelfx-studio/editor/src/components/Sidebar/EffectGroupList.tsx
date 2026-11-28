import React from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { EffectGroup } from "../../engine/types";
import { ThumbCard } from "./ThumbCard";

interface EffectGroupListProps {
  groups: EffectGroup[];
  query: string;
  activeFxId: string;
  activePresetId: string | null;
  openGroups: Record<string, boolean>;
  defaultOpenAll?: boolean;
  onToggleGroup: (groupId: string) => void;
  onSelectEffect: (fxId: string) => void;
  emptyText?: string;
}

export const EffectGroupList: React.FC<EffectGroupListProps> = ({
  groups,
  query,
  activeFxId,
  activePresetId,
  openGroups,
  defaultOpenAll = false,
  onToggleGroup,
  onSelectEffect,
  emptyText = "没有匹配的特效，试试 fire / slash / loop",
}) => {
  const q = query.trim();

  if (groups.length === 0) {
    return (
      <div className="p-4 text-center font-mono text-[12px] text-[var(--quiet)]">
        {emptyText}
      </div>
    );
  }

  return (
    <>
      {groups.map((group) => {
        const hasExplicit = group.id in openGroups;
        const isOpen = !!q || (hasExplicit ? openGroups[group.id] : defaultOpenAll);
        return (
          <div key={group.id} className="border-b border-[var(--line)]">
            <button
              type="button"
              onClick={() => onToggleGroup(group.id)}
              className="w-full flex items-center justify-between px-2.5 py-2 hover:bg-[var(--panel)] cursor-pointer text-left"
              title={group.blurb}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                {isOpen ? (
                  <ChevronDown size={13} className="flex-none" />
                ) : (
                  <ChevronRight size={13} className="flex-none" />
                )}
                <span className="font-medium text-[12px] text-[var(--ink)] truncate">
                  {group.label}
                </span>
                {group.name && group.name !== group.label && (
                  <span className="font-mono text-[11px] text-[var(--quiet)] truncate">
                    {group.name}
                  </span>
                )}
              </span>
              <span className="font-mono text-[11px] text-[var(--quiet)] flex-none ml-1">
                {group.list.length}
              </span>
            </button>
            {isOpen && (
              <div className="px-2 pb-2.5 grid grid-cols-2 gap-1.5">
                {group.list.map((fx) => (
                  <ThumbCard
                    key={fx.id}
                    fx={fx}
                    title={fx.name}
                    active={!activePresetId && activeFxId === fx.id}
                    onClick={() => onSelectEffect(fx.id)}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
};

import React from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { SlidersHorizontal, Layers, Code2 } from "lucide-react";
import { useEditorStore } from "../../store/editor";
import { ParamsTab } from "./ParamsTab";
import { StageTab } from "./StageTab";
import { CodeTab } from "./CodeTab";

export const InspectorPanel: React.FC = () => {
  const activeTab = useEditorStore((s) => s.activeTab);
  const setActiveTab = useEditorStore((s) => s.setActiveTab);

  return (
    <aside className="h-full flex flex-col bg-[var(--ground)] border-l border-[var(--line)] min-w-0 select-none">
      <Tabs.Root
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "params" | "stage" | "code")}
        className="h-full flex flex-col min-h-0"
      >
        <Tabs.List className="flex-none grid grid-cols-3 border-b border-[var(--line)] bg-[var(--ground)]">
          <Tabs.Trigger value="params" className="pfx-tab-trigger">
            <SlidersHorizontal size={12} />
            <span>参数化</span>
          </Tabs.Trigger>
          <Tabs.Trigger value="stage" className="pfx-tab-trigger">
            <Layers size={12} />
            <span>舞台</span>
          </Tabs.Trigger>
          <Tabs.Trigger value="code" className="pfx-tab-trigger">
            <Code2 size={12} />
            <span>代码</span>
          </Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content value="params" className="flex-1 min-h-0 outline-none">
          <ParamsTab />
        </Tabs.Content>
        <Tabs.Content value="stage" className="flex-1 min-h-0 outline-none">
          <StageTab />
        </Tabs.Content>
        <Tabs.Content value="code" className="flex-1 min-h-0 outline-none">
          <CodeTab />
        </Tabs.Content>
      </Tabs.Root>
    </aside>
  );
};

import React, { useEffect, useState } from "react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { Header } from "./components/Header/Header";
import { EffectSidebar } from "./components/Sidebar/EffectSidebar";
import { PlayerPanel } from "./components/Player/PlayerPanel";
import { InspectorPanel } from "./components/Inspector/InspectorPanel";
import { ExportDialog } from "./components/ExportDialog/ExportDialog";
import { ConfirmDialog } from "./components/Common/ConfirmDialog";
import { classifyClickTarget, playPixelClick } from "./engine/sfx";
import { useEditorStore } from "./store/editor";
import { useExternalEffects } from "./store/externalEffects";

export const App: React.FC = () => {
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);

  useEffect(() => {
    void useExternalEffects.getState().hydrate();
  }, []);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (!useEditorStore.getState().sfxEnabled) return;
      playPixelClick(classifyClickTarget(e.target));
    };
    // Globally block browser default page zoom (Ctrl/Meta + Wheel, Ctrl + +/-/0, pinch gesture)
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ["+", "=", "-", "_", "0"].includes(e.key)) {
        e.preventDefault();
      }
    };
    const onGesture = (e: Event) => {
      e.preventDefault();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("gesturestart", onGesture, { passive: false } as AddEventListenerOptions);
    window.addEventListener("gesturechange", onGesture, { passive: false } as AddEventListenerOptions);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("gesturestart", onGesture);
      window.removeEventListener("gesturechange", onGesture);
    };
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--ground)] text-[var(--ink)] overflow-hidden">
      <Header
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        onToggleLeft={() => setLeftOpen((v) => !v)}
        onToggleRight={() => setRightOpen((v) => !v)}
      />

      <div className="flex-1 min-h-0 flex">
        <PanelGroup direction="horizontal" autoSaveId="pixelfx-editor-layout">
          {leftOpen && (
            <>
              <Panel id="sidebar" order={1} defaultSize={20} minSize={14} maxSize={34}>
                <EffectSidebar />
              </Panel>
              <PanelResizeHandle className="pfx-resize-handle" />
            </>
          )}

          <Panel id="player" order={2} minSize={32}>
            <PlayerPanel />
          </Panel>

          {rightOpen && (
            <>
              <PanelResizeHandle className="pfx-resize-handle" />
              <Panel id="inspector" order={3} defaultSize={24} minSize={18} maxSize={40}>
                <InspectorPanel />
              </Panel>
            </>
          )}
        </PanelGroup>
      </div>

      <ExportDialog />
      <ConfirmDialog />
    </div>
  );
};

export default App;

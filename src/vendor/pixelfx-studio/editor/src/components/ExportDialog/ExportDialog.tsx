import React, { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X, Download, Copy, Check, Loader2 } from "lucide-react";
import { getFx } from "../../engine/catalog";
import { buildPresetObject, generateUsageCode } from "../../engine/codegen";
import {
  downloadBlob,
  exportGif,
  exportPngZip,
  exportSpriteSheet,
  exportWebm,
  sanitizeName,
} from "../../engine/exporters";
import { useEditorStore } from "../../store/editor";

type ExportFormat = "gif" | "sheet" | "zip" | "webm" | "preset" | "code";

const FORMATS: Array<{ id: ExportFormat; label: string }> = [
  { id: "gif", label: "GIF 动图" },
  { id: "sheet", label: "PNG 精灵表" },
  { id: "zip", label: "PNG 序列 (ZIP)" },
  { id: "webm", label: "WebM 视频" },
  { id: "preset", label: "预设 .pfx.json" },
  { id: "code", label: "调用代码" },
];

const SCALES = [1, 2, 3, 4, 6, 8];

export const ExportDialog: React.FC = () => {
  const open = useEditorStore((s) => s.exportOpen);
  const setExportOpen = useEditorStore((s) => s.setExportOpen);
  const fxId = useEditorStore((s) => s.fxId);
  const activePresetId = useEditorStore((s) => s.activePresetId);
  const displayName = useEditorStore((s) => s.displayName);
  const params = useEditorStore((s) => s.params);
  const global = useEditorStore((s) => s.global);
  const stage = useEditorStore((s) => s.stage);
  const loopMode = useEditorStore((s) => s.loopMode);
  const aFrame = useEditorStore((s) => s.aFrame);
  const bFrame = useEditorStore((s) => s.bFrame);
  const speed = useEditorStore((s) => s.speed);
  const sequence = useEditorStore((s) => s.sequence);

  const [format, setFormat] = useState<ExportFormat>("gif");
  const [filename, setFilename] = useState(displayName);
  const [scale, setScale] = useState(4);
  const [fps, setFps] = useState(30);
  const [rangeMode, setRangeMode] = useState<"all" | "ab">("all");
  const [transparent, setTransparent] = useState(true);
  const [gifLoops, setGifLoops] = useState(0); // 0 = infinite
  const [webmLoops, setWebmLoops] = useState(1);
  const [sheetCols, setSheetCols] = useState(0); // 0 = auto
  const [sheetPad, setSheetPad] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const previewRef = useRef<HTMLCanvasElement>(null);
  const fx = getFx(fxId);

  const hasAB = aFrame !== null || bFrame !== null;
  const totalFrames = sequence?.frames.length ?? 0;

  useEffect(() => {
    if (open) {
      setFilename(displayName);
      setFps(sequence?.fps ?? fx.meta.fps);
      setRangeMode(loopMode === "ab" && hasAB ? "ab" : "all");
      setTransparent(stage.bg === "none" || format === "sheet" || format === "zip");
      setStatus(null);
    }
  }, [open, displayName, sequence?.fps, fx.meta.fps]);

  const from = rangeMode === "ab" && hasAB ? (aFrame ?? 0) : 0;
  const to = rangeMode === "ab" && hasAB ? (bFrame ?? Math.max(0, totalFrames - 1)) : Math.max(0, totalFrames - 1);
  const frameCount = Math.max(0, to - from + 1);

  // Live animated preview inside dialog
  useEffect(() => {
    if (!open || !sequence || !sequence.frames.length || format === "preset" || format === "code") return;
    let raf = 0;
    let idx = from;
    let last = performance.now();
    let acc = 0;
    const step = 1 / Math.max(1, fps);

    const draw = (fIdx: number) => {
      const cv = previewRef.current;
      if (!cv) return;
      const f = sequence.frames[Math.min(sequence.frames.length - 1, Math.max(0, fIdx))];
      if (!f) return;
      if (cv.width !== sequence.w || cv.height !== sequence.h) {
        cv.width = sequence.w;
        cv.height = sequence.h;
      }
      const ctx = cv.getContext("2d")!;
      ctx.clearRect(0, 0, cv.width, cv.height);
      const src = transparent && format !== "webm" ? f.clear : f.rgba;
      ctx.putImageData(new ImageData(new Uint8ClampedArray(src), sequence.w, sequence.h), 0, 0);
    };

    draw(idx);
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      acc += dt;
      if (acc >= step) {
        while (acc >= step) {
          acc -= step;
          idx = idx >= to ? from : idx + 1;
        }
        draw(idx);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [open, sequence, from, to, fps, transparent, format]);

  const codeText = useMemo(() => generateUsageCode(fx, params, global, stage), [fx, params, global, stage]);
  const presetText = useMemo(
    () =>
      JSON.stringify(
        buildPresetObject({
          id: activePresetId ?? "exported",
          name: filename.trim() || displayName,
          base: fxId,
          params,
          global,
          stage,
          loopMode,
          aFrame,
          bFrame,
          speed,
        }),
        null,
        2
      ),
    [activePresetId, filename, displayName, fxId, params, global, stage, loopMode, aFrame, bFrame, speed]
  );

  const outW = (sequence?.w ?? 0) * scale;
  const outH = (sequence?.h ?? 0) * scale;

  // Rough size estimate
  const estimateText = useMemo(() => {
    if (!sequence || !frameCount) return "";
    if (format === "gif") {
      const kb = Math.max(4, Math.round((outW * outH * frameCount * 0.14) / 1024));
      return `约 ${kb > 1024 ? (kb / 1024).toFixed(1) + " MB" : kb + " KB"}`;
    }
    if (format === "sheet") {
      const cols = sheetCols > 0 ? Math.min(frameCount, sheetCols) : Math.min(frameCount, Math.max(1, Math.ceil(Math.sqrt((frameCount * outH) / Math.max(1, outW)))));
      const rows = Math.ceil(frameCount / cols);
      return `${cols}×${rows} 格 (${cols * outW + Math.max(0, cols - 1) * sheetPad}×${rows * outH + Math.max(0, rows - 1) * sheetPad} px)`;
    }
    if (format === "zip") {
      const kb = Math.max(4, Math.round((outW * outH * frameCount * 0.18) / 1024));
      return `${frameCount} 张 PNG · 约 ${kb > 1024 ? (kb / 1024).toFixed(1) + " MB" : kb + " KB"}`;
    }
    if (format === "webm") {
      const sec = (frameCount * webmLoops) / Math.max(1, fps);
      return `${sec.toFixed(2)}s · ${outW}×${outH} px`;
    }
    return "";
  }, [sequence, frameCount, format, outW, outH, sheetCols, sheetPad, webmLoops, fps]);

  const handleExport = async () => {
    const safe = sanitizeName(filename || displayName);
    setBusy(true);
    setStatus("正在生成...");
    try {
      if (format === "preset") {
        downloadBlob(new Blob([presetText], { type: "application/json" }), `${safe}.pfx.json`);
        setStatus(`已导出 ${safe}.pfx.json`);
        return;
      }
      if (format === "code") {
        await navigator.clipboard.writeText(codeText);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
        setStatus("代码已复制到剪贴板");
        return;
      }
      if (!sequence || !sequence.frames.length) {
        setStatus("当前无已渲染帧");
        return;
      }

      // Let UI paint busy spinner
      await new Promise((r) => setTimeout(r, 20));

      if (format === "gif") {
        const blob = exportGif(sequence, { scale, fps, from, to, transparent, loops: gifLoops });
        downloadBlob(blob, `${safe}.gif`);
        setStatus(`已导出 ${safe}.gif (${(blob.size / 1024).toFixed(1)} KB)`);
      } else if (format === "sheet") {
        const res = await exportSpriteSheet(fx, sequence, filename || displayName, {
          scale,
          cols: sheetCols,
          padding: sheetPad,
          from,
          to,
          transparent,
        });
        downloadBlob(res.png, `${safe}.png`);
        setTimeout(() => {
          downloadBlob(new Blob([res.json], { type: "application/json" }), `${safe}.json`);
        }, 200);
        setStatus(`已导出 ${safe}.png (${res.width}×${res.height}) + ${safe}.json`);
      } else if (format === "zip") {
        const blob = await exportPngZip(sequence, filename || displayName, {
          scale,
          from,
          to,
          transparent,
        });
        downloadBlob(blob, `${safe}-frames.zip`);
        setStatus(`已导出 ${safe}-frames.zip (${(blob.size / 1024).toFixed(1)} KB)`);
      } else if (format === "webm") {
        setStatus("正在录制 WebM 视频...");
        const blob = await exportWebm(sequence, { scale, fps, from, to, loops: webmLoops });
        downloadBlob(blob, `${safe}.webm`);
        setStatus(`已导出 ${safe}.webm (${(blob.size / 1024).toFixed(1)} KB)`);
      }
    } catch (e) {
      setStatus(`导出失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={setExportOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="pfx-dialog-overlay" />
        <Dialog.Content className="pfx-dialog-content w-[680px] max-w-[94vw]">
          {/* Dialog Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--line)]">
            <div className="flex items-baseline gap-2.5">
              <Dialog.Title className="m-0 font-display text-[22px] leading-none">
                export.
              </Dialog.Title>
              <span className="font-mono text-[11px] text-[var(--quiet)]">
                导出特效资源与预设
              </span>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="pfx-btn !p-1" aria-label="关闭">
                <X size={14} />
              </button>
            </Dialog.Close>
          </div>

          {/* Format selector bar */}
          <div className="flex flex-wrap border-b border-[var(--line)] bg-[var(--panel)] px-3 py-2 gap-1">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                className="pfx-btn !py-1.5 !px-2.5 text-[11px]"
                aria-pressed={format === f.id}
                onClick={() => {
                  setFormat(f.id);
                  setStatus(null);
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Body */}
          <div className="p-4 overflow-y-auto grid grid-cols-1 md:grid-cols-[220px_1fr] gap-4">
            {/* Left preview / text */}
            {format === "preset" || format === "code" ? (
              <div className="md:col-span-2 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-[var(--quiet)]">
                    {format === "preset" ? `${sanitizeName(filename || displayName)}.pfx.json` : "JavaScript 调用代码"}
                  </span>
                  <button
                    type="button"
                    className="pfx-btn !py-1 !px-2 text-[11px]"
                    onClick={async () => {
                      await navigator.clipboard.writeText(format === "preset" ? presetText : codeText);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1400);
                    }}
                  >
                    {copied ? <Check size={11} className="text-[var(--patch)]" /> : <Copy size={11} />}
                    <span>{copied ? "已复制" : "复制"}</span>
                  </button>
                </div>
                <pre className="m-0 p-3 bg-[var(--panel)] border border-[var(--line)] font-mono text-[11px] leading-relaxed max-h-[300px] overflow-auto">
                  {format === "preset" ? presetText : codeText}
                </pre>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-2">
                  <div
                    className={`w-full aspect-square border border-[var(--line)] flex items-center justify-center overflow-hidden p-2 ${
                      transparent && format !== "webm" ? "pfx-checker" : "bg-[var(--stage)]"
                    }`}
                  >
                    <canvas
                      ref={previewRef}
                      className="max-w-full max-h-full pfx-pixel object-contain"
                      style={{ width: "100%", height: "100%" }}
                    />
                  </div>
                  <div className="font-mono text-[11px] text-[var(--quiet)] flex flex-col gap-0.5 bg-[var(--panel)] border border-[var(--line)] p-2">
                    <div>
                      输出尺寸: <span className="text-[var(--ink)]">{outW} × {outH} px</span>
                    </div>
                    <div>
                      帧范围: <span className="text-[var(--ink)]">#{from}–#{to} ({frameCount} 帧)</span>
                    </div>
                    {estimateText && (
                      <div>
                        预估: <span className="text-[var(--patch)]">{estimateText}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right options */}
                <div className="flex flex-col gap-3">
                  {/* Filename */}
                  <div className="flex flex-col gap-1">
                    <label className="font-mono text-[11px] text-[var(--quiet)]">文件名</label>
                    <input
                      type="text"
                      value={filename}
                      onChange={(e) => setFilename(e.target.value)}
                      className="pfx-input w-full"
                    />
                  </div>

                  {/* Frame range */}
                  <div className="flex flex-col gap-1">
                    <label className="font-mono text-[11px] text-[var(--quiet)]">导出区间</label>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        className="pfx-btn flex-1 text-[11px]"
                        aria-pressed={rangeMode === "all"}
                        onClick={() => setRangeMode("all")}
                      >
                        全部 ({totalFrames} 帧)
                      </button>
                      <button
                        type="button"
                        className="pfx-btn flex-1 text-[11px]"
                        aria-pressed={rangeMode === "ab"}
                        disabled={!hasAB}
                        onClick={() => setRangeMode("ab")}
                      >
                        AB 区间 {hasAB ? `(${aFrame ?? 0}–${bFrame ?? totalFrames - 1})` : "(未设)"}
                      </button>
                    </div>
                  </div>

                  {/* Scale */}
                  <div className="flex flex-col gap-1">
                    <label className="font-mono text-[11px] text-[var(--quiet)]">像素放大倍率 (最近邻)</label>
                    <div className="flex">
                      {SCALES.map((k) => (
                        <button
                          key={k}
                          type="button"
                          className="pfx-btn flex-1 !px-1 text-[11px] -ml-px first:ml-0"
                          aria-pressed={scale === k}
                          onClick={() => setScale(k)}
                        >
                          {k}×
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Background */}
                  {format !== "webm" && (
                    <div className="flex flex-col gap-1">
                      <label className="font-mono text-[11px] text-[var(--quiet)]">背景处理</label>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          className="pfx-btn flex-1 text-[11px]"
                          aria-pressed={transparent}
                          onClick={() => setTransparent(true)}
                        >
                          透明背景
                        </button>
                        <button
                          type="button"
                          className="pfx-btn flex-1 text-[11px]"
                          aria-pressed={!transparent}
                          onClick={() => setTransparent(false)}
                        >
                          包含当前舞台背景
                        </button>
                      </div>
                    </div>
                  )}

                  {/* GIF / WebM FPS & Loops */}
                  {(format === "gif" || format === "webm") && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex flex-col gap-1">
                        <label className="font-mono text-[11px] text-[var(--quiet)]">帧率 (FPS)</label>
                        <input
                          type="number"
                          min={5}
                          max={60}
                          value={fps}
                          onChange={(e) => setFps(Math.max(5, Math.min(60, Number(e.target.value) || 30)))}
                          className="pfx-input w-full"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="font-mono text-[11px] text-[var(--quiet)]">
                          {format === "gif" ? "循环次数 (0=无限)" : "重复次数"}
                        </label>
                        {format === "gif" ? (
                          <input
                            type="number"
                            min={0}
                            max={99}
                            value={gifLoops}
                            onChange={(e) => setGifLoops(Math.max(0, Number(e.target.value) || 0))}
                            className="pfx-input w-full"
                          />
                        ) : (
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={webmLoops}
                            onChange={(e) => setWebmLoops(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                            className="pfx-input w-full"
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {/* Sheet columns & padding */}
                  {format === "sheet" && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex flex-col gap-1">
                        <label className="font-mono text-[11px] text-[var(--quiet)]">列数 (0=自动)</label>
                        <input
                          type="number"
                          min={0}
                          max={64}
                          value={sheetCols}
                          onChange={(e) => setSheetCols(Math.max(0, Number(e.target.value) || 0))}
                          className="pfx-input w-full"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="font-mono text-[11px] text-[var(--quiet)]">帧间距 (px)</label>
                        <input
                          type="number"
                          min={0}
                          max={32}
                          value={sheetPad}
                          onChange={(e) => setSheetPad(Math.max(0, Number(e.target.value) || 0))}
                          className="pfx-input w-full"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--line)] bg-[var(--panel)] gap-3">
            <span className="font-mono text-[11px] text-[var(--quiet)] truncate">
              {status ?? "文件将以顶部特效名称命名"}
            </span>
            <div className="flex items-center gap-2 flex-none">
              <Dialog.Close asChild>
                <button type="button" className="pfx-btn">
                  关闭
                </button>
              </Dialog.Close>
              <button
                type="button"
                disabled={busy}
                onClick={handleExport}
                className="pfx-btn pfx-btn-patch min-w-[110px]"
              >
                {busy ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                <span>
                  {format === "code" ? "复制代码" : format === "preset" ? "下载预设" : "开始导出"}
                </span>
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

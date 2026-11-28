import React, { useState, useEffect } from "react";
import * as Slider from "@radix-ui/react-slider";
import { RotateCcw } from "lucide-react";

interface NumberSliderProps {
  label: string;
  value: number;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  desc?: string;
  modified?: boolean;
  onChange: (value: number, commit?: boolean) => void;
  onReset?: () => void;
}

export const NumberSlider: React.FC<NumberSliderProps> = ({
  label,
  value,
  defaultValue,
  min,
  max,
  step,
  unit,
  desc,
  modified,
  onChange,
  onReset,
}) => {
  const [text, setText] = useState(String(value));
  const isMod = modified ?? Math.abs(value - defaultValue) > 1e-6;

  useEffect(() => {
    setText(formatNum(value, step));
  }, [value, step]);

  const commitText = () => {
    const n = Number(text);
    if (!Number.isNaN(n)) {
      onChange(n, true);
    } else {
      setText(formatNum(value, step));
    }
  };

  const sliderMin = Math.min(min, value);
  const sliderMax = Math.max(max, value);

  return (
    <div className="flex flex-col gap-1 py-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {isMod && <span className="w-1.5 h-1.5 bg-[var(--patch)] flex-none" />}
          <span
            className={`text-[12px] truncate ${isMod ? "text-[var(--ink)] font-medium" : "text-[var(--quiet)]"}`}
            title={desc ?? label}
          >
            {label}
          </span>
        </div>
        <div className="flex items-center gap-1 flex-none">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={commitText}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitText();
            }}
            className="pfx-input w-[64px] text-right !py-0.5 !px-1.5 !text-[11px]"
          />
          {unit && <span className="font-mono text-[10px] text-[var(--quiet)]">{unit}</span>}
          {isMod && onReset && (
            <button
              type="button"
              onClick={onReset}
              className="text-[var(--quiet)] hover:text-[var(--ink)] cursor-pointer p-0.5"
              title={`重置为默认值 (${defaultValue})`}
            >
              <RotateCcw size={11} />
            </button>
          )}
        </div>
      </div>
      <Slider.Root
        className="pfx-slider-root"
        data-modified={isMod ? "true" : undefined}
        value={[value]}
        min={sliderMin}
        max={sliderMax}
        step={step}
        onValueChange={([v]) => onChange(v, false)}
        onValueCommit={([v]) => onChange(v, true)}
      >
        <Slider.Track className="pfx-slider-track">
          <Slider.Range className="pfx-slider-range" />
        </Slider.Track>
        <Slider.Thumb className="pfx-slider-thumb" aria-label={label} />
      </Slider.Root>
    </div>
  );
};

function formatNum(v: number, step: number): string {
  if (Number.isInteger(step) && Number.isInteger(v)) return String(v);
  const decimals = Math.max(0, Math.min(3, (String(step).split(".")[1] ?? "").length));
  return Number(v.toFixed(decimals)).toString();
}

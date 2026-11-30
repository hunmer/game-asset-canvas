import { useEffect, useRef } from 'react';
import type { GuideOrientation, ThemeMode } from '../types/studio';
import { calculateRulerStep } from '../utils/slicingMath';

export const RULER_THICKNESS = 26;

interface RulerBarProps {
  orientation: GuideOrientation;
  length: number;
  mediaOffset: number;
  mediaDisplaySize: number;
  mediaNaturalSize: number;
  cursorPos: number | null;
  theme: ThemeMode;
  disabled?: boolean;
  onStartCreateGuide: (orientation: GuideOrientation, clientX: number, clientY: number) => void;
}

export function RulerBar({
  orientation,
  length,
  mediaOffset,
  mediaDisplaySize,
  mediaNaturalSize,
  cursorPos,
  theme,
  disabled = false,
  onStartCreateGuide,
}: RulerBarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || length <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const width = orientation === 'h' ? length : RULER_THICKNESS;
    const height = orientation === 'h' ? RULER_THICKNESS : length;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isDark = theme === 'dark';
    const bg = isDark ? '#0F172A' : '#FFFFFF';
    const activeBg = isDark ? 'rgba(37, 99, 235, 0.14)' : 'rgba(37, 99, 235, 0.06)';
    const tickColor = isDark ? '#475569' : '#94A3B8';
    const majorTickColor = isDark ? '#93C5FD' : '#2563EB';
    const labelColor = isDark ? '#94A3B8' : '#475569';
    const borderColor = isDark ? '#1E293B' : '#DBEAFE';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const hasMedia = mediaDisplaySize > 0 && mediaNaturalSize > 0;
    const scale = hasMedia ? mediaDisplaySize / mediaNaturalSize : 1;

    if (hasMedia) {
      ctx.fillStyle = activeBg;
      if (orientation === 'h') {
        ctx.fillRect(mediaOffset, 0, mediaDisplaySize, RULER_THICKNESS);
      } else {
        ctx.fillRect(0, mediaOffset, RULER_THICKNESS, mediaDisplaySize);
      }
    }

    const { major, minor } = calculateRulerStep(scale);
    const startUnit = hasMedia ? Math.floor(-mediaOffset / scale / minor) * minor : 0;
    const endUnit = hasMedia
      ? Math.ceil((length - mediaOffset) / scale / minor) * minor
      : Math.ceil(length / minor) * minor;

    ctx.font = '500 9px "JetBrains Mono", monospace';
    ctx.textBaseline = 'top';

    for (let u = startUnit; u <= endUnit; u += minor) {
      const pos = hasMedia ? mediaOffset + u * scale : u;
      if (pos < -1 || pos > length + 1) continue;

      const isMajor = Math.abs(u % major) < 0.001;
      const isZero = Math.abs(u) < 0.001;
      const tickLen = isMajor ? 10 : 5;

      ctx.strokeStyle = isZero || isMajor ? majorTickColor : tickColor;
      ctx.lineWidth = 1;
      ctx.beginPath();

      const crisp = Math.round(pos) + 0.5;
      if (orientation === 'h') {
        ctx.moveTo(crisp, RULER_THICKNESS - tickLen);
        ctx.lineTo(crisp, RULER_THICKNESS);
      } else {
        ctx.moveTo(RULER_THICKNESS - tickLen, crisp);
        ctx.lineTo(RULER_THICKNESS, crisp);
      }
      ctx.stroke();

      if (isMajor) {
        ctx.fillStyle = isZero ? majorTickColor : labelColor;
        const text = String(Math.round(u));
        if (orientation === 'h') {
          ctx.fillText(text, crisp + 3, 3);
        } else {
          ctx.save();
          ctx.translate(3, crisp + 3);
          ctx.rotate(-Math.PI / 2);
          ctx.fillText(text, -ctx.measureText(text).width, 0);
          ctx.restore();
        }
      }
    }

    // Cursor tracking indicator
    if (cursorPos !== null && cursorPos >= 0 && cursorPos <= length) {
      ctx.strokeStyle = isDark ? '#60A5FA' : '#2563EB';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (orientation === 'h') {
        ctx.moveTo(cursorPos, 0);
        ctx.lineTo(cursorPos, RULER_THICKNESS);
      } else {
        ctx.moveTo(0, cursorPos);
        ctx.lineTo(RULER_THICKNESS, cursorPos);
      }
      ctx.stroke();
    }

    // Bottom / right hairline border
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (orientation === 'h') {
      ctx.moveTo(0, RULER_THICKNESS - 0.5);
      ctx.lineTo(width, RULER_THICKNESS - 0.5);
    } else {
      ctx.moveTo(RULER_THICKNESS - 0.5, 0);
      ctx.lineTo(RULER_THICKNESS - 0.5, height);
    }
    ctx.stroke();
  }, [orientation, length, mediaOffset, mediaDisplaySize, mediaNaturalSize, cursorPos, theme]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    onStartCreateGuide(orientation, e.clientX, e.clientY);
  };

  return (
    <div
      data-testid={orientation === 'h' ? 'ruler-top' : 'ruler-left'}
      aria-label={orientation === 'h' ? '顶部标尺' : '左侧标尺'}
      onPointerDown={handlePointerDown}
      className={`relative select-none touch-none ${
        disabled
          ? 'cursor-default opacity-60'
          : orientation === 'h'
            ? 'cursor-row-resize'
            : 'cursor-col-resize'
      }`}
      style={
        orientation === 'h'
          ? { height: RULER_THICKNESS, width: '100%' }
          : { width: RULER_THICKNESS, height: '100%' }
      }
    >
      <canvas
        ref={canvasRef}
        className="block w-full h-full pointer-events-none"
      />
    </div>
  );
}

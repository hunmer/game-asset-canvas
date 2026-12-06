import React, { useCallback, useEffect, useRef, useState } from 'react';

interface SpriteSheetGridViewportProps {
  src: string;
  alt: string;
  imageWidth?: number;
  imageHeight?: number;
  className?: string;
  imageClassName?: string;
  children: React.ReactNode;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 6;

/** Shared sprite-sheet preview with grid overlays and pinch / Ctrl+wheel zoom. */
export const SpriteSheetGridViewport: React.FC<SpriteSheetGridViewportProps> = ({
  src,
  alt,
  imageWidth = 0,
  imageHeight = 0,
  className = '',
  imageClassName = '',
  children,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null);
  const suppressTouchClick = useRef(false);
  const [boxSize, setBoxSize] = useState({ w: 1, h: 1 });
  const [zoom, setZoom] = useState(MIN_ZOOM);

  const updateFitSize = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    const img = viewport.querySelector('img');
    const naturalW = imageWidth || img?.naturalWidth || 512;
    const naturalH = imageHeight || img?.naturalHeight || 384;
    const availableW = Math.max(1, rect.width - 32);
    const availableH = Math.max(1, rect.height - 32);
    const fit = Math.min(availableW / naturalW, availableH / naturalH);
    setBoxSize({
      w: Math.max(1, Math.floor(naturalW * fit)),
      h: Math.max(1, Math.floor(naturalH * fit)),
    });
  }, [imageWidth, imageHeight]);

  useEffect(() => {
    updateFitSize();
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(updateFitSize);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [updateFitSize]);

  useEffect(() => {
    setZoom(MIN_ZOOM);
  }, [src]);

  const getPointerDistance = () => {
    const points = Array.from(pointersRef.current.values());
    if (points.length < 2) return 0;
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch') return;
    const points = pointersRef.current;
    if (points.size === 0) suppressTouchClick.current = false;
    points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (points.size === 2) {
      suppressTouchClick.current = true;
      pinchRef.current = { distance: getPointerDistance(), zoom };
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const previous = pointersRef.current.get(event.pointerId);
    if (!previous) return;
    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    if (pointersRef.current.size === 1) {
      if (!suppressTouchClick.current && Math.hypot(dx, dy) < 5) return;
      suppressTouchClick.current = true;
      event.currentTarget.scrollBy(-dx, -dy);
    }
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointersRef.current.size >= 2 && pinchRef.current) {
      event.preventDefault();
      const distance = getPointerDistance();
      if (pinchRef.current.distance > 0) {
        setZoom(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, pinchRef.current.zoom * distance / pinchRef.current.distance)));
      }
    }
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    pinchRef.current = null;
  };

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    // A native non-passive listener keeps Ctrl+wheel and trackpad pinch inside the preview.
    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
      const factor = Math.exp(-event.deltaY * unit * 0.002);
      setZoom((current) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current * factor)));
    };
    // Safari exposes trackpad pinch as GestureEvents with a scale relative to gesturestart.
    let gestureScale = 1;
    const handleGestureStart = (event: Event) => {
      event.preventDefault();
      gestureScale = 1;
    };
    const handleGestureChange = (event: Event) => {
      event.preventDefault();
      const { scale } = event as Event & { scale: number };
      if (!(scale > 0)) return;
      const factor = scale / gestureScale;
      gestureScale = scale;
      setZoom((current) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current * factor)));
    };
    viewport.addEventListener('wheel', handleWheel, { passive: false });
    viewport.addEventListener('gesturestart', handleGestureStart);
    viewport.addEventListener('gesturechange', handleGestureChange);
    return () => {
      viewport.removeEventListener('wheel', handleWheel);
      viewport.removeEventListener('gesturestart', handleGestureStart);
      viewport.removeEventListener('gesturechange', handleGestureChange);
    };
  }, []);

  return (
    <div
      ref={viewportRef}
      className={`min-h-0 min-w-0 overflow-auto ${className}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onClickCapture={(event) => {
        if (!suppressTouchClick.current || (event.nativeEvent as PointerEvent).pointerType !== 'touch') return;
        event.preventDefault();
        event.stopPropagation();
      }}
      style={{ touchAction: 'none' }}
      role="group"
      aria-label="精灵图预览，可使用双指或 Ctrl+滚轮缩放"
    >
      <div className="flex h-max w-max min-h-full min-w-full items-center justify-center">
        <div
          className="relative shrink-0 overflow-hidden rounded-md bg-white ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700"
          style={{
            width: `${boxSize.w * zoom}px`,
            height: `${boxSize.h * zoom}px`,
            backgroundImage:
              'linear-gradient(45deg, rgba(148,163,184,0.14) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.14) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.14) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.14) 75%)',
            backgroundSize: '16px 16px',
            backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
          }}
        >
          <img
            src={src}
            alt={alt}
            draggable={false}
            onLoad={updateFitSize}
            className={`pointer-events-none block h-full w-full select-none object-fill ${imageClassName}`}
          />
          {children}
        </div>
      </div>
      <span className="sr-only">缩放 {Math.round(zoom * 100)}%</span>
    </div>
  );
};

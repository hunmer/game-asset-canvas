import { useLayoutEffect, useState } from 'react';
import { useReactFlow } from '@xyflow/react';

export default function AlignmentGuides({ guides, viewportListener }) {
  if (guides?.vertical == null && guides?.horizontal == null) return null;
  return <GuideLines guides={guides} viewportListener={viewportListener} />;
}

function GuideLines({ guides, viewportListener }) {
  const { getViewport } = useReactFlow();
  const [{ x, y, zoom }, setViewport] = useState(getViewport);
  useLayoutEffect(() => {
    viewportListener.current = setViewport;
    return () => { viewportListener.current = null; };
  }, [viewportListener]);
  const vertical = guides.vertical == null ? null : guides.vertical * zoom + x;
  const horizontal = guides.horizontal == null ? null : guides.horizontal * zoom + y;

  const lineStyle = {
    position: 'absolute',
    zIndex: 20,
    pointerEvents: 'none',
    background: 'var(--primary)',
    opacity: 0.8,
  };

  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 20 }}>
      {vertical != null && (
        <div style={{ ...lineStyle, left: vertical, top: 0, bottom: 0, width: 1 }} />
      )}
      {horizontal != null && (
        <div style={{ ...lineStyle, left: 0, right: 0, top: horizontal, height: 1 }} />
      )}
    </div>
  );
}


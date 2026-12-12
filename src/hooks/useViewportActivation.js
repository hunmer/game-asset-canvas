import { createContext, useContext, useEffect, useState } from 'react';

export const ExportContext = createContext(false);
export const ImageDetailContext = createContext('normal');
export const PlaybackPausedContext = createContext(false);
const listeners = new WeakMap();
let observer;

// 表单只激活一次，媒体允许离屏回收。共用观察器，延迟回收避免在边界来回挂载。
export default function useViewportActivation(elementRef, recycle = false, enabled = true) {
  const exporting = useContext(ExportContext);
  const [active, setActive] = useState(false);
  const done = active && !recycle;
  useEffect(() => {
    if (done || !enabled) return;
    const element = elementRef.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      setActive(true);
      return;
    }
    observer ??= new IntersectionObserver((entries) => {
      for (const entry of entries) listeners.get(entry.target)?.(entry.isIntersecting);
    }, { rootMargin: '160px' });
    let timer;
    let entered = false;
    listeners.set(element, (visible) => {
      clearTimeout(timer);
      if (visible) {
        entered = true;
        setActive(true);
      } else if (entered && recycle) {
        timer = setTimeout(() => { entered = false; setActive(false); }, 450);
      }
    });
    observer.observe(element);
    return () => {
      clearTimeout(timer);
      observer.unobserve(element);
      listeners.delete(element);
    };
  }, [done, recycle, elementRef, enabled]);
  return exporting || active;
}

// 只恢复由本次平移暂停、且仍指向同一资源的播放器。
export function useCanvasVideo(ref, source, mounted = true) {
  const paused = useContext(PlaybackPausedContext);
  useEffect(() => {
    const video = ref.current;
    if (!paused || !mounted || !video || video.paused || video.ended) return;
    const src = video.src;
    video.pause();
    return () => {
      if (video.isConnected && video.src === src && video.paused && !video.ended) {
        video.play().catch(() => {});
      }
    };
  }, [paused, ref, source, mounted]);
}

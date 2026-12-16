import { useState, useEffect, useRef, useCallback } from 'react';
import { flowApi as Flow, type StorageValue } from '../services/flowApi';
type Updater<T> = T | ((prev: T) => T);
export function useFlowState<T extends StorageValue>(
  key: string,
  defaultValue: T,
  isValid: (raw: unknown) => raw is T,
): [T, (value: Updater<T>) => void, boolean] {
  const [state, setState] = useState<T>(defaultValue);
  const [hydrated, setHydrated] = useState(false);
  const hydratedRef = useRef(false);
  const keyRef = useRef(key);
  const pending = useRef<{ value: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const next = pending.current;
    pending.current = null;
    if (!next) return;
    try {
      Flow.storage.setItem(keyRef.current, next.value).catch(() => {});
    } catch {
      // Storage unavailable: continue with in-memory state.
    }
  }, []);
  useEffect(() => {
    let cancelled = false;
    keyRef.current = key;
    hydratedRef.current = false;
    setHydrated(false);
    (async () => {
      try {
        const stored = await Flow.storage.getItem(key);
        if (!cancelled && stored !== null && isValid(stored)) {
          setState(stored);
        }
      } catch {
        // Storage unavailable: continue with in-memory state.
      } finally {
        if (!cancelled) {
          hydratedRef.current = true;
          setHydrated(true);
        }
      }
    })();
    return () => {
      cancelled = true;
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flush]);
  const setValue = useCallback(
    (value: Updater<T>) => {
      setState((prev) => {
        const next =
          typeof value === 'function' ? (value as (p: T) => T)(prev) : value;
        if (hydratedRef.current) {
          pending.current = { value: next };
          clearTimeout(timer.current);
          timer.current = setTimeout(flush, 500);
        }
        return next;
      });
    },
    [flush],
  );
  return [state, setValue, hydrated];
}
/**
 * 骨骼编辑器（spine-editor）自建 UI 套件 —— 蓝白主题。
 *
 * 目标：替代宿主 @flow-spaces/ui 中编辑器用到的子集，保持组件 API 兼容
 * （props / 组合子组件结构一致），使从宿主移植过来的 JSX 改动最小。
 * 样式全部走 Tailwind 工具类 + index.css 里的语义色 token。
 */
import {
  Children as ReactChildren, cloneElement, createContext, useCallback,
  useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Loader as LoaderIcon, X } from 'lucide-react';

const cn = (...values) => values.flat().filter(Boolean).join(' ');

/* ---------------------------------------------------------------- Button */

const BUTTON_VARIANTS = {
  default: 'bg-primary text-primary-foreground hover:bg-primary/90 active:bg-primary/95 shadow-sm',
  secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border',
  ghost: 'text-foreground/80 hover:bg-accent hover:text-accent-foreground',
  outline: 'border border-border bg-card text-foreground hover:bg-accent/60 hover:border-primary/50',
  destructive: 'bg-destructive text-white hover:bg-destructive/90 shadow-sm',
};

const BUTTON_SIZES = {
  default: 'h-9 px-3 text-[13px] gap-1.5 rounded-md',
  sm: 'h-8 px-2.5 text-xs gap-1.5 rounded-md',
  'icon-sm': 'h-7 w-7 rounded-md',
  icon: 'h-9 w-9 rounded-md',
};

export function Button({
  variant = 'default', size = 'default', type = 'button', className, ...rest
}) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex select-none items-center justify-center whitespace-nowrap font-medium',
        'transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary/60',
        'disabled:pointer-events-none disabled:opacity-50',
        BUTTON_SIZES[size] || BUTTON_SIZES.default,
        BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.default,
        className,
      )}
      {...rest}
    />
  );
}

/* ------------------------------------------------------------ form basics */

export function Input({ className, ...rest }) {
  return (
    <input
      className={cn(
        'h-9 w-full min-w-0 rounded-md border border-border bg-card px-2.5 text-[13px] text-foreground',
        'placeholder:text-muted-foreground/70 focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-ring/40',
        'disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
      {...rest}
    />
  );
}

export function Textarea({ className, ...rest }) {
  return (
    <textarea
      className={cn(
        'w-full rounded-md border border-border bg-card px-2.5 py-1.5 text-[13px] text-foreground',
        'placeholder:text-muted-foreground/70 focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-ring/40',
        'disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
      {...rest}
    />
  );
}

export function Label({ className, ...rest }) {
  return (
    <label
      className={cn('select-none text-[13px] font-medium text-foreground/85', className)}
      {...rest}
    />
  );
}

export function Badge({ variant = 'default', className, ...rest }) {
  const styles = {
    default: 'bg-primary/10 text-primary border-primary/30',
    secondary: 'bg-secondary text-secondary-foreground border-border',
    outline: 'text-muted-foreground border-border bg-transparent',
    destructive: 'bg-destructive/10 text-destructive border-destructive/40',
  }[variant] || '';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none',
        styles, className,
      )}
      {...rest}
    />
  );
}

export function Loader({ className }) {
  return <LoaderIcon className={cn('animate-spin', className)} />;
}

/* ----------------------------------------------------------------- Select */
/** 组合式下拉：Select / SelectTrigger / SelectValue / SelectContent / SelectItem */
const SelectContext = createContext(null);

export function Select({ value, onValueChange, disabled, children, ...rest }) {
  const [open, setOpen] = useState(false);
  const [triggerNode, setTriggerNode] = useState(null);
  const close = useCallback(() => setOpen(false), []);
  const ctx = useMemo(() => ({
    value, onValueChange, disabled, open, setOpen, close, triggerNode, setTriggerNode,
  }), [value, onValueChange, disabled, open, close, triggerNode]);
  return (
    <SelectContext.Provider value={ctx}>
      <div className="relative inline-flex min-w-0" {...rest}>{children}</div>
    </SelectContext.Provider>
  );
}

export function SelectTrigger({ size = 'default', className, children, ...rest }) {
  const ctx = useContext(SelectContext);
  const ref = useCallback((node) => {
    ctx?.setTriggerNode?.(node);
  }, [ctx]);
  const sizeClass = size === 'sm' ? 'h-7 text-[11px] px-2 gap-1' : 'h-8 text-xs px-2.5 gap-1';
  return (
    <button
      ref={ref}
      type="button"
      disabled={ctx?.disabled}
      aria-haspopup="listbox"
      aria-expanded={ctx?.open}
      onClick={() => ctx?.setOpen(!ctx?.open)}
      className={cn(
        'inline-flex min-w-0 items-center justify-between rounded-md border border-border bg-card font-medium text-foreground',
        'transition-colors hover:border-primary/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
        'disabled:cursor-not-allowed disabled:opacity-60',
        sizeClass, className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function SelectValue({ children, className }) {
  return <span className={cn('min-w-0 truncate', className)}>{children}</span>;
}

export function SelectContent({ children, className }) {
  const ctx = useContext(SelectContext);
  const contentRef = useRef(null);
  const [rect, setRect] = useState(null);
  useEffect(() => {
    if (ctx?.open && ctx.triggerNode) {
      setRect(ctx.triggerNode.getBoundingClientRect());
    } else {
      setRect(null);
    }
  }, [ctx?.open, ctx.triggerNode]);

  useEffect(() => {
    if (!ctx?.open) return undefined;
    const onPointerDown = (event) => {
      if (event.target instanceof Node && ctx.triggerNode?.contains(event.target)) return;
      // 选项列表（portal 挂在 body）内的点击交给 SelectItem 的 onClick，不能当作 outside 关闭。
      if (contentRef.current && event.target instanceof Node && contentRef.current.contains(event.target)) return;
      ctx.close();
    };
    const onKey = (event) => { if (event.key === 'Escape') ctx.close(); };
    window.addEventListener('mousedown', onPointerDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [ctx]);

  if (!ctx?.open || !rect) return null;
  return createPortal(
    <div
      ref={contentRef}
      role="listbox"
      style={{ position: 'fixed', top: `${rect.bottom + 4}px`, left: `${rect.left}px`, minWidth: `${Math.max(rect.width, 120)}px` }}
      className={cn(
        'z-50 max-h-72 overflow-y-auto rounded-md border border-border bg-popover py-1 shadow-lg shadow-primary/10',
        className,
      )}
    >
      {children}
    </div>,
    document.body,
  );
}

export function SelectItem({ value, children, className, disabled }) {
  const ctx = useContext(SelectContext);
  return (
    <button
      type="button"
      role="option"
      aria-selected={ctx?.value === value}
      disabled={disabled}
      onClick={() => {
        ctx?.onValueChange?.(value);
        ctx?.close();
      }}
      className={cn(
        'flex w-full items-center px-2 py-1.5 text-left text-xs text-foreground/90 transition-colors',
        'hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50',
        ctx?.value === value && 'bg-primary/10 font-medium text-primary',
        className,
      )}
    >
      <span className="min-w-0 truncate">{children}</span>
    </button>
  );
}

/* ------------------------------------------------------------------- Tabs */

const TabsContext = createContext(null);

export function Tabs({ value, onValueChange, defaultValue, className, children }) {
  const [internal, setInternal] = useState(defaultValue ?? null);
  const current = value ?? internal;
  const ctx = useMemo(() => ({
    value: current,
    setValue: (next) => { setInternal(next); onValueChange?.(next); },
  }), [current, onValueChange]);
  return (
    <TabsContext.Provider value={ctx}>
      <div className={cn('flex flex-col', className)}>{children}</div>
    </TabsContext.Provider>
  );
}

export function TabsList({ className, ...rest }) {
  return (
    <div
      className={cn(
        'inline-flex h-8 shrink-0 items-center justify-center gap-0.5 rounded-lg bg-muted p-0.5 text-muted-foreground',
        className,
      )}
      {...rest}
    />
  );
}

export function TabsTrigger({ value, disabled, className, ...rest }) {
  const ctx = useContext(TabsContext);
  const active = ctx?.value === value;
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={active}
      onClick={() => ctx?.setValue?.(value)}
      className={cn(
        'inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-md px-2.5 text-xs font-medium',
        'transition-colors disabled:pointer-events-none disabled:opacity-50',
        active
          ? 'bg-card text-primary shadow-sm'
          : 'text-muted-foreground hover:text-foreground',
        className,
      )}
      {...rest}
    />
  );
}

export function TabsContent({ value, forceMount, className, children }) {
  const ctx = useContext(TabsContext);
  const active = ctx?.value === value;
  if (!active && !forceMount) return null;
  return (
    <div data-state={active ? 'active' : 'inactive'} className={cn('outline-none', className)}>
      {children}
    </div>
  );
}

/* ----------------------------------------------------------------- Dialog */

const DialogContext = createContext(null);

export function Dialog({ open, onOpenChange, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') onOpenChange?.(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);
  if (!open) return null;
  return createPortal(
    <DialogContext.Provider value={{ onOpenChange }}>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]"
        onMouseDown={(event) => { if (event.target === event.currentTarget) onOpenChange?.(false); }}
      >
        {children}
      </div>
    </DialogContext.Provider>,
    document.body,
  );
}

export function DialogContent({ className, style, children }) {
  const ctx = useContext(DialogContext);
  return (
    <div
      style={style}
      className={cn(
        'relative flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl shadow-primary/15',
        className,
      )}
    >
      <button
        type="button"
        onClick={() => ctx?.onOpenChange?.(false)}
        className="absolute right-3 top-3 z-10 inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        aria-label="关闭"
      >
        <X className="h-4 w-4" />
      </button>
      {children}
    </div>
  );
}

export function DialogHeader({ className, ...rest }) {
  return <div className={cn('shrink-0 px-4 py-3', className)} {...rest} />;
}

export function DialogTitle({ className, ...rest }) {
  return <h2 className={cn('text-sm font-semibold text-foreground', className)} {...rest} />;
}

export function DialogFooter({ className, ...rest }) {
  return <div className={cn('shrink-0 px-4 py-3', className)} {...rest} />;
}

/* ----------------------------------------------------------- DropdownMenu */

const MenuContext = createContext(null);

export function DropdownMenu({ children }) {
  const [open, setOpen] = useState(false);
  const [triggerNode, setTriggerNode] = useState(null);
  const close = useCallback(() => setOpen(false), []);
  const ctx = useMemo(() => ({ open, setOpen, close, triggerNode, setTriggerNode }), [open, close, triggerNode]);
  return <MenuContext.Provider value={ctx}>{children}</MenuContext.Provider>;
}

export function DropdownMenuTrigger({ render, children, ...rest }) {
  const ctx = useContext(MenuContext);
  const ref = useCallback((node) => { ctx?.setTriggerNode?.(node); }, [ctx]);
  const triggerProps = {
    ref,
    'aria-haspopup': 'menu',
    'aria-expanded': ctx?.open,
    onClick: (event) => {
      event.stopPropagation();
      ctx?.setOpen(!ctx?.open);
    },
  };
  if (render) {
    return cloneElement(render, triggerProps, children ?? render.props.children);
  }
  return <button type="button" {...triggerProps} {...rest}>{children}</button>;
}

export function DropdownMenuContent({ children, className, align = 'start' }) {
  const ctx = useContext(MenuContext);
  const contentRef = useRef(null);
  const [rect, setRect] = useState(null);
  useEffect(() => {
    if (ctx?.open && ctx.triggerNode) setRect(ctx.triggerNode.getBoundingClientRect());
    else setRect(null);
  }, [ctx?.open, ctx.triggerNode]);

  useEffect(() => {
    if (!ctx?.open) return undefined;
    const onPointerDown = (event) => {
      if (event.target instanceof Node && ctx.triggerNode?.contains(event.target)) return;
      // 菜单内容（portal 挂在 body）内的点击交给 item 的 onClick，不能当作 outside 关闭，
      // 否则内容先卸载、click 永远到不了 item。
      if (contentRef.current && event.target instanceof Node && contentRef.current.contains(event.target)) return;
      ctx.close();
    };
    const onKey = (event) => { if (event.key === 'Escape') ctx.close(); };
    window.addEventListener('mousedown', onPointerDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [ctx]);

  if (!ctx?.open || !rect) return null;
  const style = { position: 'fixed', top: `${rect.bottom + 4}px` };
  if (align === 'end') style.right = `${window.innerWidth - rect.right}px`;
  else style.left = `${rect.left}px`;
  return createPortal(
    <div
      ref={contentRef}
      role="menu"
      style={style}
      className={cn('z-50 min-w-32 rounded-md border border-border bg-popover py-1 shadow-lg shadow-primary/10', className)}
    >
      {children}
    </div>,
    document.body,
  );
}

export function DropdownMenuItem({ onClick, disabled, className, children, ...rest }) {
  const ctx = useContext(MenuContext);
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        ctx?.close();
        onClick?.(event);
      }}
      className={cn(
        'flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs text-foreground/90 transition-colors',
        'hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ----------------------------------------------------------------- Switch */

export function Switch({ checked, onCheckedChange, disabled, className, ...rest }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!checked}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        if (!disabled) onCheckedChange?.(!checked);
      }}
      className={cn(
        'relative inline-flex h-4.5 w-8 shrink-0 items-center rounded-full border transition-colors',
        checked ? 'border-primary bg-primary' : 'border-border bg-muted',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...rest}
    >
      <span
        className={cn(
          'block h-3.5 w-3.5 rounded-full bg-card shadow transition-transform',
          checked ? 'translate-x-3.5' : 'translate-x-0.5',
        )}
      />
    </button>
  );
}

/* ------------------------------------------------------------- ScrollArea */

export function ScrollArea({ className, children, ...rest }) {
  return (
    <div className={cn('ui-scroll-area relative min-h-0 overflow-y-auto overflow-x-hidden', className)} {...rest}>
      {children}
    </div>
  );
}

/* -------------------------------------------------- ReactCompareSlider 等 */

export function ReactCompareSlider({ className, itemOne, itemTwo }) {
  const containerRef = useRef(null);
  const [position, setPosition] = useState(50);
  const draggingRef = useRef(false);

  const updateFromEvent = useCallback((clientX) => {
    const element = containerRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    if (!rect.width) return;
    const next = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.max(0, Math.min(100, next)));
  }, []);

  useEffect(() => {
    const onPointerMove = (event) => { if (draggingRef.current) updateFromEvent(event.clientX); };
    const onPointerUp = () => { draggingRef.current = false; };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [updateFromEvent]);

  return (
    <div
      ref={containerRef}
      className={cn('relative select-none overflow-hidden touch-none', className)}
      onPointerDown={(event) => {
        draggingRef.current = true;
        updateFromEvent(event.clientX);
      }}
    >
      <div className="absolute inset-0 overflow-hidden">{itemOne}</div>
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 0 0 ${position}%)` }}>{itemTwo}</div>
      <div className="absolute inset-y-0 w-0.5 cursor-col-resize bg-primary/80 shadow" style={{ left: `${position}%` }}>
        <span className="absolute left-1/2 top-1/2 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-primary bg-card shadow-md">
          <svg viewBox="0 0 12 12" className="h-3 w-3 fill-primary"><path d="M4 1 1 6l3 5V1zm4 0v10l3-5-3-5z" /></svg>
        </span>
      </div>
    </div>
  );
}

export function ReactCompareSliderImage({ src, alt, style, className }) {
  return <img src={src} alt={alt} draggable={false} style={style} className={cn('block h-full w-full object-cover', className)} />;
}

/* --------------------------------------------------------- Resizable 面板 */

const ResizableContext = createContext(null);

export function ResizablePanelGroup({ direction = 'horizontal', className, style, children }) {
  const [sizes, setSizes] = useState(() => {
    const withDefaults = ReactChildren.toArray(children).filter((child) => child?.type === ResizablePanel);
    const defaults = withDefaults.map((child) => {
      const raw = String(child.props.defaultSize ?? child.props.minSize ?? (100 / withDefaults.length)).replace('%', '');
      const fallback = withDefaults.length > 1 ? 100 / withDefaults.length : 100;
      const value = Number(raw);
      return Number.isFinite(value) ? value : fallback;
    });
    const total = defaults.reduce((sum, value) => sum + value, 0) || 1;
    return defaults.map((value) => (value / total) * 100);
  });
  const ctx = useMemo(() => ({ direction, sizes, setSizes }), [direction, sizes]);
  return (
    <ResizableContext.Provider value={ctx}>
      <div
        data-resizable-root
        className={cn('flex min-h-0 min-w-0', direction === 'horizontal' ? 'flex-row' : 'flex-col', className)}
        style={style}
      >
        {children}
      </div>
    </ResizableContext.Provider>
  );
}

export function ResizablePanel({ id, order, minSize, maxSize, className, style, children, ...rest }) {
  const ctx = useContext(ResizableContext);
  const registerRef = useRef(null);
  const [panelIndex, setPanelIndex] = useState(null);
  useEffect(() => {
    const node = registerRef.current;
    if (!node || !ctx) return;
    const parent = node.parentElement;
    if (!parent) return;
    const panels = [...parent.children].filter((child) => child.hasAttribute('data-resizable-panel'));
    setPanelIndex(panels.indexOf(node));
  }, [ctx]);
  const size = ctx?.sizes?.[panelIndex] ?? null;
  const styleSheet = {};
  if (size != null) {
    if (ctx?.direction === 'horizontal') {
      styleSheet.width = `${size}%`;
      styleSheet.flex = '0 0 auto';
    } else {
      styleSheet.height = `${size}%`;
      styleSheet.flex = '0 0 auto';
    }
  }
  if (minSize) styleSheet.minWidth = minSize;
  if (maxSize) styleSheet.maxWidth = maxSize;
  if (ctx?.direction === 'vertical' && minSize) { styleSheet.minHeight = minSize; delete styleSheet.minWidth; }
  if (ctx?.direction === 'vertical' && maxSize) { styleSheet.maxHeight = maxSize; delete styleSheet.maxWidth; }
  return (
    <div
      ref={registerRef}
      data-resizable-panel
      data-panel-id={id ?? ''}
      data-panel-order={order ?? ''}
      className={cn('relative min-h-0 min-w-0 overflow-hidden', className)}
      style={{ ...styleSheet, ...style }}
      {...rest}
    >
      {children}
    </div>
  );
}

export function ResizableHandle({ withHandle, className, ...rest }) {
  const ctx = useContext(ResizableContext);
  const handleRef = useRef(null);

  const beginDrag = useCallback((event) => {
    event.preventDefault();
    const node = handleRef.current;
    if (!node || !ctx) return;
    const parent = node.parentElement;
    if (!parent) return;
    // handle 前面出现过的面板数量 = before；拖拽调整 sizes[before-1] 与 sizes[before]
    let before = 0;
    for (const child of [...parent.children]) {
      if (child === node) break;
      if (child.hasAttribute('data-resizable-panel')) before += 1;
    }
    const total = parent.getBoundingClientRect();
    const isHorizontal = ctx.direction === 'horizontal';
    const startPixels = isHorizontal ? event.clientX : event.clientY;
    const startSizes = [...ctx.sizes];
    const totalPixels = isHorizontal ? total.width : total.height;
    const beforeIdx = before - 1;

    const onMove = (moveEvent) => {
      const currentPixels = isHorizontal ? moveEvent.clientX : moveEvent.clientY;
      const deltaPercent = ((currentPixels - startPixels) / Math.max(1, totalPixels)) * 100;
      const next = [...startSizes];
      const a = beforeIdx;
      const b = beforeIdx + 1;
      if (a < 0 || a >= next.length || b >= next.length) return;
      const moved = Math.max(-next[a], Math.min(next[b], deltaPercent));
      next[a] += moved;
      next[b] -= moved;
      ctx.setSizes(next.map((value) => Math.max(2, value)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    document.body.style.cursor = isHorizontal ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, [ctx]);

  return (
    <div
      ref={handleRef}
      data-resizable-handle
      onPointerDown={beginDrag}
      className={cn(
        'relative z-10 flex shrink-0 items-center justify-center',
        ctx?.direction === 'horizontal'
          ? 'w-1.5 cursor-col-resize bg-border/70 transition-colors hover:bg-primary/50'
          : 'h-1.5 cursor-row-resize bg-border/70 transition-colors hover:bg-primary/50',
        className,
      )}
      {...rest}
    >
      {withHandle ? (
        <span className={cn(
          'flex items-center justify-center rounded-full border border-border bg-card shadow-sm',
          ctx?.direction === 'horizontal' ? 'h-8 w-1' : 'h-1 w-8',
        )}>
          <svg viewBox="0 0 6 12" className="h-2.5 w-1.5 fill-muted-foreground">
            <circle cx="3" cy="2" r="1" /><circle cx="3" cy="6" r="1" /><circle cx="3" cy="10" r="1" />
          </svg>
        </span>
      ) : null}
    </div>
  );
}

export { cn };

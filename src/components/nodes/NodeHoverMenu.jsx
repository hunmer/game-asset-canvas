import { useCallback, useState } from 'react';
import { Download, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger, Loader, MoreVertical, Play, Trash2, toast } from '@flow-spaces/ui';
import { downloadFiles } from '../../utils/export';

/**
 * 节点 hover 工具菜单：右上角纵向小图标列（运行/下载/删除/更多），
 * 点「更多」弹出宿主 DropdownMenu 菜单；action.children 用 DropdownMenuSub
 * 渲染子菜单（hover 展开，交互由组件内置）。
 *
 * 下载图标：传入 files（节点输出文件 url 列表，图片/视频/音频均可）即显示——
 * 单个文件直接下载原文件，多个自动打包成 zip（zip 名前缀取 downloadName）。
 */
export default function NodeHoverMenu({ actions = [], visible, open, onOpenChange, onRun, onDelete, running = false, files = [], downloadName }) {
  const [downloading, setDownloading] = useState(false);
  const availableActions = actions.filter(Boolean);
  const downloadList = Array.isArray(files) ? files.filter(Boolean) : [];
  const hasDownload = downloadList.length > 0;

  const handleDownload = useCallback(async () => {
    if (downloading || downloadList.length === 0) return;
    setDownloading(true);
    try {
      const { ok, total, failed } = await downloadFiles(downloadList, { zipPrefix: downloadName || '输出' });
      if (failed > 0) toast.warning(`下载完成：${ok} 成功，${failed} 失败`);
      else toast.success(total > 1 ? `已下载 ${total} 个文件（ZIP）` : '已下载文件');
    } catch (err) {
      toast.error(err?.message || '下载失败');
    } finally {
      setDownloading(false);
    }
  }, [downloading, downloadList, downloadName]);

  // 隐藏时不为每个节点挂载按钮、图标和下拉菜单；保留正在下载的状态。
  if (!visible && !open) return null;
  if (availableActions.length === 0 && !onRun && !onDelete && !hasDownload) return null;
  const buttonClass = 'flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition hover:bg-accent hover:text-primary disabled:cursor-not-allowed disabled:opacity-50';
  const downloadTitle = downloading
    ? '下载中…'
    : downloadList.length > 1
      ? `下载 ${downloadList.length} 个文件（打包 ZIP）`
      : '下载输出文件';

  const renderItemChildren = (item) => (
    <>
      <span className="flex h-4 w-4 shrink-0 items-center justify-center text-muted-foreground">
        {item.icon}
      </span>
      <span className="truncate">{item.label}</span>
    </>
  );

  return (
    <div
      className={`nodrag nopan nowheel absolute right-2 top-2 z-40 flex flex-col items-center gap-0.5 rounded-full border border-border bg-background/95 p-0.5 shadow-md backdrop-blur-sm transition-all duration-150 ${
        visible ? 'translate-x-0 opacity-100' : 'pointer-events-none translate-x-1 opacity-0'
      }`}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {onRun && (
        <button
          type="button"
          title={running ? '运行中' : '运行节点'}
          aria-label="运行节点"
          disabled={running}
          className={buttonClass}
          onClick={(event) => {
            event.stopPropagation();
            onRun();
          }}
        >
          <Play className="h-3.5 w-3.5" />
        </button>
      )}
      {hasDownload && (
        <button
          type="button"
          title={downloadTitle}
          aria-label="下载节点输出"
          disabled={downloading}
          className={buttonClass}
          onClick={(event) => {
            event.stopPropagation();
            handleDownload();
          }}
        >
          {downloading ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          title="删除节点"
          aria-label="删除节点"
          className={`${buttonClass} hover:text-destructive`}
          onClick={(event) => {
            event.stopPropagation();
            onDelete();
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
      <DropdownMenu open={open} onOpenChange={onOpenChange}>
        <DropdownMenuTrigger
          render={(
            <button
              type="button"
              title="节点操作"
              aria-label="节点操作"
              className={buttonClass}
            />
          )}
        >
          <MoreVertical className="h-3.5 w-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="right"
          align="start"
          sideOffset={8}
          className="w-48 p-1"
          onClick={(event) => event.stopPropagation()}
          onWheelCapture={(event) => event.stopPropagation()}
        >
          {availableActions.map((action, index) => {
            const key = action.key || action.label || index;
            const children = Array.isArray(action.children) ? action.children.filter(Boolean) : null;
            if (children) {
              return (
                <DropdownMenuSub key={key}>
                  <DropdownMenuSubTrigger disabled={action.disabled}>
                    {renderItemChildren(action)}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-40">
                    {children.map((child, childIndex) => (
                      <DropdownMenuItem
                        key={child.key || child.label || childIndex}
                        disabled={child.disabled}
                        variant={child.destructive ? 'destructive' : undefined}
                        onClick={(event) => {
                          event.stopPropagation();
                          child.onClick?.(event);
                        }}
                      >
                        {renderItemChildren(child)}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              );
            }
            return (
              <DropdownMenuItem
                key={key}
                disabled={action.disabled}
                variant={action.destructive ? 'destructive' : undefined}
                onClick={(event) => {
                  event.stopPropagation();
                  action.onClick?.(event);
                }}
              >
                {renderItemChildren(action)}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

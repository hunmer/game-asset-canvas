import { Film, Image as ImageIcon, Moon, Sun, Upload, X } from 'lucide-react';
import type { MediaAsset, ThemeMode } from '../types/studio';

interface FileTabsProps {
  tabs: MediaAsset[];
  activeTabId: string | null;
  theme: ThemeMode;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onTriggerUpload: () => void;
  onToggleTheme: () => void;
}

function shortName(name: string, max = 16): string {
  const clean = name.replace(/\.[^.]+$/, '');
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/**
 * 顶部文件标签条：左侧为可横向滚动的文件 tabs，右侧固定「上传文件」与主题切换
 * （原独立 TopBar 已移除——品牌区不再展示，操作并入本条）。
 * 无文件时也渲染本条，保证上传/主题按钮始终可达。
 */
export function FileTabs({
  tabs,
  activeTabId,
  theme,
  onSelectTab,
  onCloseTab,
  onTriggerUpload,
  onToggleTheme,
}: FileTabsProps) {
  return (
    <div
      data-testid="file-tabs"
      className="shrink-0 flex items-center gap-2 pl-3 pr-3 pt-1 bg-[#F4F7FC] dark:bg-[#0B1120] border-b border-slate-200 dark:border-slate-800 select-none z-30"
    >
      <div className="flex-1 min-w-0 flex items-stretch gap-1 overflow-x-auto">
        {tabs.map((tab) => {
          const active = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={active}
              title={`${tab.name}（${tab.width}×${tab.height}${tab.kind === 'video' ? `，${Math.round(tab.duration ?? 0)}s` : ''}）`}
              onClick={() => onSelectTab(tab.id)}
              className={`group relative flex items-center gap-1.5 px-3 h-9 rounded-t-md cursor-pointer select-none text-[13px] font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-[inset_0_-2px_0_0_#2563EB]'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-900/60 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              {tab.kind === 'video' ? (
                <Film size={13} className={active ? 'text-blue-600 dark:text-blue-400' : 'opacity-70'} />
              ) : (
                <ImageIcon size={13} className={active ? 'text-blue-600 dark:text-blue-400' : 'opacity-70'} />
              )}
              <span>{shortName(tab.name)}</span>
              <button
                type="button"
                aria-label={`关闭 ${tab.name}`}
                title="关闭该文件"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab.id);
                }}
                className="w-4 h-4 flex items-center justify-center rounded opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-red-500 transition-opacity"
              >
                <X size={11} />
              </button>
            </div>
          );
        })}
      </div>

      <div className="shrink-0 flex items-center gap-2 pb-1">
        <button
          type="button"
          onClick={onTriggerUpload}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>上传文件</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? '切换亮色模式' : '切换暗色模式'}
          title={theme === 'dark' ? '亮色' : '暗色'}
          className="inline-flex items-center justify-center w-8 h-7 rounded-md border border-blue-100 dark:border-slate-700 bg-blue-50/50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-blue-100/70 dark:hover:bg-slate-700 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}

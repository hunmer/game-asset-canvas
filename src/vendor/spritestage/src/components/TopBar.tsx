import React, { useRef } from 'react';
import { FolderInput, ImagePlus, Moon, Sun } from 'lucide-react';

interface TopBarProps {
  sheetName: string;
  sheetDimensions: string;
  isDark: boolean;
  onToggleTheme: () => void;
  onUploadImage: (file: File) => void;
  onOpenImportModal: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  sheetName,
  sheetDimensions,
  isDark,
  onToggleTheme,
  onUploadImage,
  onOpenImportModal,
}) => {
  const imageInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadImage(file);
    }
    e.target.value = '';
  };

  return (
    <header className="h-13 shrink-0 flex items-center justify-between gap-6 px-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
      {/* Zone 1: Brand wordmark */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className="w-7 h-7 rounded-md bg-blue-600 flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <rect x="2" y="2" width="5" height="5" rx="1" fill="white" />
            <rect x="9" y="2" width="5" height="5" rx="1" fill="white" fillOpacity="0.45" />
            <rect x="2" y="9" width="5" height="5" rx="1" fill="white" fillOpacity="0.45" />
            <rect x="9" y="9" width="5" height="5" rx="1" fill="white" />
          </svg>
        </div>
        <span className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
          SpriteStage
        </span>
      </div>

      {/* Zone 2: Clean unboxed current asset metadata */}
      <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
        <span className="truncate font-medium text-slate-700 dark:text-slate-200 max-w-52">
          {sheetName}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
          {sheetDimensions}
        </span>
      </div>

      {/* Zone 3: Actions & Theme toggle */}
      <div className="flex items-center gap-2 shrink-0">
        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={handleFileChange}
          aria-label="选择精灵图文件"
        />
        <button
          type="button"
          onClick={() => imageInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <ImagePlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>上传精灵图</span>
        </button>

        <button
          type="button"
          onClick={onOpenImportModal}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <FolderInput className="w-3.5 h-3.5" />
          <span>导入资源包</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? '切换到亮色主题' : '切换到暗色主题'}
          title={isDark ? '亮色主题' : '暗色主题'}
          className="inline-flex items-center justify-center w-8 h-8 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          {isDark ? <Sun className="w-4 h-4 text-blue-400" /> : <Moon className="w-4 h-4 text-blue-600" />}
        </button>
      </div>
    </header>
  );
};

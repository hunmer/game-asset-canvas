import React, { useEffect, useRef, useState } from 'react';
import { FileCode2, RotateCcw, Upload, X } from 'lucide-react';
import type { ParsedAssetPack } from '../types/sprite';
import { parseAtlasJson, parseGodotTres, parseUnityMeta } from '../utils/assetImporters';
import { SAMPLE_GODOT_TRES, SAMPLE_UNITY_META } from '../utils/defaultSpriteSheet';

interface ImportModalProps {
  open: boolean;
  currentImageHeight: number;
  onClose: () => void;
  onApplyPack: (pack: ParsedAssetPack, imageFile?: File) => void;
  onResetDefault: () => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  open,
  currentImageHeight,
  onClose,
  onApplyPack,
  onResetDefault,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!open) {
      setError(null);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const processFiles = async (fileList: FileList | File[]) => {
    setError(null);
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const imageFile = files.find((f) => /\.(png|jpe?g|webp|gif)$/i.test(f.name));
    const configFile = files.find((f) => /\.(tres|meta|json)$/i.test(f.name));

    if (!configFile) {
      setError('请选择 .tres (Godot)、.meta (Unity) 或 .json (Atlas) 配置文件');
      return;
    }

    try {
      const text = await configFile.text();
      let imageHeight = currentImageHeight;

      if (imageFile) {
        imageHeight = await readImageHeight(imageFile);
      }

      let pack: ParsedAssetPack;
      const lower = configFile.name.toLowerCase();
      if (lower.endsWith('.tres')) {
        pack = parseGodotTres(text, configFile.name);
      } else if (lower.endsWith('.meta')) {
        pack = parseUnityMeta(text, configFile.name, imageHeight);
      } else {
        pack = parseAtlasJson(text, configFile.name);
      }

      if (pack.atlasFrames.length === 0) {
        setError('未解析到有效帧区域');
        return;
      }

      onApplyPack(pack, imageFile);
      onClose();
    } catch {
      setError('资源文件格式解析失败');
    }
  };

  const handleLoadSample = (kind: 'godot' | 'unity') => {
    setError(null);
    const pack =
      kind === 'godot'
        ? parseGodotTres(SAMPLE_GODOT_TRES, 'azure_knight.tres')
        : parseUnityMeta(SAMPLE_UNITY_META, 'azure_knight.png.meta', 384);
    onApplyPack(pack);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="导入资源包"
    >
      <div
        className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            导入角色资源包
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭导入窗口"
            className="w-7 h-7 rounded-md flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              void processFiles(e.dataTransfer.files);
            }}
            className={`rounded-lg border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/50'
            }`}
          >
            <Upload className="w-6 h-6 mx-auto mb-2.5 text-blue-600 dark:text-blue-400" />
            <div className="text-xs font-medium text-slate-800 dark:text-slate-200 mb-1">
              Godot (.tres) · Unity (.meta) · Atlas (.json)
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
              可同时选择配置与对应图片
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".tres,.meta,.json,image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) {
                  void processFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-4 rounded-md text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors cursor-pointer"
            >
              选择文件
            </button>
          </div>

          {error && (
            <div className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-md px-3 py-2">
              {error}
            </div>
          )}

          {/* Quick built-in engine presets */}
          <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              内置示例包
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleLoadSample('godot')}
                className="flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                <span>Godot .tres</span>
              </button>
              <button
                type="button"
                onClick={() => handleLoadSample('unity')}
                className="flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                <span>Unity .meta</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetDefault();
                  onClose();
                }}
                className="flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>默认角色</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

function readImageHeight(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img.naturalHeight);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    img.src = url;
  });
}

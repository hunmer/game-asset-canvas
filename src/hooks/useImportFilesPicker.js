import { useCallback, useRef, useState } from 'react';
import { toast } from '@flow-spaces/ui';
import { IMPORT_FILE_ACCEPT } from '../utils/file-import';

/**
 * 「导入文件」共享逻辑：隐藏 file input（多选 图片/视频/文本）+ toast 进度 + 调用 onImportFiles 建节点。
 * 被 Toolbar（文件 ▸ 导入… ▸ 导入文件）与 CanvasContextMenu（右键菜单「导入」）复用，保证两处入口行为一致。
 * 文件类型分流在 Canvas 的 onImportFiles 里做（图片/视频上传建展示节点，txt/md 读内容建文字节点）。
 *
 * 用法：
 *   const picker = useImportFilesPicker(onImportFiles);
 *   <MenubarItem onClick={() => picker.pick()}>导入文件</MenubarItem>   ← 必须用箭头函数包装
 *   <input {...picker.inputProps} />
 *
 * 注意：不要写 onClick={picker.pick} —— React 会把 click event 当作第一个参数（position）传入。
 *
 * @param {(files: File[], position?: {x:number,y:number}|null) => Promise<{ok:number,failed:number}>} onImportFiles
 *   上传/读取并建节点。position 有值时节点落在该画布坐标（右键菜单入口传入），缺省走默认位置。
 * @returns {{ importing: boolean, pick: (position?: {x:number,y:number}|null) => void, inputProps: object }}
 */
export default function useImportFilesPicker(onImportFiles) {
  const inputRef = useRef(null);
  // pick 时暂存落点：原生文件对话框是异步的，选中后再取出传给 onImportFiles，避免期间状态变化丢失位置。
  const pendingPositionRef = useRef(null);
  const [importing, setImporting] = useState(false);

  // 触发系统文件选择对话框。必须在用户手势（click）内同步调用，否则浏览器会拦截。
  const pick = useCallback((position = null) => {
    if (importing || !onImportFiles) return;
    pendingPositionRef.current = position || null;
    inputRef.current?.click();
  }, [importing, onImportFiles]);

  const handleChange = async (e) => {
    const files = Array.from(e.target.files || []);
    // 重置 value 以便同一文件可重复选择
    e.target.value = '';
    if (!files.length || !onImportFiles) return;
    const position = pendingPositionRef.current;
    pendingPositionRef.current = null;
    setImporting(true);
    const toastId = toast.loading(`正在导入 ${files.length} 个文件…`);
    try {
      const stats = await onImportFiles(files, position);
      if (stats.ok > 0 && stats.failed === 0) {
        toast.success(`导入完成：共 ${stats.ok} 个`, { id: toastId });
      } else if (stats.ok > 0) {
        toast.success(`导入完成：成功 ${stats.ok} 个，失败 ${stats.failed} 个`, { id: toastId });
      } else {
        toast.error(`导入失败：${stats.failed} 个`, { id: toastId });
      }
    } catch (err) {
      toast.error(`导入文件失败：${err?.message || err}`, { id: toastId });
    } finally {
      setImporting(false);
    }
  };

  const inputProps = {
    ref: inputRef,
    type: 'file',
    // 图片 / 视频 / 文本（txt/md）。音频暂不支持导入选择器（拖入可用）。
    accept: IMPORT_FILE_ACCEPT,
    multiple: true,
    className: 'hidden',
    onChange: handleChange,
  };

  return { importing, pick, inputProps };
}

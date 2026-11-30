/**
 * 「拖入画布」与「导入文件」共用的文件类型识别 + 文本读取。
 * 从 useNodeCrud.js 抽出：拖拽路径（handleDropFiles）与导入路径（useImportFilesPicker →
 * Canvas.handleImportFiles）对同一文件的归类保持一致，避免两处各维护一份副本。
 */

// 拖入画布受支持的媒体文件类型（图片/视频/音频）
export const MEDIA_FILE_TYPE_RE = /^(image|video|audio)\//i;
// 文本类文件：MIME（text/plain / text/markdown）或扩展名（.txt/.md/.markdown）
// 多数系统 .md 不上报 MIME（type 为空），必须按扩展名兜底
const TEXT_FILE_RE = /\.(txt|md|markdown)$/i;

// 「导入」文件选择器接受的类型：图片 / 视频 / 文本（音频暂不进导入选择器，仅支持拖入）
export const IMPORT_FILE_ACCEPT = 'image/*,video/*,text/plain,text/markdown,.txt,.md,.markdown';

// 文本文件判定：MIME 或扩展名兜底
export const isTextFileType = (file) => file?.type === 'text/plain'
  || file?.type === 'text/markdown'
  || TEXT_FILE_RE.test(file?.name || '');

// 媒体 + 文本（txt/md → 文字节点）都可在落点建节点
export const isDroppableFileType = (type, name) => MEDIA_FILE_TYPE_RE.test(type || '')
  || type === 'text/plain'
  || type === 'text/markdown'
  || TEXT_FILE_RE.test(name || '');

/**
 * 「导入」文件归类：'image'（→ imageDisplay 节点）/ 'video'（→ videoDisplay 节点）
 * / 'text'（→ 文字节点，本地读内容不上传）；null 表示不受支持（调用方计失败）。
 */
export function getFileImportKind(file) {
  const type = file?.type || '';
  if (/^image\//i.test(type)) return 'image';
  if (/^video\//i.test(type)) return 'video';
  if (isTextFileType(file)) return 'text';
  return null;
}

// 读取 txt 文本：优先 UTF-8（带 BOM 按对应 Unicode 解码），出现替换符再按 GBK 兜底
// （中文 Windows 旧版记事本的 ANSI 文件不是 UTF-8，直接 text() 会乱码）
export async function readTextFileContent(file) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(buffer);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(buffer);
  const utf8 = new TextDecoder('utf-8').decode(buffer);
  return utf8.includes('\uFFFD') ? new TextDecoder('gbk').decode(buffer) : utf8;
}
